# Local setup

Development runs on your own machine. Production (Neon, Render, Cloudflare Pages) is set up separately, see `docs/DEPLOY.md`.

| Part | Runs as |
|---|---|
| Database | PostgreSQL 17 in Docker Desktop |
| Backend | FastAPI with Uvicorn, http://localhost:8000 |
| Frontend | Vite dev server, http://localhost:5173 |

The Vite server forwards `/api` to the backend, so open only http://localhost:5173 in the browser.

## Requirements

- Git
- Docker Desktop
- Python 3.13
- Node.js LTS

## 1. Database

First time:

```bash
docker run -d --name paadam-db \
  -e POSTGRES_USER=paadam \
  -e POSTGRES_PASSWORD=paadam \
  -e POSTGRES_DB=paadam \
  -p 5432:5432 \
  -v paadam-pgdata:/var/lib/postgresql/data \
  postgres:17

docker exec paadam-db createdb -U paadam paadam_test
```

On Windows PowerShell, put the `docker run` command on one line or replace `\` with a backtick.

Every day:

```bash
docker start paadam-db
docker stop paadam-db
```

Data stays in the `paadam-pgdata` volume. To reset everything, remove the container and the volume.

## 2. Backend

First time:

```bash
cd backend
python -m venv .venv
.venv\Scripts\activate             # macOS or Linux: source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
copy .env.example .env             # macOS or Linux: cp .env.example .env
alembic upgrade head
```

Local values for `backend/.env`:

```bash
ENV=local
DATABASE_URL=postgresql+psycopg://paadam:paadam@localhost:5432/paadam
MIGRATION_DATABASE_URL=postgresql+psycopg://paadam:paadam@localhost:5432/paadam
TEST_DATABASE_URL=postgresql+psycopg://paadam:paadam@localhost:5432/paadam_test
GOOGLE_CLIENT_ID=
SESSION_SECRET=
CONTACT_TEXT=Contact us to get access.
VAPID_PUBLIC_KEY=
VAPID_PRIVATE_KEY=
VAPID_SUBJECT=
CRON_SECRET=
```

The last four are only for reminders. Empty means push is off. Make the VAPID keys with:

```bash
cd backend
python -m scripts.vapid
```

Make a session secret with:

```bash
python -c "import secrets; print(secrets.token_urlsafe(48))"
```

For Google login, put the client ID from the Google Auth Platform in `GOOGLE_CLIENT_ID` (see `docs/DEPLOY.md` step 4). Left empty, only the test login works.

Run:

```bash
cd backend
.venv\Scripts\activate
uvicorn main:app --reload --port 8000
```

Check http://localhost:8000/api/health returns `{"ok": true}`.

## 3. Frontend

First time:

```bash
cd frontend
npm install
copy .env.example .env.local       # macOS or Linux: cp .env.example .env.local
```

Set `VITE_GOOGLE_CLIENT_ID` in `frontend/.env.local` to the same client ID.

Run:

```bash
cd frontend
npm run dev
```

Open http://localhost:5173.

To log in with Google, add your Gmail to the allowed list:

```bash
cd backend
python -m scripts.students add you@gmail.com
```

The Gmail must also be a test user in the Google Auth Platform.

## 4. Tests

```bash
cd backend
pytest

cd frontend
npm test
```

Backend tests use `TEST_DATABASE_URL` only.

## Daily start

1. `docker start paadam-db`
2. Terminal 1: start the backend
3. Terminal 2: start the frontend
