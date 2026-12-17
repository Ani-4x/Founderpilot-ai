# FounderPilot AI: how it works under the hood

This document is for developers and reviewers. For what the app does and how to run it, see the [README](../README.md).

## Architecture

```
Next.js frontend → FastAPI → LangGraph workflow → agents → LLM provider + research tools
                                 │                                   │
                         workflow checkpoints                 app data (SQLAlchemy)
```

- **Workflow graph:** `ideation → human_approval_1 (interrupt) → research → validation → human_approval_2 (interrupt) → planner`.
- The two human checkpoints are real LangGraph interrupts. The graph stops, and only resumes when the founder submits a decision.
- **Two stores:** application records, and LangGraph checkpoints. Each project runs on its own thread (`project-<id>`), so a paused workflow survives page refreshes and server restarts.
  - Locally both are SQLite files: `founderpilot.db` and `checkpoints.db`.
  - When hosted, both can be PostgreSQL (for example Neon), set with `APP_DB_URL` and `CHECKPOINT_DB`.
- **Tables:** `users`, `sessions`, `projects`, `ideas`, `idea_messages`, `deep_dives`, `decisions`, `research`, `sources`, `stage_outputs`. Columns added in later versions are created automatically on startup, so existing databases keep working.
- **Workflow statuses:** `created`, `running_ideation`, `awaiting_idea_selection`, `running_research`, `research_failed`, `awaiting_mvp_direction`, `planning`, `planning_failed`, `blueprint_ready`.
- **Interrupted steps:** a step that was running when the server stopped is turned into a retryable state at the next startup, so nothing stays stuck on "running".
- **Agents** (`backend/agents/`):
  - `ideation`: ideas, refresh and value classification
  - `research`: the shortlist research loop
  - `deep_dive`: key questions, competitors, customers and market size
  - `validation`: scoring and critique
  - `planner`: the MVP blueprint
  - `advisor`: the idea chat

## Plain-language output

Every agent prompt includes one shared writing guide (`backend/agents/plain.py`). It tells the model to:
- write for a first-time founder with no business background;
- use short, complete sentences and lead with the main point;
- explain any unavoidable business term in brackets;
- avoid buzzwords.

Research answers carry a one-line `short_answer`, shown as "In short", before the key points and details.

The frontend adds a glossary (`frontend/lib/glossary.ts`). The first mention of terms such as TAM, MVP, CAC or churn is underlined with a hover explanation. Short acronyms only match in capitals, so a name like "Sam" isn't mistaken for SAM.

## Evidence model

Research separates what a source says from what the model believes.

- Search providers only supply URLs. The app fetches every page itself.
- The model must return a **verbatim quote** for every competitor, claim and price:
  - A competitor whose quote isn't found in the fetched page is dropped.
  - A claim whose quote isn't found is labelled `hypothesis`; a matching one is `source_supported`.
  - A price is kept only if its own quote verifies.
- Missing information (for example "pricing not found for X") is listed explicitly. Failed searches and fetches are recorded, never hidden.
- **Deep dives** grade every fact shown:
  - `verified`: the quote was found in the retrieved text.
  - `estimate` and `interpretation`: labelled as such.
  - `unavailable`: hard facts such as prices, headcount, funding and dates that couldn't be verified are shown as not found rather than guessed.

A verified quote proves that the page contains the text, not that the page is accurate.

## Scoring and budget

- **Scores:** the model proposes 1 to 5 scores for six criteria: problem severity, demand evidence, feasibility, budget fit, differentiation and time to MVP.
- **Evidence rules,** enforced in code:
  - A score is `evidence_backed` only if it cites a URL that was actually fetched and verified. Invented citations are dropped.
  - Without a verified source, demand evidence is capped at 3.
  - Without a verified competitor, differentiation is capped at 3.
- **Ranking:** weighted scores and rankings are plain Python (`backend/services/scoring.py`). Moving a weight slider never calls the model.
- **Budget:** the calculator (`backend/services/budget.py`) is deterministic.
  - All money inputs start at 0, because the app doesn't invent vendor prices.
  - Development hours are roadmap weeks × team size × hours per week.
  - The blueprint also has a clearly labelled, illustrative what-if scenario that isn't saved.

## The advisor chat

- **Grounding:** each idea has its own saved conversation. The advisor may only use that idea's brief, research and assessment.
- **Sources:** a source URL it cites that isn't in the recorded research is dropped. An answer labelled "research" with no surviving source is downgraded to "general".
- **Labels:** answers are tagged *research*, *estimate* or *general*.
- **Cost:** suggested starter questions cost no AI call.

## LLM handling

- **Provider:** set with `LLM_PROVIDER`: `groq` or `ollama`.
- **JSON mode:** if it fails, the request is retried without it.
- **Per-minute limits:** the app waits the time Groq asks for, up to a cap.
- **Daily limits:** it doesn't retry.
  - The model is skipped until Groq says it has room again, and the next model in `GROQ_FALLBACK_MODELS` is used. Each Groq model has its own daily allowance.
  - If every model is out, the request fails at once with a plain message saying when to try again.
- **Model errors:** a 404 for a retired model lists the models the key can use.

## Web search and fetching

