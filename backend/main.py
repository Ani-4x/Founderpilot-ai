import asyncio, contextvars, hmac, logging, threading, time
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from langgraph.types import Command
from backend.config import get_settings
from datetime import datetime, timedelta
from backend.models.db import make_session_factory, now, User, AuthSession, Project, Idea, IdeaMessage, DeepDive, Decision, Research, SourceRow, StageOutput
from backend.schemas.ideas import ProjectIn, IdeaApproval, IdeaRefresh, ChatQuestion
from backend.agents import ideation, advisor, deep_dive
from backend.schemas.deep_dive import SECTIONS
from backend.graph.workflow import build_graph, thread_config
from backend import llm
from backend.llm import LLMError
from backend.tools import search
from backend.schemas.validation import MvpApproval, Weights, BudgetAssumptions, CRITERIA, LABELS
from backend.services import scoring, budget
from backend.services import auth as accounts

log = logging.getLogger("founderpilot")
app = FastAPI(title="FounderPilot AI")
_s = get_settings()
Session = make_session_factory(_s.app_db_url)
graph = build_graph(_s.checkpoint_db)

# ---------- Access control ----------
# Two layers: an optional shared ACCESS_PASSWORD for the whole deployment, then each person's own account.
OPEN_PATHS = {"/api/health"}
# Reachable without logging in (the access password still applies to all but /api/health).
NO_LOGIN_PATHS = OPEN_PATHS | {"/api/auth", "/api/auth/signup", "/api/auth/login"}

_current_user: contextvars.ContextVar[int | None] = contextvars.ContextVar("current_user", default=None)

def current_user() -> int:
    uid = _current_user.get()
    if uid is None:   # every route outside NO_LOGIN_PATHS runs after the login check, so this means a wiring bug
        raise HTTPException(401, {"error": "login_required"})
    return uid

def _bearer(request: Request) -> str:
    h = request.headers.get("authorization", "")
    return h[7:].strip() if h[:7].lower() == "bearer " else ""

def _user_for_token(token: str) -> int | None:
    if not token:
        return None
    with Session() as db:
        row = db.query(AuthSession).filter_by(token_hash=accounts.token_hash(token)).first()
        return row.user_id if row and row.expires_at > now() else None

@app.middleware("http")
async def require_access(request: Request, call_next):
    """When ACCESS_PASSWORD is set, every API call must carry it. Then every call except signing up or logging in
    must come from a logged-in account; that account is what _p() checks project ownership against."""
    path = request.url.path
    if request.method == "OPTIONS" or not path.startswith("/api/"):
        return await call_next(request)
    password = _s.access_password
    if password and path not in OPEN_PATHS:
        given = request.headers.get("x-access-key", "")
        if not hmac.compare_digest(given.encode(), password.encode()):
            if given:
                await asyncio.sleep(1)   # slow down password guessing
            return JSONResponse({"detail": {"error": "access_denied"}}, status_code=401)
    if path in NO_LOGIN_PATHS:
        return await call_next(request)
    uid = await run_in_threadpool(_user_for_token, _bearer(request))
    if uid is None:
        return JSONResponse({"detail": {"error": "login_required", "message": "Please log in to continue."}}, status_code=401)
    reset = _current_user.set(uid)
    try:
        return await call_next(request)
    finally:
        _current_user.reset(reset)

# Added after the access check so CORS headers are present even on 401 responses (the browser needs them to read the error).
app.add_middleware(CORSMiddleware, allow_origins=[o.strip().rstrip("/") for o in _s.cors_origins.split(",") if o.strip()],
                   allow_methods=["*"], allow_headers=["*"])

# ---------- Recovery: steps interrupted by a restart ----------
# Free hosts restart services without warning. A step that was running when the process died would otherwise stay
# "running" forever with no way to retry. Turn each into the state from which the founder can retry.
INTERRUPTED = {"running_ideation": "created", "running_research": "research_failed", "planning": "planning_failed"}

def recover_interrupted_steps():
    with Session() as db:
        for p in db.query(Project).filter(Project.workflow_status.in_(list(INTERRUPTED))):
            log.warning("project %s was interrupted during %s; marking it retryable", p.id, p.workflow_status)
            p.workflow_status = INTERRUPTED[p.workflow_status]
        db.query(DeepDive).filter_by(status="running").update({"status": "failed", "error": "Interrupted because the server restarted. Run it again."})
        db.commit()

