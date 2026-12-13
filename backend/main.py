import logging, time
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from langgraph.types import Command
from backend.config import get_settings
from datetime import datetime
from backend.models.db import make_session_factory, Project, Idea, Decision, Research, SourceRow, StageOutput
from backend.schemas.ideas import ProjectIn, IdeaApproval
from backend.graph.workflow import build_graph, thread_config
from backend import llm
from backend.llm import LLMError
from backend.tools import search
from backend.schemas.validation import MvpApproval, Weights, BudgetAssumptions, CRITERIA, LABELS
from backend.services import scoring, budget

log = logging.getLogger("founderpilot")
app = FastAPI(title="FounderPilot AI")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"], allow_methods=["*"], allow_headers=["*"])
_s = get_settings()
Session = make_session_factory(_s.app_db_url)
graph = build_graph(_s.checkpoint_db)

def _p(db, pid):
    p = db.get(Project, pid)
    if not p:
        raise HTTPException(404, {"error": "project_not_found"})
    return p

def _summary(p): return {"id": p.id, "name": p.name, "workflow_status": p.workflow_status,
                         "updated_at": p.updated_at.isoformat()}

@app.get("/api/health")
def health(): return {"status": "ok"}

@app.post("/api/projects", status_code=201)
def create_project(body: ProjectIn):
    with Session() as db:
        p = Project(name=body.problem_statement[:60], **body.model_dump())
        db.add(p); db.commit()
        return _summary(p)

@app.get("/api/projects")
def list_projects():
    with Session() as db:
        return [_summary(p) for p in db.query(Project).order_by(Project.updated_at.desc())]

@app.get("/api/projects/{pid}")
def get_project(pid: int):
    with Session() as db:
        p = _p(db, pid)
        return {**_summary(p), "problem_statement": p.problem_statement, "industry": p.industry,
                "geography": p.geography, "budget": p.budget, "currency": p.currency,
                "timeline": p.timeline, "team_size": p.team_size}

@app.post("/api/projects/{pid}/start", status_code=202)
def start(pid: int):
    with Session() as db:
        p = _p(db, pid)
        if p.workflow_status != "created":
            raise HTTPException(409, {"error": "already_started", "status": p.workflow_status})
        p.workflow_status = "running_ideation"; db.commit()
        brief = {k: getattr(p, k) for k in ("problem_statement", "industry", "geography", "budget",
                 "currency", "timeline", "team_size", "technical_expertise", "extra_context")}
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
        return [{"id": i.id, "title": i.title, "description": i.description, "target_audience": i.target_audience,
                 "pros": i.pros, "cons": i.cons, "complexity": i.complexity, "assumptions": i.assumptions,
                 "selected": i.selected} for i in db.query(Idea).filter_by(project_id=pid)]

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
