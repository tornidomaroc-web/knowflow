#!/usr/bin/env bash
# Prepares Google Cloud for the KnowFlow web app. The owner runs it in Cloud
# Shell (docs/store/CLOUD_RUN_MOVE.md). It may be run again at any time: what
# exists is left alone, and the last lines say what is still missing.
#
# It changes nothing outside Google Cloud, and it never presses Activate or
# Upgrade: on the trial credit nothing it makes can be charged.
set -euo pipefail

REGION=europe-west2
DOMAIN=tryknowflow.com
REPO=tornidomaroc-web/knowflow
REPO_ID=1208171548
OWNER_ID=270146266
WORKFLOW=.github/workflows/cloud-run-deploy.yml

# A browser receives the first four; the next two may stay empty (Enter). The
# last four are not secret either. All of them go in one entry.
PUBLIC_VALUES=(
  NEXT_PUBLIC_SUPABASE_URL NEXT_PUBLIC_SUPABASE_ANON_KEY NEXT_PUBLIC_PADDLE_CLIENT_TOKEN NEXT_PUBLIC_TURNSTILE_SITE_KEY
  NEXT_PUBLIC_PADDLE_ENV? NEXT_PUBLIC_SIGNUP_CHECK? PADDLE_ENV?
  PADDLE_PRO_PRICE_ID APPLE_SIWA_TEAM_ID APPLE_SIWA_KEY_ID
)
SECRETS=(
  SUPABASE_SERVICE_ROLE_KEY ANTHROPIC_API_KEY INGESTION_SERVICE_URL INGESTION_TOKEN
  PADDLE_API_KEY PADDLE_WEBHOOK_SECRET TURNSTILE_SECRET_KEY APPLE_SIWA_PRIVATE_KEY APPLE_IAP_SANDBOX_USER_IDS
)

say() { printf '\n== %s\n' "$*"; }
there() { "$@" >/dev/null 2>&1; }
# A permission or an API switched on a moment ago may take a minute to be seen.
again() { local n; for n in 1 2 3 4 5 6; do "$@" && return 0; echo "  not yet, trying again in 15 s ($n of 6)"; sleep 15; done; return 1; }

say "The trial account"
ACCOUNT=$(gcloud billing accounts list --filter=open=true --format='value(name.basename())')
if [ "$(printf '%s' "$ACCOUNT" | grep -c .)" != 1 ]; then
  echo "STOP: expected one open billing account, found: ${ACCOUNT:-none}. Finish the free trial sign-up first."; exit 1
fi
CURRENCY=$(gcloud billing accounts describe "$ACCOUNT" --format='value(currencyCode)')

say "The project"
P=$(gcloud projects list --filter='labels.app=knowflow-web AND lifecycleState=ACTIVE' --format='value(projectId)' | head -1)
if [ -z "$P" ]; then
  P="knowflow-web-$(date +%s | tail -c 7)"
  gcloud projects create "$P" --name="KnowFlow web" --labels=app=knowflow-web
fi
gcloud billing projects link "$P" --billing-account="$ACCOUNT" >/dev/null
gcloud config set project "$P" >/dev/null 2>&1
N=$(gcloud projects describe "$P" --format='value(projectNumber)')
gcloud services enable run.googleapis.com artifactregistry.googleapis.com secretmanager.googleapis.com iam.googleapis.com \
  iamcredentials.googleapis.com sts.googleapis.com compute.googleapis.com certificatemanager.googleapis.com billingbudgets.googleapis.com

say "Budget alerts (mail only: nothing here can stop the site)"
BUDGETS=$(again gcloud billing budgets list --billing-account="$ACCOUNT" --format='value(displayName)')
CREDIT=300
if [ "$CURRENCY" != USD ] && [ "$(grep -c '^knowflow-' <<< "$BUDGETS")" -lt 2 ]; then
  read -rp "The credit is shown in $CURRENCY. Type its amount (numbers only): " CREDIT
fi
if ! grep -qx knowflow-credit <<< "$BUDGETS"; then
  # The credit pays every bill, so a budget that counts credits stays at zero and never writes.
  again gcloud billing budgets create --billing-account="$ACCOUNT" --display-name=knowflow-credit --budget-amount="$CREDIT" \
    --credit-types-treatment=exclude-all-credits --start-date="$(date +%F)" --end-date="$(date -d '+90 days' +%F)" \
    --threshold-rule=percent=0.25 --threshold-rule=percent=0.5 --threshold-rule=percent=0.75 --threshold-rule=percent=0.9
fi
if ! grep -qx knowflow-month <<< "$BUDGETS"; then
  again gcloud billing budgets create --billing-account="$ACCOUNT" --display-name=knowflow-month --budget-amount="$((CREDIT / 3))" \
    --credit-types-treatment=exclude-all-credits --calendar-period=month --threshold-rule=percent=0.5 --threshold-rule=percent=1.0
fi

say "The place for the images, and the two identities"
if ! there gcloud artifacts repositories describe web --location=$REGION; then
  again gcloud artifacts repositories create web --repository-format=docker --location=$REGION
