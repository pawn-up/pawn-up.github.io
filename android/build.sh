#!/bin/sh
# Baut die APK ohne Gradle. Braucht: JDK, aapt, zipalign, apksigner, dalvik-exchange (Debian/Ubuntu-Pakete).
# ANDROID_JAR = Plattform-Jar für javac, RES_JAR = Jar mit den Android-Ressourcen (android-sdk-platform-23 genügt),
# KEYSTORE und KEYPASS = Signaturschlüssel (nie einchecken!).
set -e
cd "$(dirname "$0")"; B=build; rm -rf $B; mkdir -p $B/gen $B/cls $B/assets/www
(cd .. && cp -r index.html style.css icon.svg js data engine fonts LICENSE android/$B/assets/www/)
aapt package -f -m -J $B/gen -M AndroidManifest.xml -S res -A $B/assets -I "$RES_JAR" -F $B/a.apk
javac -nowarn --release 8 -cp "$ANDROID_JAR" -d $B/cls $(find src $B/gen -name '*.java') 2>&1 | grep -v -i 'warning\|Picked up\|^Note' || true
dalvik-exchange --dex --min-sdk-version=24 --output=$B/classes.dex $B/cls
(cd $B && aapt add a.apk classes.dex >/dev/null)
zipalign -f 4 $B/a.apk $B/b.apk
apksigner sign --ks "$KEYSTORE" --ks-pass env:KEYPASS --min-sdk-version 24 --out $B/pawn-up.apk $B/b.apk
apksigner verify --verbose $B/pawn-up.apk | head -4
