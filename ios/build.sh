#!/bin/sh
# Baut die App ohne Xcode-Projekt. Braucht einen Mac mit Xcode.
#   ios/build.sh             ios/build/pawn-up.ipa, ohne Apple-Signatur (beim Installieren mit der eigenen Apple-ID signieren)
#   ios/build.sh simulator   ios/build/simulator/PawnUp.app
set -e
cd "$(dirname "$0")"; MIN=16.0
if [ "$1" = simulator ]; then SDK=iphonesimulator; TARGET=$(uname -m)-apple-ios$MIN-simulator; OUT=build/simulator; else SDK=iphoneos; TARGET=arm64-apple-ios$MIN; OUT=build/Payload; fi
APP=$OUT/PawnUp.app; rm -rf $OUT; mkdir -p $APP/www
(cd .. && cp -R index.html style.css img js data engine fonts LICENSE ios/$APP/www/)
xcrun -sdk $SDK swiftc -target $TARGET -swift-version 5 -parse-as-library -O -o $APP/PawnUp App.swift
xcrun actool Assets.xcassets --compile $APP --platform $SDK --minimum-deployment-target $MIN --app-icon AppIcon --target-device iphone --target-device ipad --output-partial-info-plist build/icon.plist >/dev/null
cp Info.plist $APP/Info.plist
/usr/libexec/PlistBuddy -c "Merge build/icon.plist" $APP/Info.plist
P=iPhoneOS; [ $SDK = iphonesimulator ] && P=iPhoneSimulator
/usr/libexec/PlistBuddy -c "Add CFBundleSupportedPlatforms array" -c "Add CFBundleSupportedPlatforms:0 string $P" -c "Add DTPlatformName string $SDK" -c "Add DTSDKName string $SDK$(xcrun -sdk $SDK --show-sdk-version)" -c "Add DTPlatformVersion string $(xcrun -sdk $SDK --show-sdk-version)" $APP/Info.plist
plutil -convert binary1 $APP/Info.plist; plutil -lint $APP/Info.plist
printf 'APPL????' > $APP/PkgInfo
codesign -f -s - $APP
if [ $SDK = iphoneos ]; then (cd build && rm -f pawn-up.ipa && zip -qry pawn-up.ipa Payload && ls -l pawn-up.ipa); fi
