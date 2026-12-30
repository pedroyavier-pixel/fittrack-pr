#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcodebuild -version
test -f ios/Web/index.html || npm run build:ios
mkdir -p ios/build
out="$(pwd)/ios/build"
swiftc ios/Shared/RestState.swift ios/Checks/main.swift -o "$out/check"
"$out/check"
build=(xcodebuild -quiet -project ios/FitTrack.xcodeproj -scheme FitTrack -derivedDataPath "$out/Derived")
if [[ "${1:-}" == simulator ]]; then
  device="$(xcrun simctl list devices available -j | python3 -c 'import json,sys
ids=[d["udid"] for runtime,devices in sorted(json.load(sys.stdin)["devices"].items()) if ".iOS-" in runtime for d in devices if d["name"].startswith("iPhone") and "Pro" in d["name"]]
print(ids[-1] if ids else "")')"
  test -n "$device" || { echo 'Instala la plataforma iOS y un simulador Pro en Xcode.'; exit 1; }
  xcrun simctl bootstatus "$device" -b
  "${build[@]}" -configuration Debug -destination "platform=iOS Simulator,id=$device" build
  xcrun simctl install "$device" "$out/Derived/Build/Products/Debug-iphonesimulator/FitTrack.app"
  app=com.pedroyavier.fittrackpr
  folder="$(xcrun simctl get_app_container "$device" "$app" data)"
  status="$folder/tmp/fittrack-check"
  : > "$status"
  xcrun simctl launch --terminate-running-process "$device" "$app" -FitTrackSmoke
  for ((i=0;i<65;i++)); do
    if [[ -s "$status" ]]; then break; fi
    sleep 1
  done
  xcrun simctl io "$device" screenshot "$out/iPhone.png"
  echo "Prueba del acceso, 3D y puente nativo en el simulador"
  cat "$status"
  grep -qx 'OK' "$status"
  echo " · Alta, ampliación y cancelación en ActivityKit comprobadas."
  xcrun simctl launch "$device" com.apple.Preferences
  sleep 5
  xcrun simctl io "$device" screenshot "$out/Descanso.png"
  xcrun simctl terminate "$device" "$app" || true
  exit 0
fi
"${build[@]}" -configuration Release -destination generic/platform=iOS CODE_SIGNING_ALLOWED=NO build
app="$out/Derived/Build/Products/Release-iphoneos/FitTrack.app"
test -x "$app/FitTrack"
test -x "$app/PlugIns/FitTrackRest.appex/FitTrackRest"
test -s "$app/Web/index.html"
test -s "$app/Web/rig/FitTrack.glb"
plutil -extract NSSupportsLiveActivities raw "$app/Info.plist" | grep -q true
stage="$(mktemp -d "$out/package.XXXXXXXX")"
mkdir "$stage/Payload"
ditto "$app" "$stage/Payload/FitTrack.app"
ditto -c -k --norsrc --keepParent "$stage/Payload" "$stage/FitTrack.ipa"
mv "$stage/FitTrack.ipa" "$out/FitTrack.ipa"
cd "$out"
shasum -a 256 FitTrack.ipa | tee FitTrack.sha256
