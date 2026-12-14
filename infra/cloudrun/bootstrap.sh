#!/usr/bin/env bash
# One-time preparation of a Google Cloud project for apps/api (D19). Idempotent: run
# it again after a change and it only creates what is missing.
#
#   ./infra/cloudrun/bootstrap.sh <project-id> [alert-email]
#
# Needs: gcloud authenticated as an Owner of the project (`gcloud auth login`), and a
# billing account already attached to the project. It never reads or writes a
# secret VALUE: the six secrets per stage are created empty, and the user adds the
# values afterwards (console, or `gcloud secrets versions add <name> --data-file=-`).
#
# What it sets up, in order:
#   1. APIs                          6. Workload Identity Federation for GitHub Actions (no keys)
#   2. Artifact Registry `remonta`   7. Log-based metrics the alerts read
#   3. Runtime service accounts      8. 90-day log retention
#   4. Empty secrets + accessor      9. Alert notification channel and policies per stage (apply-alerts.sh)
#   5. Deploy service account       10. Prints the three GitHub repository variables
#                                   11. Photo buckets, their IAM, audit logs and metrics (U3)
set -euo pipefail

PROJECT="${1:?usage: bootstrap.sh <project-id> [alert-email]}"
EMAIL="${2:-support@remontaservices.com.au}"
REGION=australia-southeast1
GITHUB_REPO=remontasupport/remontamarketplace
REGISTRY=remonta
DEPLOY_SA_ID=github-deploy
POOL=github
PROVIDER=remontamarketplace
here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# The stage tables and helpers shared with apply-alerts.sh (lib.sh is kept in step with
# infra/lib/stages.ts; the test suite checks the names there).
# shellcheck source=lib.sh
source "$here/lib.sh"
SECRETS=(AUTH_DATABASE_URL RECAPTCHA_SECRET_KEY RESEND_API_KEY IP_HASH_SECRET BLOB_READ_WRITE_TOKEN N8N_REGISTRATION_WEBHOOK_URL N8N_SERVICE_REQUEST_WEBHOOK_URL N8N_WORKER_PROFILE_WEBHOOK_URL N8N_JOB_APPLY_WEBHOOK_URL ANTHROPIC_API_KEY API_TOKEN_SECRET API_TOKEN_SECRET_PREVIOUS)

gcloud config set project "$PROJECT" >/dev/null
PROJECT_NUMBER=$(gcloud projects describe "$PROJECT" --format='value(projectNumber)')
DEPLOY_SA="$DEPLOY_SA_ID@$PROJECT.iam.gserviceaccount.com"

say "1. APIs"
gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com \
  iam.googleapis.com iamcredentials.googleapis.com sts.googleapis.com monitoring.googleapis.com \
  logging.googleapis.com cloudresourcemanager.googleapis.com

say "2. Artifact Registry $REGISTRY ($REGION), newest 20 tagged images kept"
exists gcloud artifacts repositories describe "$REGISTRY" --location="$REGION" ||
  gcloud artifacts repositories create "$REGISTRY" --repository-format=docker --location="$REGION" --description="apps/api images (tag = git sha)"
gcloud artifacts repositories set-cleanup-policies "$REGISTRY" --location="$REGION" --policy="$here/registry-cleanup.json" --no-dry-run >/dev/null

for STAGE in "${STAGES[@]}"; do
  SVC=$(service_for "$STAGE")
  RUN_SA="$SVC-run@$PROJECT.iam.gserviceaccount.com"
  say "3. Runtime service account for $STAGE: $RUN_SA (no roles; it may only read its secrets)"
  exists gcloud iam service-accounts describe "$RUN_SA" ||
    gcloud iam service-accounts create "$SVC-run" --display-name="apps/api $STAGE runtime"

  say "4. Secrets for $STAGE (empty; add values afterwards)"
  for NAME in "${SECRETS[@]}"; do
    S="$SVC-$NAME"
    exists gcloud secrets describe "$S" ||
      gcloud secrets create "$S" --replication-policy=user-managed --locations="$REGION" --labels="remonta-stage=$STAGE"
    gcloud secrets add-iam-policy-binding "$S" --member="serviceAccount:$RUN_SA" --role=roles/secretmanager.secretAccessor >/dev/null
  done

  # The api token's previous secret (U1): always mounted, so it must hold a value. A random
  # value nobody keeps is as good as no key; a rotation replaces it with the old current
  # value (infra/README.md). Seeded once; never overwritten here.
  say "4b. Seed $SVC-API_TOKEN_SECRET_PREVIOUS with a throwaway value (only if it has none)"
  exists gcloud secrets versions describe latest --secret="$SVC-API_TOKEN_SECRET_PREVIOUS" ||
    openssl rand -base64 32 | gcloud secrets versions add "$SVC-API_TOKEN_SECRET_PREVIOUS" --data-file=- >/dev/null
