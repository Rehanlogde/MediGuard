# Verification — 29 November 2026

Final checks on Windows:

| Check | Result |
| --- | --- |
| Dependency resolution | Passed; compatible versions recorded in `pubspec.lock` |
| `dart format --output=none --set-exit-if-changed lib test` | Passed; 17 files, 0 changes |
| `flutter analyze` | Passed; no issues found |
| `flutter test` | Passed; all 21 tests |
| `flutter build apk --debug` | Passed; final build completed in 27.1 seconds |

APK: `build/app/outputs/flutter-apk/app-debug.apk`. It uses the default emulator API URL `http://10.0.2.2:4000/api`. Rebuild with your computer's LAN API address for a physical phone.

SDK: Flutter 3.44.4 stable, Dart 3.12.2. Flutter commands were executed through the installed `flutter_tools.snapshot` because the Windows batch wrapper stalled. The initial format command changed files successfully but returned a telemetry-cache permission error; the final authorized format/check commands exited successfully. The initial analysis lint findings and a widget-test compilation mistake were fixed; results above are the final reruns.

Automated coverage: 9 domain/model/validation/reminder tests, 7 API/session/cleanup tests, 2 account-switch race tests, and 3 widget tests. Widgets were exercised at 320-pixel phone width, including enlarged treatment text and stale-data retry behavior. Test transports are isolated; no live clinic data was mutated.

Not verified locally:

- Live receptionist → doctor → patient workflow against an authenticated running backend. Integration is based on the actual backend routes, controllers, services, schema and README, not invented APIs. No account credentials were provided or extracted.
- Installation, OS notification permission dialogs, audible playback, notification taps, exact/inexact delivery, reboot recovery and battery/silent-mode behavior on a real device. `adb devices` reported a connected device as **unauthorized**, so no installation was attempted.
- iOS compilation, signing or device behavior: this host is Windows, without macOS/Xcode. Sound resources, foreground delegate and Keychain entitlements are configured for subsequent verification.
- Release signing, store distribution, and production infrastructure. The generated application's example identifier/debug signing configuration must be customized before publishing.

The full manual acceptance checklist and reminder delivery limitations are in `README.md`. Passing unit/widget tests and producing an APK do not establish guaranteed notification delivery or validate the live backend deployment.
