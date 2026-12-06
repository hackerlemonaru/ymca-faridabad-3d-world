#!/usr/bin/env bash
# Ship the current build to BOTH production targets, and verify each one is actually serving
# the bundle that was just built. This exists because "I deployed it" and "the live site is
# running the new code" are different claims, and only the second one matters.
#
#   bash tools/deploy_both.sh
#
# Targets:
#   1. Hugging Face Space  -> https://ymca.aryandevv.space        (canonical production)
#   2. Vercel project      -> https://ymca-3d-world.vercel.app    (mirror; the custom domain
#      moves here once the Cloudflare DNS record is pointed at cname.vercel-dns.com)
set -uo pipefail
cd "$(dirname "$0")/.."

say() { printf '\033[1m%s\033[0m\n' "$*"; }

say "1/4 build"
npm run build >/dev/null 2>&1 || { echo "BUILD FAILED"; npm run build; exit 1; }
LOCAL_JS=$(grep -o 'assets/index-[A-Za-z0-9_-]*\.js' dist/index.html | head -1)
echo "   built $LOCAL_JS"

say "2/4 deploy -> Hugging Face Space"
bash tools/hf_space_deploy.sh 2>&1 | tail -4

say "3/4 deploy -> Vercel (prebuilt dist, assets included)"
TOKEN=$(cat /home/user/.secrets.d/vercel.token)
STAGE=$(mktemp -d)
cp -r dist/* "$STAGE"/
( cd "$STAGE" && npx --yes vercel@latest deploy . --prod --yes \
    --token "$TOKEN" --project ymca-3d-world --archive=tgz 2>&1 | tail -3 )
rm -rf "$STAGE"

say "4/4 verify both are serving $LOCAL_JS"
for host in https://ymca.aryandevv.space https://ymca-3d-world.vercel.app; do
  LIVE=$(curl -sL "$host/" | grep -o 'assets/index-[A-Za-z0-9_-]*\.js' | head -1)
  if [ "$LIVE" = "$LOCAL_JS" ]; then echo "   OK   $host  $LIVE"
  else echo "   STALE $host  $LIVE (want $LOCAL_JS)"; fi
done
