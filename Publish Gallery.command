#!/bin/zsh
set -eu
cd "${0:A:h}"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
for bin in "$HOME"/.nvm/versions/node/v24.*/bin(Nn); do
  export PATH="$bin:$PATH"
done
node studio/publish.mjs
