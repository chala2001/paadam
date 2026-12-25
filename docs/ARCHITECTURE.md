# Architecture

Production, as deployed. No secrets go in this file.

```
Browser
  |  https://<project>.pages.dev
Cloudflare Pages        React build, served from the edge
  |  /api/* forwarded by frontend/functions/api/[[path]].ts
Render: paadam-api      FastAPI on Uvicorn, one instance, Singapore
  |  pooled connection
Neon                    Postgres 17, Singapore
```

Google Identity Services checks who the user is. The backend verifies the Google token and sets its own session cookie.

## Parts

| Part | Service | Plan | Notes |
|---|---|---|---|
| Frontend | Cloudflare Pages | Free | Direct Upload project. Static files plus one Pages Function for `/api` |
| Backend | Render web service `paadam-api` | Free | One container, 0.1 CPU, 512 MB, on shared hosts. Sleeps after 15 idle minutes, about 1 minute to wake |
| Database | Neon | Free | Own database on shared infrastructure. Compute sleeps after 5 idle minutes, storage is separate and kept |
| Login | Google Auth Platform | Free | OAuth web client. Google Cloud project has no billing |

The browser only talks to `pages.dev`. The proxy keeps the API on the same origin, so the session cookie is first party and there is no CORS.

## Configuration

| Value | Where | Secret |
|---|---|---|
| `DATABASE_URL` (Neon pooled, host has `-pooler`) | Render env | Yes |
| `SESSION_SECRET` (at least 32 characters) | Render env | Yes |
| `ENV=production` | Render env | No |
| `GOOGLE_CLIENT_ID` | Render env, GitHub variable | No |
| `API_ORIGIN` (`https://paadam-api.onrender.com`) | Pages production variable | No |
| `MIGRATION_DATABASE_URL` (Neon direct, no `-pooler`) | GitHub `production` secret | Yes |
| `RENDER_DEPLOY_HOOK_URL`, `RENDER_API_KEY` | GitHub `production` secrets | Yes |
| `CLOUDFLARE_API_TOKEN` | GitHub `production` secret | Yes |

All strings use the `postgresql+psycopg://` prefix.

The backend keeps a small pool: 2 connections plus 3 overflow, `pool_pre_ping` and `pool_recycle=240`, because Neon closes idle connections when it sleeps.

## Migrations

- Alembic files live in `backend/alembic/versions/`. Each points to the one before it.
- Each database stores its current revision in `alembic_version`. `alembic upgrade head` runs only the files after it.
- Production runs migrations with the direct string, before the new backend goes live. So the old backend must work with the new schema: add in one release, remove in a later one.
- Never run `alembic downgrade` on production.

## Release flow

```
PR      -> backend tests, frontend tests
merge   -> tests -> migrate Neon -> deploy backend -> deploy frontend
```

Details and current status in `docs/DEPLOY.md`.
