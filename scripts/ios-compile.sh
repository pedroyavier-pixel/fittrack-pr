#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVELOPER_DIR="${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}"
xcodebuild -version
test -f ios/Web/index.html || npm run build:ios
mkdir -p ios/build
out="$(pwd)/ios/build"
if [[ "${1:-}" != simulator-* ]]; then
  swiftc ios/Shared/RestState.swift ios/Checks/main.swift -o "$out/check"
  "$out/check"
  swiftc ios/App/LocalAssets.swift ios/App/SignIn.swift ios/Checks/AssetCheck.swift -o "$out/check-assets"
  "$out/check-assets"
fi
build=(xcodebuild -quiet -project ios/FitTrack.xcodeproj -scheme FitTrack -derivedDataPath "$out/Derived")
if [[ "${1:-}" == simulator || "${1:-}" == simulator-* ]]; then
  # Prueba el SDK del compilador y, en una ejecución separada, el último iOS instalado.
  sdk="$(xcrun --sdk iphonesimulator --show-sdk-version)"
  selection="$(xcrun simctl list devices available -j | python3 -c 'import json,sys
sdk=tuple(map(int,sys.argv[1].split(".")[:2]))
phones=[]
for runtime,devices in json.load(sys.stdin)["devices"].items():
    if ".iOS-" not in runtime: continue
    v=tuple(map(int,runtime.split(".iOS-")[-1].split("-")[:2]))
    if v < (17,0) or (sys.argv[2] != "latest" and v > sdk): continue
    for d in devices:
        name=d["name"]
        if name.startswith("iPhone") and "Pro" in name:
            phones.append((v,name.endswith(" Pro"),name,d["udid"]))
if phones:
    version,_,name,device=max(phones)
    print(name,"· iOS",".".join(map(str,version)),file=sys.stderr)
    print(".".join(map(str,version)) + ":" + device)' "$sdk" "${FITTRACK_SIMULATOR:-sdk}")"
  runtime="${selection%%:*}"
  device="${selection#*:}"
  test -n "$device" || { echo 'Instala la plataforma iOS y un simulador Pro en Xcode.'; exit 1; }
  if [[ "$1" == simulator || "$1" == simulator-build ]]; then
    # El runtime simulado 18.5 carece de libswiftWebKit para destinos anteriores a 18.4.
    # https://bugs.webkit.org/show_bug.cgi?id=293831 · La app de iPhone conserva iOS 17.
    if [[ "$runtime" == 18.5 ]]; then
      build+=(IPHONEOS_DEPLOYMENT_TARGET=18.4)
    fi
    "${build[@]}" -configuration Debug -destination "platform=iOS Simulator,id=$device" build
    if [[ "$1" == simulator-build ]]; then exit 0; fi
  fi
  if [[ "$1" == simulator || "$1" == simulator-boot ]]; then
    xcrun simctl bootstatus "$device" -b
    if [[ "$1" == simulator-boot ]]; then exit 0; fi
  fi
  xcrun simctl install "$device" "$out/Derived/Build/Products/Debug-iphonesimulator/FitTrack.app"
  app=com.pedroyavier.fittrackpr
  folder="$(xcrun simctl get_app_container "$device" "$app" data)"
  status="$folder/tmp/fittrack-check"
  for attempt in 1 2; do
    : > "$status"
    launch="$(xcrun simctl launch --terminate-running-process "$device" "$app" -FitTrackSmoke)"
    echo "$launch"
    pid="${launch##* }"
    for ((i=0;i<120;i++)); do
      if [[ -s "$status" ]]; then break; fi
      if [[ "$pid" =~ ^[0-9]+$ ]] && ! kill -0 "$pid" 2>/dev/null; then break; fi
      sleep 1
    done
    if [[ -s "$status" ]]; then break; fi
    echo "El simulador no devolvió el resultado, intento $attempt"
    # No se registran cuentas ni datos del dispositivo. Esta prueba usa el acceso sin autenticar.
    if [[ "${GITHUB_ACTIONS:-}" == true ]]; then
      python3 - <<'PY'
import json,pathlib
folder=pathlib.Path.home()/"Library/Logs/DiagnosticReports"
for f in sorted(folder.glob("FitTrack*.ips"))[-3:]:
    try:
        data=json.loads(f.read_text().split("\n",1)[1])
        print(f.name,data.get("exception"),str(data.get("termination"))[:750])
        for thread in data.get("threads",[]):
            if thread.get("triggered"):
                print([frm.get("symbol","?")[:80] for frm in thread["frames"][:15]])
    except (ValueError,KeyError,IndexError): pass
PY
    fi
    sleep 10
  done
  xcrun simctl io "$device" screenshot "$out/iPhone.png"
  echo "Prueba del acceso, 3D y puente nativo en el simulador"
  cat "$status"
  grep -qx 'OK' "$status"
  echo " · Alta, ampliación y cancelación en ActivityKit comprobadas."
  xcrun simctl launch "$device" com.apple.Preferences
  sleep 5
  xcrun simctl io "$device" screenshot "$out/Descanso.png"
  sleep 12
  xcrun simctl io "$device" screenshot "$out/Descanso2.png"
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
