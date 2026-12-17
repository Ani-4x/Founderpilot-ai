import json, sqlite3, tempfile
from sqlalchemy import inspect
from backend import llm
from backend.agents import advisor
from backend.models.db import make_session_factory
from backend.schemas.ideas import IdeationOutput
from backend.tests.test_flow import client, BODY, fake_json, mock_stages  # noqa: F401 (autouse fixture)

PROFILE = {"why": "w", "motivation": "m", "necessity": "essential", "necessity_note": "", "frequency": "daily",
           "willingness_to_pay": ["time saved"]}

def ideas_json(prefix: str, n: int = 6, classified: bool = True):
    idea = lambda k: {"title": f"{prefix} {k}", "description": "d", "target_audience": "students", "pros": ["p"], "cons": ["c"],
                      "complexity": "low", "assumptions": ["a"],
                      **({"value_type": "painkiller", "value_profile": PROFILE} if classified else {})}
    return IdeationOutput(core_problem="x", who_experiences_it="y", why_it_matters="z",
                          ideas=[idea(k) for k in range(n)]).model_dump_json()

def started_project(monkeypatch, first=None):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: first or fake_json())
    pid = client.post("/api/projects", json=BODY).json()["id"]
    assert client.post(f"/api/projects/{pid}/start").status_code == 202
    return pid

def test_refresh_adds_a_new_batch_and_keeps_earlier_ideas(monkeypatch):
    pid = started_project(monkeypatch)
    prompts = []
    def fake(system, user, **k):
        prompts.append(user); return ideas_json("Fresh")
    monkeypatch.setattr(llm, "complete", fake)
    r = client.post(f"/api/projects/{pid}/ideas/refresh", json={"guidance": "more B2C"})
    assert r.status_code == 200
    ideas = r.json()
    assert len(ideas) == 12 and {i["batch"] for i in ideas} == {1, 2}
    assert all(i["value_type"] == "painkiller" for i in ideas if i["batch"] == 2)
    assert "<avoid>" in prompts[0] and "Idea 0" in prompts[0] and "more B2C" in prompts[0]
    # An idea from the first set can still be shortlisted after a refresh.
    first = next(i["id"] for i in ideas if i["batch"] == 1)
    assert client.post(f"/api/projects/{pid}/approve-ideas", json={"selected_ids": [first]}).status_code == 200

def test_refresh_rejects_repeated_ideas(monkeypatch):
    pid = started_project(monkeypatch)
    monkeypatch.setattr(llm, "complete", lambda *a, **k: fake_json())   # same titles as the first set
    assert client.post(f"/api/projects/{pid}/ideas/refresh", json={}).status_code == 502
    assert len(client.get(f"/api/projects/{pid}/ideas").json()) == 6

def test_refresh_only_while_selecting(monkeypatch):
    pid = client.post("/api/projects", json=BODY).json()["id"]
    assert client.post(f"/api/projects/{pid}/ideas/refresh", json={}).status_code == 409

def test_classify_fills_missing_classifications_once(monkeypatch):
    pid = started_project(monkeypatch, ideas_json("Old", classified=False))
    calls = []
    def fake(system, user, **k):
        calls.append(user)
        return json.dumps({"ideas": [{"index": n, "value_type": ["painkiller", "desire", "hybrid"][n % 3], "value_profile": PROFILE}
                                     for n in range(6)]})
    monkeypatch.setattr(llm, "complete", fake)
    ideas = client.post(f"/api/projects/{pid}/ideas/classify").json()
    assert [i["value_type"] for i in ideas[:3]] == ["painkiller", "desire", "hybrid"]
    assert ideas[0]["value_profile"]["necessity"] == "essential"
    client.post(f"/api/projects/{pid}/ideas/classify")
    assert len(calls) == 1   # nothing left to classify, so no second AI call

