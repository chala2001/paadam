# Launch checklist

For the owner and the teammate who deploys. No secrets go in this file.

## 1. Security list

Done in code (keep the tests passing):

- [x] Every student query filters by the logged in user id
- [x] Tests prove student A cannot read, change or delete student B's data
- [x] Production `SESSION_SECRET` is at least 32 characters, or the app refuses to start
- [x] `.env` is in `.gitignore`
- [x] Request body limit of 100 KB
- [x] Text length limits in the frontend and the backend
- [x] Limit on `/api/auth/google`: 20 tries a minute, kept in memory

Check by hand:

- [ ] No tokens, cookies, emails or notes in the logs (read the Cloud Run logs after a test login)
- [ ] Two-step verification on the Google account
- [ ] Two-step verification on the Cloudflare account
- [ ] Two-step verification on the Neon account
- [ ] Two-step verification on the GitHub account

## 2. Google login setup

1. In Google Cloud Console, open Google Auth Platform and create the app (External).
2. Use only the scopes `openid`, `email` and `profile`.
3. Create an OAuth client of type Web application.
4. Add these Authorized JavaScript origins:
   - `http://localhost`
   - `http://localhost:5173`
   - `https://<name>.pages.dev`
   - the custom domain, if there is one
5. Publish the app. In Testing mode, only listed test users can log in.
6. Paid students go in the `allowed_emails` table, not in Google Console.

Where the client ID goes (it is public, not a secret):

- `GOOGLE_CLIENT_ID` on Cloud Run
- `GOOGLE_CLIENT_ID` GitHub variable, which the pipeline uses as `VITE_GOOGLE_CLIENT_ID` when it builds the frontend

## 3. Cloudflare Pages settings

The Pages project is a Direct Upload project. The pipeline builds the frontend and uploads `frontend/dist`, so there is no Git connection and no build settings in Pages. Setup is in step 6 of `docs/DEPLOY.md`.

| Where | Setting | Value |
|---|---|---|
| Pages project, Production variables | `API_ORIGIN` | `https://<service>.run.app` |
| GitHub variable | `GOOGLE_CLIENT_ID` | the Google client ID |

- Do not add a `404.html`. Pages then sends every path to React, so a refresh on `/timetable` works.
- The `/api` proxy is `frontend/functions/api/[[path]].ts`. Pages picks it up by itself.
- Add the new `pages.dev` address to the Google client's JavaScript origins.

## 4. Database

Before you deploy the backend, run the migrations with the direct Neon string (the host has no `-pooler`):

```bash
cd backend
alembic upgrade head
```

Migrations so far: create tables, and units `last_revised_on`.

## 5. Backups

Run weekly from a personal laptop. Use the direct Neon string, starting with `postgresql://`.

```bash
pg_dump "$BACKUP_DATABASE_URL" --format=custom --no-owner \
  --file "paadam-$(date +%F).dump"
```

- The file has student data. Keep it encrypted and out of git.
- Before launch, test one restore into a separate Neon branch:

```bash
pg_restore --no-owner --dbname "$RESTORE_DATABASE_URL" paadam-2026-01-01.dump
```

- Then open the app against that branch and check the data is there.

## 6. Release order

After setup, the pipeline in `docs/DEPLOY.md` runs steps 1, 3 and 4 on each merge to main.

1. Run the tests.
2. Take a backup if there is a migration.
3. Run the migration. It must also work with the old backend.
4. Deploy the backend, then push the frontend.
5. Log in and check Today.

## 7. Manual check before each release

On one phone and one laptop:

- [ ] Log in
- [ ] Add a slot
- [ ] Study for 1 minute
- [ ] Add a mark
- [ ] Log out

## 8. Before selling

Show it to 5 students. Ask 2 to pay. If they do not, find out why before building more.
