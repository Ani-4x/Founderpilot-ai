export interface Project { id: number; name: string; workflow_status: string; updated_at: string; problem_statement?: string; industry?: string; geography?: string; budget?: number; currency?: string; timeline?: string; team_size?: number }
export type ValueType = "painkiller" | "desire" | "hybrid";
export interface ValueProfile { why: string; motivation: string; necessity: "essential" | "important" | "discretionary"; necessity_note: string; frequency: string; willingness_to_pay: string[] }
export interface Idea { id: number; title: string; description: string; target_audience: string; pros: string[]; cons: string[]; complexity: string; assumptions: string[]; selected: boolean; batch?: number; value_type?: ValueType | null; value_profile?: ValueProfile | null }
export interface ChatMessage { id: number; role: "user" | "assistant"; content: string; created_at: string; highlights?: string[]; basis?: "research" | "estimate" | "general"; sources?: string[]; follow_ups?: string[] }
export interface ChatView { messages: ChatMessage[]; suggestions: string[] }
export interface Competitor { name: string; website: string | null; pricing: string | null; features: string[]; strengths: string[]; weaknesses: string[]; evidence_quote: string; source_url: string }
export interface Claim { claim: string; quote: string; source_url: string; status: "source_supported" | "hypothesis" }
export interface Source { title: string; url: string; retrieved_at: string; extracted_evidence: string; verification_status: string; error?: string | null }
export interface Research { idea_id: number; idea_title: string; queries_used: string[]; iterations: number; competitors: Competitor[]; claims: Claim[]; sources: Source[]; missing_information: string[]; failures: string[]; duration_seconds: number; created_at: string }
export interface CriterionResult { score: number; explanation: string; evidence_backed: boolean; source_urls: string[] }
export interface Assessment { idea_id: number; title: string; criteria: Record<string, CriterionResult>; risks: string[]; feasibility_concerns: string[]; business_model_weaknesses: string[]; unanswered_questions: string[]; experiments: string[]; challenge: { counterarguments: string[]; critical_assumptions: string[]; invalidating_experiments: string[] }; note: string }
export interface RankRow { idea_id: number; title: string; weighted_score: number; evidence_backed_criteria: number; total_criteria: number }
export interface ValidationView { criteria_labels: Record<string, string>; weights: Record<string, number>; assessments: Assessment[]; ranking: RankRow[] }
export interface Budget { currency: string; dev_hours: number; development_cost: number; one_time_total: number; monthly_operating: number; runway_months: number; contingency: number; total: number; project_budget: number; within_budget: boolean; basis: string; all_prices_zero: boolean }
export interface BudgetAssumptions { hours_per_person_per_week: number; hourly_rate: number; one_time_tools: number; monthly_hosting: number; monthly_database: number; monthly_ai_inference: number; monthly_marketing: number; contingency_pct: number; months_of_runway: number }
export interface Blueprint { problem: string; target_audience: string; value_proposition: string; must_have: string[]; should_have: string[]; future: string[]; excluded: string[]; tech_stack: string[]; components: string[]; integrations: string[]; dependencies: string[]; roadmap: { week: number; goal: string; tasks: string[]; dependencies: string[]; complexity: string; deliverables: string[] }[]; interview_questions: string[]; customer_segments: string[]; experiments: { name: string; method: string; success_criteria: string }[]; key_assumptions: string[]; monetization: string[]; acquisition_channels: string[]; business_risks: string[] }
export interface BlueprintData { blueprint: Blueprint; budget_assumptions: BudgetAssumptions; budget: Budget }
export interface Check { ok: boolean; provider?: string; model?: string; latency_ms?: number; sample?: string; error?: string | null; results?: number; first?: string | null }

// ---------- On-demand deep dives ----------
export type DiveSection = "questions" | "competitors" | "customers" | "market";
export type FactStatus = "verified" | "estimate" | "interpretation" | "unavailable";
export interface Fact { label: string; value: string; status: FactStatus; quote?: string; source_url?: string }
export interface SourceRef { url: string; title: string }
export interface QA { question: string; short_answer?: string; answer: string; highlights: string[]; facts: Fact[]; sources: SourceRef[]; confidence: "high" | "medium" | "low" }
interface DiveBase { questions: QA[]; sources: SourceRef[]; searches: string[]; failures: string[]; generated_at: string; duration_seconds: number }
export interface CompetitorProfile { name: string; website?: string | null; summary: string; pricing: Fact[]; company: Fact[]; product: Fact[]; features: string[]; positioning: Fact[]; sources: SourceRef[] }
export interface CompetitorDive extends DiveBase { competitors: CompetitorProfile[] }
export interface Channel { type: string; name: string; detail: string; url?: string | null; status: "verified" | "interpretation"; source_url?: string }
export interface CustomerDive extends DiveBase { segments: { name: string; description: string }[]; early_adopters: string; needs: string[]; triggers: string[]; channels: Channel[]; search_keywords: string[]; acquisition: { channel: string; tactic: string; why: string }[]; first_10: string[]; first_100: string[] }
export interface Range { low: number; high: number; status?: "verified" | "estimate"; explanation?: string; quote?: string; source_url?: string }
export interface MarketLevel { key: "tam" | "sam" | "som"; definition: string; scope: string; customers: Range | null; value: { low: number; high: number } | null; status: "ready" | "insufficient_data"; capture_pct?: Range | null; timeframe_years?: number; rationale?: string }
export interface MarketDive extends DiveBase { currency: string; customer_unit: string; method: string; levels: MarketLevel[]; revenue_per_customer: Range | null; confidence: "high" | "medium" | "low"; notes: string[]; assumptions: Fact[] }
export interface DiveState<T = unknown> { status: "idle" | "running" | "ready" | "failed"; progress: string; error: string | null; data: T | null; updated_at: string | null }
export type Dives = Record<DiveSection, DiveState>;
