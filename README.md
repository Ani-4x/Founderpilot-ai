# FounderPilot AI

**From a problem worth solving to an evidence-backed MVP plan.**

FounderPilot AI is a research workspace for founders. You describe a problem you want to solve, and a team of AI agents helps you explore solutions, research the market on the live web, test your idea against the evidence, and turn the best one into a plan you can build.

You stay in charge the whole way. The workflow stops at two checkpoints, and nothing moves forward until you decide which ideas to research and which one to build.

![The research report: key questions answered in plain English, with the evidence behind every fact](docs/screenshots/research-report.jpg)

## What it does

### 1. Start with a problem
A guided brief walks you through the problem, who has it, and what you're working with: market, budget, timeline, team size and skills. You can write your own or start from an example. Your draft is saved as you type.

### 2. Get solution ideas
The ideation agent proposes several distinct solutions. Each comes with:
- advantages, challenges and how hard it is to build
- the assumptions you'd need to test
- a label saying whether it's a **painkiller** (a must-fix problem), something people simply **want**, or a mix of both, with the reasons why

Not inspired? **Refresh ideas** for a new set, optionally steered with a hint like "subscription models". Earlier ideas are kept.

![Generated ideas, with two shortlisted for research](docs/screenshots/ideas.jpg)

### 3. Ask anything
Every idea has its own **advisor chat**. Ask a question in your own words, or pick a suggested one. Answers are written in plain English: a one-line summary first, then the key points, then the details. They're based only on your brief and the research, and any business jargon is explained when you hover over it.

### 4. Checkpoint 1: choose what to research
Tick up to three ideas, add notes for the researcher, and approve your shortlist.

### 5. Research
The research agent searches the web, reads the pages itself, and keeps only facts it can back with a quote from the page. Each shortlisted idea gets a report with:
- **Key questions** a founder would ask, each answered with "In short", key points and details, plus the evidence behind every fact
- **Competitors**: who else solves this, what they charge, and where they're weak
- **Customers**: the groups most likely to buy, who will buy first, and where to find them
- **Market size**: from everyone who could buy, to what you could realistically win, worked out from real counts
- **Evidence & sources**: every claim and the page it came from

Every fact is marked **Checked ✓** (found on a source page), **Best guess**, **AI's opinion** or **Not found**, so you always know how much to trust it.

### 6. Validation
Every idea is scored from 1 (weak) to 5 (strong) on the same six questions: how painful the problem is, proof people want it, how easy it is to build, budget fit, how it stands out, and time to a first version. Scores backed by a real source are marked as such.
- Move the sliders to say **what matters most to you**, and the ranking updates instantly.
- See the risks, weak spots, open questions and the strongest **arguments against** each idea.

### 7. Checkpoint 2: choose what to build
Pick one idea, write down your reasoning and any constraints. The app never picks for you.

### 8. MVP blueprint
The planner turns your decision into a build plan:
- **Core features**: must-have, should-have, later, and what's left out
- **Tech stack** and the main parts of the product
- **Roadmap**: a week-by-week plan to a first release
- **Budget calculator**: an estimate from your own assumptions (hourly rate, tools, hosting and so on), checked against your budget. Nothing is invented: costs start at zero until you enter them.
- **Experiments**: customer interview questions and tests to prove the idea
- **Risks & assumptions**

Use **Save as PDF** to share the whole plan.

![The MVP blueprint: feature priorities for the chosen idea](docs/screenshots/blueprint.jpg)

### Your workspace
- **Accounts:** sign up with an email and password. Your projects are private to your account.
- **Projects page:** every project, where it stands, and filters for what needs your attention. Recent projects are also in the sidebar.
- **Delete** a project by pressing and holding its bin until it fills up. Let go early to cancel.
- **Light and dark mode.**
- **System check** on the home page tells you whether the AI and web search are connected.

## How it works

```
Your brief → Ideation agent → ✋ Checkpoint 1: you shortlist up to 3 ideas
           → Research agent → Validation agent
           → ✋ Checkpoint 2: you choose the idea to build
           → Planner → MVP blueprint
```

The workflow is built with LangGraph and saved after every step, so a paused project is still waiting for you after a refresh or a restart. If a step is interrupted, for example by a rate limit, **Retry** picks up where it left off.

