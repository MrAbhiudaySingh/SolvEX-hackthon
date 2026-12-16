# Campus Requests API: guide for the UI

Base URL (local): `http://127.0.0.1:8000/api`. All responses are JSON.

**Auth:** `POST /auth/login` returns `{ token, user }`. Send `Authorization: Bearer <token>` on later requests.
`user.role` is `student`, `staff` or `admin`. Use it to decide which screens to show.

**Errors:**
- 401 means not logged in.
- 403 means not allowed.
- 404 means not found or hidden.
- 422 returns `{ message, errors }` for validation errors, or `{ message, problems }` for booking clashes.

**Lists** are paginated: `{ data: [...], current_page, last_page, total, ... }`. Add `?page=2&per_page=20` to page through them.

## Demo accounts (password: `password`)

| Email | Role |
|---|---|
| admin@campus.test | admin (can also reveal whistleblower identity) |
| maintenance@campus.test, it@campus.test, housekeeping@campus.test | staff in that department |
| committee@campus.test | staff, Internal Committee (sees whistleblow reports) |
| student1@campus.test … student8@campus.test | students |

---

## Reference data
| Method | Path | Notes |
|---|---|---|
| GET | `/meta` | categories, statuses, priorities, severity scale, departments (for dropdowns) |
| GET | `/locations?type=hostel` | each location has `lat`, `lng`, `code`, `qr_url` |
| POST | `/auth/register` | `{name,email,password}`, always creates a student |
| GET | `/auth/me` · POST `/auth/logout` | |

## Complaints (features 1, 3, 4, 5, 7)
| Method | Path | Who | Body / query |
|---|---|---|---|
| GET | `/complaints` | any | Students see their own. Staff see their department's (`scope=mine` for their own). Admin sees all. Query: `status` (or `active`), `category`, `priority`, `location_id`, `q`, `sort=priority\|newest\|upvotes`, `assigned_to_me=1` |
| POST | `/complaints/check-duplicates` | any | `{description, title?, location_id?, category?}` returns `{duplicates:[{id,code,title,similarity,upvotes_count}]}`. Call it **before submit** and show "Already reported: upvote instead?" |
| POST | `/complaints` | any | `{title, description, location_id?, category?, severity?(1-5), is_anonymous?}`. Category, severity and department are filled automatically if left out. Returns `{complaint, routing:{department,reason}, possible_duplicates, tracking_token}` |
| GET | `/complaints/{id}` | | includes `has_upvoted`, `priority_breakdown` |
| GET | `/complaints/{id}/dna` | | **Request DNA**: `{summary:{events, assignments, status_changes, comments, time_to_first_response_hours, time_to_resolution_hours}, timeline:[{type, note, data, actor, created_at}]}`. Event types: `created routed assigned status_changed comment decision merged upvoted priority_changed identity_revealed`. Students never see internal events |
| POST/DELETE | `/complaints/{id}/upvote` | student | returns `{upvotes_count, has_upvoted, priority}` |
| GET | `/complaints/{id}/priority` | | `{score 0-100, label low\|medium\|high\|critical, breakdown:{severity, affected_users, waiting_hours, whistleblow_boost}}` |
| GET | `/complaints/{id}/duplicates` | | suggested merges |
| POST | `/complaints/{id}/comments` | any | `{note, internal?}` (only staff can mark a comment internal) |
| PATCH | `/complaints/{id}/status` | staff of dept | `{status: open\|assigned\|in_progress\|resolved\|closed\|rejected, note?}` |
| PATCH | `/complaints/{id}/assign` | staff | `{assigned_to?: userId, department_id?: reroute, note?}` |
| POST | `/complaints/{id}/decisions` | staff | `{decision, note?}` |
| POST | `/complaints/{id}/merge` | staff | `{into_id, note?}` moves supporters to the target complaint |

**Smart priority** = severity × 12 + affected users (up to 25) + waiting time against the department SLA (up to 15) + 10 for whistleblow reports. It is recalculated on every upvote, merge and status change. Admins can run `POST /admin/complaints/recalculate-priority` to recalculate everything.

