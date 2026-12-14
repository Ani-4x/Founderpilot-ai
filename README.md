# FounderPilot AI

An AI research agent that helps founders turn a vague startup idea into an evidence-backed MVP plan, while keeping the founder in control of every strategic decision.

> **Status: working MVP, not yet live-tested with a real LLM.** The full flow is built end to end: idea -> ideas -> checkpoint 1 -> research -> validation -> checkpoint 2 -> MVP blueprint, with a Next.js frontend. Automated tests use mocked LLM and search calls. Use the **System check** panel on the home page to confirm your own LLM key and web search work. Report export, benchmarking and a few polish items are still to come (see below).

## What works today

| Stage | Status |
|---|---|
| Project creation with validated founder input (Zod + Pydantic) | Done |
| Ideation Agent (5-10 distinct solutions) | Done |
| **Human Checkpoint 1** - select up to 3 ideas (real LangGraph pause/resume) | Done |
| Market Research Agent (live search, page fetch, quote-verified evidence) | Done |
| Validation/Critic Agent: 6 scored criteria, risks, "Challenge My Idea" | Done |
| Deterministic weighted scoring with adjustable weights | Done |
| **Human Checkpoint 2** - founder chooses the final MVP (never auto-picked) | Done |
| MVP Planner: features, architecture, roadmap, experiments, business model | Done |
| Deterministic budget calculator with editable assumptions | Done |
| Next.js frontend: landing, form, idea explorer, research, validation, blueprint, dashboard | Done |
| LLM + web-search diagnostics (`/api/llm/check`, `/api/tools/check`) | Done |
| HTML report + PDF export, time-saved benchmarking | **Not built** (only a browser "Print / save as PDF" button) |
| Rejecting or editing ideas at Checkpoint 1 | **Not built** (select and add notes only) |
| shadcn/ui, Recharts, authentication | **Not used / not built** |

## Architecture

```
Client -> FastAPI -> LangGraph workflow -> agents -> LLM provider + research tools
                          |                                  |
                  SQLite checkpoints               SQLite app data (SQLAlchemy)
```

Graph: `START -> ideation -> human_approval_1 (interrupt) -> research -> validation -> human_approval_2 (interrupt) -> planner -> END`

- **Two separate SQLite databases.** Application records (`founderpilot.db`) are kept apart from LangGraph checkpoints (`checkpoints.db`).
- **Stable thread IDs.** Each project uses the thread `project-<id>`, so a paused workflow survives page refreshes and server restarts.
- **Idempotent approvals.** Submitting an approval twice returns `409` and does not re-run anything.
- **LLM provider abstraction** (`backend/llm.py`). Switch between Groq (free tier) and a local Ollama model using environment variables only. No model names or keys are hardcoded.

## Evidence model

The Research Agent separates what a source says from what the model believes:

- The model must return a verbatim quote for every competitor, claim and price.
- A competitor whose quote is not found in the fetched page is dropped.
- A claim whose quote is not found is labelled `hypothesis`; matching ones are `source_supported`.
- Prices are kept only if their own quote verifies.
- Missing information (for example "pricing not found for X") is listed explicitly, and a failed search is recorded rather than hidden.

Limitation: a verified quote proves the page contains that text, not that the page is accurate. Features, strengths and weaknesses of a verified competitor are the model's reading of the page and are not individually checked.

## Scoring and budget rules

- The LLM proposes 1-5 scores for six criteria; **code** then enforces evidence rules. A criterion counts as `evidence-backed` only if it cites a URL that was actually fetched and verified. Invented citations are dropped.
- Without a verified source, "evidence of demand" is capped at 3. Without any verified competitor, "differentiation" is capped at 3.
- Weighted scores and rankings are computed in plain Python (`services/scoring.py`). Moving a slider never triggers an AI call.
- The budget calculator (`services/budget.py`) is deterministic. **All money inputs default to 0**: the app does not invent vendor prices. Development hours come from the roadmap length x team size x hours per week. You enter your own rates and costs.

## Security measures

- SSRF protection: only http/https on ports 80/443; private, loopback, link-local and reserved addresses blocked; every redirect re-validated. (DNS rebinding between check and connect is not covered.)
- Response size limits, content-type checks and request timeouts.
- Web page text is passed to the model as untrusted data, and anything the model returns is verified against the page text.
- Secrets come from environment variables only.
- No authentication yet: run locally. Do not deploy publicly as-is.

## Setup

Requires Python 3.11+.

```bash
git clone https://github.com/sawali02/Founderpilot-ai
cd Founderpilot-ai
python -m venv .venv && source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env     # then edit .env
uvicorn backend.main:app --reload
```

API docs are served at http://localhost:8000/docs.

> **Groq retires models regularly.** `llama-3.1-8b-instant` and `llama-3.3-70b-versatile` were shut down on 16 Aug 2026 and now return 404. If the System check fails with "model not found", it lists the models your key can use; copy one into `GROQ_MODEL` and restart the backend.

### Configure web search

