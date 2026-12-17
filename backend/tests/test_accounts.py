import pytest
from fastapi.testclient import TestClient
from backend import main
from backend.main import app
from backend.services import auth as accounts
from backend.tests.test_flow import client, BODY, fake_json, mock_stages  # noqa: F401 (autouse fixture)

@pytest.fixture(autouse=True)
def no_delay(monkeypatch):
    monkeypatch.setattr(main.time, "sleep", lambda s: None)   # skip the anti-guessing delay

def account(email, password="correct-horse-1"):
    """A separate browser logged in as a new account."""
    c = TestClient(app)
    r = c.post("/api/auth/signup", json={"email": email, "password": password})
    assert r.status_code == 201, r.text
    c.headers["Authorization"] = f"Bearer {r.json()['token']}"
    return c

def test_password_is_hashed_and_checked():
    h = accounts.hash_password("s3cret-words")
    assert "s3cret-words" not in h and h.startswith("scrypt$")
    assert accounts.verify_password("s3cret-words", h) and not accounts.verify_password("s3cret-wordz", h)
    assert accounts.hash_password("s3cret-words") != h   # salted

def test_api_needs_login():
    anon = TestClient(app)
    for path in ("/api/projects", "/api/auth/me", "/api/projects/1", "/api/llm/check"):
        r = anon.get(path)
        assert r.status_code == 401 and r.json()["detail"]["error"] == "login_required", path
    assert anon.get("/api/health").status_code == 200
    assert anon.get("/api/projects", headers={"Authorization": "Bearer not-a-real-token"}).status_code == 401

def test_signup_login_me_logout():
    c = account("Ana@Example.com ")
    assert c.get("/api/auth/me").json()["email"] == "ana@example.com"     # stored trimmed and lower-case
    anon = TestClient(app)
    bad = anon.post("/api/auth/login", json={"email": "ana@example.com", "password": "wrong-password"})
    assert bad.status_code == 400 and bad.json()["detail"]["error"] == "bad_credentials"
    nobody = anon.post("/api/auth/login", json={"email": "nobody@example.com", "password": "whatever-123"})
    assert nobody.json()["detail"]["message"] == bad.json()["detail"]["message"]   # no hint whether the email exists
    ok = anon.post("/api/auth/login", json={"email": "ANA@example.com", "password": "correct-horse-1"})
    assert ok.status_code == 200 and ok.json()["user"]["email"] == "ana@example.com"
    assert c.post("/api/auth/logout").status_code == 204
    assert c.get("/api/auth/me").status_code == 401                          # that device's token no longer works
    anon.headers["Authorization"] = f"Bearer {ok.json()['token']}"
    assert anon.get("/api/auth/me").status_code == 200                       # other devices stay logged in

@pytest.mark.parametrize("email,password,error", [
    ("not-an-email", "long-enough-1", "invalid_email"), ("a@b.co", "short", "weak_password"), ("", "long-enough-1", "invalid_email")])
def test_signup_rejects_bad_input(email, password, error):
    r = TestClient(app).post("/api/auth/signup", json={"email": email, "password": password})
    assert r.status_code == 400 and r.json()["detail"]["error"] == error

def test_email_can_only_sign_up_once():
    account("once@example.com")
    r = TestClient(app).post("/api/auth/signup", json={"email": "ONCE@example.com", "password": "another-pass-1"})
    assert r.status_code == 409 and r.json()["detail"]["error"] == "email_taken"

def test_people_only_see_and_change_their_own_projects(monkeypatch):
    from backend import llm
    monkeypatch.setattr(llm, "complete", lambda *a, **k: fake_json())
    alice, bob = account("alice@example.com"), account("bob@example.com")
    pid = alice.post("/api/projects", json=BODY).json()["id"]
    assert alice.post(f"/api/projects/{pid}/start").status_code == 202
    assert [p["id"] for p in alice.get("/api/projects").json()] == [pid]
    assert bob.get("/api/projects").json() == []
    # Bob cannot read, run, change or delete it: it looks exactly like a project that does not exist.
    for method, path in [("get", ""), ("get", "/ideas"), ("get", "/research"), ("get", "/blueprint"), ("post", "/start"),
                         ("post", "/retry-research"), ("delete", "")]:
        r = getattr(bob, method)(f"/api/projects/{pid}{path}")
        assert r.status_code == 404 and r.json()["detail"]["error"] == "project_not_found", (method, path)
    assert alice.get(f"/api/projects/{pid}").status_code == 200   # still there for Alice
    assert len(alice.get(f"/api/projects/{pid}/ideas").json()) == 6