def test_chat_keeps_context_and_filters_sources(monkeypatch):
    pid = started_project(monkeypatch)
    ideas = client.get(f"/api/projects/{pid}/ideas").json()
    iid = ideas[0]["id"]
    start = client.get(f"/api/projects/{pid}/ideas/{iid}/chat").json()
    assert start["messages"] == [] and len(start["suggestions"]) >= 4
    prompts = []
    def fake(system, user, **k):
        prompts.append(user)
        return json.dumps({"answer": "Start with campus career offices.", "highlights": ["Career offices"], "basis": "research",
                           "sources": ["https://invented.example"], "follow_ups": ["How do I reach them?"]})
    monkeypatch.setattr(llm, "complete", fake)
    r = client.post(f"/api/projects/{pid}/ideas/{iid}/chat", json={"question": "Who are my first customers?"}).json()
    reply = r["messages"][-1]
    assert reply["role"] == "assistant" and reply["content"] == "Start with campus career offices."
    assert reply["sources"] == [] and reply["basis"] == "general"   # URL not in research: dropped, basis downgraded
    assert r["suggestions"] == ["How do I reach them?"]
    client.post(f"/api/projects/{pid}/ideas/{iid}/chat", json={"question": "And pricing?"})
    assert "Who are my first customers?" in prompts[1] and ideas[0]["title"] in prompts[1]
    # Each idea has its own conversation.
    assert client.get(f"/api/projects/{pid}/ideas/{ideas[1]['id']}/chat").json()["messages"] == []
    assert client.delete(f"/api/projects/{pid}/ideas/{iid}/chat").json()["messages"] == []

def test_chat_rejects_idea_from_another_project(monkeypatch):
    pid = started_project(monkeypatch)
    other = started_project(monkeypatch)
    iid = client.get(f"/api/projects/{other}/ideas").json()[0]["id"]
    assert client.get(f"/api/projects/{pid}/ideas/{iid}/chat").status_code == 404

def test_advisor_keeps_research_sources():
    research = {"sources": [{"url": "https://real.com", "verification_status": "fetched_verified"}], "claims": [], "competitors": []}
    assert advisor.research_urls(research) == {"https://real.com"}

def test_existing_database_gains_new_columns():
    d = tempfile.mkdtemp()
    conn = sqlite3.connect(f"{d}/old.db")
    conn.execute("CREATE TABLE ideas (id INTEGER PRIMARY KEY, project_id INTEGER, title VARCHAR(300), description TEXT, "
                 "target_audience TEXT, pros JSON, cons JSON, complexity VARCHAR(10), assumptions JSON, selected BOOLEAN)")
    conn.execute("INSERT INTO ideas (id, project_id, title, description, target_audience, pros, cons, complexity, assumptions, selected) "
                 "VALUES (1, 1, 't', 'd', 'a', '[]', '[]', 'low', '[]', 0)")
    conn.commit(); conn.close()
    factory = make_session_factory(f"sqlite:///{d}/old.db")
    cols = {c["name"] for c in inspect(factory.kw["bind"]).get_columns("ideas")}
    assert {"batch", "value_type", "value_profile"} <= cols
    with factory() as db:
        from backend.models.db import Idea
        assert db.get(Idea, 1).batch == 1

def test_delete_project_removes_it_and_everything_made_for_it(monkeypatch):
    from backend import main
    from backend.models.db import Idea, Project
    pid = started_project(monkeypatch)
    keep = client.post("/api/projects", json=BODY).json()["id"]
    assert len(client.get(f"/api/projects/{pid}/ideas").json()) == 6
    assert client.delete(f"/api/projects/{pid}").status_code == 204
    assert client.get(f"/api/projects/{pid}").status_code == 404
    assert client.delete(f"/api/projects/{pid}").status_code == 404
    ids = [p["id"] for p in client.get("/api/projects").json()]
    assert pid not in ids and keep in ids
    with main.Session() as db:
        assert db.query(Idea).filter_by(project_id=pid).count() == 0 and db.get(Project, keep)
    assert main.graph.get_state(main.thread_config(pid)).values == {}   # workflow checkpoints are gone too

def test_delete_refused_while_an_ai_step_runs(monkeypatch):
    from backend import main
    from backend.models.db import Project
    pid = client.post("/api/projects", json=BODY).json()["id"]
    with main.Session() as db:
        db.get(Project, pid).workflow_status = "running_research"; db.commit()
    r = client.delete(f"/api/projects/{pid}")
    assert r.status_code == 409 and r.json()["detail"]["error"] == "project_busy"
    assert client.get(f"/api/projects/{pid}").status_code == 200

def test_times_are_sent_as_utc_so_browsers_show_the_right_age():
    from datetime import datetime, timedelta, timezone
    before = datetime.now(timezone.utc)
    pid = client.post("/api/projects", json=BODY).json()["id"]
    sent = next(p["updated_at"] for p in client.get("/api/projects").json() if p["id"] == pid)
    when = datetime.fromisoformat(sent)
    assert when.tzinfo is not None and when.utcoffset() == timedelta(0), sent   # e.g. '...+00:00', never a bare local-looking time
    assert abs((when - before).total_seconds()) < 60                             # "just now", not hours off
