# Database

PostgreSQL 17. 13 tables. Migrations are in `backend/alembic/versions`. Login is in `docs/AUTH.md`.

## Tables

```mermaid
erDiagram
  allowed_emails ||--o| users : "logs in as"
  users ||--o{ subjects : owns
  users ||--o{ timetable_slots : owns
  users ||--o{ tasks : owns
  users ||--o{ study_sessions : owns
  users ||--o{ phone_logs : owns
  users ||--o{ slot_checks : owns
  users ||--o{ push_subscriptions : owns
  users ||--o{ push_sent : owns
  subjects ||--o{ units : has
  subjects ||--o{ notes : has
  subjects ||--o{ marks : has
  subjects ||--o{ study_sessions : "minutes for"
  subjects |o--o{ timetable_slots : "planned in"
  subjects |o--o{ tasks : "about"
  timetable_slots ||--o{ slot_checks : "ticked on a day"

  allowed_emails {
    bigint id PK
    text email UK "lower case"
    date paid_on
    date expires_on "null means no end"
    bool blocked
    text note
  }
  users {
    bigint id PK
    bigint allowed_email_id FK,UK
    text google_sub UK
    text email
    text name
    smallint grade "10 to 13"
    date exam_date
    varchar my_words "160"
    smallint daily_study_minutes
    smallint daily_phone_minutes
    bool setup_done
    bool push_slots
    bool push_morning
    bool push_evening
    bool push_phone
    timestamptz created_at
  }
  subjects {
    bigint id PK
    bigint user_id FK
    text name "unique per user"
    text tips_key
    text target_grade
    int target_mark "0 to 100"
    int position
  }
  units {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    text name
    text status "todo learning revise done"
    int revise_step "0 to 3"
    date next_revise_on
    date last_revised_on
    int position
  }
  timetable_slots {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK "null for a break"
    int weekday "0 Monday to 6"
    time start_time
    time end_time
    text kind "self_study tuition past_paper break"
    text title
    text note
  }
  slot_checks {
    bigint user_id FK
    bigint slot_id PK,FK
    date day PK
  }
  tasks {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK "optional"
    text title
    int minutes
    date due_on
    timestamptz done_at
  }
  study_sessions {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    uuid client_id "unique per user"
    date day
    int minutes "1 to 600"
    timestamptz created_at
  }
  phone_logs {
    bigint user_id PK,FK
    date day PK
    varchar app PK
    int minutes
  }
  notes {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    text kind "note mistake plan"
    text title
    text body
    timestamptz updated_at
  }
  marks {
    bigint id PK
    bigint user_id FK
    bigint subject_id FK
    text exam_name
    date taken_on
    int mark "0 to 100"
  }
  push_subscriptions {
    bigint id PK
    bigint user_id FK
    text endpoint UK
    text p256dh
    text auth
    timestamptz created_at
  }
  push_sent {
    bigint user_id PK,FK
    text kind PK "slot morning evening phone"
    bigint ref PK "slot id or 0"
    date day PK
  }
```

| Table | Holds | Written by |
|---|---|---|
| allowed_emails | Paid list | Owner script only |
| users | One row per student who logged in | First Google login, Setup, Settings |
| subjects | The student's subjects | Setup, Subjects page |
| units | Units of a subject and their revision step | Subject page |
| timetable_slots | Weekly plan that repeats | Timetable page |
| slot_checks | A slot ticked on one day | Today |
| tasks | The student's own to do items | Today |
| study_sessions | Minutes from the Focus timer | Focus |
| phone_logs | Minutes per app per day | Focus, phone panel |
| notes | Notes, mistakes and plans | Subject page |
| marks | Exam marks | Progress |
| push_subscriptions | Devices that get reminders, 5 per student | Settings |
| push_sent | Reminders already sent, kept 14 days | Reminder run, phone save |

## Rules in the database

- Every study table has `user_id`, and every query filters by it.
- `subject_id` points to `(subjects.id, subjects.user_id)`, so a row can only use a subject of the same student.
- Deleting a `users` row deletes all study rows (cascade). The `allowed_emails` row stays, so the student can start again.
- A break has no subject. Every other slot has one.
- `study_sessions.client_id` is unique per student, so a retried save is not counted twice.
- Same day slots cannot overlap. This is checked in the backend with the user row locked.

## How rows fill up over time

One student, Nimali. Sample data, not a real student.

```mermaid
flowchart LR
  s1[1 Owner adds Gmail] --> s2[2 First login] --> s3[3 Setup] --> s4[4 Timetable] --> s5[5 Today and Focus] --> s6[6 Units and marks]
```

1. Owner runs `python -m scripts.students add nimali@gmail.com --days 365`

   allowed_emails

   | id | email | paid_on | expires_on | blocked |
   |---|---|---|---|---|
   | 1 | nimali@gmail.com | 2026-12-20 | 2027-12-20 | false |

2. Nimali logs in with Google

   users

   | id | allowed_email_id | google_sub | email | name | grade | setup_done |
   |---|---|---|---|---|---|---|
   | 7 | 1 | 1098...4471 | nimali@gmail.com | Nimali | null | false |

3. Setup: grade 13, exam date, subjects

   users: `grade = 13`, `exam_date = 2027-08-10`, `setup_done = true`

   subjects

   | id | user_id | name | target_mark | position |
   |---|---|---|---|---|
   | 31 | 7 | Physics | 75 | 0 |
   | 32 | 7 | Chemistry | 75 | 1 |
   | 33 | 7 | Combined Maths | 75 | 2 |

4. Timetable

   timetable_slots

   | id | user_id | subject_id | weekday | start_time | end_time | kind |
   |---|---|---|---|---|---|---|
   | 50 | 7 | 31 | 0 | 16:30 | 18:00 | self_study |
   | 51 | 7 | null | 0 | 18:00 | 18:15 | break |
   | 52 | 7 | 33 | 5 | 08:00 | 12:00 | tuition |

5. Monday on Today and Focus

   slot_checks, when she ticks slot 50

   | user_id | slot_id | day |
   |---|---|---|
   | 7 | 50 | 2026-12-28 |

   study_sessions, after Finish and save

   | id | user_id | subject_id | client_id | day | minutes |
   |---|---|---|---|---|---|
   | 900 | 7 | 31 | 3f2a...c1 | 2026-12-28 | 25 |

   phone_logs

   | user_id | day | app | minutes |
   |---|---|---|---|
   | 7 | 2026-12-28 | TikTok | 30 |

6. Units, notes and marks

   units

   | id | user_id | subject_id | name | status | revise_step | next_revise_on |
   |---|---|---|---|---|---|---|
   | 70 | 7 | 31 | Unit 4 | revise | 1 | 2026-12-29 |

   notes

   | id | user_id | subject_id | kind | title |
   |---|---|---|---|---|
   | 80 | 7 | 31 | mistake | Units in Q3 |

   marks

   | id | user_id | subject_id | exam_name | taken_on | mark |
   |---|---|---|---|---|---|
   | 95 | 7 | 31 | Term 1 | 2026-12-15 | 72 |

All of Nimali's rows carry `user_id = 7`. Delete my data removes user 7 and every row above except `allowed_emails` id 1.