## Natural language tickets (feature 9)
- `POST /smart/parse` with `{text}` returns a preview: `{title, category, category_confidence, severity, severity_signals, location, room, department, routing_reason, possible_duplicates, missing_fields, follow_up_question}`. Show it as an editable form.
- `POST /smart/complaints` with `{text, location_id?, is_anonymous?, overrides?:{title,category,severity,location_id}}` saves the complaint (same response as POST /complaints, plus `parsed`).

## QR-to-Request (feature 8)
Each location's `qr_url` is `FRONTEND_URL/report?loc=CODE`. The UI renders that URL as a QR image; `GET /admin/qr-sheet` lists them all for printing.
- `GET /qr/{code}` returns `{location, quick_categories, open_issues_here}`. Show the open issues so people upvote instead of filing again.
- `POST /qr/{code}/complaints` with `{description, title?, category?, severity?, is_anonymous?}` works **without login**. Guests are filed anonymously and receive a `tracking_token`.

## Anonymous whistleblowing (feature 6)
- `POST /whistleblow` (login optional) with `{title, description, category?, location_id?, allow_identity_vault?}` returns `{code, tracking_token}`. Show these once and tell the user to save them. With `allow_identity_vault=false` nothing about the sender is stored.
- `POST /whistleblow/track` with `{code, token}` returns the status and updates. No login needed.
- `POST /whistleblow/follow-up` with `{code, token, note}` lets the reporter add information.
- `GET /whistleblow` is for the Internal Committee and admins. It never includes identity, only `identity_on_file`.
- `POST /admin/whistleblow/{id}/reveal` with `{reason (min 15 chars)}` only works for admins with `can_reveal_identity`. Every reveal is permanently logged in the DNA.

These reports never appear on the public board, the heatmap or in duplicate checks.

## Heatmap & recurring issues (features 2, 10)
- `GET /public/heatmap?from=&to=&category=&status=active` returns `{points:[{location_id, name, lat, lng, complaints, active, affected_users, avg_severity, top_categories, weight, intensity 0-1}]}`. Use `intensity` for the colour scale, on Leaflet or a campus image.
- `GET /insights/recurring?days=180&min=3` (staff) returns `{patterns:[{location, category, occurrences, avg_gap_days, last_seen, predicted_next, days_until_next, overdue, confidence, risk, recommendation, complaint_codes}]}`

## Public issue board (feature 17), no login
- `GET /public/issues?status=active&category=&location_id=&q=&sort=newest` (each item has `progress` 0-100)
- `GET /public/issues/{id}` returns the issue plus a public `timeline` with no names.
- `GET /public/stats`

## Suggestions, idea to project, volunteers (features 16, 18, 19)
| Method | Path | Notes |
|---|---|---|
| GET | `/suggestions?sort=popular\|newest&status=` | `has_voted` per item |
| POST | `/suggestions` | `{title, description, category?, location_id?}` returns `{suggestion, similar_ideas}` |
| POST/DELETE | `/suggestions/{id}/vote` | |
| PATCH | `/admin/suggestions/{id}/review` | `{status: under_review\|approved\|rejected, admin_note?}` |
| POST | `/admin/suggestions/{id}/convert` | `{title?, department_id?, owner_id?, target_date?, budget?, volunteer_slots?}` creates a **project** |
| GET | `/projects?needs_volunteers=1` · `/projects/{id}` | project includes `updates`, `open_slots`, `my_volunteer_status` |
| POST | `/projects/{id}/updates` | owner/admin: `{note, progress?, status?}` |
| POST/DELETE | `/projects/{id}/volunteer` | student: `{skills?, availability?}` |
| GET | `/projects/{id}/volunteers` · PATCH `/projects/{id}/volunteers/{vid}` `{status: approved\|rejected}` · POST `.../hours` `{hours}` | owner/admin |
| GET | `/me/volunteering` | |

