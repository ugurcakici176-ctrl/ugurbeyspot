#!/bin/sh
# Yerel emülatörlere bağlı geliştirme sunucusu (bkz. EMULATOR.md).
# Canlı Firebase projesine hiçbir şekilde bağlanmaz: proje kimliği demo-ugurbeyspot.
cd "$(dirname "$0")/.." || exit 1

export NEXT_PUBLIC_FIREBASE_EMULATOR=1
export FIREBASE_PROJECT_ID=demo-ugurbeyspot
export GCLOUD_PROJECT=demo-ugurbeyspot
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8711
export FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9711
export FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9712
export STORAGE_EMULATOR_HOST=http://127.0.0.1:9712
export NEXT_PUBLIC_SITE_URL=http://localhost:3006

exec npx next dev --port 3006 "$@"
