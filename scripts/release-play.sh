#!/usr/bin/env bash
# Google Play paketi: imzalı Android App Bundle (.aab) → store/google-play/build/
# Kullanım (depo kökünde, Git Bash):  pnpm release:play
#
# Yüklemeden önce: apps/mobile/app.config.ts → VERSION_CODE'u bir artır (Play aynı kodu reddeder).
# İmza: ~/.gece-yarisi/signing.env ile APK'yla aynı anahtar ("yükleme anahtarı").
# Ayrıntılı adımlar: store/google-play/README.md
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
OUT="$ROOT/store/google-play/build"
PUBLIC_URL="${GY_PUBLIC_URL:-https://gece-yarisi.onrender.com}"

# shellcheck disable=SC1090
source "$HOME/.gece-yarisi/signing.env"
export JAVA_HOME="${JAVA_HOME:-/c/Program Files/Android/Android Studio/jbr}"
export ANDROID_HOME="${ANDROID_HOME:-$(cygpath -w "$LOCALAPPDATA")\Android\Sdk}"

# --clean: kaldırılan eklentilerin (ör. eski sesli oda) kalıntısı ve izinleri pakete girmesin.
echo "▸ Native proje güncelleniyor (simge, izinler, sürüm)…"
(cd apps/mobile && CI=1 npx expo prebuild -p android --clean --no-install)

echo "▸ App Bundle derleniyor (sunucu: $PUBLIC_URL)…"
# Play cihaza göre böler: tüm işlemci türleri pakete girer (Chromebook/emülatör dahil).
(cd apps/mobile/android && EXPO_PUBLIC_SERVER_URL="$PUBLIC_URL" NODE_ENV=production ./gradlew --console=plain bundleRelease)

AAB=apps/mobile/android/app/build/outputs/bundle/release/app-release.aab
NAME=$(sed -n "s/^const VERSION = '\(.*\)';/\1/p" apps/mobile/app.config.ts)
CODE=$(sed -n "s/^const VERSION_CODE = \([0-9]*\);/\1/p" apps/mobile/app.config.ts)
mkdir -p "$OUT"
FINAL="$OUT/gece-yarisi-$NAME-$CODE.aab"
cp "$AAB" "$FINAL"

# Gradle sürüm derlemesini debug anahtarıyla imzalar (Expo şablonu); Play debug imzalı paketi reddeder.
# O imzayı silip yalnızca yükleme anahtarıyla imzala.
python - "$FINAL" <<'PY'
import os, re, shutil, sys, zipfile
src = sys.argv[1]; tmp = src + ".tmp"
with zipfile.ZipFile(src) as zin, zipfile.ZipFile(tmp, "w") as zout:
    for item in zin.infolist():
        if re.match(r"META-INF/[^/]+\.(SF|RSA|DSA|EC|MF)$", item.filename):
            continue
        zout.writestr(item, zin.read(item.filename))
shutil.move(tmp, src)
PY

echo "▸ Yükleme anahtarıyla imzalanıyor…"
"$JAVA_HOME/bin/jarsigner" -sigalg SHA256withRSA -digestalg SHA-256 \
  -keystore "$GY_KEYSTORE" -storepass "$GY_KEYSTORE_PASSWORD" -keypass "$GY_KEYSTORE_PASSWORD" \
  "$FINAL" "$GY_KEY_ALIAS" >/dev/null
"$JAVA_HOME/bin/jarsigner" -verify "$FINAL" | tail -1
if "$JAVA_HOME/bin/jarsigner" -verify -verbose -certs "$FINAL" | grep -q "Android Debug"; then
  echo "✗ Pakette hâlâ debug imzası var" >&2; exit 1
fi

echo "✓ Hazır: $FINAL"
echo "  Play Console → Test ve yayın → (Dahili/Kapalı test) → Yeni sürüm → bu dosyayı yükle."
