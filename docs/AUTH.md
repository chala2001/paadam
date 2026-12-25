# Login and data

How a student logs in, how each request is checked, and which tables hold what.

## Summary

- Google proves who the student is. Paadam decides if they have paid.
- We use Sign in with Google and get only an ID token. No redirect, no auth code, no PKCE, no Google access or refresh token. We never call Google APIs for the student.
- After the check, the backend sets its own session cookie. It is a signed JWT, so no session is stored in the database.
- Every request still reads the database to check the student is active, so blocking works at once.

## Login flow

```mermaid
sequenceDiagram
  autonumber
  participant B as Browser
  participant G as Google
  participant P as Cloudflare Pages /api proxy
  participant A as FastAPI
  participant D as PostgreSQL

  B->>G: Sign in with Google button (client ID)
  G-->>B: ID token, a JWT signed by Google
  B->>P: POST /api/auth/google {credential}
  P->>A: same request
  A->>G: fetch public keys (cached)
  A->>A: check signature, aud, iss, exp, email_verified
  A->>D: users by google_sub, else allowed_emails by email
  D-->>A: row, active or not
  A->>D: create users row on first login
  A-->>B: Set-Cookie session (HttpOnly, SameSite=Lax, Secure)
  B->>P: GET /api/today with cookie
  P->>A: same request
  A->>A: check session JWT
  A->>D: user active? then rows WHERE user_id = id
  A-->>B: data
```

Steps:

1. The login page shows Google's button with our client ID. Google's own login cookies stay on google.com and we never see them.
2. Google gives the page an ID token. It holds `sub` (Google's user id), `email`, `email_verified`, `name`, `aud` (our client ID), `iss` and `exp` (about 1 hour).
3. The page posts it to `/api/auth/google`. Login tries are limited to 20 a minute.
4. The backend checks the token with Google's public keys and requires `email_verified`. The ID token is used once and not stored.
5. It finds the student in `users` by `google_sub`. On first login it finds the email in `allowed_emails` and creates the `users` row.
6. If the email is missing, blocked or past `expires_on`, the answer is `403 NOT_ACTIVE`.
7. It sets the session cookie and returns the student.

## The two tokens

| | Google ID token | Paadam session |
|---|---|---|
| Made by | Google | FastAPI |
| Signed with | Google key (RS256) | `SESSION_SECRET` (HS256) |
| Holds | sub, email, name, aud, iss, exp | sub (our users.id), exp |
| Lifetime | about 1 hour, used once | 30 days |
| Kept in | nowhere | browser cookie only |

## Session cookie

| Setting | Value | Why |
|---|---|---|
| Name | `session` | |
| HttpOnly | yes | JavaScript cannot read it |
| SameSite | Lax | other sites cannot send it with their requests |
| Secure | in production | HTTPS only |
| Max age | 30 days | then the student logs in again |

- Stateless: the server keeps no session list. The signature proves the cookie is ours.
- `SESSION_SECRET` lives only in the backend environment. Changing it logs everyone out.
- Logout deletes the cookie in the browser.
- Blocking a student in `allowed_emails` stops them on the next request, even with a valid cookie.
- The browser only talks to Pages, which forwards `/api` to Render, so the cookie is first party.

## CSRF

- SameSite=Lax stops other sites from sending the cookie on POST and other changing requests.
- Every POST, PATCH, PUT and DELETE must also send `X-Requested-With: paadam`. A plain form on another site cannot add this header.
- There is no CORS setting for other origins, so other sites cannot read answers.

## Each request

```mermaid
flowchart LR
  req[Request with cookie] --> jwt{Session JWT valid?}
  jwt -- no --> e401[401 NOT_LOGGED_IN]
  jwt -- yes --> user{users row exists?}
  user -- no --> e401
  user -- yes --> active{allowed email active?}
  active -- no --> e403[403 NOT_ACTIVE]
  active -- yes --> data[Query WHERE user_id = id]
```

## Tables

```mermaid
erDiagram
  allowed_emails ||--o| users : "one login"
  users ||--o{ subjects : has
  users ||--o{ timetable_slots : has
  users ||--o{ tasks : has
  users ||--o{ study_sessions : has
  users ||--o{ phone_logs : has
  subjects ||--o{ units : has
  subjects ||--o{ notes : has
  subjects ||--o{ marks : has
  timetable_slots ||--o{ slot_checks : ticked

  allowed_emails {
    bigint id PK
    text email UK
    date paid_on
    date expires_on
    bool blocked
    text note
  }
  users {
    bigint id PK
    bigint allowed_email_id FK
    text google_sub UK
    text email
    text name
    smallint grade
    date exam_date
    bool setup_done
  }
  subjects {
    bigint id PK
    bigint user_id FK
    text name
    int target_mark
  }
  units {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    text name
    text status
    date next_revise_on
  }
  timetable_slots {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    int weekday
    time start_time
    time end_time
    text kind
  }
  slot_checks {
    bigint user_id FK
    bigint slot_id FK
    date day
  }
  tasks {
    bigint id PK
    bigint user_id FK
    text title
    date due_on
    timestamptz done_at
  }
  study_sessions {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    uuid client_id
    date day
    int minutes
  }
  phone_logs {
    bigint user_id FK
    date day
    text app
    int minutes
  }
  notes {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    text kind
    text body
  }
  marks {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    text exam_name
    date taken_on
    int mark
  }
```

Every study table has `user_id`, and every query filters by it.

## Example data

Sample rows to show how the tables connect. Not real students.

allowed_emails, written only by `python -m scripts.students`:

| id | email | paid_on | expires_on | blocked | note |
|---|---|---|---|---|---|
| 1 | nimali@gmail.com | 2026-12-20 | 2027-12-20 | false | Paid |
| 2 | kasun@gmail.com | 2026-12-22 | null | false | |
| 3 | dilini@gmail.com | 2026-12-23 | 2027-12-23 | true | Refund |

users, created on the first Google login:

| id | allowed_email_id | google_sub | email | name | grade | setup_done |
|---|---|---|---|---|---|---|
| 1 | 1 | 1098...4471 | nimali@gmail.com | Nimali | 13 | true |
| 2 | 2 | 1135...9902 | kasun@gmail.com | Kasun | 11 | false |

- Nimali paid, logged in and finished setup.
- Kasun logged in, so he is sent to `/setup` until he finishes.
- Dilini is blocked and never logged in, so she has no `users` row and gets `NOT_ACTIVE`.

subjects and units for Nimali:

| table | id | user_id | subject_id | name | status |
|---|---|---|---|---|---|
| subjects | 5 | 1 | | Physics | |
| subjects | 6 | 1 | | Chemistry | |
| units | 20 | 1 | 5 | Unit 4 | revise |
| units | 21 | 1 | 6 | Unit 2 | learning |

timetable_slots, study_sessions and marks for Nimali:

| table | user_id | subject_id | value |
|---|---|---|---|
| timetable_slots | 1 | 5 | Monday 4:30 pm to 6:00 pm, self study |
| study_sessions | 1 | 5 | 2026-12-25, 25 minutes |
| marks | 1 | 5 | Term 1, 72 |

A request with Nimali's cookie becomes `user_id = 1`, so she only ever sees rows with `user_id = 1`.

## Adding a student

1. While the Google app is in Testing: add the Gmail as a test user in Google Auth Platform.
2. Always: `python -m scripts.students add their@gmail.com --days 365`, run against the right database. The script prints the host first.
