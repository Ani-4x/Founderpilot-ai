# Deploying FounderPilot for free

| Part | Host | Free tier, in short |
|---|---|---|
| Database | [Neon](https://neon.com) Postgres | 1 GB storage, 100 compute-hours per month; suspends after 5 minutes idle |
| Backend (FastAPI) | [Render](https://render.com) free web service | 750 hours per month; sleeps after 15 minutes idle and takes about a minute to wake; can restart at any time |
| Frontend (Next.js) | [Vercel](https://vercel.com) Hobby | Free for personal, non-commercial use |

Free tiers change; check each provider's pricing page before relying on these numbers.

Why a separate database: Render's free services have no persistent disk, so the default SQLite files would be wiped on every restart. With Neon, projects survive restarts and redeploys.

You need a GitHub account with this repository, plus your Groq and Tavily (or Serper) keys from local setup.

## 1. Create the database (Neon)

1. Sign up at neon.com and create a project. Pick the AWS region closest to your Render region (Render's default is Oregon, which matches **AWS US West 2 (Oregon)**).
2. On the project dashboard, click **Connect**. Turn **Connection pooling off** and copy the connection string. It looks like `postgresql://user:password@ep-....aws.neon.tech/neondb?sslmode=require`.
   - Use the direct (non-pooled) string: the app keeps its own connection pool, and the AI workflow's checkpoint store needs a direct connection.
3. Keep this string private. It is the database password.

The app creates its tables itself on first start.

## 2. Deploy the backend (Render)

1. Make sure the branch you deploy (normally `main`) contains `render.yaml` and has been pushed to GitHub.
2. In the Render dashboard: **New -> Blueprint**, connect GitHub, and pick this repository. Render reads `render.yaml`.
3. Fill in the values it asks for:

| Variable | Value |
|---|---|
| `GROQ_API_KEY` | your Groq key |
| `TAVILY_API_KEY` | your Tavily key (or leave empty if you use Serper only) |
| `SERPER_API_KEY` | your Serper key (or leave empty) |
| `APP_DB_URL` | the Neon connection string |
| `CHECKPOINT_DB` | the **same** Neon connection string |
| `ACCESS_PASSWORD` | a password of your choice: anyone opening the app must type it. Use a long, unique one |
| `CORS_ORIGINS` | for now `http://localhost:3000`; you change it in step 4 |

4. Apply. The first build takes a few minutes. When it is live, open `https://<your-service>.onrender.com/api/health`; it should answer `{"status":"ok"}`. Copy this base URL (without `/api/health`).

## 3. Deploy the frontend (Vercel)

1. At vercel.com: **Add New -> Project**, import this repository.
2. Set **Root Directory** to `frontend`. Vercel detects Next.js.
3. Add the environment variable `NEXT_PUBLIC_API_URL` = your Render URL, e.g. `https://founderpilot-api.onrender.com` (no trailing slash).
4. Deploy, then copy your site's URL, e.g. `https://founderpilot-xyz.vercel.app`.

The browser talks to the backend directly. Do not route the API through Vercel rewrites (`FOUNDERPILOT_API_PROXY`): Vercel cuts proxied requests off after about two minutes, and research takes longer.

## 4. Allow the frontend to call the backend

In Render, open the service's **Environment** tab and set `CORS_ORIGINS` to your Vercel URL exactly, e.g. `https://founderpilot-xyz.vercel.app`. Save; Render redeploys.

To also allow a custom domain, separate origins with commas. Vercel's per-deployment preview URLs are different origins and will not work unless you add them.

## 5. Check it works

1. Open your Vercel URL. If the backend was asleep, the first load can take about a minute.
2. Enter the access password.
3. On the home page, press **Test LLM** and **Test web search**.
4. Create a small project and generate ideas.

## Things to know

- **Sleeping backend.** After 15 minutes without requests, Render puts the backend to sleep. The next visit waits about a minute while it wakes. Polling during research keeps it awake, but if you close the tab mid-research it may sleep and stop the work.
- **Restarts are handled.** If Render restarts the service while a step runs, that step comes back as "failed (retry)" with your earlier work kept. Research sections show "Run it again".
- **Quotas.** The Groq free tier allows about 8,000 tokens per minute and 200,000 per day. A hosted app shares one quota with everyone who has the password.
- **Local data is not copied.** The hosted app starts with an empty database. Your local SQLite projects stay on your computer.
- **Security.** The access password protects every API route except `/api/health`. It is a single shared password, not user accounts. Anyone you give it to can see and change all projects. Change it in Render's environment settings to revoke access; everyone then has to enter the new one.
- **Redeploys.** Render and Vercel redeploy automatically when you push to the connected branch.

## Running locally with Postgres

The same variables work locally. Put a Postgres URL in `APP_DB_URL` and `CHECKPOINT_DB` in `.env`; leave them unset to keep using SQLite files.