done

say "5. Deploy service account $DEPLOY_SA (Cloud Run admin, registry writer, may act as the runtime accounts)"
exists gcloud iam service-accounts describe "$DEPLOY_SA" ||
  gcloud iam service-accounts create "$DEPLOY_SA_ID" --display-name="GitHub Actions deploy (apps/api)"
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$DEPLOY_SA" --role=roles/run.admin --condition=None >/dev/null
gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$DEPLOY_SA" --role=roles/artifactregistry.writer --condition=None >/dev/null
for STAGE in "${STAGES[@]}"; do
  gcloud iam service-accounts add-iam-policy-binding "$(service_for "$STAGE")-run@$PROJECT.iam.gserviceaccount.com" \
    --member="serviceAccount:$DEPLOY_SA" --role=roles/iam.serviceAccountUser >/dev/null
  # The deploy workflow runs `prisma migrate deploy` against the stage's database before it
  # replaces the service (worker-profile-api U2): the deploy account reads that one secret.
  gcloud secrets add-iam-policy-binding "$(service_for "$STAGE")-AUTH_DATABASE_URL" \
    --member="serviceAccount:$DEPLOY_SA" --role=roles/secretmanager.secretAccessor >/dev/null
done

say "6. Workload Identity Federation: GitHub Actions on $GITHUB_REPO main may act as $DEPLOY_SA"
exists gcloud iam workload-identity-pools describe "$POOL" --location=global ||
  gcloud iam workload-identity-pools create "$POOL" --location=global --display-name="GitHub Actions"
exists gcloud iam workload-identity-pools providers describe "$PROVIDER" --workload-identity-pool="$POOL" --location=global ||
  gcloud iam workload-identity-pools providers create-oidc "$PROVIDER" --workload-identity-pool="$POOL" --location=global \
    --display-name="GitHub $PROVIDER" --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition="assertion.repository == '$GITHUB_REPO' && assertion.ref == 'refs/heads/main'"
gcloud iam service-accounts add-iam-policy-binding "$DEPLOY_SA" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/attribute.repository/$GITHUB_REPO" >/dev/null

say "7. Log-based metrics (the service's pino JSON lands in jsonPayload)"
metric() { exists gcloud logging metrics describe "$1" || gcloud logging metrics create "$1" --description="$2" --log-filter="$3"; }
metric remonta-api-outbox-dead-letter "an outbox event exhausted its retries" 'resource.type="cloud_run_revision" AND jsonPayload.alert="outbox-dead-letter"'
metric remonta-api-completion-sync-failed "a completion-sync run failed (onboarding-tour C1)" 'resource.type="cloud_run_revision" AND jsonPayload.alert="completion-sync-failed"'
metric remonta-api-request-failed "a 500 from apps/api" 'resource.type="cloud_run_revision" AND jsonPayload.msg="request failed"'
metric remonta-api-will-not-start "apps/api refused to start (configuration or contract problem)" 'resource.type="cloud_run_revision" AND "apps/api will not start"'
metric remonta-api-auth-failed "an api token was rejected (U1: missing, malformed, bad-signature, expired, ...)" 'resource.type="cloud_run_revision" AND jsonPayload.auth="rejected" AND jsonPayload.reason:*'

say "8. Log retention 90 days (project _Default bucket)"
gcloud logging buckets update _Default --location=global --retention-days=90 >/dev/null

say "9. Alerts to $EMAIL (monitoring/*.json applied by apply-alerts.sh: created, updated or unchanged)"
for STAGE in "${STAGES[@]}"; do
  bash "$here/apply-alerts.sh" "$STAGE" --project "$PROJECT" --email "$EMAIL"
done