recover_interrupted_steps()

def _p(db, pid):
    """The project, if it belongs to the logged-in person. Someone else's project looks exactly like a missing one."""
    p = db.get(Project, pid)
    if not p or p.owner_id != current_user():
        raise HTTPException(404, {"error": "project_not_found"})
    return p

# Projects whose ideas are being regenerated; approval waits until the new set is saved.
_refreshing: set[int] = set()
_refresh_lock = threading.Lock()

BRIEF_FIELDS = ("problem_statement", "industry", "geography", "budget", "currency", "timeline", "team_size",
                "technical_expertise", "extra_context")

def _brief(p): return {k: getattr(p, k) for k in BRIEF_FIELDS}

def _idea_out(i): return {"id": i.id, "title": i.title, "description": i.description, "target_audience": i.target_audience,
                          "pros": i.pros, "cons": i.cons, "complexity": i.complexity, "assumptions": i.assumptions,
                          "selected": i.selected, "batch": i.batch or 1, "value_type": i.value_type, "value_profile": i.value_profile}

def _summary(p): return {"id": p.id, "name": p.name, "workflow_status": p.workflow_status,
                         "updated_at": p.updated_at.isoformat()}

@app.get("/api/health")
def health(): return {"status": "ok"}

@app.get("/api/auth")
def auth_check():
    """Reached only with a valid access key (or when no password is set); the frontend uses it to test a password."""
    return {"ok": True, "protected": bool(_s.access_password)}

# ---------- Accounts ----------
class Credentials(BaseModel):
    email: str = ""
    password: str = ""

def _bad(error: str, message: str, code: int = 400):
    raise HTTPException(code, {"error": error, "message": message})

def _start_session(db, user) -> dict:
    token = accounts.new_token()
    db.query(AuthSession).filter(AuthSession.user_id == user.id, AuthSession.expires_at < now()).delete(synchronize_session=False)
    db.add(AuthSession(token_hash=accounts.token_hash(token), user_id=user.id, expires_at=now() + timedelta(days=accounts.SESSION_DAYS)))
    db.commit()
    return {"token": token, "user": {"id": user.id, "email": user.email}}

_signup_lock = threading.Lock()

@app.post("/api/auth/signup", status_code=201)
def signup(body: Credentials):
    email = accounts.normalize_email(body.email)
    if problem := accounts.email_problem(email):
        _bad("invalid_email", problem)
    if problem := accounts.password_problem(body.password):
        _bad("weak_password", problem)
    hashed = accounts.hash_password(body.password)
    with _signup_lock, Session() as db:
        if db.query(User).filter_by(email=email).first():
            _bad("email_taken", "An account with this email already exists. Log in instead.", 409)
        first = db.query(User).count() == 0
        user = User(email=email, password_hash=hashed)
        db.add(user); db.flush()
        if first:   # projects made before accounts existed belong to whoever set the app up: the first account
            db.query(Project).filter(Project.owner_id.is_(None)).update({"owner_id": user.id}, synchronize_session=False)
        return _start_session(db, user)

@app.post("/api/auth/login")
def login(body: Credentials):
    email = accounts.normalize_email(body.email)
    with Session() as db:
        user = db.query(User).filter_by(email=email).first()
        ok = accounts.verify_password(body.password, user.password_hash if user else accounts.DUMMY_HASH)
        if not (user and ok):
            time.sleep(1)   # slow down password guessing
            _bad("bad_credentials", "That email and password don't match. Check them and try again.")
        return _start_session(db, user)

@app.get("/api/auth/me")
def me():
    with Session() as db:
        u = db.get(User, current_user())
        return {"id": u.id, "email": u.email}

@app.post("/api/auth/logout", status_code=204)
def logout(request: Request):
    with Session() as db:
        db.query(AuthSession).filter_by(token_hash=accounts.token_hash(_bearer(request))).delete(synchronize_session=False)
        db.commit()
    return Response(status_code=204)

