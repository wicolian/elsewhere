set -eu
trap 'rm -f node_modules/.bin/bake-town' EXIT
mkdir -p public/toys
g++ -std=c++17 -O3 -ffast-math model/bake.cpp -o node_modules/.bin/bake-town -lwebp
nice -n 10 node model/town.mjs "$@"
node model/catalog.mjs
