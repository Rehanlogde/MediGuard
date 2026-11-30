# MediGuard API

Express 4 API with PostgreSQL persistence. Run commands below from the repository root.

## First run

1. Install dependencies: `npm --prefix backend install`.
2. Create an empty PostgreSQL database, for example `createdb -U postgres mediguard`.
3. Fill `backend/.env`. `DATABASE_URL` and `JWT_SECRET` are intentionally blank:
   - `DATABASE_URL`: `postgresql://USER:PASSWORD@localhost:5432/mediguard` (URL-encode special characters in credentials).
   - `JWT_SECRET`: a private random signing secret. You can generate one with `node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"`.
   - `APP_TIMEZONE`: defaults to `Asia/Kolkata`; calendar days and prescription times use this timezone.
   - `CLIENT_ORIGIN`: the frontend origin, default `http://localhost:5173`.
4. Initialize a new database: `npm --prefix backend run db:init`. This applies `database.sql` transactionally and refuses to overwrite an existing MediGuard database. If you already applied the schema, skip this step.
5. Run `npm --prefix backend run create-user` once for a doctor and once for a receptionist. It prompts for account details and a hidden password. No sample accounts or passwords are installed automatically.
6. Start the API: `npm --prefix backend run dev` (or `npm --prefix backend start`).

The environment file is resolved relative to the backend, including when starting with `node backend/src/server.js`. Startup verifies configuration and database connectivity. It cannot start until the two blank configuration values are filled.

## Workflow

- Reception registers a patient with an initial password, books an appointment, assigns a doctor and adds today's booked appointment to that doctor's queue.
- The doctor sees only their own appointments, starts/completes visits, and saves a prescription for a selected patient.
- Each prescription defines inclusive start/end dates, daily medicine times and an optional follow-up interval after the end date. Saving it creates dose records in the same transaction. Existing prescriptions are backfilled idempotently when a patient loads doses.
- Patients sign in with their email and initial password, see treatments and medicine details, mark today's doses taken, and review history. Repeat marking preserves the original taken timestamp.
- Doctor tabs show treated patients, that doctor's treatment history, upcoming follow-ups and SQL-based statistics.
- Follow-ups within the next three days appear under Notifications. Reception notifications list today's bookings awaiting assignment. These are in-app queries, not background email/SMS delivery.
- Settings persist the user's name/phone and support password changes after verifying the current password.

No demo records are used by runtime endpoints. All authenticated requests check the current active user and role in the database.

## Main endpoints

All paths start with `/api`. Except health and login, requests need `Authorization: Bearer <token>`.

| Resource       | Endpoints                                                                                                                    |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Authentication | `POST /auth/login`, `GET /auth/me`, `PATCH /auth/me`, `PATCH /auth/password`                                                 |
| Patients       | `GET /patients?search=`, `POST /patients`, `GET /doctors`                                                                    |
| Appointments   | `GET /appointments?date=YYYY-MM-DD`, `POST /appointments`, `PATCH /appointments/:id/queue`, `PATCH /appointments/:id/status` |
| Prescriptions  | `GET /prescriptions/mine`, `POST /prescriptions`                                                                             |
| Doses          | `GET /doses/today`, `GET /doses/history`, `PATCH /doses/:id/taken`                                                           |
| Doctor         | `GET /doctor/patients`, `GET /doctor/patients/:id/prescriptions`, `GET /doctor/follow-ups`, `GET /doctor/statistics`         |
| Other          | `GET /notifications`, `GET /health`                                                                                          |

Prescription daily times use `HH:MM`; appointment timestamps must include `Z` or an explicit timezone offset. IDs are UUIDs. Validation failures return JSON 400, authentication 401, permissions 403, conflicts 409, and known database availability errors 503.

## Firebase Admin setup

Firebase Admin is available through `src/config/firebase.js`. It initializes lazily using Application Default Credentials, so existing API routes do not require Firebase to run. Set these server-only values in the ignored `backend/.env`:

```dotenv
GOOGLE_APPLICATION_CREDENTIALS="C:/absolute/private/location/firebase-admin.json"
FIREBASE_PROJECT_ID=your-firebase-project-id
```