fi
KEEP=$(mktemp)
echo '[{"name":"keep","action":{"type":"Keep"},"mostRecentVersions":{"keepCount":10}},{"name":"old","action":{"type":"Delete"},"condition":{"olderThan":"7d"}}]' > "$KEEP"
gcloud artifacts repositories set-cleanup-policies web --location=$REGION --policy="$KEEP" --no-dry-run >/dev/null
RUN=kf-run@$P.iam.gserviceaccount.com
DEPLOY=kf-deploy@$P.iam.gserviceaccount.com
for a in kf-run kf-deploy; do there gcloud iam service-accounts describe "$a@$P.iam.gserviceaccount.com" || gcloud iam service-accounts create "$a"; done

say "GitHub may deploy without a key: this repository, main, this workflow, started by the owner"
there gcloud iam workload-identity-pools describe github --location=global || gcloud iam workload-identity-pools create github --location=global
there gcloud iam workload-identity-pools providers describe knowflow --location=global --workload-identity-pool=github || \
  again gcloud iam workload-identity-pools providers create-oidc knowflow --location=global --workload-identity-pool=github \
    --issuer-uri=https://token.actions.githubusercontent.com \
    --attribute-mapping=google.subject=assertion.sub,attribute.repository_id=assertion.repository_id \
    --attribute-condition="assertion.repository_id=='$REPO_ID' && assertion.actor_id=='$OWNER_ID' && assertion.event_name=='workflow_dispatch' && assertion.workflow_ref=='$REPO/$WORKFLOW@refs/heads/main'"
again gcloud iam service-accounts add-iam-policy-binding "$DEPLOY" --role=roles/iam.workloadIdentityUser \
  --member="principalSet://iam.googleapis.com/projects/$N/locations/global/workloadIdentityPools/github/attribute.repository_id/$REPO_ID" >/dev/null
again gcloud iam service-accounts add-iam-policy-binding "$RUN" --role=roles/iam.serviceAccountUser --member="serviceAccount:$DEPLOY" >/dev/null
again gcloud projects add-iam-policy-binding "$P" --role=roles/run.developer --member="serviceAccount:$DEPLOY" --condition=None >/dev/null
gcloud artifacts repositories add-iam-policy-binding web --location=$REGION --role=roles/artifactregistry.writer --member="serviceAccount:$DEPLOY" >/dev/null

say "The values (from Vercel: Settings, Environment Variables, Production). Nothing you type is shown or kept in this window."
has() { there gcloud secrets versions describe latest --secret="$1"; }
keep() { # the value on standard input
  there gcloud secrets describe "$1" || gcloud secrets create "$1" --replication-policy=user-managed --locations=$REGION </dev/null >/dev/null
  gcloud secrets versions add "$1" --data-file=- >/dev/null
}
may_read() { # name, who
  again gcloud secrets add-iam-policy-binding "$1" --role=roles/secretmanager.secretAccessor --member="serviceAccount:$2" >/dev/null
  echo "  $1 is kept"
}
ask() { # name; sets VALUE. A private key is several lines and ends with its own END line.
  local line
  VALUE=
  printf '  %s: ' "$1"
  IFS= read -rs VALUE
  if [[ $VALUE == -----BEGIN* && $VALUE != *-----END* ]]; then
    while IFS= read -rs line; do VALUE+=$'\n'$line; [[ $line == -----END* ]] && break; done
  fi
  VALUE=${VALUE%$'\r'}
  echo " (${#VALUE} characters)"
}
if ! has web-public-env; then
  ALL=
  for n in "${PUBLIC_VALUES[@]}"; do
    while ask "${n%\?}"; do
      if [[ -n $VALUE || $n == *\? ]]; then break; fi
      echo "  ${n} is needed."
    done
    [ -z "$VALUE" ] || ALL+="${n%\?}=$VALUE"$'\n'
  done
  printf '%s' "$ALL" | keep web-public-env
fi
may_read web-public-env "$DEPLOY"
for n in "${SECRETS[@]}"; do
  if ! has "$n"; then
    VALUE=; while [ -z "$VALUE" ]; do ask "$n"; done
    printf '%s' "$VALUE" | keep "$n"
  fi
  may_read "$n" "$RUN"
done
unset VALUE ALL

say "The service, with Google's sample page until the first deploy"
there gcloud run services describe web --region=$REGION || \
  again gcloud run deploy web --region=$REGION --image=us-docker.pkg.dev/cloudrun/container/hello --service-account="$RUN" --no-invoker-iam-check --max=1 --quiet
# A sign-in link's one-time code is in its address, and Google logs addresses.
gcloud logging sinks describe _Default --format='value(exclusions.name)' | grep -q sign-in-links || \
  gcloud logging sinks update _Default --add-exclusion='name=sign-in-links,filter=httpRequest.requestUrl:"/api/auth/callback"' >/dev/null

