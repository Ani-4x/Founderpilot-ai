from pydantic import BaseModel, Field, model_validator

CRITERIA = ["problem_severity", "demand_evidence", "feasibility", "budget_fit", "differentiation", "time_to_mvp"]
LABELS = {"problem_severity": "How painful the problem is", "demand_evidence": "Proof people want it",
          "feasibility": "How easy it is to build", "budget_fit": "Fits your budget",
          "differentiation": "How it stands out", "time_to_mvp": "Time to a first version"}

class Criterion(BaseModel):
    score: int = Field(ge=1, le=5)
    explanation: str
    source_urls: list[str] = Field(default_factory=list)

class Challenge(BaseModel):
    counterarguments: list[str] = Field(default_factory=list)
    critical_assumptions: list[str] = Field(default_factory=list)
    invalidating_experiments: list[str] = Field(default_factory=list)

class AssessmentLLM(BaseModel):
    scores: dict[str, Criterion]
    risks: list[str] = Field(default_factory=list)
    feasibility_concerns: list[str] = Field(default_factory=list)
    business_model_weaknesses: list[str] = Field(default_factory=list)
    unanswered_questions: list[str] = Field(default_factory=list)
    experiments: list[str] = Field(default_factory=list)
    challenge: Challenge

    @model_validator(mode="after")
    def all_criteria(self):
        missing = [c for c in CRITERIA if c not in self.scores]
        if missing:
            raise ValueError(f"missing criteria: {missing}")
        return self

class Weights(BaseModel):
    weights: dict[str, float]

    @model_validator(mode="after")
    def check(self):
        if set(self.weights) != set(CRITERIA) or any(w < 0 for w in self.weights.values()) or sum(self.weights.values()) <= 0:
            raise ValueError("weights must cover all six criteria, be >= 0, and not all zero")
        return self

class MvpApproval(BaseModel):
    idea_id: int
    reasoning: str = Field(min_length=3, max_length=4000)
    constraints: str = Field(default="", max_length=4000)
    modified_description: str = Field(default="", max_length=4000)

class Week(BaseModel):
    week: int = Field(ge=1, le=26)
    goal: str
    tasks: list[str]
    dependencies: list[str] = Field(default_factory=list)
    complexity: str
    deliverables: list[str] = Field(default_factory=list)

class Experiment(BaseModel):
    name: str
    method: str
    success_criteria: str

class Blueprint(BaseModel):
    problem: str
    target_audience: str
    value_proposition: str
    must_have: list[str]
    should_have: list[str] = Field(default_factory=list)
    future: list[str] = Field(default_factory=list)
    excluded: list[str] = Field(default_factory=list)
    tech_stack: list[str]
    components: list[str]
    integrations: list[str] = Field(default_factory=list)
    dependencies: list[str] = Field(default_factory=list)
    roadmap: list[Week] = Field(min_length=1, max_length=12)
    interview_questions: list[str]
    customer_segments: list[str]
    experiments: list[Experiment]
    key_assumptions: list[str]
    monetization: list[str]
    acquisition_channels: list[str]
    business_risks: list[str]

class BudgetAssumptions(BaseModel):
    hours_per_person_per_week: float = Field(default=20, ge=0, le=80)
    hourly_rate: float = Field(default=0, ge=0)
    one_time_tools: float = Field(default=0, ge=0)
    monthly_hosting: float = Field(default=0, ge=0)
    monthly_database: float = Field(default=0, ge=0)
    monthly_ai_inference: float = Field(default=0, ge=0)
    monthly_marketing: float = Field(default=0, ge=0)
    contingency_pct: float = Field(default=15, ge=0, le=100)
    months_of_runway: int = Field(default=3, ge=1, le=36)
