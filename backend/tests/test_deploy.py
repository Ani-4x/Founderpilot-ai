import pytest
from backend import llm, main
from backend.models.db import DeepDive, Project, sqlalchemy_url
from backend.tests.test_flow import client, BODY, fake_json, mock_stages  # noqa: F401 (autouse fixture)

@pytest.fixture
def password(monkeypatch):
    monkeypatch.setattr(main._s, "access_password", "s3cret-pass")
    monkeypatch.setattr(main.asyncio, "sleep", lambda s: _noop())   # skip the anti-guessing delay in tests

async def _noop():
    return None

def test_no_password_means_open_api():
    assert client.get("/api/auth").json() == {"ok": True, "protected": False}
    assert client.get("/api/projects").status_code == 200

def test_password_protects_every_api_route_except_health(password):
    assert client.get("/api/health").status_code == 200
    for path in ("/api/projects", "/api/auth", "/api/llm/check", "/api/projects/1/ideas"):
        r = client.get(path)
        assert r.status_code == 401 and r.json()["detail"]["error"] == "access_denied", path
    assert client.get("/api/projects", headers={"X-Access-Key": "wrong"}).status_code == 401
    assert client.post("/api/projects", json=BODY).status_code == 401
    ok = {"X-Access-Key": "s3cret-pass"}
    assert client.get("/api/auth", headers=ok).json() == {"ok": True, "protected": True}
    assert client.get("/api/projects", headers=ok).status_code == 200

def test_cors_headers_are_present_on_rejected_requests(password):
    r = client.get("/api/projects", headers={"Origin": "http://localhost:3000"})
    assert r.status_code == 401 and r.headers["access-control-allow-origin"] == "http://localhost:3000"
    pre = client.options("/api/projects", headers={"Origin": "http://localhost:3000", "Access-Control-Request-Method": "GET",
                                                   "Access-Control-Request-Headers": "x-access-key"})
    assert pre.status_code == 200   # preflight is never blocked by the password check
    assert "access-control-allow-origin" not in client.get("/api/health", headers={"Origin": "https://evil.example"}).headers

def test_restart_recovery_makes_interrupted_steps_retryable(monkeypatch):
    monkeypatch.setattr(llm, "complete", lambda *a, **k: fake_json())
    pid = client.post("/api/projects", json=BODY).json()["id"]
    client.post(f"/api/projects/{pid}/start")
    iid = client.get(f"/api/projects/{pid}/ideas").json()[0]["id"]
    with main.Session() as db:
        p = db.get(Project, pid); p.workflow_status = "running_research"
        db.add(DeepDive(project_id=pid, idea_id=iid, section="market", status="running"))
        db.commit()
    main.recover_interrupted_steps()   # what happens at startup
    assert client.get(f"/api/projects/{pid}").json()["workflow_status"] == "research_failed"
    assert client.get(f"/api/projects/{pid}/ideas/{iid}/deep-dives").json()["market"]["status"] == "failed"

def test_hosted_postgres_urls_use_the_psycopg_driver():
    assert sqlalchemy_url("postgres://u:p@host/db?sslmode=require") == "postgresql+psycopg://u:p@host/db?sslmode=require"
    assert sqlalchemy_url("postgresql://u:p@host/db") == "postgresql+psycopg://u:p@host/db"
    assert sqlalchemy_url("sqlite:///./x.db") == "sqlite:///./x.db"

def test_long_idea_titles_fit_the_column():
    from backend.models.db import Idea
    assert len(Idea(title="x" * 500).title) == 300