say "The address and its certificate"
there gcloud certificate-manager dns-authorizations describe kf-dns || again gcloud certificate-manager dns-authorizations create kf-dns --domain=$DOMAIN --type=PER_PROJECT_RECORD
PROOF=$(gcloud certificate-manager dns-authorizations describe kf-dns --format='value(dnsResourceRecord.name)')
WANT=$(gcloud certificate-manager dns-authorizations describe kf-dns --format='value(dnsResourceRecord.data)')
g() { gcloud compute "$@" --global; }
there g addresses describe kf-ip || again g addresses create kf-ip --network-tier=PREMIUM --ip-version=IPV4
there gcloud compute network-endpoint-groups describe kf-neg --region=$REGION || gcloud compute network-endpoint-groups create kf-neg --region=$REGION --network-endpoint-type=serverless --cloud-run-service=web
there g backend-services describe kf-web || g backend-services create kf-web --load-balancing-scheme=EXTERNAL_MANAGED
[ -n "$(g backend-services describe kf-web --format='value(backends[0].group)')" ] || g backend-services add-backend kf-web --network-endpoint-group=kf-neg --network-endpoint-group-region=$REGION
# As Vercel answers today: www goes to the bare name (307), http to https (308).
MAPS=$(mktemp -d)
cat > "$MAPS/https.yaml" <<Y
name: kf-https
defaultService: https://www.googleapis.com/compute/v1/projects/$P/global/backendServices/kf-web
hostRules:
- hosts: [www.$DOMAIN]
  pathMatcher: www
pathMatchers:
- name: www
  defaultUrlRedirect: {hostRedirect: $DOMAIN, httpsRedirect: true, redirectResponseCode: TEMPORARY_REDIRECT, stripQuery: false}
Y
cat > "$MAPS/http.yaml" <<Y
name: kf-http
defaultUrlRedirect: {httpsRedirect: true, redirectResponseCode: PERMANENT_REDIRECT, stripQuery: false}
Y
for m in https http; do there g url-maps describe kf-$m || g url-maps import kf-$m --source="$MAPS/$m.yaml" --quiet; done
there g target-http-proxies describe kf-http || g target-http-proxies create kf-http --url-map=kf-http
there g forwarding-rules describe kf-80 || g forwarding-rules create kf-80 --load-balancing-scheme=EXTERNAL_MANAGED --network-tier=PREMIUM --address=kf-ip --target-http-proxy=kf-http --ports=80
# Google does not ask again for a certificate it gave up on, so it is asked only
# once its record can be read by everyone.
CERT='not asked for yet: enter the DNS record below, wait 10 minutes, run this again'
if curl -s -m 20 "https://dns.google/resolve?type=CNAME&name=$PROOF" | grep -qiF "${WANT%.}"; then
there gcloud certificate-manager certificates describe kf-cert || gcloud certificate-manager certificates create kf-cert --domains="$DOMAIN,*.$DOMAIN" --dns-authorizations=kf-dns
there gcloud certificate-manager maps describe kf-certs || gcloud certificate-manager maps create kf-certs
there gcloud certificate-manager maps entries describe kf-apex --map=kf-certs || gcloud certificate-manager maps entries create kf-apex --map=kf-certs --certificates=kf-cert --hostname=$DOMAIN
there gcloud certificate-manager maps entries describe kf-www --map=kf-certs || gcloud certificate-manager maps entries create kf-www --map=kf-certs --certificates=kf-cert --hostname=www.$DOMAIN
there g target-https-proxies describe kf-https || g target-https-proxies create kf-https --url-map=kf-https --certificate-map=kf-certs
there g forwarding-rules describe kf-443 || g forwarding-rules create kf-443 --load-balancing-scheme=EXTERNAL_MANAGED --network-tier=PREMIUM --address=kf-ip --target-https-proxy=kf-https --ports=443
CERT=$(gcloud certificate-manager certificates describe kf-cert --format='value(managed.state)')
fi

IP=$(g addresses describe kf-ip --format='value(address)')
# Through Google's address, before any name points there: must be our callback, going to our own login page.
SEEN=$(curl -s -o /dev/null -m 20 -w '%{http_code} %{redirect_url}' --resolve "$DOMAIN:443:$IP" "https://$DOMAIN/api/auth/callback?error=access_denied" || true)
say "DONE. Copy these"
echo "GitHub variable  GCP_PROJECT_ID      $P"
echo "GitHub variable  GCP_PROJECT_NUMBER  $N"
gcloud certificate-manager dns-authorizations describe kf-dns --format='value[separator="  "](dnsResourceRecord.type,dnsResourceRecord.name,dnsResourceRecord.data)' | sed 's/^/DNS record       /'
echo "DNS address      A  $DOMAIN and www  $IP   (only on the day of the switch)"
echo "Temporary site   $(gcloud run services describe web --region=$REGION --format='value(status.url)')"
echo "Certificate      $CERT   (ACTIVE is needed for the switch; FAILED: stop and ask Claude)"
if [ "$CERT" = ACTIVE ] && [ "$SEEN" = "307 https://$DOMAIN/login" ]; then echo "READY TO SWITCH  yes"; else echo "READY TO SWITCH  no   (certificate $CERT; the callback answered: $SEEN)"; fi
