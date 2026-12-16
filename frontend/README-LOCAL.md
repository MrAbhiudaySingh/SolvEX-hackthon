# SolvEX UI (local only)

React UI for SolvEX.

## Start
```powershell
powershell -ExecutionPolicy Bypass -File .\frontend\start.ps1
```
This opens two windows (the API on :8000 and the UI on :5173) and then the browser.

To reset the demo data: `cd backend` then `C:\xampp\php\php.exe artisan migrate:fresh --seed`

Demo logins use the password `password`. On the sign-in page, click Student, Maintenance, IT, Committee or Admin.

## Stack
React 18 + Vite, React Router, React Flow (workflow designer), Leaflet (heatmap) and qrcode.react.
Calls go to `/api`, which Vite proxies to `http://127.0.0.1:8000`.