# ---------- Projects ----------
@app.post("/api/projects", status_code=201)
def create_project(body: ProjectIn):
    with Session() as db:
        p = Project(name=body.problem_statement[:60], owner_id=current_user(), **body.model_dump())
        db.add(p); db.commit()
        return _summary(p)

@app.get("/api/projects")
def list_projects():
    with Session() as db:
        return [_summary(p) for p in db.query(Project).filter_by(owner_id=current_user()).order_by(Project.updated_at.desc())]

@app.get("/api/projects/{pid}")
def get_project(pid: int):
    with Session() as db:
        p = _p(db, pid)
        return {**_summary(p), "problem_statement": p.problem_statement, "industry": p.industry,
                "geography": p.geography, "budget": p.budget, "currency": p.currency,
                "timeline": p.timeline, "team_size": p.team_size}

BUSY = ("running_ideation", "running_research", "planning")

@app.delete("/api/projects/{pid}", status_code=204)
def delete_project(pid: int):
    """Delete a project and everything made for it: ideas, chats, research, deep dives, decisions and the workflow state."""
    with Session() as db:
        p = _p(db, pid)
        idea_ids = [i for (i,) in db.query(Idea.id).filter_by(project_id=pid)]
        dives_running = any((iid, s) in _dive_running for iid in idea_ids for s in SECTIONS)
        # A background step still writing into this project would fail or recreate rows; wait for it to finish.
        if p.workflow_status in BUSY or pid in _refreshing or dives_running:
            raise HTTPException(409, {"error": "project_busy",
                                      "message": "An AI step is still running for this project. Wait for it to finish, then delete it."})
        research_ids = [r for (r,) in db.query(Research.id).filter_by(project_id=pid)]
        if research_ids:
            db.query(SourceRow).filter(SourceRow.research_id.in_(research_ids)).delete(synchronize_session=False)
        for model in (Research, IdeaMessage, DeepDive, Decision, StageOutput, Idea):
            db.query(model).filter_by(project_id=pid).delete(synchronize_session=False)
        db.delete(p)
        db.commit()
    try:
        graph.checkpointer.delete_thread(thread_config(pid)["configurable"]["thread_id"])
    except Exception:  # leftover workflow checkpoints are harmless; the project itself is gone
        log.warning("could not delete workflow checkpoints for project %s", pid, exc_info=True)

@app.post("/api/projects/{pid}/start", status_code=202)
def start(pid: int):
    with Session() as db:
        p = _p(db, pid)
        if p.workflow_status != "created":
            raise HTTPException(409, {"error": "already_started", "status": p.workflow_status})
        p.workflow_status = "running_ideation"; db.commit()
        brief = _brief(p)
        try:
            graph.invoke({"project_id": pid, "brief": brief}, thread_config(pid))
            ideas = graph.get_state(thread_config(pid)).values["ideas"]
        except LLMError as e:
            log.exception("ideation failed")
            p.workflow_status = "created"; db.commit()  # allow safe retry
            raise HTTPException(502, {"error": "llm_failed", "detail": str(e)})
        for i in ideas:
            db.add(Idea(project_id=pid, **i))
        p.workflow_status = "awaiting_idea_selection"; db.commit()
        return _summary(p)

@app.get("/api/projects/{pid}/status")
def status(pid: int):
    with Session() as db:
        p = _p(db, pid)
        st = graph.get_state(thread_config(pid))
        return {**_summary(p), "paused_at": list(st.next)}

@app.get("/api/projects/{pid}/ideas")
def ideas(pid: int):
    with Session() as db:
        _p(db, pid)
        return [_idea_out(i) for i in db.query(Idea).filter_by(project_id=pid).order_by(Idea.id)]

