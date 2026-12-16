from datetime import datetime, timezone
from sqlalchemy import ForeignKey, String, Text, JSON, DateTime, Float, Integer, Boolean, create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship, sessionmaker, validates

def now(): return datetime.now(timezone.utc)

class Base(DeclarativeBase): pass

class Project(Base):
    __tablename__ = "projects"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(200))
    problem_statement: Mapped[str] = mapped_column(Text)
    industry: Mapped[str] = mapped_column(String(200))
    geography: Mapped[str] = mapped_column(String(200))
    budget: Mapped[float] = mapped_column(Float)
    currency: Mapped[str] = mapped_column(String(3))
    timeline: Mapped[str] = mapped_column(String(100))
    team_size: Mapped[int] = mapped_column(Integer)
    technical_expertise: Mapped[str] = mapped_column(String(200))
    extra_context: Mapped[str] = mapped_column(Text, default="")
    workflow_status: Mapped[str] = mapped_column(String(50), default="created", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)
    ideas = relationship("Idea", cascade="all, delete-orphan")

class Idea(Base):
    __tablename__ = "ideas"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    title: Mapped[str] = mapped_column(String(300))
    description: Mapped[str] = mapped_column(Text)
    target_audience: Mapped[str] = mapped_column(Text)
    pros: Mapped[list] = mapped_column(JSON)
    cons: Mapped[list] = mapped_column(JSON)
    complexity: Mapped[str] = mapped_column(String(10))
    assumptions: Mapped[list] = mapped_column(JSON, default=list)
    selected: Mapped[bool] = mapped_column(Boolean, default=False)
    batch: Mapped[int] = mapped_column(Integer, default=1)                 # 1 = first generation; refreshes add 2, 3, ...
    value_type: Mapped[str | None] = mapped_column(String(12), nullable=True)   # painkiller | desire | hybrid
    value_profile: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    @validates("title")
    def _fit_title(self, _key, value: str) -> str:
        return (value or "")[:300]   # Postgres enforces the column length; SQLite does not

class IdeaMessage(Base):
    """One turn of the founder's 'ask anything' conversation about a single idea."""
    __tablename__ = "idea_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    idea_id: Mapped[int] = mapped_column(ForeignKey("ideas.id"), index=True)
    role: Mapped[str] = mapped_column(String(10))                          # user | assistant
    content: Mapped[str] = mapped_column(Text)
    extra: Mapped[dict | None] = mapped_column(JSON, nullable=True)        # assistant: highlights, sources, follow-ups
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class DeepDive(Base):
    """On-demand research section for one idea (questions | competitors | customers | market)."""
    __tablename__ = "deep_dives"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    idea_id: Mapped[int] = mapped_column(ForeignKey("ideas.id"), index=True)
    section: Mapped[str] = mapped_column(String(20))
    status: Mapped[str] = mapped_column(String(10), default="running")      # running | ready | failed
    progress: Mapped[str] = mapped_column(String(300), default="")
    data: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    error: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

class Decision(Base):
    __tablename__ = "decisions"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    checkpoint: Mapped[str] = mapped_column(String(50))
    selected_option: Mapped[dict] = mapped_column(JSON)
    reasoning: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class Research(Base):
    __tablename__ = "research"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    idea_id: Mapped[int] = mapped_column(ForeignKey("ideas.id"), index=True)
    findings_json: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

class SourceRow(Base):
    __tablename__ = "sources"
    id: Mapped[int] = mapped_column(primary_key=True)
    research_id: Mapped[int] = mapped_column(ForeignKey("research.id"), index=True)
    title: Mapped[str] = mapped_column(String(400))
    url: Mapped[str] = mapped_column(Text)
    extracted_evidence: Mapped[str] = mapped_column(Text, default="")
    retrieved_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    verification_status: Mapped[str] = mapped_column(String(40))

class StageOutput(Base):
    """Validation + blueprint results (a dedicated reports table arrives with Phase 5)."""
    __tablename__ = "stage_outputs"
    id: Mapped[int] = mapped_column(primary_key=True)
    project_id: Mapped[int] = mapped_column(ForeignKey("projects.id"), index=True)
    stage: Mapped[str] = mapped_column(String(30))
    data: Mapped[dict] = mapped_column(JSON)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

# Columns added after the first release. create_all() makes new tables but never alters existing ones.
_ADDED_COLUMNS = {"ideas": {"batch": "INTEGER NOT NULL DEFAULT 1", "value_type": "VARCHAR(12)", "value_profile": "JSON"}}

def _add_missing_columns(engine):
    insp = inspect(engine)
    with engine.begin() as conn:
        for table, columns in _ADDED_COLUMNS.items():
            if not insp.has_table(table):
                continue
            have = {c["name"] for c in insp.get_columns(table)}
            for name, ddl in columns.items():
                if name not in have:
                    conn.execute(text(f"ALTER TABLE {table} ADD COLUMN {name} {ddl}"))

def sqlalchemy_url(url: str) -> str:
    """Hosted Postgres (e.g. Neon) hands out postgres:// or postgresql:// URLs; use the psycopg 3 driver for both."""
    for prefix in ("postgres://", "postgresql://"):
        if url.startswith(prefix):
            return "postgresql+psycopg://" + url[len(prefix):]
    return url

def make_session_factory(url: str):
    url = sqlalchemy_url(url)
    if url.startswith("sqlite"):
        engine = create_engine(url, connect_args={"check_same_thread": False})
    else:
        # Neon suspends idle databases and drops their connections: test each pooled connection before use.
        engine = create_engine(url, pool_pre_ping=True, pool_recycle=240, pool_size=5, max_overflow=5)
    Base.metadata.create_all(engine)
    _add_missing_columns(engine)
    return sessionmaker(engine, expire_on_commit=False)
