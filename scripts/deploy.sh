#!/usr/bin/env bash
# Build the site and publish it to the S3 bucket and CloudFront distribution
# created by infra/site.yaml.
#
#   STACK=college-earnings SITE_URL=https://example.com scripts/deploy.sh
#
# Uses the AWS CLI with your current AWS_PROFILE. Create the stack first:
#   aws cloudformation deploy --region us-east-1 --stack-name college-earnings --template-file infra/site.yaml

set -euo pipefail

STACK="${STACK:?Set STACK to the CloudFormation stack name}"
: "${SITE_URL:?Set SITE_URL to the public URL, used for canonical links and the sitemap}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
export AWS_REGION="${AWS_REGION:-us-east-1}" # region the stack was created in

output() {
  aws cloudformation describe-stacks --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}

BUCKET="$(output BucketName)"
DISTRIBUTION="$(output DistributionId)"
echo "Deploying to s3://$BUCKET (distribution $DISTRIBUTION)"

cd "$ROOT/site"
npm ci
SITE_URL="$SITE_URL" npm run build

# Hashed assets never change; pages and data refresh on every deploy.
aws s3 sync dist/_astro "s3://$BUCKET/_astro" --cache-control "public,max-age=31536000,immutable"
aws s3 sync dist/fonts "s3://$BUCKET/fonts" --cache-control "public,max-age=2592000"
aws s3 sync dist "s3://$BUCKET" --delete --exclude "_astro/*" --exclude "fonts/*" --cache-control "public,max-age=300,s-maxage=86400"
# Browsers must not keep a 404: a page fetched mid-deploy would stay broken for minutes.
aws s3 cp dist/404.html "s3://$BUCKET/404.html" --content-type "text/html; charset=utf-8" --cache-control "public,max-age=0,s-maxage=60"

aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION" --paths "/*" --query "Invalidation.Id" --output text
echo "Deployed. CloudFront serves the new version within a few minutes."