@app.post("/api/projects/{pid}/ideas/refresh")
def refresh_ideas(pid: int, body: IdeaRefresh):
    """Generate a new, different set of ideas from the same brief. Earlier sets and the shortlist are kept."""
    with Session() as db:
        p = _p(db, pid)
        if p.workflow_status != "awaiting_idea_selection":
            raise HTTPException(409, {"error": "not_awaiting_selection", "status": p.workflow_status})
        with _refresh_lock:
            if pid in _refreshing:
                raise HTTPException(409, {"error": "refresh_in_progress"})
            _refreshing.add(pid)
        try:
            existing = db.query(Idea).filter_by(project_id=pid).all()
            out = ideation.generate_ideas(_brief(p), avoid=[_idea_out(i) for i in existing], guidance=body.guidance)
            batch = max((i.batch or 1 for i in existing), default=0) + 1
            for i in out.ideas:
                db.add(Idea(project_id=pid, batch=batch, **i.model_dump()))
            p.updated_at = now(); db.commit()
            return [_idea_out(i) for i in db.query(Idea).filter_by(project_id=pid).order_by(Idea.id)]
        except LLMError as e:
            log.exception("idea refresh failed")
            raise HTTPException(502, {"error": "llm_failed", "detail": str(e)})
        finally:
            with _refresh_lock:
                _refreshing.discard(pid)

@app.post("/api/projects/{pid}/ideas/classify")
def classify_ideas(pid: int):
    """Classify ideas generated before value classification existed. No AI call when every idea is classified."""
    with Session() as db:
        p = _p(db, pid)
        todo = db.query(Idea).filter_by(project_id=pid, value_type=None).order_by(Idea.id).all()
        if todo:
            try:
                result = ideation.classify_ideas([_idea_out(i) for i in todo], _brief(p))
            except LLMError as e:
                log.exception("classification failed")
                raise HTTPException(502, {"error": "llm_failed", "detail": str(e)})
            for n, i in enumerate(todo):
                if n in result:
                    i.value_type, i.value_profile = result[n]["value_type"], result[n]["value_profile"]
            db.commit()
        return [_idea_out(i) for i in db.query(Idea).filter_by(project_id=pid).order_by(Idea.id)]

def _idea(db, pid, iid):
    i = db.get(Idea, iid)
    if not i or i.project_id != pid:
        raise HTTPException(404, {"error": "idea_not_found"})
    return i

def _idea_research(db, pid, iid):
    row = db.query(Research).filter_by(project_id=pid, idea_id=iid).order_by(Research.id.desc()).first()
    return row.findings_json if row else None

def _idea_assessment(db, pid, iid):
    row = db.query(StageOutput).filter_by(project_id=pid, stage="validation").first()
    return (row.data.get("assessments", {}) if row else {}).get(str(iid))

def _message_out(m): return {"id": m.id, "role": m.role, "content": m.content, "created_at": m.created_at.isoformat(), **(m.extra or {})}

def _chat_view(db, pid, i):
    msgs = db.query(IdeaMessage).filter_by(project_id=pid, idea_id=i.id).order_by(IdeaMessage.id).all()
    last = next((m for m in reversed(msgs) if m.role == "assistant"), None)
    suggestions = (last.extra or {}).get("follow_ups") if last else None
    return {"messages": [_message_out(m) for m in msgs],
            "suggestions": suggestions or advisor.starter_questions(_idea_out(i), _idea_research(db, pid, i.id) is not None)}

@app.get("/api/projects/{pid}/ideas/{iid}/chat")
def get_chat(pid: int, iid: int):
    with Session() as db:
        _p(db, pid)
        return _chat_view(db, pid, _idea(db, pid, iid))

@app.post("/api/projects/{pid}/ideas/{iid}/chat")
def ask_about_idea(pid: int, iid: int, body: ChatQuestion):
    with Session() as db:
        p = _p(db, pid); i = _idea(db, pid, iid)
        history = [{"role": m.role, "content": m.content}
                   for m in db.query(IdeaMessage).filter_by(project_id=pid, idea_id=iid).order_by(IdeaMessage.id)]
        try:
            reply = advisor.answer(body.question.strip(), _idea_out(i), _brief(p), history,
                                   _idea_research(db, pid, iid), _idea_assessment(db, pid, iid))
        except LLMError as e:
            log.exception("advisor failed")
            raise HTTPException(502, {"error": "llm_failed", "detail": str(e)})
        db.add(IdeaMessage(project_id=pid, idea_id=iid, role="user", content=body.question.strip()))
        db.add(IdeaMessage(project_id=pid, idea_id=iid, role="assistant", content=reply.pop("answer"), extra=reply))
        db.commit()
        return _chat_view(db, pid, i)

# ---------- On-demand deep dives ----------
_dive_slots = threading.Semaphore(1)          # one section at a time: the free Groq tier allows 8k tokens/minute, one request can use ~6k
_dive_running: set[tuple[int, str]] = set()   # (idea_id, section) running in this process
_dive_lock = threading.Lock()

