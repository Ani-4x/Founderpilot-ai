# FounderPilot AI

An AI research workspace that helps founders turn a startup problem into an evidence-backed MVP plan, while keeping the founder in control of every strategic decision.

> **Status: working MVP, run locally.** The full flow is built end to end: brief -> ideas -> checkpoint 1 -> research -> validation -> checkpoint 2 -> MVP blueprint, plus per-idea chat and on-demand deep research (key questions, competitors, customers, market size). Ideation, idea refresh, classification, chat and the deep-research sections have been run against a live Groq model and live web search. Automated tests mock the LLM and search, so they need no keys. Use the **System check** panel on the home page to confirm your own LLM key and web search work.

## What works today

| Stage | Status |
|---|---|
| Project brief with validated founder input (Zod + Pydantic), saved as a local draft | Done |
| Ideation Agent (5-10 distinct solutions) | Done |
| **Refresh ideas**: a new, different set from the same brief, with an optional steer; earlier sets and the shortlist are kept | Done |
| **Value classification**: every idea tagged Painkiller, Desire-driven or Hybrid, with motivation, necessity, frequency and willingness-to-pay factors | Done |
| **Ask anything about this idea**: a saved conversation per idea that already knows the idea, the brief and its research | Done |
| **Human Checkpoint 1** - select up to 3 ideas from any set (real LangGraph pause/resume) | Done |
| Market Research Agent (live search, page fetch, quote-verified evidence) | Done |
| **On-demand deep research** per researched idea: Key questions, Competitors, Customers, Market size (TAM/SAM/SOM) | Done |
| Validation/Critic Agent: 6 scored criteria, risks, "Challenge My Idea" | Done |
| Deterministic weighted scoring with adjustable weights | Done |
| **Human Checkpoint 2** - founder chooses the final MVP (never auto-picked) | Done |
| MVP Planner: features, architecture, roadmap, experiments, business model | Done |
| Deterministic budget calculator with editable assumptions | Done |
| Next.js workspace: projects list, brief wizard, ideas, research, validation, blueprint; light and dark themes | Done |
| LLM + web-search diagnostics (`/api/llm/check`, `/api/tools/check`) | Done |
| HTML report + PDF export, time-saved benchmarking | **Not built** (only a browser "Save as PDF" button on the blueprint) |
| Rejecting or editing ideas at Checkpoint 1 | **Not built** (select, refresh and add notes only) |
| Authentication | **Not built** |

## The founder workspace

Each project page shows the brief, a 6-step progress bar, and a bar at the bottom that always says what to do next ("Your turn: choose the MVP direction", "Retry research", and so on).

- **Ideas.** Ideas are listed by set (Set 1, Set 2 after a refresh). Each card shows its complexity and value type. Selecting an idea shows its advantages, challenges, assumptions, a "Why customers would want this" panel, and the **Ask anything** chat with suggested questions.
- **Research.** Each researched idea has five tabs:
  - **Key questions** - the existing research turned into "People also ask"-style questions, each opening to a direct answer, key findings, quoted evidence, sources, a confidence level and a follow-up box.
  - **Competitors** - per competitor: pricing and monetization, company size and growth, product and limitations, positioning and messaging; then "where is your opportunity" questions.
  - **Customers** - segments, likely early adopters, what triggers the need, where to find them (communities, platforms, events, search keywords), and steps to the first 10 and 100 customers.
  - **Market size** - TAM, SAM and SOM as nested circles, with every input, its basis and its sources.
  - **Evidence & sources** - the raw claims, sources and research log.

  A section starts researching the first time it is opened, runs in the background with live progress, and is saved. Follow-up questions asked inside a section go into the same per-idea conversation as the chat.

## Architecture

```
Client -> FastAPI -> LangGraph workflow -> agents -> LLM provider + research tools
             |              |                                  |
             |      SQLite checkpoints               SQLite app data (SQLAlchemy)
             +-> background threads -> deep-dive agent (on-demand research sections)
```

Graph: `START -> ideation -> human_approval_1 (interrupt) -> research -> validation -> human_approval_2 (interrupt) -> planner -> END`

