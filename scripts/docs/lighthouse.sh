#!/bin/sh
# Lighthouse SEO score of three representative pages: the home page, a provider page and a CLI reference page.
# Builds the site with its URLs on a local origin, serves it under /aicommit2/ like GitHub Pages and prints
# "seo=<score>" per page. Needs Chrome, python3 and network access for npx. Rebuilds the normal site on exit.
set -eu

root=$(git rev-parse --show-toplevel)
port=${PORT:-4173}
serve=$(mktemp -d)
server=""

cleanup() {
    if [ -n "$server" ]; then
        kill "$server" 2>/dev/null || true
    fi
    rm -rf "$serve"
    (cd "$root" && pnpm -s docs:build >/dev/null)
}
trap cleanup EXIT

(cd "$root" && DOCS_SITE_URL="http://127.0.0.1:$port/aicommit2/" pnpm -s docs:build >/dev/null)
ln -s "$root/site-dist" "$serve/aicommit2"
python3 -m http.server "$port" --bind 127.0.0.1 --directory "$serve" >/dev/null 2>&1 &
server=$!
sleep 1

# Chrome's sandbox only needs turning off on Linux CI runners
chrome_flags="--headless=new"
if [ "$(uname -s)" = Linux ]; then
    chrome_flags="$chrome_flags --no-sandbox"
fi

scores=""
for page in "" providers/openai/ reference/cli/rewrite/; do
    report="$serve/report.json"
    npx -y lighthouse@12.8.2 "http://127.0.0.1:$port/aicommit2/$page" --only-categories=seo --output=json \
        --output-path="$report" --quiet --chrome-flags="$chrome_flags" >/dev/null
    score=$(node -e 'const r = require(process.argv[1]); console.log(Math.round(r.categories.seo.score * 100))' "$report")
    scores="$scores seo=$score"
done
echo "${scores# }"
