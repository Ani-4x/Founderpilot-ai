# FounderPilot AI

An AI research workspace that helps a founder turn a vague startup idea into an evidence-backed MVP plan, while keeping every strategic decision with the founder.

You describe a problem. Agents explore solutions, research competitors on the live web, challenge the idea and draft an MVP blueprint. The workflow **genuinely pauses twice** (a LangGraph interrupt each time) and nothing proceeds until you decide.

> **Status: feature-complete MVP, tested with mocks.** The full flow runs end to end and 61 automated tests pass, but those tests mock the LLM and web search. Live LLM and live search have to be verified on your own keys: use the **System check** on the home page. Report/PDF export and time-saved benchmarking are **not built yet** (see [Known gaps](#known-gaps)).

## How it works

```
Describe idea -> Ideation Agent -> CHECKPOINT 1 (you shortlist up to 3 ideas)
  -> Market Research Agent -> Validation/Critic Agent
  -> CHECKPOINT 2 (you choose the MVP direction) -> MVP Planner -> Blueprint
```

| Stage | What happens | Who decides |
|---|---|---|
| Ideation | 5-10 distinct solutions with pros, cons, complexity and the assumptions each depends on | The agent proposes |
| Idea workspace | Refresh for a new set, classify each idea, ask the advisor questions | You explore |
| **Checkpoint 1** | Shortlist up to 3 ideas, add notes | **You** |
| Research | Live search, page fetch, quote-verified competitors and claims | The agent, evidence-checked |
| Validation | Six scored criteria, risks, "Challenge My Idea", adjustable weights | The agent argues, you weigh |
| **Checkpoint 2** | Pick the final idea, record your reasoning and constraints | **You** (never auto-picked) |
| Planner | Features, architecture, weekly roadmap, experiments, business model, budget | The agent drafts |

## Feature status

| Area | Status |
|---|---|
| Validated project input (Pydantic on the backend, guided 4-step wizard on the frontend) | Done |
| Ideation Agent with schema validation and retries | Done |
| **Idea refresh**: a different set from the same brief, earlier ideas and shortlist kept, repeats rejected | Done |
| **Value classification**: Painkiller / Desire-driven / Hybrid with a profile (why, motivation, necessity, frequency, willingness to pay) | Done |
| **Idea advisor chat**: per-idea Q&A grounded in that idea's brief, research and assessment | Done |
| Checkpoint 1 and 2 with real pause/resume, idempotent approvals (409 on repeat) | Done |
| Market Research Agent: bounded search-extract-refine loop, quote-verified evidence | Done |
| Validation/Critic Agent, deterministic weighted scoring, evidence-backed labels | Done |
| MVP Planner and deterministic budget calculator (editable assumptions) | Done |
| Retry after an LLM failure (research and planning resume from the saved checkpoint) | Done |
| LLM provider abstraction (Groq or Ollama) with rate-limit waits and clear error messages | Done |
| Search fallback chain (Tavily, then Serper.dev) | Done |
| Next.js workspace: landing, wizard, projects, idea stage, research report, validation, blueprint, light and dark themes | Done |
| System check (LLM and web search diagnostics) | Done |
| HTML report and **PDF export** | Not built (browser Print button only) |
| **Time-saved benchmarking** | Not built |
| Authentication | Not built (local single-user use) |

## The idea workspace

- **Refresh ideas** generates a new, different batch from the same brief. Earlier batches stay, and ideas whose titles repeat are rejected. Available only while you are selecting.
- **Value type** labels each idea as a *painkiller* (solves a pain), *desire-driven* (something people want) or *hybrid*, with a profile. This is an **AI interpretation, never presented as research.** Ideas created before this feature can be classified with one call, and no AI call is made if everything is already classified.
- **Ask anything** gives each idea its own saved conversation with an advisor. The advisor may only use the idea's brief, research and assessment. Any source URL it cites that is not in the recorded research is dropped, and an answer labelled "research" without a surviving source is downgraded to "general". Answers are tagged *research*, *estimate* or *general*. Starter questions cost no AI call.

## Evidence model

Research separates what a source says from what the model believes:

- The model must return a verbatim quote for every competitor, claim and price.
- A competitor whose quote is not found in the fetched page is dropped.
- A claim whose quote is not found is labelled `hypothesis`; matching ones are `source_supported`.
- A price is kept only if its own quote verifies.
- Missing information (for example "pricing not found for X") is listed explicitly. Failed searches and fetches are recorded, never hidden.

Search providers only supply URLs. The app fetches every page itself. A verified quote proves the page contains that text, not that the page is accurate.

## Scoring and budget

- The LLM proposes 1-5 scores for six criteria: problem severity, evidence of demand, feasibility, budget fit, differentiation, time to MVP.
- Code then enforces the evidence rules. A criterion is `evidence_backed` only if it cites a URL that was actually fetched and verified. Invented citations are dropped. Without a verified source, "evidence of demand" is capped at 3. Without a verified competitor, "differentiation" is capped at 3.
- Weighted scores and rankings are plain Python (`services/scoring.py`). Moving a weight slider never calls the LLM.
- The budget calculator (`services/budget.py`) is deterministic. **All money inputs default to 0**: the app does not invent vendor prices. Development hours come from roadmap weeks x team size x hours per week. The blueprint also has a clearly labelled, illustrative what-if scenario that is not saved.

## Architecture

```
Next.js frontend -> FastAPI -> LangGraph workflow -> agents -> LLM provider + research tools
                                   |                                   |
                           SQLite checkpoints                 SQLite app data (SQLAlchemy)
```

- Graph: `ideation -> human_approval_1 (interrupt) -> research -> validation -> human_approval_2 (interrupt) -> planner`.
- **Two separate SQLite databases**: application records (`founderpilot.db`) and LangGraph checkpoints (`checkpoints.db`). Each project uses the thread `project-<id>`, so a paused workflow survives refreshes and restarts.
- Tables: `projects`, `ideas`, `idea_messages`, `decisions`, `research`, `sources`, `stage_outputs`. New columns on existing databases are added automatically at startup.
- Workflow statuses: `created`, `running_ideation`, `awaiting_idea_selection`, `running_research`, `research_failed`, `awaiting_mvp_direction`, `planning`, `planning_failed`, `blueprint_ready`.
- Agents: `ideation` (also refresh and classification), `research`, `validation`, `planner`, `advisor`.

## Security

- SSRF protection: only http/https on ports 80/443; private, loopback, link-local and reserved addresses blocked; every redirect re-validated. (DNS rebinding between check and connect is not covered.)
- Response size limits, content-type checks, request timeouts.
- Web page text, idea text and chat history are passed to the model as untrusted data, and model output is verified against the source text.
- Secrets come from environment variables only.
- No authentication, and CORS allows only `localhost:3000`. **Run locally. Do not deploy publicly as-is.**

## Setup

Requires Python 3.11+ and Node 18+.

```bash
git clone https://github.com/sawali02/Founderpilot-ai
cd Founderpilot-ai
python -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env            # then edit .env (below)
uvicorn backend.main:app --reload          # http://localhost:8000/docs
```

```bash
cd frontend
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev                     # http://localhost:3000
```

The frontend loads Inter and Source Serif 4 through `next/font/google`, so the first build needs internet access.

### LLM (free options)

Groq free tier:
```
LLM_PROVIDER=groq
GROQ_API_KEY=your_key
GROQ_MODEL=openai/gpt-oss-20b
GROQ_FALLBACK_MODELS=openai/gpt-oss-120b,qwen/qwen3.8-27b
```
Groq retires models regularly, and older names such as `llama-3.1-8b-instant` can return 404. If the System check says the model is not found, it lists the models your key can use; copy one into `GROQ_MODEL` and restart. A per-minute rate limit is handled by waiting for the time Groq asks for, up to a cap. The free tier also caps tokens per day for each model; when `GROQ_MODEL` runs out, the app moves on to the models in `GROQ_FALLBACK_MODELS` (each has its own daily budget) and comes back to the main model once Groq says it has room again. If every model is out, the app stops at once with a message saying when to try again.

Ollama (local): `LLM_PROVIDER=ollama` and `OLLAMA_MODEL=<model you pulled>`.

### Web search

Search tries providers in order, so a Tavily error or empty result falls through to Serper:
```
SEARCH_PROVIDERS=tavily,serper
TAVILY_API_KEY=tvly-...          # app.tavily.com
SERPER_API_KEY=...               # serper.dev
```
Set one or both keys; providers without a key are skipped. DuckDuckGo is available only if you name it (`SEARCH_PROVIDERS=duckduckgo`) and is usually blocked with HTTP 202. Check each provider's dashboard for current free-tier limits. Restart the backend after editing `.env`.

### First run

1. Open http://localhost:3000 and press **Test LLM** and **Test web search**. Both should say working.
2. Create a project, generate ideas, shortlist up to 3, review research and validation, choose your MVP.

Research and validation run inside one request and can take a few minutes. Keep the tab open.

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/llm/check` | Tiny prompt to the configured LLM; reports ok, latency or the error |
| GET | `/api/tools/check` | One live search; reports which provider answered, or why none did |
| POST / GET | `/api/projects` | Create / list projects |
| GET | `/api/projects/{id}` | Project details |
| POST | `/api/projects/{id}/start` | Run ideation, pause at Checkpoint 1 |
| GET | `/api/projects/{id}/status` | Workflow status and paused node |
| GET | `/api/projects/{id}/ideas` | All ideas, all batches |
| POST | `/api/projects/{id}/ideas/refresh` | New set of ideas (optional guidance) |
| POST | `/api/projects/{id}/ideas/classify` | Classify unclassified ideas |
| GET / POST / DELETE | `/api/projects/{id}/ideas/{iid}/chat` | Read, ask, or clear the idea advisor chat |
| POST | `/api/projects/{id}/approve-ideas` | Checkpoint 1: submit 1-3 ideas; runs research and validation |
| POST | `/api/projects/{id}/retry-research` | Resume research/validation after an LLM failure |
| GET | `/api/projects/{id}/research` | Competitors, claims, sources, gaps |
| GET | `/api/projects/{id}/validation` | Assessments, weights, ranking |
| POST | `/api/projects/{id}/validation/score` | Re-rank for custom weights (no LLM) |
| POST | `/api/projects/{id}/approve-mvp` | Checkpoint 2: choose the final idea; runs the planner |
| POST | `/api/projects/{id}/retry-planning` | Resume planning after an LLM failure |
| GET | `/api/projects/{id}/blueprint` | MVP blueprint and budget |
| POST | `/api/projects/{id}/budget` | Update budget assumptions and recalculate |

Approvals and refreshes return `409` when repeated or out of order.

## Frontend

Next.js 14 (App Router), TypeScript, Tailwind, Lucide icons, React Hook Form and Zod. Light is the default theme; dark is a saved toggle. Before/after screenshots are in `docs/frontend-transformation/`.

| Route | Purpose |
|---|---|
| `/` | Landing page, interactive workflow demo, System check |
| `/new` | Four-step wizard: problem, audience, constraints, review |
| `/projects` | Saved projects with stage and progress |
| `/projects/[id]` | The workspace: idea stage (checkpoint 1), research report, validation (checkpoint 2), blueprint |

Key components: `AppSidebar`, `workspace/IdeaStage`, `workspace/IdeaChat`, `workspace/ResearchReport`, `workspace/ValueType`, `ResearchEvidence` (competitor matrix), `ValidationPanel`, `CriteriaChart`, `BlueprintPanel`, `BudgetScenario`, `SystemCheck`. All data comes from the backend; nothing on screen is simulated.

## Tests

```bash
pytest backend/tests          # 61 tests
cd frontend && npx tsc --noEmit
```

Covered: input validation, ideation retries, both checkpoints (pause, resume, repeats, invalid picks), failure and retry at research and planning, idea refresh/classify/chat, source filtering, SSRF blocking, search parsing and fallback, quote verification, bounded research loops, prompt-injection resistance, score caps, weighted scoring, budget maths, LLM error and rate-limit handling, and database column upgrades. All external calls are mocked, so the tests need no keys.

## Project layout

```
backend/
  agents/    ideation, research, validation, planner, advisor
  graph/     workflow.py (LangGraph state, nodes, SQLite checkpointer)
  tools/     search.py (Tavily, Serper), safe_fetch.py
  services/  scoring.py, budget.py (deterministic maths)
  schemas/   Pydantic models
  models/    SQLAlchemy tables
  tests/
  llm.py     provider abstraction
  main.py    FastAPI app
frontend/    Next.js app (app/, components/, lib/, types/)
docs/        frontend screenshots
```

## Known gaps

- No report or PDF export (the blueprint has a browser Print button) and no benchmarking page, so measured time savings are not recorded yet.
- Live LLM and live search have not been run against this exact code by the test suite; mocks only.
- Research and validation run in one long request instead of a background job with progress polling.
- No authentication; CORS is limited to `localhost:3000`.
- Free-tier rate limits can slow a full run.

## Roadmap

1. HTML report with PDF export
2. Time-saved benchmarking (agent timings plus manual baselines you enter, never invented)
3. Background execution with progress polling
4. Access control before any public deployment