say "11. Photo buckets (U3): regional, uniform access, private (photos leave it for Vercel Blob; service documents stay under documents/, U3b), staging/ expires after a day"
gcloud services enable storage.googleapis.com >/dev/null
for STAGE in "${STAGES[@]}"; do
  B=$(bucket_for "$STAGE")
  RUN_SA="$(service_for "$STAGE")-run@$PROJECT.iam.gserviceaccount.com"
  if exists gcloud storage buckets describe "gs://$B"; then
    echo "   exists:  gs://$B"
  else
    gcloud storage buckets create "gs://$B" --location="$REGION" --uniform-bucket-level-access --no-public-access-prevention \
      --soft-delete-duration=7d >/dev/null
    echo "   created: gs://$B"
  fi
  # Settings that `create` does not take (labels) or that may change later (lifecycle, CORS): always applied.
  # Nothing in the bucket is ever public: uploads land under staging/ and leave once processed.
  # (Domain restricted sharing in this organisation forbids allUsers grants anyway, 2026-10-05.)
  gcloud storage buckets update "gs://$B" --lifecycle-file="$here/storage/lifecycle.json" --cors-file="$here/storage/cors.$STAGE.json" \
    --public-access-prevention --update-labels="remonta-project=remonta,remonta-service=api,remonta-stage=$STAGE" >/dev/null
  # An earlier revision of this step created a managed folder workers/ for a public grant; remove it if present.
  exists gcloud storage managed-folders describe "gs://$B/workers/" && gcloud storage managed-folders delete "gs://$B/workers/" --quiet >/dev/null 2>&1 || true
  gcloud storage buckets add-iam-policy-binding "gs://$B" --member="serviceAccount:$RUN_SA" --role=roles/storage.objectUser >/dev/null
  # Tickets are signed through IAM signBlob with the runtime account itself (no key file).
  gcloud iam service-accounts add-iam-policy-binding "$RUN_SA" --member="serviceAccount:$RUN_SA" --role=roles/iam.serviceAccountTokenCreator >/dev/null
done
# Data-access audit logs for Cloud Storage writes: who created or deleted which object (SECURITY-13/14).
POLICY=$(mktemp)
gcloud projects get-iam-policy "$PROJECT" --format=json >"$POLICY"
node -e '
  const fs = require("fs"); const p = JSON.parse(fs.readFileSync(process.argv[1], "utf8"))
  p.auditConfigs = p.auditConfigs || []
  let s = p.auditConfigs.find((c) => c.service === "storage.googleapis.com")
  if (!s) { s = { service: "storage.googleapis.com", auditLogConfigs: [] }; p.auditConfigs.push(s) }
  if (!s.auditLogConfigs.some((c) => c.logType === "DATA_WRITE")) s.auditLogConfigs.push({ logType: "DATA_WRITE" })
  fs.writeFileSync(process.argv[1], JSON.stringify(p))
' "$POLICY"
gcloud projects set-iam-policy "$PROJECT" "$POLICY" >/dev/null && rm -f "$POLICY"
echo "   audit: storage.googleapis.com DATA_WRITE"
metric remonta-api-photo-rejected "a sign-up photo was rejected at confirm (size, bytes or type)" 'resource.type="cloud_run_revision" AND jsonPayload.msg="photo-rejected"'
metric remonta-api-photo-processing-fallback "a sign-up photo could not be processed and was stored as uploaded" 'resource.type="cloud_run_revision" AND jsonPayload.msg="photo-processing-fallback"'

say "10. GitHub repository VARIABLES (Settings -> Secrets and variables -> Actions -> Variables)"
cat <<EOF
GCP_PROJECT_ID=$PROJECT
GCP_WORKLOAD_IDENTITY_PROVIDER=projects/$PROJECT_NUMBER/locations/global/workloadIdentityPools/$POOL/providers/$PROVIDER
GCP_DEPLOY_SERVICE_ACCOUNT=$DEPLOY_SA

Next (per stage, before its first deploy): add the secret values (the token pair included) --
  for each of ${SECRETS[*]}:
    printf '%s' '<value>' | gcloud secrets versions add remonta-api-staging-<NAME> --data-file=-
Then merge to main: deploy-api deploys STAGING. Production is a promotion (workflow_dispatch).
EOF
