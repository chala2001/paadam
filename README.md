# Paadam

A study tracker for Sri Lankan students in Grades 10 to 13, preparing for O/L and A/L. It works in a phone browser and on a laptop.

## Features

- Today: what to study now, what to do next, and progress for the day
- Timetable: a weekly plan of self study, tuition, past papers and breaks
- Subjects: units with revision steps, notes and study tips
- Focus: a study timer that keeps time after a refresh, and phone time for the day
- Progress: marks per subject, study hours this week and what to study more
- Google login, open only to students on the paid list

## Tech stack

| Part | Stack |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router |
| Backend | Python 3.13, FastAPI, SQLAlchemy 2, Alembic |
| Database | PostgreSQL 17 |
| Hosting | Cloudflare Pages for the frontend, Google Cloud Run for the backend |
| Tests | pytest, Vitest |

## Architecture

```mermaid
flowchart LR
  user[Browser] --> pages[Cloudflare Pages<br/>React app and /api proxy]
  user -. sign in .-> google[Google Sign-In]
  pages -->|/api| api[Cloud Run<br/>FastAPI]
  api -. verify token .-> google
  api --> db[(PostgreSQL<br/>cloud service)]
  gh[GitHub main] -->|Actions: test, migrate, deploy| api
  gh -->|Actions: test, build, deploy| pages
```

## Project structure

```text
backend/    FastAPI app, migrations, owner script and tests
frontend/   React app and the Cloudflare Pages proxy
docs/       Setup and launch guides
```

## Getting started

You need Docker Desktop, Python 3.13 and Node.js.

```bash
# Database
docker run -d --name paadam-db -e POSTGRES_USER=paadam -e POSTGRES_PASSWORD=paadam \
  -e POSTGRES_DB=paadam -p 5432:5432 -v paadam-pgdata:/var/lib/postgresql/data postgres:17
docker exec paadam-db createdb -U paadam paadam_test

# Backend
cd backend
python -m venv .venv
source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env          # then set SESSION_SECRET
alembic upgrade head
uvicorn main:app --reload

# Frontend, in a second terminal
cd frontend
npm install
cp .env.example .env.local
npm run dev
```

Open http://localhost:5173. The full steps, with Windows commands, are in [docs/LOCAL_SETUP.md](docs/LOCAL_SETUP.md).

## Tests

```bash
(cd backend && pytest)       # uses TEST_DATABASE_URL only
(cd frontend && npm test)
```

## Documentation

- [Local setup](docs/LOCAL_SETUP.md)
- [Launch checklist](docs/LAUNCH.md): security list, Google login setup, backups and release order

## Security

- Every student query filters by the logged in user
- Session in an HttpOnly cookie, with a required header on every change
- No secrets in the code or in git. Each part reads them from its environment
