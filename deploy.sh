#!/usr/bin/env bash
# Deploy LIMIT BREAK 99.9% / 脳汁ゲー案内所 to GitHub Pages.
# GitHub Pages serves the gh-pages branch, so main is mirrored there after every push.
set -euo pipefail
OWNER=xiudengyouhe22-eng
REPO=limit-break-999
URL="https://${OWNER}.github.io/${REPO}/"

cd /workspace/work/limit-break-999

if [ -n "$(git status --porcelain)" ]; then
  echo "!! working tree is dirty — commit your changes first"; exit 1
fi

echo "== repo check =="
gh api "repos/${OWNER}/${REPO}" --jq '.full_name + " | private=" + (.private|tostring) + " | default_branch=" + (.default_branch // "none")'

git remote remove origin 2>/dev/null || true
git remote add origin "https://github.com/${OWNER}/${REPO}.git"

echo "== push main =="
git push -u origin main

echo "== publish gh-pages (what Pages actually serves) =="
git checkout gh-pages
# mirror main exactly: drop files that main no longer has (deleted games) as well
git rm -r -q . >/dev/null 2>&1 || true
git checkout main -- .
git add -A
git commit -m "publish: deploy $(date -u +%Y-%m-%dT%H:%M:%SZ)" || echo "(gh-pages already up to date)"
git push origin gh-pages
git checkout main

echo "== enable pages =="
# Pages is already enabled on gh-pages; this call only keeps the setting in sync and needs a
# token with Pages admin. A 403 here must not stop the build wait and verification below.
if ! gh api -X POST "repos/${OWNER}/${REPO}/pages" -f 'source[branch]=gh-pages' -f 'source[path]=/' >/dev/null 2>&1; then
  gh api -X PUT "repos/${OWNER}/${REPO}/pages" -f 'source[branch]=gh-pages' -f 'source[path]=/' >/dev/null 2>&1 \
    || echo "(pages API not writable with this token — continuing; serving branch is already gh-pages)"
fi

echo "== wait for the Pages build =="
for i in $(seq 1 30); do
  st=$(gh api "repos/${OWNER}/${REPO}/pages/builds/latest" --jq '.status' 2>/dev/null || echo unknown)
  echo "attempt $i: $st"
  [ "$st" = "built" ] && break
  sleep 10
done

echo "== verify =="
for p in "" arcade/ 1-salaryman/ 4-majority-choice/ 5-shachiku-gacha/ \
         6-spospo-blast/ 7-one-shot-fly/ 8-iai-slash/ 12-not-human/ 13-gravity-hole/ \
         14-receipt-life/ 16-six-slots/ 17-shukatsu-fever/ 18-okuribito-slot/ 19-darekato-chat/ 20-nara-exit/; do
  printf "%-22s " "/$p"
  curl -s -o /dev/null -w "html:%{http_code} " "${URL}${p}"
  curl -s -o /dev/null -w "ogp.png:%{http_code} %{content_type} %{size_download}B\n" "${URL}${p}ogp.png"
done
