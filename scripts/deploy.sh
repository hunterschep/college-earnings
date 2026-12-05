#!/usr/bin/env bash
# Build the site and publish it to the S3 bucket and CloudFront distribution
# created by infra/site.yaml.
#
#   STACK=college-earnings SITE_URL=https://example.com scripts/deploy.sh
#
# Uses the AWS CLI with your current AWS_PROFILE. Create the stack first:
#   aws cloudformation deploy --region us-east-1 --stack-name college-earnings --template-file infra/site.yaml

set -euo pipefail

# The whole script is one function, read in full before it runs, so editing this file during a
# deploy (or switching branches) can't change what a running deploy does.
main() {
  STACK="${STACK:?Set STACK to the CloudFormation stack name}"
  : "${SITE_URL:?Set SITE_URL to the public URL, used for canonical links and the sitemap}"
  ROOT="$(cd "$(dirname "$0")/.." && pwd)"
  export AWS_REGION="${AWS_REGION:-us-east-1}" # region the stack was created in

  output() {
    aws cloudformation describe-stacks --stack-name "$STACK" \
      --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
  }

  # With the app stack deployed (scripts/deploy_app.sh), pages turn on sign-in and analytics.
  # Ads stay off unless PUBLIC_ADS=1 and the AdSense ids are set in the environment.
  if aws cloudformation describe-stacks --stack-name "${APP_STACK:-$STACK-app}" >/dev/null 2>&1; then
    export PUBLIC_ACCOUNTS=1 PUBLIC_ANALYTICS=1
  fi

  BUCKET="$(output BucketName)"
  DISTRIBUTION="$(output DistributionId)"
  echo "Deploying to s3://$BUCKET (distribution $DISTRIBUTION)"

  # Deploy exactly what is on main: build a clean checkout of origin/main, never the
  # working tree, so uncommitted edits, a stale local branch or a branch switch mid-build
  # can't leak into the site. ALLOW_UNMERGED=1 deploys the current HEAD instead.
  git -C "$ROOT" fetch --quiet origin main
  REF="origin/main"
  [[ "${ALLOW_UNMERGED:-}" == 1 ]] && REF="HEAD"
  # Always the same path: Astro hashes each component's file path into its island ids, so a
  # new temporary folder per deploy would change every page and re-upload the whole site.
  SRC="$ROOT/.deploy-src"
  git -C "$ROOT" worktree remove --force "$SRC" >/dev/null 2>&1 || rm -rf "$SRC"
  git -C "$ROOT" worktree prune
  trap 'git -C "$ROOT" worktree remove --force "$SRC" >/dev/null 2>&1 || true' EXIT
  git -C "$ROOT" worktree add --quiet --detach "$SRC" "$REF"
  echo "Building $REF at $(git -C "$SRC" rev-parse --short HEAD)"

  # Build output goes to a folder only this script uses; the upload deletes whatever the
  # build lacks, so it must never see a half-written or unrelated build.
  OUT="$ROOT/.deploy"
  rm -rf "$OUT"
  cd "$SRC/site"
  npm ci
  SITE_URL="$SITE_URL" npm run build -- --outDir "$OUT"

  # Sends only files whose content changed, with cache headers by path; see s3_sync.py.
  python3 "$ROOT/scripts/s3_sync.py" "$OUT" "$BUCKET"

  aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "/*" --query "Invalidation.Id" --output text
  echo "Deployed. CloudFront serves the new version within a few minutes."
}

main "$@"