Search uses a fallback chain: **Tavily first, then Serper.dev**. If Tavily errors (bad key, rate or plan limit) or returns nothing, the same query goes to Serper automatically. Providers without a key are skipped.

```
SEARCH_PROVIDERS=tavily,serper
TAVILY_API_KEY=tvly-your-key        # app.tavily.com
SERPER_API_KEY=your-serper-key      # serper.dev
```

You can set just one key. Only if neither is set does search fail, with the message "No search provider configured". Both providers only supply URLs: the app fetches each page itself and verifies every quote, so evidence rules are unchanged. DuckDuckGo's keyless endpoint is still available (`SEARCH_PROVIDERS=duckduckgo`) but it usually answers HTTP 202 and is not recommended. Check each provider's dashboard for current free-tier limits. The **Test web search** button reports which provider actually answered. Restart the backend after editing `.env`.

### Run the frontend

```bash
cd frontend
cp .env.example .env.local      # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev                     # http://localhost:3000
```

Open the home page and press **Test LLM** and **Test web search** first. If the LLM check fails, the message tells you what is missing (for example a key or model name). The backend allows requests from `localhost:3000` only.

### Configure an LLM (free options)

**Groq free tier:** create a key at console.groq.com, then set in `.env`:
```
LLM_PROVIDER=groq
GROQ_API_KEY=your_key
GROQ_MODEL=openai/gpt-oss-20b
```

The free tier allows about 8,000 tokens per minute, and each researched page uses roughly 3,500. When Groq answers 429, the backend waits the time Groq asks for (up to 65 s) and retries up to 4 times, so research on the free tier is slow (several minutes per idea) rather than failing. If Groq's JSON mode rejects a response ("Failed to validate JSON"), the request is retried once without JSON mode.

**Ollama (local):** install Ollama, pull a model, then set:
```
LLM_PROVIDER=ollama
OLLAMA_MODEL=<model you pulled>
```

## API

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check |
| GET | `/api/llm/check` | Sends a tiny prompt to the configured LLM; reports ok, latency or the error |
| GET | `/api/tools/check` | Runs one live web search; reports ok or the error |
| POST / GET | `/api/projects` | Create / list projects |
| GET | `/api/projects/{id}` | Project details |
| POST | `/api/projects/{id}/start` | Run ideation, pause at Checkpoint 1 |
| GET | `/api/projects/{id}/status` | Workflow status and paused node |
| GET | `/api/projects/{id}/ideas` | Generated ideas |
| POST | `/api/projects/{id}/approve-ideas` | Checkpoint 1: submit 1-3 ideas; runs research and validation, pauses at Checkpoint 2 |
| POST | `/api/projects/{id}/retry-research` | Resume research/validation after an LLM failure |
| GET | `/api/projects/{id}/research` | Competitors, claims, sources, gaps |
| GET | `/api/projects/{id}/validation` | Assessments, default weights, ranking |
| POST | `/api/projects/{id}/validation/score` | Recompute ranking for custom weights (no LLM) |
| POST | `/api/projects/{id}/approve-mvp` | Checkpoint 2: choose the final idea and record reasoning; runs the planner |
| POST | `/api/projects/{id}/retry-planning` | Resume planning after an LLM failure |
| GET | `/api/projects/{id}/blueprint` | MVP blueprint and budget |
| POST | `/api/projects/{id}/budget` | Update budget assumptions and recalculate |

Typical flow: create a project, `start`, read `ideas`, `approve-ideas`, read `research` and `validation`, `approve-mvp`, read `blueprint`. Every approval returns `409` if repeated.

## Tests

```bash
pytest backend/tests
```

34 tests cover input validation, ideation retries, both checkpoints (pause, resume, double-submit, invalid selections), LLM failure and retry at research and planning, SSRF blocking, search parsing and deduplication, quote verification, bounded research loops, prompt-injection resistance, evidence caps on scores, weighted scoring, budget math and the LLM diagnostics endpoint. External model and search calls are mocked, so no paid or live services are needed to run them.

The frontend compiles under strict TypeScript (`npm run build`), but it has not been click-tested in a browser against a live LLM.

**Not yet verified:** live LLM calls and live web search have not been run end to end. Use the System check panel, then run one real project before relying on the output. Free-tier rate limits may slow a full run; research and validation run inside a single request and can take a few minutes.

## Project layout

```
backend/
  agents/    ideation, research, validation, planner
  graph/     workflow.py (LangGraph state, nodes, SQLite checkpointer)
  tools/     search.py, safe_fetch.py
  services/  scoring.py, budget.py (deterministic maths)
  schemas/   Pydantic models
  models/    SQLAlchemy tables
  tests/
  llm.py     provider abstraction
  main.py    FastAPI app
frontend/    Next.js (App Router, TypeScript, Tailwind, React Hook Form, Zod)
```

## Roadmap

1. HTML report and PDF export
2. Time-saved benchmarking (agent timings, manual baselines entered by you, no fabricated numbers)
3. Reject/edit ideas at Checkpoint 1
4. Background execution with progress polling instead of long requests
5. Access control before any public deployment
