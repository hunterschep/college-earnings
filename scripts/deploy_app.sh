#!/usr/bin/env bash
# Build the API (api/) and deploy the app stack (infra/app.yaml), then point the site stack's
# /api/* behavior at it. Run scripts/deploy.sh afterwards to publish pages that use it.
#
#   STACK=college-earnings SITE_URL=https://example.com scripts/deploy_app.sh
#
# Optional sign-in providers, kept from the last deploy when unset:
#   GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, MICROSOFT_CLIENT_ID, MICROSOFT_CLIENT_SECRET, EMAIL_SENDER_ARN

set -euo pipefail

# The whole script is one function, read in full before it runs, so editing this file during a
# deploy (or switching branches) can't change what a running deploy does.
main() {
  STACK="${STACK:?Set STACK to the site stack name}"
  APP_STACK="${APP_STACK:-$STACK-app}"
  : "${SITE_URL:?Set SITE_URL to the public site URL}"
  ROOT="$(cd "$(dirname "$0")/.." && pwd)"
  export AWS_REGION="${AWS_REGION:-us-east-1}"

  # Build exactly what is on main (see deploy.sh); ALLOW_UNMERGED=1 uses the current HEAD.
  git -C "$ROOT" fetch --quiet origin main
  REF="origin/main"
  [[ "${ALLOW_UNMERGED:-}" == 1 ]] && REF="HEAD"
  SRC="$(mktemp -d)"
  trap 'git -C "$ROOT" worktree remove --force "$SRC" >/dev/null 2>&1 || true' EXIT
  git -C "$ROOT" worktree add --quiet --detach "$SRC" "$REF"
  SHA="$(git -C "$SRC" rev-parse --short HEAD)"
  echo "Building the API at $SHA"
  (cd "$SRC/api" && npm ci --no-audit --no-fund && npm run build)
  (cd "$SRC/api/dist" && zip -q -X "$SRC/api.zip" handler.mjs handler.mjs.map)

  # The bundle bucket is private and only holds API builds.
  ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
  BUCKET="college-earnings-artifacts-$ACCOUNT"
  if ! aws s3api head-bucket --bucket "$BUCKET" 2>/dev/null; then
    aws s3api create-bucket --bucket "$BUCKET" >/dev/null
    aws s3api put-public-access-block --bucket "$BUCKET" \
      --public-access-block-configuration BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  fi
  KEY="api/$SHA-$(shasum -a 256 "$SRC/api.zip" | cut -c1-12).zip"
  aws s3 cp --quiet "$SRC/api.zip" "s3://$BUCKET/$KEY"

  PARAMS=("SiteUrl=$SITE_URL" "CodeBucket=$BUCKET" "CodeKey=$KEY")
  [[ -n "${GOOGLE_CLIENT_ID:-}" ]] && PARAMS+=("GoogleClientId=$GOOGLE_CLIENT_ID" "GoogleClientSecret=${GOOGLE_CLIENT_SECRET:?}")
  [[ -n "${MICROSOFT_CLIENT_ID:-}" ]] && PARAMS+=("MicrosoftClientId=$MICROSOFT_CLIENT_ID" "MicrosoftClientSecret=${MICROSOFT_CLIENT_SECRET:?}")
  [[ -n "${EMAIL_SENDER_ARN:-}" ]] && PARAMS+=("EmailSenderArn=$EMAIL_SENDER_ARN")
  aws cloudformation deploy --stack-name "$APP_STACK" --template-file "$SRC/infra/app.yaml" \
    --capabilities CAPABILITY_IAM --no-fail-on-empty-changeset --parameter-overrides "${PARAMS[@]}"

  app_output() {
    aws cloudformation describe-stacks --stack-name "$APP_STACK" --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
  }
  aws cloudformation deploy --stack-name "$STACK" --template-file "$SRC/infra/site.yaml" --no-fail-on-empty-changeset \
    --parameter-overrides "ApiDomain=$(app_output ApiDomain)" "ApiOriginSecret=$(app_output OriginSecret)"
  echo "App deployed. Sign-in: $(app_output AuthDomain)"
}

main "$@"
