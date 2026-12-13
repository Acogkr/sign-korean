#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
debug_file=apps/mobile/android/app/debug.keystore
if [[ -e "$debug_file" ]]; then
  echo 'Debug keystore already exists.'
  exit 0
fi
keytool -genkeypair -storetype JKS -keystore "$debug_file" -storepass android -keypass android -alias androiddebugkey -dname 'CN=Android Debug,O=Android,C=US' -keyalg RSA -keysize 2048 -validity 10000
echo 'Created a local debug key. Do not use it for a store release.'
