# SolvEX: Campus Requests Platform

Clubs, hostels and departments still run requests on WhatsApp, Excel and paper. SolvEX digitizes campus complaints, community ideas, lost & found and venue booking, with status tracking and an admin view.

- `backend/`: Laravel 12 REST API (PHP 8.2+, SQLite by default, MySQL supported)
- `frontend/`: React UI (Vite, Apple-inspired design). Run `npm install` then `npm run dev`, or use `frontend/start.ps1` on Windows to start both servers

The full endpoint guide for the UI is in [backend/API.md](backend/API.md).

## Run the backend

You need PHP 8.2+ (XAMPP works) and Composer.

```bash
cd backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate:fresh --seed     # creates database/database.sqlite with demo data
php artisan serve                    # http://127.0.0.1:8000/api
```

Demo logins (password `password`): `admin@campus.test`, `maintenance@campus.test`, `it@campus.test`, `committee@campus.test`, `student1@campus.test` to `student8@campus.test`.

End-to-end check (needs Node 18+, the server running and a fresh seed): `node scripts/smoke-test.mjs`

To use MySQL instead of SQLite, set `DB_CONNECTION=mysql` plus `DB_DATABASE`, `DB_USERNAME` and `DB_PASSWORD` in `.env`, then run the migration again.

Set `FRONTEND_URL` in `.env` to where the React app runs (default `http://localhost:5173`). It is used for QR-code links. CORS is open for `/api/*`.

## Features

| # | Feature | How it works |
|---|---|---|
| 1 | Duplicate detection | word similarity plus same place and category; suggests upvoting and lets staff merge duplicates |
| 2 | Request heatmap | complaints and affected users per location with lat/lng and a 0–1 intensity |
| 3 | Automatic routing | department keywords and category map; the reason is logged |
| 4 | Request DNA | append-only event log of creation, routing, assignment, status, comments, decisions and merges |
| 5 | Crowd support | upvotes raise priority |
| 6 | Anonymous whistleblowing | no-login reports with a tracking token; identity kept in an encrypted vault; audited reveal |
| 7 | Smart priority | severity + affected users + waiting time against the SLA |
| 8 | QR-to-Request | QR per location, guest submission |
| 9 | Natural-language tickets | free text turned into title, category, severity, location, room and department |
| 10 | Recurring issue prediction | average gap between repeats predicts the next occurrence, with a recommendation |
| 16–19 | Suggestions → projects → volunteers | voting, similar-idea hints, conversion into tracked projects, volunteer slots and hours |
| 17 | Public issue board | anonymised public progress and timeline |
| 20 | Lost & found | lost/found matching and ownership claims with proof |
| 21 | Visual workflow designer | React Flow node graphs: approval, condition, notify, set_status, end; validate, simulate and run |
| 22 | Venue booking calendar | availability slots, clash and capacity checks, alternatives, calendar feed, workflow approval |
| 23 | Admin copilot | questions in plain English answered from live data, plus JSON/CSV reports |

All "smart" features are rule-based and free: no paid AI API is needed.
