#!/usr/bin/env bash
# Ephemeral blank emulator only. Never run against a user's existing device.
set -euo pipefail
mkdir -p evidence
apk=${APK_PATH:-android/app/build/outputs/apk/release/app-release.apk}
package=ir.fizikland.atavision.ios27v905
activity=ir.fizikland.atavision.MainActivity
adb shell getprop ro.build.version.sdk > evidence/android-api.txt
adb logcat -c
# No uninstall, data wipe, or signature bypass.
adb install "$apk" 2>&1 | tee evidence/install.txt
grep -q '^Success' evidence/install.txt
adb shell am start -W -n "$package/$activity" 2>&1 | tee evidence/launch.txt
grep -q 'Status: ok' evidence/launch.txt
# Wait for a WebView draw and detect immediate crashes.
sleep 8
adb shell pidof "$package" | tee evidence/process.txt
test -s evidence/process.txt
adb shell dumpsys activity activities > evidence/activities.txt
adb logcat -b crash -d > evidence/crashes.txt
if grep -q "Process: $package" evidence/crashes.txt; then
  echo '::error::Application crashed after launch; inspect crash evidence.'
  exit 1
fi
adb shell uiautomator dump /sdcard/av82-window.xml
adb pull /sdcard/av82-window.xml evidence/window.xml
adb exec-out screencap -p > evidence/launch.png
# This checks same-certificate reinstall only, not upgrade from v80 or earlier CI builds.
adb install -r "$apk" 2>&1 | tee evidence/same-artifact-reinstall.txt
grep -q '^Success' evidence/same-artifact-reinstall.txt
echo '::notice::Fresh emulator installation, process launch and same-artifact reinstall passed. Real-device and v80 upgrade remain unverified.'
