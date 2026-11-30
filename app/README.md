# MediGuard mobile

Flutter patient and doctor companion for the existing MediGuard Express/PostgreSQL API. Runtime screens use real API records; fixtures exist only in `test/`. Receptionist registration and appointment booking remain in the web app. Backend source was inspected and was not modified.

## Run

Use Flutter stable with Dart 3.8+ (verified here with Flutter 3.44.4 / Dart 3.12.2), Android Studio, Android SDK and Java 17-compatible tooling. The Android minimum is the Flutter SDK minimum (currently API 24); secure storage requires at least API 23. Commit `pubspec.lock` for reproducible versions.

```powershell
flutter pub get
# Android emulator
flutter run --dart-define=API_BASE_URL=http://10.0.2.2:4000/api
# Physical Android phone on the same LAN as the backend
flutter run --dart-define=API_BASE_URL=http://192.168.1.10:4000/api
# Production (replace with your real HTTPS endpoint)
flutter build appbundle --release --dart-define=API_BASE_URL=https://your-api.example/api
```

For a physical phone replace `192.168.1.10` with `<computer-LAN-IP>`. Ensure the API listens on a reachable interface and the computer firewall permits development traffic on port 4000. `localhost` on a phone means the phone itself. HTTP is enabled only in Android debug/profile manifests. Release requests reject non-HTTPS URLs. Configure your own application identifier and production signing before distribution; the generated project's debug signing remains for this coursework build.

The timezone defaults to `Asia/Kolkata`. If the backend uses another application timezone, also pass `--dart-define=APP_TIMEZONE=Area/City`. Both sides must agree. Date-only prescription/follow-up values retain their calendar date; dose timestamps are converted to this application timezone for display.

The backend is `../webapp/backend`, with schema `../webapp/database.sql`. Follow its README to configure PostgreSQL, initialize the schema, create doctor/receptionist accounts, and start port 4000. Database credentials and JWT signing secrets belong only on the server. There are no embedded mobile credentials or demo accounts. Reception must create a patient account before patient sign-in.

On this Windows installation the `flutter.bat` wrapper stalled while direct Flutter tool invocation worked. If this recurs, the equivalent command is:

```powershell
& 'C:\Fluttter\flutter\bin\cache\dart-sdk\bin\dart.exe' 'C:\Fluttter\flutter\bin\cache\flutter_tools.snapshot' test
```

## Implemented workflow

Patient bottom navigation: **Treatments, Today, History, Profile**. Treatments show inclusive dates, derived status, doctor, medicines, instructions and follow-up date. Today shows individual server doses and a completion summary. Marking is online-only, prevents concurrent duplicate submissions, and applies the server-confirmed status/timestamp. No undo, skip or historical edits are offered. History uses the backend's status: a pending dose becomes missed on a later calendar day, not immediately after its scheduled time.

Doctor bottom navigation: **Queue, Patients, Follow-ups, Profile**. Queue supports date selection, manual refresh, and 30-second polling only while foregrounded and visible. Visits advance queued → in_progress → completed; 409 responses refresh the queue. Prescription forms open from an in-progress visit or patient lookup, support 1–30 medicines and 1–24 unique daily times, validate 1–366 inclusive days and optional 1–365-day review intervals, and require a review before saving. Saving a prescription and completing a visit are separate server operations. Creation never automatically retries; after an uncertain network result check the patient's history before submitting again.

Treated-patient history includes only the authenticated doctor's prescriptions. Statistics mean all-time prescriptions, distinct treated patients, today's queued appointments, currently active treatments, and follow-ups from today through today + 7 days. Notifications are the backend's follow-up list, without invented read/unread state. Both roles can update their profile and password.

Authentication uses Dio, bearer tokens in platform secure storage, session restoration through `/auth/me`, server-returned roles and GoRouter guards. Patient maps to backend `customer`. HTTP 401 clears the session and reminders; there is no refresh-token flow. Offline restoration keeps the token for an explicit retry but does not expose account data. Late responses from a previous token are rejected. Previously loaded data after a failed refresh is labelled stale and remains only in the current screen's memory. Logout destroys account screens and cancels local notifications. No clinical records are persisted as a read cache or logged.

## Local reminders

