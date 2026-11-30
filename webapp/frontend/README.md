# MediGuard frontend

From the repository root:

```sh
npm --prefix frontend install
npm --prefix frontend run dev
```

Start and initialize the backend as described in `../backend/README.md`. Vite proxies `/api` to `http://localhost:4000`. For deployment, set `VITE_API_URL` to your backend's full API URL (including `/api`), or configure the web server to proxy `/api`. Set backend `CLIENT_ORIGIN` to the deployed frontend origin. These Vite variables are applied at build time.

`VITE_APP_TIMEZONE` defaults to `Asia/Kolkata` and should match the backend's `APP_TIMEZONE`. Prescription times and displayed schedules use that timezone. The appointment booking input uses the user's device-local time and sends an ISO timestamp with timezone information.

## Sessions and pages

Login calls the API with the entered credentials and selected role. The returned JWT is stored in `localStorage` under `mediguard.token`, sent in the Bearer authorization header, and validated via `/auth/me` when restoring a session. Logout, expiry and an API 401 clear the stored session. Logout also propagates to other tabs. No passwords are persisted in browser storage.

- Patient: dashboard, treatment list with expandable medicines, medication history.
- Doctor: dashboard/visit queue, treated patients and their treatment details, follow-up visits, statistics, new prescription form.
- Receptionist: dashboard, date-filtered appointments, booking form, today's patient queue, patient registration.
- All roles: account settings, password changes and notifications.

All displayed records come from the API. Empty databases display empty states, and unavailable APIs display retryable errors rather than sample data.

`pages/` composes screens, `components/` contains reusable UI, `services/` handles API/session storage, `hooks/` manages authentication and request state, and `styles/` contains the existing visual theme and forms.

## Verification

```sh
npm --prefix frontend test
npm --prefix frontend run build
```

Frontend tests use a simulated API to verify user interactions and request payloads. Backend tests separately execute the actual SQL against an isolated PostgreSQL engine.
