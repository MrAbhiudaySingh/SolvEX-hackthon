// End-to-end API test. Start the server (php artisan serve), run: php artisan migrate:fresh --seed, then: node scripts/smoke-test.mjs
const B = 'http://127.0.0.1:8000/api';
let pass = 0, fail = 0;
async function call(method, path, body, token) {
  const r = await fetch(B + path, { method, headers: { 'Content-Type': 'application/json', Accept: 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { s: r.status, j };
}
function check(name, cond, extra = '') { if (cond) { pass++; console.log('PASS', name, extra); } else { fail++; console.log('FAIL', name, extra); } }
const login = async (e) => (await call('POST', '/auth/login', { email: e, password: 'password' })).j.token;

const admin = await login('admin@campus.test');
const maint = await login('maintenance@campus.test');
const s1 = await login('student1@campus.test');
const s2 = await login('student2@campus.test');
const committee = await login('committee@campus.test');
check('login', admin && maint && s1 && s2 && committee);

let r = await call('GET', '/meta'); check('meta', r.s === 200 && r.j.categories.length > 5);
r = await call('GET', '/complaints', null); check('auth required', r.s === 401);

// 9. Natural language
r = await call('POST', '/smart/parse', { text: 'The fan in room 214 of hostel a is sparking and smells of burning, please fix fast' }, s1);
check('NL parse', r.s === 200 && r.j.category === 'electrical' && r.j.severity === 5 && r.j.location?.code === 'BH-A' && r.j.room === '214', JSON.stringify({ c: r.j.category, s: r.j.severity, l: r.j.location?.code, d: r.j.department?.name, dup: r.j.possible_duplicates?.length }));
// 1. Duplicate detection (seeded fan complaint should be found)
check('NL finds duplicate', r.j.possible_duplicates?.length > 0, r.j.possible_duplicates?.[0]?.code);

r = await call('POST', '/smart/complaints', { text: 'wifi is not working in library since yesterday, cannot download papers' }, s1);
check('NL create + 3. routing', r.s === 201 && r.j.complaint.category === 'internet' && r.j.routing.department === 'IT Services', JSON.stringify(r.j.routing));
const nlId = r.j.complaint.id;

// structured create + duplicates
r = await call('POST', '/complaints/check-duplicates', { description: 'No water supply in girls hostel since morning', location_id: 3 }, s2);
check('check duplicates', r.s === 200 && r.j.duplicates.length >= 2, r.j.duplicates.map(d => d.code + ':' + d.similarity).join(' '));
const [dupA, dupB] = r.j.duplicates;

r = await call('POST', '/complaints', { title: 'Tap broken', description: 'The tap in 1st floor washroom is broken and water is leaking', location_id: 1 }, s2);
check('create complaint', r.s === 201 && r.j.complaint.code.startsWith('CMP-') && r.j.complaint.department_id, `${r.j.complaint.code} prio=${r.j.complaint.priority}`);
const cid = r.j.complaint.id;

// 5. Upvote
r = await call('POST', `/complaints/${cid}/upvote`, null, s1); check('upvote', r.s === 200 && r.j.upvotes_count === 1);
r = await call('POST', `/complaints/${cid}/upvote`, null, s1); check('upvote idempotent', r.j.upvotes_count === 1);
r = await call('POST', `/complaints/${cid}/upvote`, null, s2); check('cannot upvote own', r.s === 422);

// 7. Priority
r = await call('GET', `/complaints/${cid}/priority`, null, s2); check('smart priority', r.s === 200 && r.j.score > 0 && r.j.breakdown.affected_users.value === 2, `${r.j.score} ${r.j.label}`);

// staff actions + 4. DNA
r = await call('PATCH', `/complaints/${cid}/assign`, { assigned_to: 2, note: 'Plumber on the way' }, maint); check('assign', r.s === 200 && r.j.status === 'assigned');
r = await call('PATCH', `/complaints/${cid}/status`, { status: 'in_progress' }, maint); check('status change', r.s === 200);
r = await call('POST', `/complaints/${cid}/comments`, { note: 'Need spare washer', internal: true }, maint); check('internal comment', r.s === 201);
r = await call('POST', `/complaints/${cid}/decisions`, { decision: 'replace tap', note: 'Old fitting corroded' }, maint); check('decision', r.s === 201);
r = await call('PATCH', `/complaints/${cid}/status`, { status: 'resolved', note: 'Tap replaced' }, maint); check('resolve', r.s === 200 && r.j.resolved_at);
r = await call('PATCH', `/complaints/${nlId}/status`, { status: 'resolved' }, maint); check('other dept blocked', r.s === 403);
r = await call('GET', `/complaints/${cid}/dna`, null, maint); check('DNA staff', r.s === 200 && r.j.timeline.length >= 7 && r.j.summary.time_to_resolution_hours !== null, JSON.stringify(r.j.summary));
const staffEvents = r.j.timeline.length;
r = await call('GET', `/complaints/${cid}/dna`, null, s2); check('DNA student hides internal', r.s === 200 && r.j.timeline.length < staffEvents && !r.j.timeline.some(e => e.is_internal));

// merge duplicates
r = await call('POST', `/complaints/${dupB.id}/merge`, { into_id: dupA.id }, admin); check('merge', r.s === 200 && r.j.upvotes_count >= 1, `${dupB.code} -> ${dupA.code}`);
r = await call('POST', `/complaints/${dupB.id}/upvote`, null, s2); check('upvote merged blocked', r.s === 422);

// 6. Whistleblow
r = await call('POST', '/whistleblow', { title: 'Mess contractor bribe', description: 'Mess contractor is paying staff to skip hygiene inspections.', allow_identity_vault: true }, s1);
check('whistleblow submit', r.s === 201 && r.j.code.startsWith('WB-') && r.j.tracking_token);
const wb = r.j;
r = await call('POST', '/whistleblow/track', { code: wb.code, token: wb.tracking_token }); check('whistleblow track', r.s === 200 && r.j.status === 'open');
r = await call('POST', '/whistleblow/track', { code: wb.code, token: 'wrong' }); check('whistleblow wrong token', r.s === 404);
r = await call('GET', '/public/issues?per_page=100'); check('whistleblow hidden from public', !r.j.data.some(i => i.code.startsWith('WB-')));
r = await call('GET', '/whistleblow', null, committee); check('committee sees reports', r.s === 200 && r.j.data.length >= 2 && !('reporter_id' in r.j.data[0]));
r = await call('GET', '/whistleblow', null, maint); check('other staff blocked', r.s === 403);
const wbRow = (await call('GET', '/whistleblow', null, admin)).j.data.find(x => x.code === wb.code);
r = await call('POST', `/admin/whistleblow/${wbRow.id}/reveal`, { reason: 'short' }, admin); check('reveal needs reason', r.s === 422);
r = await call('POST', `/admin/whistleblow/${wbRow.id}/reveal`, { reason: 'Formal inquiry ordered by the disciplinary board' }, admin); check('reveal identity (audited)', r.s === 200 && r.j.identity.email === 'student1@campus.test');

// 8. QR
r = await call('GET', '/qr/BH-A'); check('QR info', r.s === 200 && r.j.location.code === 'BH-A' && r.j.quick_categories.length);
r = await call('POST', '/qr/BH-A/complaints', { description: 'Corridor light on 1st floor not working' }); check('QR guest submit (anonymous)', r.s === 201 && r.j.complaint.is_anonymous && r.j.tracking_token && r.j.complaint.source === 'qr');

// 2. Heatmap, 10. recurring
r = await call('GET', '/public/heatmap'); check('heatmap', r.s === 200 && r.j.points.length > 3 && r.j.points[0].intensity === 1, r.j.points.slice(0, 3).map(p => p.name + ':' + p.weight).join(', '));
r = await call('GET', '/insights/recurring', null, admin); check('recurring prediction', r.s === 200 && r.j.patterns.length >= 4, r.j.patterns.map(p => `${p.category}@${p.location} next ${p.predicted_next} (${p.confidence})`).join(' | '));

// 17. public board
r = await call('GET', '/public/issues'); check('public board', r.s === 200 && r.j.data.length && !('reporter_id' in r.j.data[0]));
r = await call('GET', `/public/issues/${cid}`); check('public issue timeline', r.s === 200 && r.j.progress === 100 && r.j.timeline.length);
r = await call('GET', '/public/stats'); check('public stats', r.s === 200 && r.j.open > 0);

// 16/18. suggestions -> project
r = await call('POST', '/suggestions', { title: 'More solar lights on campus roads', description: 'Install solar powered street lights on the internal roads' }, s1); check('suggestion create', r.s === 201);
const sug = r.j.suggestion.id;
r = await call('POST', `/suggestions/${sug}/vote`, null, s2); check('suggestion vote', r.j.votes_count === 1);
r = await call('POST', `/admin/suggestions/${sug}/convert`, { volunteer_slots: 2, budget: 50000 }, admin); check('idea to project', r.s === 201 && r.j.suggestion_id === sug);
const pid = r.j.id;
r = await call('POST', `/admin/suggestions/${sug}/convert`, {}, admin); check('no double convert', r.s === 422);

// 19. volunteers
r = await call('POST', `/projects/${pid}/volunteer`, { skills: 'electrical' }, s1); check('volunteer apply', r.s === 201);
const vid = r.j.id;
r = await call('PATCH', `/projects/${pid}/volunteers/${vid}`, { status: 'approved' }, admin); check('volunteer approve', r.s === 200 && r.j.status === 'approved');
r = await call('POST', `/projects/${pid}/volunteers/${vid}/hours`, { hours: 3 }, admin); check('log hours', r.j.hours_logged === 3);
r = await call('POST', `/projects/${pid}/updates`, { note: 'Site survey done', progress: 20 }, admin); check('project update', r.s === 201 && r.j.project.status === 'in_progress');

// 20. lost & found
r = await call('POST', '/lost-found', { type: 'lost', title: 'Blue Milton water bottle', description: 'with stickers, left at sports complex', color: 'blue', category: 'bottle', location_id: 9 }, s1);
check('lost report + matches', r.s === 201 && r.j.possible_matches.length >= 1, r.j.possible_matches.map(m => m.item.title + ':' + m.score).join(', '));
const found = r.j.possible_matches[0].item;
r = await call('POST', `/lost-found/${found.id}/claims`, { proof: 'It has a Spiderman sticker and my initials SK' }, s1); check('claim', r.s === 201);
const claimId = r.j.id;
r = await call('PATCH', `/lost-found/${found.id}/claims/${claimId}`, { status: 'approved' }, s1); check('claimant cannot self-approve', r.s === 403);
r = await call('PATCH', `/lost-found/${found.id}/claims/${claimId}`, { status: 'approved' }, admin); check('approve claim', r.s === 200);

// 22. venues + booking
const day = new Date(Date.now() + 3 * 86400e3).toISOString().slice(0, 10);
r = await call('GET', `/venues/4/availability?date=${day}`); check('availability', r.s === 200 && r.j.slots.length === 13);
r = await call('POST', '/bookings', { venue_id: 4, title: 'Study group', starts_at: `${day} 10:00`, ends_at: `${day} 12:00`, attendees: 30 }, s1); check('book classroom', r.s === 201 && r.j.workflow_instance?.current_node === 'office', r.j.status);
const bk = r.j;
r = await call('POST', '/bookings', { venue_id: 4, title: 'Clash', starts_at: `${day} 11:00`, ends_at: `${day} 13:00`, attendees: 30 }, s2); check('conflict + alternatives', r.s === 422 && r.j.alternatives.length >= 1, r.j.alternatives?.map(a => a.name).join(','));
r = await call('POST', '/bookings', { venue_id: 4, title: 'Too big', starts_at: `${day} 14:00`, ends_at: `${day} 15:00`, attendees: 500 }, s2); check('capacity check', r.s === 422);
r = await call('GET', `/bookings/calendar?from=${day}&to=${day}`); check('calendar feed', r.s === 200 && r.j.length >= 1);

// 21. workflows
r = await call('GET', '/admin/workflows/node-types', null, admin); check('node palette', r.s === 200 && r.j.node_types.length === 6);
r = await call('POST', '/admin/workflows/validate', { definition: { nodes: [{ id: 'a', type: 'start', data: {} }], edges: [] } }, admin); check('validate catches errors', r.j.valid === false && r.j.errors.length, r.j.errors.join(' / '));
const wf = (await call('GET', '/admin/workflows', null, admin)).j[0];
r = await call('POST', '/admin/workflows/simulate', { definition: wf.definition, subject: { attendees: 300 }, decisions: { dean: 'rejected' } }, admin); check('simulate', r.s === 200 && r.j.outcome === 'rejected', r.j.path.map(p => p.node).join('>'));
r = await call('GET', '/approvals/pending', null, admin); check('approval inbox', r.s === 200 && r.j.length >= 2);
r = await call('POST', `/approvals/${bk.workflow_instance.id}/decide`, { decision: 'approved' }, maint); check('wrong dept cannot approve', r.s === 403);
r = await call('POST', `/approvals/${bk.workflow_instance.id}/decide`, { decision: 'approved', comment: 'ok' }, admin); check('approve -> booking approved', r.s === 200 && r.j.status === 'approved' && r.j.subject.status === 'approved');
r = await call('POST', '/admin/workflows', { name: 'Complaint escalation', applies_to: 'complaint', definition: { nodes: [{ id: 's', type: 'start', data: {} }, { id: 'c', type: 'condition', data: { field: 'severity', op: '>=', value: 4 } }, { id: 'y', type: 'end', data: { outcome: 'approved' } }, { id: 'n', type: 'end', data: { outcome: 'rejected' } }], edges: [{ source: 's', target: 'c' }, { source: 'c', target: 'y', label: 'true' }, { source: 'c', target: 'n', label: 'false' }] } }, admin);
check('save workflow', r.s === 201);

// 23. copilot
for (const q of ['How many open complaints are there?', 'How many plumbing complaints this month?', 'Which locations have the most complaints?', 'Which department has the most pending complaints?', 'What is the average resolution time?', 'Show overdue complaints', 'What recurring issues should we expect?', 'Generate a report for last 30 days', 'what is the weather']) {
  r = await call('POST', '/admin/copilot/ask', { question: q }, admin);
  check('copilot: ' + q, r.s === 200 && r.j.answer, `[${r.j.intent}] ${r.j.answer}`);
}
r = await call('POST', '/admin/copilot/ask', { question: 'how many complaints' }, s1); check('copilot admin only', r.s === 403);
r = await fetch(B + '/admin/reports?format=csv', { headers: { Authorization: 'Bearer ' + admin } }); check('CSV report', r.status === 200 && (await r.text()).includes('complaints'));
r = await call('GET', '/admin/dashboard', null, admin); check('dashboard', r.s === 200, JSON.stringify(r.j.complaints));

console.log(`\n${pass} passed, ${fail} failed`);