From **Treatments → Set up reminders** or **Profile**, enable notifications after reading the explanation. Android can additionally request precise timing; when exact-alarm access is absent, scheduling falls back to approximate `inexactAllowWhileIdle`. Use **Test reminder sound** to schedule a notification ten seconds ahead. It requires notifications and channel sound to be enabled.

The application bundles an original two-second PCM beep in Android `res/raw` and the iOS Runner resources. `python tool/configure_assets.py` reproducibly generates it. Android uses a high-importance channel, a monochrome notification icon, desugaring, notification permission, optional exact-alarm permission, and scheduled/boot receivers. Android reboot/package updates can restore the plugin's persisted schedule where the OS permits. iOS uses notification permission, foreground notification delegation, a bundled sound and Keychain entitlements. iOS builds require macOS/Xcode and signing; use an HTTPS API there (no iOS ATS bypass is configured).

Scheduling policy:

- The earliest **60 notifications within the next seven calendar days** are scheduled, leaving room below iOS's 64-pending limit. This is a bounded window, not an entire prescription guarantee. Very frequent schedules may cover less than one day. Reopen/refresh often; the app does not run a background replenishment worker.
- Reconciliation runs after login, treatment/today refresh, app resume and permission actions. It cancels the old schedule and installs the current bounded schedule. A serialized queue and account generation prevent logout races from restoring old reminders.
- Medicine times occur only inside inclusive prescription dates. Follow-up reminders occur at **09:00 in the application timezone, three days and one day before the review date**. Past reminder times are not replayed. A follow-up date is **not a confirmed appointment**.
- Future local identity combines account, prescription, medicine content, identical-row ordinal, date and time; a deterministic hash supplies notification IDs. Duplicate daily times are collapsed. No local identity is submitted as a server dose ID.
- Notification taps open the authenticated Today/Treatments screen. Today always fetches real server IDs before marking. A unique matching taken dose suppresses its reminder on reconciliation. Identical ambiguous medicine rows are deliberately not guessed and may retain a reminder; review all actual server doses in Today.
- Cross-device consumption changes reconcile on refresh/resume. Local notifications require a prior prescription sync. A doctor saving a prescription **does not remotely wake or notify a closed patient app** through this backend.
- OS permissions, battery restrictions, force-stop behavior, silent mode, channel settings and platform policies affect delivery and sound. These are ordinary local notifications, not persistent ringing alarms or guaranteed alarms. Reopen after force-stop or permission changes. No drug-interaction safety assessment is performed.

