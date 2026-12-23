#!/usr/bin/env bash
# Yayın paketi: oyunun web sürümü + imzalı Android APK → apps/server/web (Docker imajına girer).
# Kullanım (depo kökünde, Git Bash):
#   scripts/release.sh            # web + APK
#   scripts/release.sh --web-only # yalnızca web (APK'yı Android Studio olmadan atla)
# Sonra: fly deploy
#
# Ortam:
#   GY_PUBLIC_URL  APK'nın bağlanacağı sunucu (varsayılan https://gece-yarisi.onrender.com)
#   İmza: ~/.gece-yarisi/signing.env (GY_KEYSTORE=C:/… düz eğik çizgiyle, GY_KEY_ALIAS, GY_KEYSTORE_PASSWORD).
#   Bu anahtarı KAYBETME: başka anahtarla imzalanan sürüm eskisinin üzerine kurulamaz.
set -euo pipefail
cd "$(dirname "$0")/.."
ROOT=$(pwd)
OUT="$ROOT/apps/server/web"
PUBLIC_URL="${GY_PUBLIC_URL:-https://gece-yarisi.onrender.com}"
WEB_ONLY=0
[[ "${1:-}" == "--web-only" ]] && WEB_ONLY=1

echo "▸ Web sürümü derleniyor…"
KEEP_APK=""
[[ -f "$OUT/gece-yarisi.apk" ]] && KEEP_APK=$(mktemp) && cp "$OUT/gece-yarisi.apk" "$KEEP_APK"
rm -rf "$OUT"
# Web sürümü sunucuyu kendi adresinden bulur (aynı köken) — EXPO_PUBLIC_SERVER_URL boş.
(cd apps/mobile && EXPO_PUBLIC_SERVER_URL= npx expo export -p web --output-dir "$OUT")
cp apps/server/public/indir.html "$OUT/indir.html"
[[ -n "$KEEP_APK" ]] && mv "$KEEP_APK" "$OUT/gece-yarisi.apk"

if [[ $WEB_ONLY == 1 ]]; then
  echo "✓ Web hazır: $OUT"
  exit 0
fi

echo "▸ Android APK derleniyor (sunucu: $PUBLIC_URL)…"
# shellcheck disable=SC1090
source "$HOME/.gece-yarisi/signing.env"
export JAVA_HOME="${JAVA_HOME:-/c/Program Files/Android/Android Studio/jbr}"
export ANDROID_HOME="${ANDROID_HOME:-$(cygpath -w "$LOCALAPPDATA")\Android\Sdk}"
SDK=$(cygpath -u "$ANDROID_HOME")
BT=$(ls -d "$SDK"/build-tools/* | sort -V | tail -1)
# Simge, izinler, eklentiler app.config.ts'den native projeye yeniden işlensin.
(cd apps/mobile && CI=1 npx expo prebuild -p android --clean --no-install)
(cd apps/mobile/android && EXPO_PUBLIC_SERVER_URL="$PUBLIC_URL" NODE_ENV=production ./gradlew --console=plain -PreactNativeArchitectures=arm64-v8a,armeabi-v7a assembleRelease)
UNSIGNED=apps/mobile/android/app/build/outputs/apk/release/app-release.apk
"$BT/apksigner.bat" sign --ks "$GY_KEYSTORE" --ks-key-alias "$GY_KEY_ALIAS" \
  --ks-pass "pass:$GY_KEYSTORE_PASSWORD" --key-pass "pass:$GY_KEYSTORE_PASSWORD" \
  --out "$OUT/gece-yarisi.apk" "$UNSIGNED"
"$BT/apksigner.bat" verify "$OUT/gece-yarisi.apk"
rm -f "$OUT/gece-yarisi.apk.idsig"
echo "✓ Hazır: $OUT (web + gece-yarisi.apk). Şimdi: fly deploy"
