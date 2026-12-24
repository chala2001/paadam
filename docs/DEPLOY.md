# Deploy

How production was set up, and how it is deployed. Architecture is in `docs/ARCHITECTURE.md`. No secrets go in this file.

## Status

| Step | State | Date |
|---|---|---|
| 1. Neon project | Done | 2026-12-24 |
| 2. Migrations on Neon | Done, at `51b32deeb8b8` | 2026-12-24 |
| 3. Render backend | Done, `https://paadam-api.onrender.com` | 2026-12-24 |
| 4. Google login client | To do | |
| 5. Cloudflare Pages | To do | |
| 6. Pipeline on Render | To do, the backend job still targets Cloud Run | |
| 7. GitHub secrets and variables | To do, needs repo admin | |

Update this table when a step is done.

## 1. Neon

1. Create a project: Postgres 17, AWS Asia Pacific (Singapore).
2. Connect: copy the pooled string (pooling on) and the direct string (pooling off).
3. In both, change `postgresql://` to `postgresql+psycopg://`. Keep them in a password manager.

## 2. Migrations on Neon

From the laptop, with the direct string. `read -rs` keeps it out of the screen and shell history.

```bash
cd backend
source .venv/bin/activate
read -rs MIGRATION_DATABASE_URL && export MIGRATION_DATABASE_URL
alembic upgrade head
alembic current          # ends with (head)
unset MIGRATION_DATABASE_URL
```

Only `upgrade`, never `downgrade`, on Neon.

## 3. Render backend

Sign up with GitHub. Render asks for a card for a $1 check that is released. The service stays on the Free plan.

New, Web Service, Public Git Repository: `https://github.com/chala2001/paadam`

| Setting | Value |
|---|---|
| Name | `paadam-api` |
| Region | Singapore |
| Branch | `main` |
| Root directory | `backend` |
| Build command | `pip install -r requirements.txt` |
| Start command | `uvicorn main:app --host 0.0.0.0 --port $PORT` |
| Instance type | Free |
| Health check path | `/api/health` |
| Pre-deploy command | empty, the pipeline migrates |

Environment:

| Key | Value |
|---|---|
| `ENV` | `production` |
| `DATABASE_URL` | Neon pooled string |
| `SESSION_SECRET` | output of `openssl rand -base64 48` |
| `PYTHON_VERSION` | `3.13.1` |
| `GOOGLE_CLIENT_ID` | added in step 4 |

A public repository URL is used because the repo owner has not installed the Render GitHub app. Render then does not deploy on push by itself. Deploys come from the pipeline.

Check:

```bash
curl https://paadam-api.onrender.com/api/health   # {"ok":true}
curl https://paadam-api.onrender.com/api/config   # "test_login":false
```

`/api/health` does not touch the database. The first login proves the Neon connection.

## 4. Google login client

Google Cloud project `paadam`, no billing needed.

1. Google Auth Platform: app `Paadam`, audience External.
2. Scopes: `openid`, `email`, `profile` only.
3. Test users: the testers' Gmail addresses, while in Testing mode.
4. Client of type Web application. JavaScript origins: `http://localhost`, `http://localhost:5173`, and the `pages.dev` address after step 5. No redirect URIs.
5. Put the client ID in Render as `GOOGLE_CLIENT_ID`. The client secret is not used.

## 5. Cloudflare Pages

Direct Upload project, so the pipeline deploys it after the backend.

```bash
cd frontend
npx wrangler login
npx wrangler pages project create paadam --production-branch=main
```

1. Settings, Variables, Production: `API_ORIGIN` = `https://paadam-api.onrender.com`.
2. API token with Account, Cloudflare Pages, Edit.
3. Note the Account ID.
4. Add `https://<project>.pages.dev` to the Google client's JavaScript origins.

## 6. Pipeline

| File | Does |
|---|---|
| `.github/workflows/deploy.yml` | Runs on PR, merge to main, or by hand. Backend, then frontend |
| `.github/workflows/deploy-backend.yml` | Tests, Neon migration, backend deploy |
| `.github/workflows/deploy-frontend.yml` | Tests and build, Pages deploy |

On a PR only the tests run. A failed job stops the jobs after it.

Still to change: the backend deploy job uses Cloud Run. It moves to a Render deploy hook, and the deploy switch moves from `GCP_PROJECT_ID` to a Render value. Tracked in #62.

## 7. GitHub settings

Repo admin only. Environment `production`:

| Secret | Value |
|---|---|
| `MIGRATION_DATABASE_URL` | Neon direct string |
| `CLOUDFLARE_API_TOKEN` | from step 5 |

Repository variables: `GOOGLE_CLIENT_ID`, `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_PAGES_PROJECT`. Render values follow with step 6.

## Each release

- Backup first if the PR has a migration (`docs/LAUNCH.md` section 5).
- After the pipeline is green, do the manual check in `docs/LAUNCH.md` section 7.