Version selection was checked against official package documentation, then resolved and compiled with the installed SDK. This project intentionally uses compatible established major versions rather than upgrading all packages: [local notifications 19.5 setup](https://pub.dev/packages/flutter_local_notifications/versions/19.5.0), [secure storage](https://pub.dev/packages/flutter_secure_storage), [Riverpod](https://pub.dev/packages/flutter_riverpod), [GoRouter](https://pub.dev/packages/go_router). Resolved versions are in `pubspec.lock`.

## OOP presentation notes

| Responsibility | Classes / location | OOP principle |
| --- | --- | --- |
| Typed backend data and calendar arithmetic | `core/models.dart`: User, Patient, Appointment, Prescription, Medicine, DoseRecord, FollowUp, AppNotification, DoctorStatistics, AppDate | Encapsulation; response mapping is separate from widgets |
| HTTP transport and domain operations | `ApiClient`, `MediGuardRepository` | Single responsibility and composition; explicit request/response contracts |
| Session ownership | `SessionController`, `TokenStore`, `SecureTokenStore` | Abstraction and polymorphism; tests substitute in-memory storage |
| Prescription rules | `PrescriptionDraft` | Encapsulation of validation and serialization |
| Reminder policy vs platform delivery | `ReminderPlanner`, `Reminder`, `ReminderService`, `ReminderGateway`, `LocalReminderGateway` | Dependency inversion; pure policy tested independently of OS plugins |
| UI and dependency wiring | Feature screens, reusable widgets, Riverpod providers, GoRouter | Composition and framework inheritance; role-specific presentation |

Example presentation flow: reception books and queues → doctor starts consultation → `PrescriptionDraft` validates → repository sends the exact backend body → patient refresh maps JSON into `Prescription` objects → `ReminderPlanner` calculates timezone-aware events → gateway schedules OS notifications → patient marks a real `DoseRecord` → server confirmation updates UI and reminder reconciliation. No unused Caregiver or DrugInteraction classes pretend unsupported functionality exists.

## Verification

```powershell
dart format --output=none --set-exit-if-changed lib test
flutter analyze
flutter test
flutter build apk --debug
```

Automated tests cover model parsing, count strings, role guards, expired-session cleanup, offline restoration, account-switch races, validation bounds, dose success/failure and duplicate requests, no automatic mutation retry, date/time boundaries, stable IDs, deduplication, ambiguous reminders, follow-up times, the scheduling cap, account cleanup, narrow-phone login/details and stale-data retry UI. Test records are isolated fixtures; tests never call the live backend.

See `VERIFICATION.md` for the actual final command results and local limitations. Android output: `build/app/outputs/flutter-apk/app-debug.apk`.

## Manual acceptance checklist

1. In the web app, reception registers a patient, books today's appointment, assigns a doctor and queues it. Sign into mobile as that doctor. Check patient name, time, queue number, reason and status; another doctor's queue must not appear.
2. Start consultation. Add two medicines, several times, strength/dosage/instructions, start/end dates and follow-up interval. Try invalid duration, no medicine times and duplicate times. Review and save; confirm the visit remains in progress until separately completed. Refresh patient history to confirm exactly one prescription.
3. Open the same visit on another client; change its status and attempt the stale transition. Verify a conflict message and refreshed queue. Check Patients, that doctor's history, Follow-ups and Statistics.
4. Sign out and sign in as the patient. Confirm only their treatments/doses appear. Check date statuses, inclusive duration, medicine details and review date. Verify doctor routes cannot be accessed.
5. Mark one of today's doses and verify the server-confirmed taken timestamp. Rapid repeated taps must not create duplicate requests. Refresh/reopen and confirm persistence. Disconnect the network and try another dose: no success state should appear. Restore connectivity and retry. Verify history filtering and next-day missed semantics.
6. Enable notifications on a **real Android phone**, allow exact timing if desired, turn up notification volume and run the ten-second sound test. Check the bundled beep, foreground/background delivery, lock-screen presentation and tap routing.
7. Create near-future dose times, synchronize as patient, background the app and verify scheduled sound/tap. Mark a uniquely matching future dose taken and verify its pending reminder is removed after refresh. Test two identical medicine rows to confirm no incorrect dose is auto-marked or cancelled.
8. Change device timezone while the API remains Asia/Kolkata, refresh and verify prescribed times remain tied to the application timezone. Test the first/last prescription day, follow-ups at 09:00, midnight and a schedule exceeding 60 events. Reopen to replenish.
9. Reboot Android and verify a future scheduled notification; repeat with notification permission denied, exact timing denied, battery restrictions, silent mode and force-stop. Record device-specific behavior; reopen after force-stop. Test permission changes followed by resume.
10. Sign out before a reminder fires and switch to another account. Verify old account notifications and records are gone. Test an expired token/401, offline restore/retry, 403/404/409/503 messages and password/profile errors. Check changes made on another device after refresh.
11. On macOS build/run iOS, select a signing team and unique bundle identifier, verify Keychain restoration, sound resource, notification permissions/taps and the pending-limit behavior on a real iPhone.

## Future backend work (not implemented)

| Feature | Required backend change |
| --- | --- |
| Remote push / closed-app prescription updates | Authenticated device-token registration, revocation and APNs/FCM delivery worker with per-user authorization |
| Background SMS/email | Opt-in preferences, verified contact channels, durable jobs, delivery tracking and retries |
| Caregiver alerts | Authorized caregiver relationships, consent, access controls and notification rules |
| Validated interaction checking | Licensed/validated interaction dataset and clinical review-backed endpoint; no current combination is labelled safe |
| Patient appointments | Patient-scoped appointment listing/booking endpoints with availability and conflict checks |
| Prescription edits/cancellation | Versioned authorization, audit history, dose regeneration/cancellation and device reconciliation |
| Persistent notification state | User-owned notification records and read/unread endpoints |
| Session renewal | Rotating refresh tokens, revocation and secure device-session management |
| Safer create retries and reminder matching | Prescription idempotency keys and stable prescription-item IDs in responses |