def _spawn(fn, *args):
    threading.Thread(target=fn, args=args, daemon=True).start()

def _dive_out(row):
    return {"status": row.status, "progress": row.progress, "error": row.error or None, "data": row.data,
            "updated_at": row.updated_at.isoformat()}

def _dives_view(db, pid, iid):
    # populate_existing: a background run may have updated these rows since this session last loaded them.
    rows = {r.section: r for r in db.query(DeepDive).filter_by(project_id=pid, idea_id=iid).execution_options(populate_existing=True)}
    out = {}
    for section in SECTIONS:
        r = rows.get(section)
        if r and r.status == "running" and (iid, section) not in _dive_running:
            # No thread is working on it (the server restarted). Only touch it if it is still 'running' in the database.
            db.query(DeepDive).filter_by(id=r.id, status="running").update(
                {"status": "failed", "error": "Interrupted because the server restarted. Run it again."})
            db.commit()
            db.refresh(r)
        out[section] = _dive_out(r) if r else {"status": "idle", "progress": "", "error": None, "data": None, "updated_at": None}
    return out

def _run_dive(row_id: int, iid: int, section: str, ctx: dict):
    def report(msg: str):
        with Session() as db:
            row = db.get(DeepDive, row_id)
            if row:
                row.progress = msg[:300]; db.commit()
    try:
        report("Waiting for another section to finish")
        with _dive_slots:
            report("Starting")
            data = deep_dive.run(section, ctx, report)
        with Session() as db:
            row = db.get(DeepDive, row_id)
            row.status, row.data, row.error, row.progress = "ready", data, "", ""; db.commit()
    except Exception as e:   # any failure must end the run, or the section would spin forever
        log.exception("deep dive %s failed", section)
        with Session() as db:
            row = db.get(DeepDive, row_id)
            row.status, row.error = "failed", (str(e) if isinstance(e, LLMError) else f"Research failed: {e}")[:1000]; db.commit()
    finally:
        with _dive_lock:
            _dive_running.discard((iid, section))

@app.get("/api/projects/{pid}/ideas/{iid}/deep-dives")
def get_deep_dives(pid: int, iid: int):
    with Session() as db:
        _p(db, pid); _idea(db, pid, iid)
        return _dives_view(db, pid, iid)

@app.post("/api/projects/{pid}/ideas/{iid}/deep-dives/{section}")
def start_deep_dive(pid: int, iid: int, section: str, force: bool = False):
    """Start researching one section. Returns at once; poll GET .../deep-dives for progress. A finished section is reused unless force=true."""
    if section not in SECTIONS:
        raise HTTPException(404, {"error": "unknown_section", "sections": list(SECTIONS)})
    with Session() as db:
        p = _p(db, pid); i = _idea(db, pid, iid)
        research = _idea_research(db, pid, iid)
        if section == "questions" and not research:
            raise HTTPException(409, {"error": "needs_research", "detail": "Key questions are built from this idea's research."})
        with _dive_lock:
            if (iid, section) in _dive_running:
                return _dives_view(db, pid, iid)
            row = db.query(DeepDive).filter_by(project_id=pid, idea_id=iid, section=section).first()
            if row and row.status == "ready" and not force:
                return _dives_view(db, pid, iid)
            _dive_running.add((iid, section))
        if row:
            row.status, row.progress, row.error = "running", "Queued", ""
        else:
            row = DeepDive(project_id=pid, idea_id=iid, section=section, status="running", progress="Queued")
            db.add(row)
        db.commit()
        ctx = {"idea": _idea_out(i), "brief": _brief(p), "research": research, "assessment": _idea_assessment(db, pid, iid)}
        _spawn(_run_dive, row.id, iid, section, ctx)
        return _dives_view(db, pid, iid)

@app.delete("/api/projects/{pid}/ideas/{iid}/chat")
def clear_chat(pid: int, iid: int):
    with Session() as db:
        _p(db, pid); i = _idea(db, pid, iid)
        db.query(IdeaMessage).filter_by(project_id=pid, idea_id=iid).delete()
        db.commit()
        return _chat_view(db, pid, i)