- **Providers:** tried in the order given by `SEARCH_PROVIDERS` (default `tavily,serper`). A provider error or an empty result falls through to the next one, and providers without a key are skipped.
- **SSRF protection:**
  - only http and https, on ports 80 and 443;
  - private, loopback, link-local and reserved addresses are blocked;
  - every redirect is re-checked.

  DNS rebinding between the check and the connection isn't covered.
- **Limits:** response size limits, content-type checks and request timeouts.
- **Untrusted input:** web page text, idea text and chat history are passed to the model as untrusted data.

## Accounts and access

- **Ownership:** every project belongs to the account that created it. For anyone else's project the server returns `404`, exactly as for a missing one, so other people's projects can't be read, run, changed or deleted.
- **Passwords:** stored only as salted scrypt hashes.
- **Sessions:** logging in gives the browser a random session token, valid for 30 days. The database keeps only its SHA-256 hash, and logging out deletes it.
- **Failed logins:** each waits one second and gives the same message whether or not the email exists.
- **Existing projects:** projects made before accounts existed are given to the first account created.
- **Deleting:** removes a project and everything made for it, including its workflow checkpoints. It's refused while an AI step is still running for that project.
- **Shared password:** `ACCESS_PASSWORD` (optional) adds one shared password in front of everything, including sign-up, for private deployments.
- **CORS:** only the origins in `CORS_ORIGINS` are allowed.
- **Timestamps:** stored and sent in UTC; each browser shows them in its own timezone.

## API

Interactive docs are at `http://localhost:8000/docs` while the backend runs.

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Health check (no login needed) |
| GET | `/api/auth` | Checks the access password, if one is set |
| POST | `/api/auth/signup` | Create an account: `{email, password}` → `{token, user}` |
| POST | `/api/auth/login` | Log in: `{email, password}` → `{token, user}` |
| GET | `/api/auth/me` | The logged-in account |
| POST | `/api/auth/logout` | End this session |
| GET | `/api/llm/check` | Sends a tiny prompt to the configured model; reports ok, latency or the error |
| GET | `/api/tools/check` | Runs one live search; reports which provider answered, or why none did |
| POST / GET | `/api/projects` | Create or list your projects |
| GET / DELETE | `/api/projects/{id}` | Project details, or delete the project |
| POST | `/api/projects/{id}/start` | Run ideation, then pause at Checkpoint 1 |
| GET | `/api/projects/{id}/status` | Workflow status and paused step |
| GET | `/api/projects/{id}/ideas` | All ideas, all sets |
| POST | `/api/projects/{id}/ideas/refresh` | A new set of ideas (optional guidance) |
| POST | `/api/projects/{id}/ideas/classify` | Classify ideas that have no value type yet |
| GET / POST / DELETE | `/api/projects/{id}/ideas/{iid}/chat` | Read, ask, or clear the advisor chat |
| GET | `/api/projects/{id}/ideas/{iid}/deep-dives` | Status and results of the four research sections |
| POST | `/api/projects/{id}/ideas/{iid}/deep-dives/{section}` | Start a section: `questions`, `competitors`, `customers` or `market` (`?force=true` to run again) |
| POST | `/api/projects/{id}/approve-ideas` | Checkpoint 1: submit 1 to 3 ideas; runs research and validation |
| POST | `/api/projects/{id}/retry-research` | Resume research after a failure |
| GET | `/api/projects/{id}/research` | Competitors, claims, sources, gaps |
| GET | `/api/projects/{id}/validation` | Assessments, weights, ranking |
| POST | `/api/projects/{id}/validation/score` | Re-rank with custom weights (no AI call) |
| POST | `/api/projects/{id}/approve-mvp` | Checkpoint 2: choose the idea to build; runs the planner |
| POST | `/api/projects/{id}/retry-planning` | Resume planning after a failure |
| GET | `/api/projects/{id}/blueprint` | MVP blueprint and budget |
| POST | `/api/projects/{id}/budget` | Update budget assumptions and recalculate |

**Status codes:**
- Every endpoint except health, the access check, sign-up and login needs `Authorization: Bearer <token>`. Without it, they return `401` with `login_required`.
- With `ACCESS_PASSWORD` set, requests also need the `X-Access-Key` header.
- Approvals and refreshes return `409` when they're repeated or out of order.

## Tests

```bash
pytest backend/tests
cd frontend && npx tsc --noEmit
```

The backend suite covers:
- **Workflow:** input validation, ideation retries, both checkpoints (pause, resume, repeats, invalid picks), and failure and retry at research and planning.
- **Ideas:** refresh, classification and the advisor chat.
- **Research:** source filtering, SSRF blocking, search parsing and fallback, quote verification, bounded research loops and prompt-injection resistance.
- **Scoring and budget:** score caps, weighted scoring and budget maths.
- **AI model:** error, rate-limit and daily-limit handling, including backup models.
- **Accounts:** sign-up, login, logout, and each person seeing only their own projects.
- **Data:** project deletion, UTC timestamps and database upgrades.

All external calls are replaced with stand-ins, so the tests need no API keys.

## Limitations

- **No password reset or email verification yet:** a forgotten password can't be recovered from the app.
- **Long requests:** research and validation run inside the approval request, not as a background job, so that request can take several minutes.
- **No full report export:** the blueprint uses the browser's print dialog for **Save as PDF**; there's no separate HTML or PDF report of the research.
- **Free-tier speed:** rate limits can slow a full run.
