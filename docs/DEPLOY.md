# Deploy pipeline

The pipeline deploys main to production. No secrets go in this file.

| File | Does |
|---|---|
| `.github/workflows/deploy.yml` | Starts on a PR or a merge, runs backend then frontend |
| `.github/workflows/deploy-backend.yml` | Backend tests, migration, Cloud Run |
| `.github/workflows/deploy-frontend.yml` | Frontend tests and build, Cloudflare Pages |

GitHub only reads files directly in `.github/workflows/`, so they cannot go in a subfolder.

## What it does

On every PR to main it runs the tests only.

When a PR is merged (a push to main) it runs:

1. Backend tests against a Postgres 17 container, after `alembic upgrade head` on it
2. Frontend tests and build
3. `alembic upgrade head` on Neon with the direct string
4. Deploy the backend to Cloud Run, then check `/api/health`
5. Deploy the frontend to Cloudflare Pages, then check the site and `/api/health` through the proxy

If a step fails, the steps after it do not run. It can also be started by hand from the Actions tab.

Until the `GCP_PROJECT_ID` variable is set (step 7 below), a merge runs the tests only and skips steps 3 to 5.

## One time setup

Do these once, in this order. Use a bash shell (Git Bash or Cloud Shell on Windows).

### 1. Google login

Follow section 2 of `docs/LAUNCH.md`. Keep the client ID for later.

### 2. Neon

1. Create a project in AWS Singapore.
2. Copy the pooled string (host has `-pooler`) and the direct string (no `-pooler`).
3. In both, change `postgresql://` to `postgresql+psycopg://`.

The pipeline runs the migrations. CI tests use their own container, not Neon.

### 3. Google Cloud project

```bash
PROJECT_ID=your-project-id
REPO=chala2001/paadam
gcloud auth login
gcloud config set project $PROJECT_ID
PN=$(gcloud projects describe $PROJECT_ID --format='value(projectNumber)')

gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com secretmanager.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com
```

Set a budget alert at $1 in Billing, Budgets and alerts.

### 4. Secrets for Cloud Run

```bash
# Paste the Neon pooled string, then Enter
read -rs V && printf '%s' "$V" | gcloud secrets create DATABASE_URL --data-file=-; unset V
openssl rand -base64 48 | tr -d '\n' | gcloud secrets create SESSION_SECRET --data-file=-

RUNTIME_SA=$PN-compute@developer.gserviceaccount.com
for S in DATABASE_URL SESSION_SECRET; do
  gcloud secrets add-iam-policy-binding $S \
    --member=serviceAccount:$RUNTIME_SA --role=roles/secretmanager.secretAccessor
done
gcloud projects add-iam-policy-binding $PROJECT_ID \
  --member=serviceAccount:$RUNTIME_SA --role=roles/run.builder
```

### 5. Deploy account for GitHub

GitHub logs in to Google without a key file (Workload Identity Federation). Only main of this repository can use it.

```bash
gcloud iam service-accounts create github-deploy
DEPLOY_SA=github-deploy@$PROJECT_ID.iam.gserviceaccount.com

for R in roles/run.admin roles/cloudbuild.builds.editor roles/artifactregistry.admin \
         roles/storage.admin roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding $PROJECT_ID \
    --member=serviceAccount:$DEPLOY_SA --role=$R
done
gcloud iam service-accounts add-iam-policy-binding $RUNTIME_SA \
  --member=serviceAccount:$DEPLOY_SA --role=roles/iam.serviceAccountUser

gcloud iam workload-identity-pools create github --location=global
gcloud iam workload-identity-pools providers create-oidc paadam \
  --location=global --workload-identity-pool=github \
  --issuer-uri=https://token.actions.githubusercontent.com \
  --attribute-mapping=google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref \
  --attribute-condition="assertion.repository=='$REPO' && assertion.ref=='refs/heads/main'"

gcloud iam service-accounts add-iam-policy-binding $DEPLOY_SA \
  --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PN/locations/global/workloadIdentityPools/github/attribute.repository/$REPO"

echo "GCP_WORKLOAD_IDENTITY_PROVIDER=projects/$PN/locations/global/workloadIdentityPools/github/providers/paadam"
echo "GCP_DEPLOY_SERVICE_ACCOUNT=$DEPLOY_SA"
echo "API_ORIGIN=https://paadam-api-$PN.asia-southeast1.run.app"
```

Keep the three printed lines for the next steps.

### 6. Cloudflare Pages

Create the project as Direct Upload. A project made from the Git connection cannot be deployed by the pipeline, and it would deploy before the backend.

```bash
npx wrangler login
npx wrangler pages project create paadam --production-branch=main
```

Then in the Cloudflare dashboard:

1. Pages project, Settings, Variables: add `API_ORIGIN` with the value printed in step 5, for Production.
2. My Profile, API Tokens: create a token with Account, Cloudflare Pages, Edit.
3. Copy the Account ID from the Workers and Pages overview.
4. Add `https://<project>.pages.dev` to the Google client's JavaScript origins.

If the name `paadam` is taken, pick another and use it below.

### 7. GitHub settings

The repository owner does this. It needs admin rights.

Settings, Environments: create `production`. Optional: add a required reviewer so each deploy waits for a click.

In the `production` environment, add secrets:

| Secret | Value |
|---|---|
| `MIGRATION_DATABASE_URL` | Neon direct string |
| `CLOUDFLARE_API_TOKEN` | token from step 6 |

Settings, Secrets and variables, Actions, Variables tab, add repository variables:

| Variable | Value |
|---|---|
| `GCP_PROJECT_ID` | the project ID |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | printed in step 5 |
| `GCP_DEPLOY_SERVICE_ACCOUNT` | printed in step 5 |
| `GOOGLE_CLIENT_ID` | the Google client ID |
| `CLOUDFLARE_ACCOUNT_ID` | from step 6 |
| `CLOUDFLARE_PAGES_PROJECT` | `paadam` or the name you used |

### 8. First deploy

1. Merge a PR to main, or run Deploy by hand from the Actions tab.
2. Watch each job go green.
3. Set the Artifact Registry cleanup policy from step 4 of spec section 12. The repository exists only after the first deploy.

## Each release

- Take a backup first if the PR has a migration (section 5 of `docs/LAUNCH.md`). The pipeline does not take backups, because the dump has student data.
- A migration must also work with the old backend, because it runs before the new backend is live.
- After the pipeline is green, do the manual check in section 7 of `docs/LAUNCH.md`.

## When it fails

- Tests: fix on a branch and open a new PR. Nothing was deployed.
- Migrate: nothing was deployed. Read the log, fix, merge again.
- Deploy backend with permission denied: the log names the missing permission. Add that role to `github-deploy`.
- Deploy frontend: the backend is already live with the old frontend. Fix and run Deploy again by hand.