Want the details? [How it works under the hood](docs/TECHNICAL.md) covers the architecture, the evidence and scoring rules, security, and the full API.

## What's inside

| Part | Built with |
|---|---|
| Frontend | Next.js 14, TypeScript, Tailwind CSS |
| Backend | FastAPI (Python) |
| Agent workflow | LangGraph, with saved checkpoints |
| AI models | Groq (free tier) or a local model through Ollama |
| Web search | Tavily and/or Serper.dev |
| Database | SQLite locally, or PostgreSQL (for example Neon) when hosted |

```
backend/
  agents/     ideation, research, deep-dive research, validation, planner, advisor chat
  graph/      the LangGraph workflow and its checkpoints
  tools/      web search and safe page fetching
  services/   scoring, budget maths and accounts
  schemas/    data models
  models/     database tables
  tests/
  llm.py      connects to Groq or Ollama
  main.py     the API
frontend/
  app/        pages: home, new project, projects, project workspace
  components/ the workspace, research, validation and blueprint views
  lib/        API client, plain-language glossary, helpers
```

## Getting started

You'll need **Python 3.11+**, **Node 18+**, a free [Groq](https://console.groq.com) API key, and a free [Tavily](https://app.tavily.com) or [Serper](https://serper.dev) search key.

**1. Backend**

```bash
git clone https://github.com/Ani-4x/Founderpilot-ai
cd Founderpilot-ai
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r backend/requirements.txt
cp .env.example .env               # then add your keys (see below)
uvicorn backend.main:app --reload  # runs on http://localhost:8000
```

**2. Frontend** (in a second terminal)

```bash
cd frontend
cp .env.example .env.local         # NEXT_PUBLIC_API_URL=http://localhost:8000
npm install
npm run dev                        # opens on http://localhost:3000
```

**3. Add your keys** to `.env`, then restart the backend:

```
LLM_PROVIDER=groq
GROQ_API_KEY=your_groq_key
GROQ_MODEL=openai/gpt-oss-20b
GROQ_FALLBACK_MODELS=openai/gpt-oss-120b,qwen/qwen3.8-27b

SEARCH_PROVIDERS=tavily,serper
TAVILY_API_KEY=your_tavily_key
SERPER_API_KEY=your_serper_key
```

You only need one search key: providers without a key are skipped. To run a model on your own computer instead of Groq, set `LLM_PROVIDER=ollama` and `OLLAMA_MODEL=<a model you've pulled>`.

**4. First run**

1. Open http://localhost:3000 and create an account. The first account created also receives any projects made before accounts existed.
2. On the home page, press **Test LLM** and **Test web search**. Both should say "working".
3. Start a new project and follow the steps.

Research takes a few minutes per idea on the free tier. You can leave the page and come back.

## Good to know

- **Free-tier limits.** Groq's free tier limits how much you can use per minute and per day. The app waits out short limits by itself. When a model's daily allowance runs out, it switches to the backup models in `GROQ_FALLBACK_MODELS`, and tells you plainly when to try again if all of them are used up.
- **Evidence, not guesses.** The research agent must quote the page for every competitor, price and claim. Anything it can't verify is labelled as a guess or dropped, and anything it couldn't find is listed rather than made up. A verified quote shows that a page says something, not that the page is right.
- **Privacy.** Passwords are stored only as secure hashes, and each person can only see and change their own projects. For a private hosted copy, set `ACCESS_PASSWORD` to put one shared password in front of the whole app.
- **Hosting.** The backend can be deployed to Render with the included `render.yaml`, using a PostgreSQL database such as Neon. The frontend deploys to Vercel. Set `NEXT_PUBLIC_API_URL` to your backend's address, and `CORS_ORIGINS` to your frontend's address.

## Limitations

- There's no password reset yet, so keep your password somewhere safe.
- Research takes a few minutes per idea on the free tier, and the page needs to stay open while the shortlist is researched.
- **Save as PDF** uses your browser's print dialog; there's no separate downloadable research report yet.

## Running the tests

```bash
pytest backend/tests
cd frontend && npx tsc --noEmit
```

The tests use stand-ins for the AI and web search, so they need no API keys.
