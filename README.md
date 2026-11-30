# MediGuard

MediGuard is organized as requested: `webapp/backend`, `webapp/frontend`, and `app` (Flutter). The web dashboard includes role-specific receptionist, doctor, and patient views. The Flutter starter has doctor/patient navigation and local notification support.

## PostgreSQL setup

1. Create a database named `mediguard` in PostgreSQL.
2. Run `webapp/database.sql` against that database (for example, in pgAdmin Query Tool).
3. Copy `webapp/backend/.env.example` to `webapp/backend/.env`, set `DATABASE_URL` and a long random `JWT_SECRET`.
4. Install and start the API: `cd webapp/backend && npm install && npm run dev`.
5. In another terminal start web UI: `cd webapp/frontend && npm install && npm run dev`.

API listens on port 4000; Vite serves the frontend on port 5173. The initial web UI is a design prototype and currently uses sample dashboard data; login API and core protected API endpoints are present. To use real accounts, add users with bcrypt password hashes and assign roles. The Flutter app is a starter; configure Android/iOS notification permissions and API URL before device testing.
