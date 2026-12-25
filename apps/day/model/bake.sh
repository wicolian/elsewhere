set -eu
renderer=$(mktemp)
trap 'rm -f "$renderer"' EXIT
mkdir -p public/toys
g++ -std=c++17 -O3 -ffast-math model/bake.cpp -o "$renderer" -lwebp
RENDERER="$renderer" nice -n 10 node model/town.mjs "$@"
node model/catalog.mjs
pnpm exec prettier --write model/SPRITES.md public/toys/places.json public/toys/sheets.json