## Lost & found (feature 20)
| Method | Path | Notes |
|---|---|---|
| GET | `/lost-found?type=lost\|found&status=open\|all&q=&mine=1` | |
| POST | `/lost-found` | `{type, title, description?, category?, color?, location_id?, occurred_on?, image_url?}` returns `{item, possible_matches:[{item, score}]}` |
| GET | `/lost-found/{id}/matches` | |
| POST | `/lost-found/{id}/claims` | `{proof}` (found items only) |
| GET | `/lost-found/{id}/claims` · PATCH `/lost-found/{id}/claims/{claimId}` `{status}` | finder or staff. Approving one claim rejects the others |
| PATCH | `/lost-found/{id}` | `{status: open\|claimed\|returned\|closed}` |
| GET | `/me/claims` | |

## Venue booking calendar (feature 22)
| Method | Path | Notes |
|---|---|---|
| GET | `/venues?type=&min_capacity=&from=&to=` | with `from`+`to`, returns only venues free in that slot |
| GET | `/venues/{id}/availability?date=YYYY-MM-DD` | `{bookings, slots:[{start,end,free}]}` (hourly) |
| GET | `/bookings/calendar?from=&to=&venue_id=&type=` | events `{id,title,start,end,status,venue}`, ready for FullCalendar |
| POST | `/bookings` | `{venue_id, title, purpose?, starts_at, ends_at, attendees}`. Checks capacity, opening hours and clashes. A clash returns 422 with `{problems, conflict, alternatives}`. If an active booking workflow exists, it starts automatically |
| GET | `/bookings` · `/bookings/{id}` · POST `/bookings/{id}/cancel` | |
| PATCH | `/admin/bookings/{id}/decide` | `{status: approved\|rejected}` |

## Visual workflow designer (feature 21), admin
The definition is **React Flow compatible**: `{nodes:[{id,type,position:{x,y},data:{label,...}}], edges:[{id,source,target,label?}]}`.

| Node type | `data` | Outgoing edge labels |
|---|---|---|
| start | | (one edge) |
| approval | `role: staff\|admin`, `department?: slug` | `approved`, `rejected` (a missing reject edge rejects the whole process) |
| condition | `field` (for example `attendees`, `severity`, `venue.type`, `duration_hours`), `op` (`> >= < <= == != contains in`), `value` | `true`, `false` |
| notify | `to`, `message` | (one edge) |
| set_status | `status` | (one edge) |
| end | `outcome: approved\|rejected` | none |

- `GET /admin/workflows/node-types` returns the palette for the sidebar.
- `POST /admin/workflows/validate` with `{definition}` returns `{valid, errors[]}`. Call it while the admin draws.
- `POST /admin/workflows/simulate` with `{definition, subject:{attendees:300}, decisions:{nodeId:'rejected'}}` returns `{path, outcome}`. Use it for a "Test run" button.
- `GET/POST/PUT/DELETE /admin/workflows` takes `{name, applies_to: booking|complaint|suggestion|project, definition, is_active}`. Only one workflow is active per type.
- `GET /approvals/pending` is the staff or admin approval inbox. `POST /approvals/{instanceId}/decide` takes `{decision: approved|rejected, comment?}`.
- `GET /admin/workflows/instances?status=running`, `GET /admin/workflows/instances/{id}` (with `history`)

## Admin copilot & reports (feature 23)
- `POST /admin/copilot/ask` with `{question}` returns `{intent, answer, data}`. Get example questions from `GET /admin/copilot/examples`.
  It understands counts, rankings by location, department or category, average resolution time, overdue/SLA, critical items, recurring predictions, suggestions, bookings, volunteers, lost & found and reports. It also handles time windows like "today", "this week", "last month" and "last 14 days".
- `GET /admin/reports?from=&to=&format=json|csv` returns an operations report.
- `GET /admin/dashboard` returns stat cards for staff and admins.
- `GET/POST /admin/users`, `PATCH /admin/users/{id}` `{role, department_id, can_reveal_identity}`
- `GET /admin/departments`, `PATCH /admin/departments/{id}` `{keywords[], sla_hours}`. The keywords drive auto-routing.
- `POST /admin/locations` `{name, code, building?, type?, lat?, lng?, aliases?[]}`