def _save_stage(db, pid, stage, data):
    row = db.query(StageOutput).filter_by(project_id=pid, stage=stage).first()
    if row:
        row.data = data
    else:
        db.add(StageOutput(project_id=pid, stage=stage, data=data))

def _stage(db, pid, stage):
    row = db.query(StageOutput).filter_by(project_id=pid, stage=stage).first()
    if not row:
        raise HTTPException(404, {"error": "not_ready", "stage": stage})
    return row

def _finish_research(db, p, pid):
    for idea_id, r in graph.get_state(thread_config(pid)).values["research"].items():
        row = Research(project_id=pid, idea_id=int(idea_id), findings_json=r)
        db.add(row); db.flush()
        for src in r["sources"]:
            db.add(SourceRow(research_id=row.id, title=src["title"][:400], url=src["url"],
                             extracted_evidence=src["extracted_evidence"],
                             retrieved_at=datetime.fromisoformat(src["retrieved_at"]),
                             verification_status=src["verification_status"]))
    _save_stage(db, pid, "validation", {"assessments": graph.get_state(thread_config(pid)).values["validation"]})
    p.workflow_status = "awaiting_mvp_direction"; db.commit()
    return _summary(p)

@app.post("/api/projects/{pid}/approve-ideas")
def approve_ideas(pid: int, body: IdeaApproval):
    with Session() as db:
        p = _p(db, pid)
        if p.workflow_status != "awaiting_idea_selection":  # idempotency: double submit -> 409
            raise HTTPException(409, {"error": "not_awaiting_selection", "status": p.workflow_status})
        if pid in _refreshing:
            raise HTTPException(409, {"error": "refresh_in_progress"})
        chosen = db.query(Idea).filter(Idea.project_id == pid, Idea.id.in_(body.selected_ids)).all()
        if len(chosen) != len(set(body.selected_ids)):
            raise HTTPException(422, {"error": "unknown_idea_id"})
        for i in chosen:
            i.selected = True
        db.add(Decision(project_id=pid, checkpoint="idea_selection", selected_option=body.model_dump(), reasoning=body.notes))
        p.workflow_status = "running_research"; db.commit()
        payload = {**body.model_dump(), "selected_ideas": [
            {"id": i.id, "title": i.title, "description": i.description, "target_audience": i.target_audience,
             "assumptions": i.assumptions} for i in chosen]}
        try:
            graph.invoke(Command(resume=payload), thread_config(pid))
        except LLMError as e:
            log.exception("research failed")
            p.workflow_status = "research_failed"; db.commit()
            raise HTTPException(502, {"error": "llm_failed", "detail": str(e), "retry": f"/api/projects/{pid}/retry-research"})
        return _finish_research(db, p, pid)

@app.post("/api/projects/{pid}/retry-research")
def retry_research(pid: int):
    with Session() as db:
        p = _p(db, pid)
        if p.workflow_status != "research_failed":
            raise HTTPException(409, {"error": "not_failed", "status": p.workflow_status})
        p.workflow_status = "running_research"; db.commit()
        try:
            graph.invoke(None, thread_config(pid))  # resumes from the failed node's checkpoint
        except LLMError as e:
            log.exception("research retry failed")
            p.workflow_status = "research_failed"; db.commit()
            raise HTTPException(502, {"error": "llm_failed", "detail": str(e)})
        return _finish_research(db, p, pid)

@app.get("/api/projects/{pid}/research")
def get_research(pid: int):
    with Session() as db:
        _p(db, pid)
        return [{"idea_id": r.idea_id, "created_at": r.created_at.isoformat(), **r.findings_json}
                for r in db.query(Research).filter_by(project_id=pid)]

# ---------- Phase 4: validation, checkpoint 2, planning, diagnostics ----------
@app.get("/api/llm/check")
def llm_check():
    cfg = get_settings(); t = time.time()
    base = {"provider": cfg.llm_provider, "model": cfg.groq_model if cfg.llm_provider == "groq" else cfg.ollama_model}
    if cfg.llm_provider == "groq":
        base["fallback_models"] = llm.groq_models(cfg)[1:]
    try:
        out = llm.complete('Reply with exactly this JSON: {"ok": true}', "ping")
        return {**base, "ok": True, "latency_ms": int((time.time() - t) * 1000), "sample": out[:120]}
    except LLMError as e:
        return {**base, "ok": False, "error": str(e)}

