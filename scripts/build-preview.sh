#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p releases/presentation
npm run typecheck
(cd infra/cloudflare && npm run typecheck && npm test)
(cd apps/business-web && VITE_QA_ENABLED=true npx vite build --mode preview --emptyOutDir --outDir ../../releases/presentation/web)
(cd apps/mobile/android && NODE_ENV=production EXPO_PUBLIC_LOCAL_PREVIEW=1 EXPO_PUBLIC_QA_ENABLED=1 EXPO_PUBLIC_API_URL=http://127.0.0.1:8812 EXPO_PUBLIC_BUSINESS_WEB_URL=http://127.0.0.1:8812 ./gradlew assemblePreview -PreactNativeArchitectures=arm64-v8a)
cp apps/mobile/android/app/build/outputs/apk/preview/app-preview.apk releases/presentation/sign-korean-preview-arm64.apk
node scripts/write-preview-manifest.mjs
echo 'Presentation package built in releases/presentation. This is a local QA build, not a store release.'