Keep the service-account JSON outside this repository, with access restricted to the server's OS account. Never put it in Flutter assets, frontend files, or source control. On a deployed host, use that host's private secret mount or managed Google identity instead of a developer's Windows path. Setup follows [Firebase Admin documentation](https://firebase.google.com/docs/admin/setup).

Run `npm --prefix backend run firebase:check` to verify Google credential authentication and initialize the Messaging SDK. It does not send notifications or verify delivery to a phone. Restart the backend after changing environment settings.

### Automatic medication push reminders

For an existing database, run `npm --prefix backend run db:migrate:push` once (safe to repeat). New databases include these tables in `database.sql`. Set `PUSH_NOTIFICATIONS_ENABLED=true` and restart the API. The startup log must show `Medication push worker enabled (60-second checks).`

The worker starts after the HTTP server binds successfully and checks again 60 seconds after each completed cycle. It uses `users.fid` for active customers, sends only pending/untaken doses due within the last 15 minutes, and never sends future doses early. Schedule timestamps use `APP_TIMEZONE`. A cycle processes up to 500 candidates; larger deployments need a queue-based worker. Legacy prescriptions get today's dose records backfilled automatically.

Successful FCM acceptance is persisted in `dose_push_deliveries`, preventing normal repeat sends across restarts. A PostgreSQL advisory lock prevents overlapping workers. Failures retry at least one minute apart, at most five attempts within the 15-minute window. Invalid/unregistered device identifiers are removed only if they still match the attempted identifier. Delivery is not exactly-once: a crash after Firebase acceptance but before persisting success can cause a retry. The payload's `doseId` and Android notification tag provide stable identities for app-side deduplication. A dose marked taken after a send cannot recall a notification already in transit.

The payload contains a visible medication reminder, default sound, `type=medication_reminder`, `doseId`, `scheduledAt`, and `screen=today_doses`. Messages expire 15 minutes after the scheduled dose, including in Firebase's offline queue. Firebase acceptance does not prove that the device displayed the message.

### Mobile device registration

Use `PUT /api/auth/push-device` with the signed-in user's Bearer token and JSON `{ "fid": "<device identifier>" }`. It returns `{ "ok": true }` and writes only the authenticated account's `users.fid`. Upload again after login and whenever the identifier changes. A shared device is removed from the previous account on registration. One device per account is supported; the latest registration replaces the previous one.

Before logout, call `DELETE /api/auth/push-device` with the same JSON body and Bearer token. The identifier must match so an older device cannot remove a newer registration. Clear local notifications and handle offline logout/device-token invalidation in the app.

`PUSH_TARGET_TYPE=token` (default) targets FCM registration tokens, such as values from `FirebaseMessaging.instance.getToken()`. If the mobile client uses registered Firebase Installation IDs, set `PUSH_TARGET_TYPE=fid`. Both modes read the existing column name `fid`; do not store a Firebase Auth UID there. See [Firebase's device targeting documentation](https://firebase.google.com/docs/cloud-messaging/send/admin-sdk).

The Flutter app must use the same Firebase project, request notification permissions, create the Android `medication_reminders` channel with sound, handle foreground notifications, and route notification taps to today's doses after authentication. Apple apps additionally need APNs configuration. This workspace contains the backend/web app, not the Flutter implementation. Existing `/notifications` remains an in-app query; this worker sends medication reminders, not follow-up reminders.

## Backend structure and tests

`routes/` declares permissions and endpoints; `controllers/` validates HTTP input; `services/` implements SQL workflows; `middleware/` handles authentication and errors; `config/` loads environment settings. `app.js` composes Express and `server.js` starts it.

Run `npm --prefix backend test`. Tests execute the schema and production SQL against PGlite, an isolated PostgreSQL engine, through the real HTTP routes. They do not require credentials and never touch your configured database. They cover authentication, role/record isolation, validation, queue transitions, dose generation, follow-ups, settings and transaction rollback. Live PostgreSQL connectivity still requires your configuration.
