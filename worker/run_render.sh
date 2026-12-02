#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"

ENGINE=$(node -e "const p=require('./render_props.json'); console.log(p.manifest.settings.videoEngine)")
echo "Active Video Engine: $ENGINE"

if [ "$ENGINE" = "remotion" ]; then
  npx remotion render remotion/index.ts ReelComp raw_render.mp4 --props=./render_props.json --overwrite
else
  node render_hyperframes.mjs
fi

bash cinema_grade.sh
