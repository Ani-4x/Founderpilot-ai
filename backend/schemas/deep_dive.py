"""Shapes the LLM must return for on-demand deep-dive research. Everything here is untrusted until verified in code."""
from typing import Literal, Optional
from pydantic import BaseModel, Field, field_validator, model_validator

SECTIONS = ("questions", "competitors", "customers", "market")
Kind = Literal["fact", "estimate", "interpretation"]

def _text(v):
    """Models often return numbers, null, lists or small objects (e.g. {"step": "..."}) where a string is expected."""
    if v is None:
        return ""
    if isinstance(v, bool):
        return str(v).lower()
    if isinstance(v, (int, float)):
        return f"{v:g}" if isinstance(v, float) else str(v)
    if isinstance(v, list):
        return ", ".join(t for t in (_text(x) for x in v) if t)
    if isinstance(v, dict):
        return " — ".join(t for t in (_text(x) for x in v.values()) if t)
    return v

def _texts(v):
    if v is None:
        return []
    return [t for t in (_text(x) for x in (v if isinstance(v, list) else [v])) if t]

class XFact(BaseModel):
    label: str = ""
    value: str = ""
    kind: Kind = "interpretation"
    quote: Optional[str] = None          # verbatim passage from a source, when the value comes from one
    source_url: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def from_text(cls, v):
        # A bare string or number means "a value with no source": an interpretation until verified.
        return {"value": v} if isinstance(v, (str, int, float)) else v

    @field_validator("label", "value", mode="before")
    @classmethod
    def as_text(cls, v):
        return _text(v)

    @field_validator("kind", mode="before")
    @classmethod
    def as_kind(cls, v):
        return v.lower() if isinstance(v, str) and v.lower() in ("fact", "estimate", "interpretation") else "interpretation"

class XQA(BaseModel):
    question: str
    short_answer: str = ""
    answer: str
    highlights: list[str] = Field(default_factory=list)
    facts: list[XFact] = Field(default_factory=list)
    confidence: Literal["high", "medium", "low"] = "medium"

    @field_validator("question", "answer", "short_answer", mode="before")
    @classmethod
    def as_text(cls, v):
        return _text(v)

    @field_validator("highlights", mode="before")
    @classmethod
    def as_texts(cls, v):
        return _texts(v)

    @field_validator("confidence", mode="before")
    @classmethod
    def as_level(cls, v):
        return v.lower() if isinstance(v, str) and v.lower() in ("high", "medium", "low") else "medium"

class XQuestions(BaseModel):
    questions: list[XQA] = Field(min_length=1)

class XQueries(BaseModel):
    queries: list[str] = Field(min_length=1, max_length=6)

class XNames(BaseModel):
    competitors: list[dict] = Field(default_factory=list)   # [{name, quote}]

class XCompetitorProfile(BaseModel):
    summary: str = ""
    # Pricing and monetization
    pricing_model: Optional[XFact] = None      # subscription, freemium, transactional, commission, one-time
    price_points: list[XFact] = Field(default_factory=list)
    how_they_charge: Optional[XFact] = None
    payment_stage: Optional[XFact] = None
    pricing_public: Optional[XFact] = None
    willingness_signal: Optional[XFact] = None
    # Company size and growth
    employees: Optional[XFact] = None
    founded: Optional[XFact] = None
    ownership: Optional[XFact] = None          # venture-backed or bootstrapped
    funding: Optional[XFact] = None
    growth: Optional[XFact] = None
    # Product and problem solving
    pain_point: Optional[XFact] = None
    solution: Optional[XFact] = None
    features: list[str] = Field(default_factory=list)
    limitations: list[XFact] = Field(default_factory=list)
    complaints: list[XFact] = Field(default_factory=list)
    # Positioning and messaging
    headline: Optional[XFact] = None
    value_proposition: Optional[XFact] = None
    differentiators: list[XFact] = Field(default_factory=list)
    emotional_targets: Optional[XFact] = None
    why_choose: Optional[XFact] = None

    @field_validator("features", mode="before")
    @classmethod
    def as_texts(cls, v):
        return _texts(v)

    @field_validator("price_points", "limitations", "complaints", "differentiators", mode="before")
    @classmethod
    def as_list(cls, v):
        return [] if v is None else v if isinstance(v, list) else [v]

    @field_validator("summary", mode="before")
    @classmethod
    def as_text(cls, v):
        return _text(v)

class XChannel(BaseModel):
    type: str = "community"
    name: str
    detail: str = ""
    url: Optional[str] = None

    @field_validator("type", "name", "detail", mode="before")
    @classmethod
    def as_text(cls, v):
        return _text(v)

class XStep(BaseModel):
    channel: str = ""
    tactic: str = ""
    why: str = ""

    @model_validator(mode="before")
    @classmethod
    def from_text(cls, v):
        return {"tactic": v} if isinstance(v, str) else v

    @field_validator("channel", "tactic", "why", mode="before")
    @classmethod
    def as_text(cls, v):
        return _text(v)

class XSegment(BaseModel):
    name: str
    description: str = ""

    @model_validator(mode="before")
    @classmethod
    def from_text(cls, v):
        return {"name": v} if isinstance(v, str) else v

    @field_validator("name", "description", mode="before")
    @classmethod
    def as_text(cls, v):
        return _text(v)

class XCustomers(BaseModel):
    segments: list[XSegment] = Field(default_factory=list)
    early_adopters: str = ""
    needs: list[str] = Field(default_factory=list)
    triggers: list[str] = Field(default_factory=list)
    channels: list[XChannel] = Field(default_factory=list)
    search_keywords: list[str] = Field(default_factory=list)
    acquisition: list[XStep] = Field(default_factory=list)
    first_10: list[str] = Field(default_factory=list)
    first_100: list[str] = Field(default_factory=list)
    questions: list[XQA] = Field(default_factory=list)

    @field_validator("early_adopters", mode="before")
    @classmethod
    def as_text(cls, v):
        return _text(v)

    @field_validator("needs", "triggers", "search_keywords", "first_10", "first_100", mode="before")
    @classmethod
    def as_texts(cls, v):
        return _texts(v)

class XNumber(BaseModel):
    low: Optional[float] = None
    high: Optional[float] = None
    kind: Kind = "estimate"
    quote: Optional[str] = None
    source_url: Optional[str] = None
    explanation: str = ""

class XLevel(BaseModel):
    definition: str = ""
    scope: str = ""
    customers: Optional[XNumber] = None

class XSom(BaseModel):
    timeframe_years: float = 3
    capture_pct: Optional[XNumber] = None
    rationale: str = ""

class XMarket(BaseModel):
    currency: str = "USD"
    customer_unit: str = "customers"        # e.g. "independent cafés", "frequent travellers"
    method: Literal["bottom_up", "top_down"] = "bottom_up"
    tam: XLevel = Field(default_factory=XLevel)
    sam: XLevel = Field(default_factory=XLevel)
    som: XSom = Field(default_factory=XSom)
    annual_revenue_per_customer: Optional[XNumber] = None
    assumptions: list[XFact] = Field(default_factory=list)
    questions: list[XQA] = Field(default_factory=list)
    confidence: Literal["high", "medium", "low"] = "low"