- **Two separate SQLite databases.** Application records (`founderpilot.db`) are kept apart from LangGraph checkpoints (`checkpoints.db`).
- **Stable thread IDs.** Each project uses the thread `project-<id>`, so a paused workflow survives page refreshes and server restarts.
- **Idempotent approvals.** Submitting an approval twice returns `409` and does not re-run anything.
- **Outside the graph.** Refreshing ideas, classification, chat and deep research work on saved database rows rather than the paused workflow, so they never disturb the checkpoints. Approval is blocked while a refresh is running.
- **Deep research runs in background threads**, one section at a time (a free Groq tier cannot serve two at once). Progress is written to the database and the frontend polls it. If the server restarts mid-run, that section is marked "interrupted" instead of spinning forever.
- **LLM provider abstraction** (`backend/llm.py`). Switch between Groq (free tier) and a local Ollama model using environment variables only. No model names or keys are hardcoded.
- **Automatic schema additions.** New columns (idea set, value type) and new tables (chat messages, deep dives) are added to an existing database on startup. Nothing is removed or rewritten.

## Evidence model

The Research Agent separates what a source says from what the model believes:

- The model must return a verbatim quote for every competitor, claim and price.
- A competitor whose quote is not found in the fetched page is dropped.
- A claim whose quote is not found is labelled `hypothesis`; matching ones are `source_supported`.
- Prices are kept only if their own quote verifies.
- Missing information (for example "pricing not found for X") is listed explicitly, and a failed search is recorded rather than hidden.

Deep research applies the same rule to every fact and labels each one:

| Label | Meaning |
|---|---|
| **Verified** | Its quote was found word for word in a page, page title or search snippet that was actually retrieved |
| **Estimate** | The model's reasoned number, with its basis stated |
| **AI interpretation** | A judgement drawn from the sources, not a quoted fact |
| **Not found** | No retrieved source states it |

- Competitor prices, employee counts, founding dates and funding are shown **only** when verified; otherwise "Not found". An unverified number is never displayed as a fact.
- A customer channel is "Seen in sources" only if a retrieved page mentions it; otherwise it is a "Suggestion".
- **Market size is calculated in code**, bottom-up: customers x annual revenue per customer. The model supplies the inputs (each labelled verified or estimate); code computes TAM, SAM and SOM, keeps SOM <= SAM <= TAM, flags capture rates above 10% in under three years as aggressive, and shows "Insufficient data" rather than a guess when an input is missing. Confidence is "low" unless at least one input is verified.
- Chat answers keep only source links that came from that idea's research, and are labelled "Based on research", "Estimate" or "General guidance".
- Value classification is presented as AI interpretation, never as research.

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
- Model output is rendered as plain text with a small formatter (paragraphs, lists, bold); no HTML from the model is ever injected into the page.
- Secrets come from environment variables only.
- No authentication yet: run locally. Do not deploy publicly as-is.

## Setup

Requires Python 3.11+ and Node.js 18+.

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

You can set just one key. Only if neither is set does search fail, with the message "No search provider configured". Both providers only supply URLs and snippets: the app fetches each page itself and verifies every quote, so evidence rules are unchanged. DuckDuckGo's keyless endpoint is still available (`SEARCH_PROVIDERS=duckduckgo`) but it usually answers HTTP 202 and is not recommended. Check each provider's dashboard for current free-tier limits. The **Test web search** button reports which provider actually answered. Restart the backend after editing `.env`.

Deep research uses more searches than the main research step (a Competitors run can make about ten), so it draws on your search quota faster.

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

The free tier has two limits that matter:

- **About 8,000 tokens per minute.** Each researched page uses roughly 3,500, and one deep-research request can use around 6,000. When Groq answers 429, the backend waits the time Groq asks for (up to 65 s) and retries up to 4 times, so research is slow (several minutes per idea) rather than failing. This is also why deep-research sections run one at a time.
- **About 200,000 tokens per day.** A full set of deep-research sections for one idea uses a noticeable share of this, and a busy day of testing can exhaust it. When it runs out, sections fail with a message saying how long until the quota frees up; nothing is lost, so run them again afterwards.

If Groq's JSON mode rejects a response ("Failed to validate JSON"), the request is retried once without JSON mode. For heavier use, consider Groq's paid tier or a local model.

**Ollama (local):** install Ollama, pull a model, then set:
```
LLM_PROVIDER=ollama
OLLAMA_MODEL=<model you pulled>
```

