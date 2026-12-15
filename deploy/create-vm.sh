#!/usr/bin/env bash
set -euo pipefail
# Run only after selecting a billing-enabled project and approving its cost budget.
: "${PROJECT_ID:?Set PROJECT_ID to the intended Google Cloud project}"
ZONE="${ZONE:-us-central1-a}"
INSTANCE="${INSTANCE:-tripsplit-vm}"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
gcloud services enable compute.googleapis.com --project "$PROJECT_ID"
gcloud compute firewall-rules describe tripsplit-allow-web --project "$PROJECT_ID" >/dev/null 2>&1 || \
gcloud compute firewall-rules create tripsplit-allow-web --project "$PROJECT_ID" --network default \
    --direction INGRESS --action ALLOW --rules tcp:80,tcp:443 --source-ranges 0.0.0.0/0 --target-tags tripsplit-web
identity_args=(--no-service-account --no-scopes)
if [ -n "${SERVICE_ACCOUNT:-}" ]; then identity_args=(--service-account "$SERVICE_ACCOUNT" --scopes cloud-platform); fi
gcloud compute instances create "$INSTANCE" --project "$PROJECT_ID" --zone "$ZONE" \
    --machine-type e2-micro --image-family ubuntu-2404-lts-amd64 --image-project ubuntu-os-cloud \
    --boot-disk-size 30GB --boot-disk-type pd-standard --tags tripsplit-web \
    "${identity_args[@]}" --metadata-from-file "startup-script=$SCRIPT_DIR/startup.sh"
gcloud compute instances describe "$INSTANCE" --project "$PROJECT_ID" --zone "$ZONE" \
    --format='get(networkInterfaces[0].accessConfigs[0].natIP)'
