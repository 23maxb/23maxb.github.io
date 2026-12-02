#!/bin/sh
# Stamp a new ?v= on the CSS/JS links in index.html so browsers fetch fresh copies
# after a deploy (GitHub Pages lets browsers cache files for 10 minutes).
# Run before committing a change to any .js or .css file.
cd "$(dirname "$0")" || exit 1
v=$(date +%Y%m%d%H%M%S)
sed -i '' -E "s/\?v=[0-9]+/?v=$v/g" index.html
echo "index.html now uses ?v=$v"