Typical timings on the Groq free tier: ideation and idea refresh about 1 minute; a chat answer a few seconds; Key questions under a minute; Customers and Market size 1-2 minutes each; Competitors 3-6 minutes.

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
| GET | `/api/projects/{id}/ideas` | Generated ideas, with their set number and value classification |
| POST | `/api/projects/{id}/ideas/refresh` | Generate a new, different set of ideas (optional `guidance`); only while selecting ideas |
| POST | `/api/projects/{id}/ideas/classify` | Classify ideas created before classification existed (no AI call if none are left) |
| GET / POST / DELETE | `/api/projects/{id}/ideas/{idea_id}/chat` | Read the idea's conversation / ask a question / start over |
| GET | `/api/projects/{id}/ideas/{idea_id}/deep-dives` | Status, progress and results of each research section |
| POST | `/api/projects/{id}/ideas/{idea_id}/deep-dives/{section}` | Start a section (`questions`, `competitors`, `customers`, `market`); returns at once. A finished section is reused unless `?force=true` |
| POST | `/api/projects/{id}/approve-ideas` | Checkpoint 1: submit 1-3 ideas; runs research and validation, pauses at Checkpoint 2 |
| POST | `/api/projects/{id}/retry-research` | Resume research/validation after an LLM failure |
| GET | `/api/projects/{id}/research` | Competitors, claims, sources, gaps |
| GET | `/api/projects/{id}/validation` | Assessments, default weights, ranking |
| POST | `/api/projects/{id}/validation/score` | Recompute ranking for custom weights (no LLM) |
| POST | `/api/projects/{id}/approve-mvp` | Checkpoint 2: choose the final idea and record reasoning; runs the planner |
| POST | `/api/projects/{id}/retry-planning` | Resume planning after an LLM failure |
| GET | `/api/projects/{id}/blueprint` | MVP blueprint and budget |
| POST | `/api/projects/{id}/budget` | Update budget assumptions and recalculate |

Typical flow: create a project, `start`, read `ideas` (optionally `refresh` and `chat`), `approve-ideas`, read `research` and `validation`, start `deep-dives` as needed, `approve-mvp`, read `blueprint`. Every approval returns `409` if repeated.

## Tests

```bash
pytest backend/tests
```

75 tests cover:

- **Workflow:** input validation, ideation retries, both checkpoints (pause, resume, double-submit, invalid selections), LLM failure and retry at research and planning.
- **Ideas and chat:** refresh (new set, earlier ideas kept, repeated ideas rejected, shortlisting across sets), classification of older ideas, per-idea conversations, dropping chat sources that are not in the research, and adding new columns to an existing database.
- **Deep research:** fact verification (including page titles), unverified numbers never shown as facts, TAM/SAM/SOM maths and nesting, insufficient-data states, aggressive capture rates, percent/fraction correction, tolerance of loosely shaped model output, the section lifecycle (start, reuse, force, failure) and runs interrupted by a restart.
- **Tools and scoring:** SSRF blocking, search parsing and deduplication, quote verification, bounded research loops, prompt-injection resistance, evidence caps on scores, weighted scoring, budget maths and the LLM diagnostics endpoint.

External model and search calls are mocked, so no paid or live services are needed to run them. The frontend compiles under strict TypeScript (`npm run build`).

## Project layout

```
backend/
  agents/    ideation, research, validation, planner, advisor (chat), deep_dive (on-demand research)
  graph/     workflow.py (LangGraph state, nodes, SQLite checkpointer)
  tools/     search.py, safe_fetch.py
  services/  scoring.py, budget.py (deterministic maths)
  schemas/   Pydantic models (including the shapes the LLM must return)
  models/    SQLAlchemy tables and startup schema additions
  tests/
  llm.py     provider abstraction
  main.py    FastAPI app
frontend/    Next.js (App Router, TypeScript, Tailwind, React Hook Form, Zod)
  app/                     pages: home, projects, new brief, project workspace
  components/workspace/    ideas, research report, chat, value classification
  components/research/     deep-research sections, question accordion, fact rows
  lib/                     API client, formatting helpers, workflow stages
```

## Roadmap

1. HTML report and PDF export
2. Time-saved benchmarking (agent timings, manual baselines entered by you, no fabricated numbers)
3. Reject/edit ideas at Checkpoint 1
4. Run the main research, validation and planning steps in the background (deep research already does), instead of long requests
5. Deep research before shortlisting, so founders can compare ideas on market size and competition while choosing
6. Access control before any public deployment
