<?php

namespace Database\Seeders;

use App\Models\Booking;
use App\Models\Complaint;
use App\Models\Department;
use App\Models\LostFoundItem;
use App\Models\Location;
use App\Models\Project;
use App\Models\Suggestion;
use App\Models\User;
use App\Models\Venue;
use App\Models\Workflow;
use App\Services\ComplaintService;
use App\Services\WorkflowEngine;
use Illuminate\Database\Seeder;

/**
 * Demo data for local development. All demo accounts use the password "password".
 *   admin@campus.test        admin (can reveal whistleblower identity)
 *   maintenance@campus.test  staff, Maintenance
 *   it@campus.test           staff, IT Services
 *   committee@campus.test    staff, Internal Committee (sees whistleblow reports)
 *   student1..8@campus.test  students
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $depts = collect([
            ['Maintenance', 'maintenance', 48, ['repair', 'broken', 'leak', 'light', 'fan', 'pipe', 'door', 'lift', 'electric', 'water']],
            ['IT Services', 'it', 24, ['wifi', 'internet', 'network', 'projector', 'computer', 'printer', 'portal', 'lan']],
            ['Housekeeping', 'housekeeping', 24, ['clean', 'garbage', 'dustbin', 'smell', 'pest', 'mosquito', 'sweep']],
            ['Mess & Canteen', 'mess', 24, ['food', 'mess', 'canteen', 'meal', 'menu', 'hygiene']],
            ['Security', 'security', 12, ['theft', 'cctv', 'guard', 'unsafe', 'stranger', 'gate']],
            ['Transport', 'transport', 72, ['bus', 'shuttle', 'parking', 'driver']],
            ['Health Centre', 'health', 6, ['medical', 'doctor', 'sick', 'injury', 'ambulance']],
            ['Academics Office', 'academics', 120, ['exam', 'attendance', 'timetable', 'marks', 'faculty']],
            ['Admin Office', 'admin-office', 96, ['fee', 'certificate', 'id card', 'document']],
            ['Internal Committee', 'internal-committee', 48, ['harassment', 'ragging', 'misconduct', 'abuse']],
        ])->mapWithKeys(fn ($d) => [$d[1] => Department::create(['name' => $d[0], 'slug' => $d[1], 'sla_hours' => $d[2], 'keywords' => $d[3], 'email' => $d[1].'@campus.test'])]);

        $admin = User::create(['name' => 'Campus Admin', 'email' => 'admin@campus.test', 'password' => 'password', 'role' => 'admin', 'department_id' => $depts['admin-office']->id, 'can_reveal_identity' => true]);
        $maint = User::create(['name' => 'Ravi (Maintenance)', 'email' => 'maintenance@campus.test', 'password' => 'password', 'role' => 'staff', 'department_id' => $depts['maintenance']->id]);
        $it = User::create(['name' => 'Priya (IT)', 'email' => 'it@campus.test', 'password' => 'password', 'role' => 'staff', 'department_id' => $depts['it']->id]);
        User::create(['name' => 'Committee Chair', 'email' => 'committee@campus.test', 'password' => 'password', 'role' => 'staff', 'department_id' => $depts['internal-committee']->id]);
        User::create(['name' => 'Meena (Housekeeping)', 'email' => 'housekeeping@campus.test', 'password' => 'password', 'role' => 'staff', 'department_id' => $depts['housekeeping']->id]);
        $students = collect(range(1, 8))->map(fn ($i) => User::create(['name' => "Student $i", 'email' => "student$i@campus.test", 'password' => 'password', 'role' => 'student']));

        // Woxsen University campus, Kamkole. Columns: name, code, building, type, lat, lng,
        // map_x, map_y (spot on the rendered campus picture from the ECHO project), aliases.
        $locs = collect([
            ['Boys Hostel A', 'BH-A', 'Hostel Block A', 'hostel', 17.649, 77.7968, 0.662, 0.3, ['bh a', 'hostel a', 'a block']],
            ['Boys Hostel B', 'BH-B', 'Hostel Block B', 'hostel', 17.6494, 77.7982, 0.7, 0.29, ['bh b', 'hostel b', 'b block']],
            ['Girls Hostel', 'GH-1', 'Girls Hostel', 'hostel', 17.6486, 77.8003, 0.7972, 0.753, ['gh', 'ladies hostel']],
            ['Academic Block 1', 'AB-1', 'Academic Block 1', 'academic', 17.6452, 77.7972, 0.3, 0.42, ['ab1', 'block 1']],
            ['Academic Block 2', 'AB-2', 'Academic Block 2', 'academic', 17.6447, 77.799, 0.345, 0.48, ['ab2', 'block 2']],
            ['Central Library', 'LIB', 'Library', 'academic', 17.6458, 77.7983, 0.4197, 0.5431, ['library']],
            ['Oval Dining Hall', 'CAN', 'Oval Dining Hall', 'canteen', 17.64252, 77.79795, 0.7449, 0.4602, ['canteen', 'food court', 'oval']],
            ['Mess Hall', 'MESS', 'Mess', 'canteen', 17.648, 77.7986, 0.7278, 0.6905, ['mess']],
            ['Sports Complex', 'SPORTS', 'Sports Complex', 'sports', 17.6432, 77.7955, 0.8545, 0.4623, ['gym', 'ground', 'sports']],
            ['Main Auditorium', 'AUDI', 'Amphitheatre', 'academic', 17.64693, 77.79999, 0.248, 0.59, ['auditorium', 'audi']],
            ['Main Gate', 'GATE', 'Main Gate', 'outdoor', 17.6402, 77.7978, 0.04, 0.79, ['gate', 'entrance']],
            ['Computer Lab 3', 'LAB-3', 'Academic Block 2', 'academic', 17.6444, 77.7993, 0.33, 0.56, ['lab 3', 'computer lab']],
        ])->mapWithKeys(fn ($l) => [$l[1] => Location::create(['name' => $l[0], 'code' => $l[1], 'building' => $l[2], 'type' => $l[3], 'lat' => $l[4], 'lng' => $l[5], 'map_x' => $l[6], 'map_y' => $l[7], 'aliases' => $l[8]])]);

        $svc = app(ComplaintService::class);

        // recurring patterns: same problem, same place, at regular gaps (feeds prediction)
        $recurring = [
            ['BH-A', 'Water leaking from bathroom pipe on 2nd floor', 'The pipe in the 2nd floor bathroom is leaking again, floor is wet and slippery.', 21, 5],
            ['LAB-3', 'Projector not working in Computer Lab 3', 'Projector does not turn on, class could not be held.', 14, 6],
            ['MESS', 'Dustbins overflowing near mess', 'Garbage overflowing and smelling near the mess back door, mosquitoes everywhere.', 10, 7],
            ['BH-B', 'WiFi not working on 3rd floor', 'Internet connection keeps dropping on the 3rd floor of hostel B.', 12, 6],
        ];
        foreach ($recurring as [$code, $title, $desc, $gap, $times]) {
            for ($i = $times; $i >= 1; $i--) {
                $daysAgo = $i * $gap + rand(-2, 2);
                $res = $svc->create(['title' => $title, 'description' => $desc, 'location_id' => $locs[$code]->id], $students->random());
                $this->age($res['complaint'], $daysAgo, $i > 1 ? rand(6, 60) : null, $i > 1 ? ($res['complaint']->department_id === $maint->department_id ? $maint : $it) : null);
            }
        }

        // active, varied complaints with crowd support
        $active = [
            ['BH-A', 'Ceiling fan sparking in room 214', 'The fan in room 214 sparks when switched on, there is a burning smell. Dangerous!', 1, 3],
            ['GH-1', 'No water supply since morning', 'No water in the whole girls hostel since 6 am, all rooms affected.', 0, 9],
            ['CAN', 'Stale food served at canteen', 'Samosas were stale and oily today, a few students felt sick.', 2, 6],
            ['AB-1', 'Broken chairs in classroom 101', 'Six chairs are broken in room 101, students are standing during lectures.', 5, 4],
            ['LIB', 'Library AC not working', 'AC in the reading hall is not working, too hot to study.', 3, 11],
            ['GATE', 'Street lights off near main gate', 'All street lights near the main gate are off at night, it feels unsafe walking back.', 4, 7],
            ['SPORTS', 'Gym treadmill broken', 'One treadmill belt is torn in the gym.', 8, 1],
            ['AB-2', 'Washroom very dirty on ground floor', 'Ground floor washroom has not been cleaned, bad smell.', 1, 2],
        ];
        foreach ($active as [$code, $title, $desc, $daysAgo, $votes]) {
            $res = $svc->create(['title' => $title, 'description' => $desc, 'location_id' => $locs[$code]->id], $students->random());
            $c = $res['complaint'];
            $this->age($c, $daysAgo);
            foreach ($students->shuffle()->take(min($votes, 8)) as $s) {
                if ($s->id !== $c->reporter_id) $c->upvotes()->firstOrCreate(['user_id' => $s->id]);
            }
            $c->upvotes_count = $c->upvotes()->count() + max(0, $votes - 8);
            $c->save();
            $svc->refreshPriority($c);
        }
        // give a couple of them some handling history (Request DNA)
        $fan = Complaint::where('title', 'like', 'Ceiling fan%')->first();
        $fan->update(['assigned_to' => $maint->id, 'status' => 'in_progress']);
        $fan->log('assigned', $admin, 'Urgent: electrician to visit today', ['assigned_to' => $maint->id, 'name' => $maint->name]);
        $fan->log('status_changed', $maint, 'Power to the fan cut off, replacement ordered', ['from' => 'assigned', 'to' => 'in_progress']);
        $fan->log('comment', $maint, 'Capacitor burnt; wiring checked', [], true);

        // a duplicate waiting to be merged
        $svc->create(['title' => 'No water in girls hostel', 'description' => 'There is no water supply in girls hostel, all rooms affected since morning.', 'location_id' => $locs['GH-1']->id], $students[0]);

        // whistleblow report (identity kept in vault)
        $svc->create(['title' => 'Ragging incident in hostel B', 'description' => 'Seniors are forcing first years to do tasks at night in hostel B.', 'location_id' => $locs['BH-B']->id, 'is_whistleblow' => true, 'category' => 'security'], $students[3]);

        // community
        $ideas = [
            ['Solar panels on hostel roofs', 'Install solar panels on hostel rooftops to cut electricity costs.', 42],
            ['24x7 reading room during exams', 'Keep one reading room open all night during exam weeks.', 67],
            ['Cycle sharing across campus', 'Shared cycles at hostels, academic blocks and library.', 35],
            ['Water bottle refill stations', 'Add RO refill stations in every block to reduce plastic.', 18],
        ];
        foreach ($ideas as $i => [$t, $d, $v]) {
            $s = Suggestion::create(['title' => $t, 'description' => $d, 'category' => 'maintenance', 'user_id' => $students[$i]->id, 'votes_count' => $v]);
            foreach ($students->take(min($v, 8)) as $st) $s->votes()->firstOrCreate(['user_id' => $st->id]);
        }
        $idea = Suggestion::where('title', 'like', 'Cycle sharing%')->first();
        $idea->update(['status' => 'converted']);
        $proj = Project::create(['title' => 'Campus Cycle Sharing', 'description' => $idea->description, 'suggestion_id' => $idea->id,
            'department_id' => $depts['transport']->id, 'owner_id' => $admin->id, 'status' => 'in_progress', 'progress' => 30,
            'target_date' => now()->addMonths(2), 'budget' => 150000, 'volunteer_slots' => 6]);
        $proj->updates()->create(['user_id' => $admin->id, 'note' => 'Vendor shortlisted, docking spots marked.', 'progress' => 30]);
        $proj->volunteers()->create(['user_id' => $students[1]->id, 'skills' => 'Survey, design', 'status' => 'approved', 'hours_logged' => 6]);
        $proj->volunteers()->create(['user_id' => $students[2]->id, 'skills' => 'Social media', 'status' => 'applied']);
        Project::create(['title' => 'Tree Plantation Drive', 'description' => 'Plant 500 saplings around the sports complex.', 'owner_id' => $admin->id,
            'status' => 'planned', 'target_date' => now()->addWeeks(3), 'volunteer_slots' => 25]);

        // lost & found
        LostFoundItem::create(['type' => 'lost', 'title' => 'Black HP laptop charger', 'description' => 'Left in library reading hall', 'category' => 'electronics', 'color' => 'black', 'location_id' => $locs['LIB']->id, 'user_id' => $students[4]->id, 'occurred_on' => now()->subDays(2)]);
        LostFoundItem::create(['type' => 'found', 'title' => 'Laptop charger HP black', 'description' => 'Found on a table in the library', 'category' => 'electronics', 'color' => 'black', 'location_id' => $locs['LIB']->id, 'user_id' => $students[5]->id, 'occurred_on' => now()->subDay()]);
        LostFoundItem::create(['type' => 'found', 'title' => 'Blue water bottle', 'description' => 'Milton bottle with stickers', 'category' => 'bottle', 'color' => 'blue', 'location_id' => $locs['SPORTS']->id, 'user_id' => $students[6]->id, 'occurred_on' => now()->subDays(3)]);
        LostFoundItem::create(['type' => 'lost', 'title' => 'Student ID card', 'description' => 'ID card of Student 8 in a red holder', 'category' => 'id_card', 'color' => 'red', 'location_id' => $locs['CAN']->id, 'user_id' => $students[7]->id, 'occurred_on' => now()]);

        // venues + booking workflow
        $venues = collect([
            ['Main Auditorium', 'auditorium', 600, 'AUDI', ['stage', 'sound', 'projector']],
            ['Seminar Hall 1', 'event_space', 150, 'AB-1', ['projector', 'mic']],
            ['Seminar Hall 2', 'event_space', 120, 'AB-2', ['projector']],
            ['Classroom 101', 'classroom', 60, 'AB-1', ['whiteboard', 'projector']],
            ['Classroom 205', 'classroom', 60, 'AB-2', ['whiteboard']],
            ['Basketball Court', 'sports', 40, 'SPORTS', ['floodlights']],
            ['Badminton Hall', 'sports', 30, 'SPORTS', []],
        ])->map(fn ($v) => Venue::create(['name' => $v[0], 'type' => $v[1], 'capacity' => $v[2], 'location_id' => $locs[$v[3]]->id, 'amenities' => $v[4]]));

        Workflow::create(['name' => 'Venue booking approval', 'applies_to' => 'booking', 'is_active' => true, 'created_by' => $admin->id, 'definition' => [
            'nodes' => [
                ['id' => 'start', 'type' => 'start', 'position' => ['x' => 0, 'y' => 0], 'data' => ['label' => 'Booking requested']],
                ['id' => 'big', 'type' => 'condition', 'position' => ['x' => 0, 'y' => 120], 'data' => ['label' => 'More than 100 people?', 'field' => 'attendees', 'op' => '>', 'value' => 100]],
                ['id' => 'office', 'type' => 'approval', 'position' => ['x' => 220, 'y' => 240], 'data' => ['label' => 'Admin office check', 'role' => 'staff', 'department' => 'admin-office']],
                ['id' => 'dean', 'type' => 'approval', 'position' => ['x' => -220, 'y' => 240], 'data' => ['label' => 'Dean approval', 'role' => 'admin']],
                ['id' => 'notify', 'type' => 'notify', 'position' => ['x' => 0, 'y' => 360], 'data' => ['label' => 'Tell security', 'to' => 'security', 'message' => 'Large event approved']],
                ['id' => 'ok', 'type' => 'end', 'position' => ['x' => 0, 'y' => 480], 'data' => ['label' => 'Approved', 'outcome' => 'approved']],
                ['id' => 'no', 'type' => 'end', 'position' => ['x' => 300, 'y' => 480], 'data' => ['label' => 'Rejected', 'outcome' => 'rejected']],
            ],
            'edges' => [
                ['id' => 'e1', 'source' => 'start', 'target' => 'big'],
                ['id' => 'e2', 'source' => 'big', 'target' => 'dean', 'label' => 'true'],
                ['id' => 'e3', 'source' => 'big', 'target' => 'office', 'label' => 'false'],
                ['id' => 'e4', 'source' => 'dean', 'target' => 'notify', 'label' => 'approved'],
                ['id' => 'e5', 'source' => 'dean', 'target' => 'no', 'label' => 'rejected'],
                ['id' => 'e6', 'source' => 'notify', 'target' => 'ok'],
                ['id' => 'e7', 'source' => 'office', 'target' => 'ok', 'label' => 'approved'],
                ['id' => 'e8', 'source' => 'office', 'target' => 'no', 'label' => 'rejected'],
            ],
        ]]);

        $engine = app(WorkflowEngine::class);
        $wf = Workflow::first();
        $tomorrow = now()->addDay()->startOfDay();
        $b1 = Booking::create(['venue_id' => $venues[0]->id, 'user_id' => $students[0]->id, 'title' => 'Tech Fest Inauguration', 'purpose' => 'Annual tech fest opening',
            'starts_at' => $tomorrow->copy()->setTime(10, 0), 'ends_at' => $tomorrow->copy()->setTime(13, 0), 'attendees' => 450]);
        $b1->update(['workflow_instance_id' => $engine->start($wf, $b1)->id]);
        $b2 = Booking::create(['venue_id' => $venues[3]->id, 'user_id' => $students[1]->id, 'title' => 'Coding Club meetup', 'starts_at' => $tomorrow->copy()->setTime(16, 0),
            'ends_at' => $tomorrow->copy()->setTime(18, 0), 'attendees' => 40, 'status' => 'approved']);
    }

    /** Move a seeded complaint into the past, optionally resolved after $fixHours. */
    protected function age(Complaint $c, int $daysAgo, ?int $fixHours = null, ?User $fixer = null): void
    {
        $created = now()->subDays(max(0, $daysAgo))->subHours(rand(0, 8));
        $c->events()->update(['created_at' => $created]);
        $c->created_at = $created;
        if ($fixHours) {
            $c->status = 'resolved';
            $c->resolved_at = $created->copy()->addHours($fixHours);
            $c->assigned_to = $fixer?->id;
            $c->save();
            $c->events()->create(['actor_id' => $fixer?->id, 'type' => 'assigned', 'note' => null, 'data' => ['assigned_to' => $fixer?->id, 'name' => $fixer?->name], 'created_at' => $created->copy()->addHours(1)]);
            $c->events()->create(['actor_id' => $fixer?->id, 'type' => 'status_changed', 'note' => 'Fixed', 'data' => ['from' => 'assigned', 'to' => 'resolved'], 'created_at' => $c->resolved_at]);
        }
        $c->save();
        app(ComplaintService::class)->refreshPriority($c);
    }
}