@app.get("/api/tools/check")
def tools_check():
    t = time.time()
    try:
        used, r = search.search_with_provider("project management software")
        return {"ok": bool(r), "provider": used, "results": len(r), "latency_ms": int((time.time() - t) * 1000),
                "first": r[0].url if r else None, "error": None if r else "Search returned no results"}
    except search.SearchError as e:
        return {"ok": False, "provider": search.active_provider(), "error": str(e)}

def _validation_view(db, pid, weights=None):
    data = _stage(db, pid, "validation").data["assessments"]
    w = weights or scoring.DEFAULT_WEIGHTS
    return {"criteria_labels": LABELS, "weights": w, "assessments": list(data.values()), "ranking": scoring.rank(data, w)}

@app.get("/api/projects/{pid}/validation")
def get_validation(pid: int):
    with Session() as db:
        _p(db, pid)
        return _validation_view(db, pid)

@app.post("/api/projects/{pid}/validation/score")
def rescore(pid: int, body: Weights):
    with Session() as db:
        _p(db, pid)
        return _validation_view(db, pid, body.weights)  # deterministic, no LLM call

def _finish_planning(db, p, pid):
    bp = graph.get_state(thread_config(pid)).values["blueprint"]
    a = BudgetAssumptions()
    calc = budget.compute_budget(a, max(w["week"] for w in bp["roadmap"]), p.team_size, p.budget, p.currency)
    _save_stage(db, pid, "blueprint", {"blueprint": bp, "budget_assumptions": a.model_dump(), "budget": calc})
    p.workflow_status = "blueprint_ready"; db.commit()
    return _summary(p)

@app.post("/api/projects/{pid}/approve-mvp")
def approve_mvp(pid: int, body: MvpApproval):
    with Session() as db:
        p = _p(db, pid)
        if p.workflow_status != "awaiting_mvp_direction":
            raise HTTPException(409, {"error": "not_awaiting_mvp_direction", "status": p.workflow_status})
        if body.idea_id not in {i.id for i in db.query(Idea).filter_by(project_id=pid, selected=True)}:
            raise HTTPException(422, {"error": "idea_not_in_shortlist"})
        db.add(Decision(project_id=pid, checkpoint="mvp_direction", selected_option=body.model_dump(), reasoning=body.reasoning))
        p.workflow_status = "planning"; db.commit()
        try:
            graph.invoke(Command(resume=body.model_dump()), thread_config(pid))
        except LLMError as e:
            log.exception("planning failed")
            p.workflow_status = "planning_failed"; db.commit()
            raise HTTPException(502, {"error": "llm_failed", "detail": str(e), "retry": f"/api/projects/{pid}/retry-planning"})
        return _finish_planning(db, p, pid)

@app.post("/api/projects/{pid}/retry-planning")
def retry_planning(pid: int):
    with Session() as db:
        p = _p(db, pid)
        if p.workflow_status != "planning_failed":
            raise HTTPException(409, {"error": "not_failed", "status": p.workflow_status})
        p.workflow_status = "planning"; db.commit()
        try:
            graph.invoke(None, thread_config(pid))
        except LLMError as e:
            log.exception("planning retry failed")
            p.workflow_status = "planning_failed"; db.commit()
            raise HTTPException(502, {"error": "llm_failed", "detail": str(e)})
        return _finish_planning(db, p, pid)

@app.get("/api/projects/{pid}/blueprint")
def get_blueprint(pid: int):
    with Session() as db:
        _p(db, pid)
        return _stage(db, pid, "blueprint").data

@app.post("/api/projects/{pid}/budget")
def update_budget(pid: int, body: BudgetAssumptions):
    with Session() as db:
        p = _p(db, pid)
        data = dict(_stage(db, pid, "blueprint").data)
        data["budget_assumptions"] = body.model_dump()
        data["budget"] = budget.compute_budget(body, max(w["week"] for w in data["blueprint"]["roadmap"]), p.team_size, p.budget, p.currency)
        _save_stage(db, pid, "blueprint", data); db.commit()
        return data
