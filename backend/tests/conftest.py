"""Loaded by pytest before any test module, so the app can never connect to a real database during tests.

The app reads its database settings when backend.main is first imported. Setting them here, ahead of every import,
keeps tests on throwaway SQLite files (or on TEST_APP_DB_URL / TEST_CHECKPOINT_DB when set, e.g. a disposable Postgres).
"""
import os, tempfile

_d = tempfile.mkdtemp(prefix="founderpilot-tests-")
os.environ["APP_DB_URL"] = os.environ.get("TEST_APP_DB_URL") or f"sqlite:///{_d}/app.db"
os.environ["CHECKPOINT_DB"] = os.environ.get("TEST_CHECKPOINT_DB") or f"{_d}/cp.db"
os.environ["ACCESS_PASSWORD"] = ""   # tests turn the password on explicitly where they need it
