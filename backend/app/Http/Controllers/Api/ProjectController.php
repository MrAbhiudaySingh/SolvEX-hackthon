<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Volunteer;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Official campus projects/initiatives + Volunteer Coordination. */
class ProjectController extends Controller
{
    public function index(Request $r)
    {
        return Project::query()->with('owner', 'department:id,name', 'suggestion:id,title,votes_count')
            ->withCount(['volunteers as approved_volunteers' => fn ($q) => $q->where('status', 'approved')])
            ->when($r->status, fn ($q, $v) => $q->where('status', $v))
            ->when($r->boolean('needs_volunteers'), fn ($q) => $q->where('volunteer_slots', '>', 0)->whereIn('status', ['planned', 'in_progress']))
            ->latest()->paginate($r->integer('per_page', 20));
    }

    public function show(Request $r, Project $project)
    {
        $project->load('owner', 'department:id,name', 'suggestion', 'updates.user')
            ->loadCount(['volunteers as approved_volunteers' => fn ($q) => $q->where('status', 'approved')]);
        $mine = $r->user() ? $project->volunteers()->where('user_id', $r->user()->id)->first() : null;
        return $project->toArray() + ['my_volunteer_status' => $mine?->status, 'open_slots' => max(0, $project->volunteer_slots - $project->approved_volunteers)];
    }

    public function store(Request $r)
    {
        $data = $r->validate([
            'title' => 'required|string|max:150', 'description' => 'nullable|string',
            'department_id' => 'nullable|exists:departments,id', 'owner_id' => 'nullable|exists:users,id',
            'target_date' => 'nullable|date', 'budget' => 'nullable|numeric|min:0', 'volunteer_slots' => 'nullable|integer|min:0',
        ]);
        return response()->json(Project::create($data + ['owner_id' => $r->user()->id]), 201);
    }

    /** Progress update, shown on the public timeline of the project. */
    public function addUpdate(Request $r, Project $project)
    {
        $this->authorizeManage($r, $project);
        $data = $r->validate([
            'note' => 'required|string|max:2000', 'progress' => 'nullable|integer|between:0,100',
            'status' => ['nullable', Rule::in(['planned', 'in_progress', 'completed', 'cancelled'])],
        ]);
        $update = $project->updates()->create(['user_id' => $r->user()->id, 'note' => $data['note'], 'progress' => $data['progress'] ?? null]);
        if (isset($data['progress'])) $project->progress = $data['progress'];
        if (isset($data['status'])) $project->status = $data['status'];
        elseif (($data['progress'] ?? 0) > 0 && $project->status === 'planned') $project->status = 'in_progress';
        if ($project->progress >= 100 && !isset($data['status'])) $project->status = 'completed';
        $project->save();
        return response()->json(['project' => $project, 'update' => $update], 201);
    }

    // ----- volunteers -----

    public function volunteer(Request $r, Project $project)
    {
        abort_unless(in_array($project->status, ['planned', 'in_progress']), 422, 'This initiative is not accepting volunteers.');
        abort_unless($project->volunteer_slots > 0, 422, 'This initiative does not need volunteers.');
        $approved = $project->volunteers()->where('status', 'approved')->count();
        abort_if($approved >= $project->volunteer_slots, 422, 'All volunteer slots are filled.');
        $data = $r->validate(['skills' => 'nullable|string|max:255', 'availability' => 'nullable|string|max:255']);
        $v = $project->volunteers()->updateOrCreate(['user_id' => $r->user()->id], $data + ['status' => 'applied']);
        return response()->json($v, 201);
    }

    public function withdraw(Request $r, Project $project)
    {
        $project->volunteers()->where('user_id', $r->user()->id)->update(['status' => 'withdrawn']);
        return ['message' => 'Withdrawn.'];
    }

    public function volunteers(Request $r, Project $project)
    {
        $this->authorizeManage($r, $project);
        return $project->volunteers()->with('user')->orderBy('status')->get();
    }

    public function decideVolunteer(Request $r, Project $project, Volunteer $volunteer)
    {
        $this->authorizeManage($r, $project);
        abort_unless($volunteer->project_id === $project->id, 404);
        $data = $r->validate(['status' => ['required', Rule::in(['approved', 'rejected'])]]);
        if ($data['status'] === 'approved') {
            $approved = $project->volunteers()->where('status', 'approved')->count();
            abort_if($approved >= $project->volunteer_slots, 422, 'All volunteer slots are filled.');
        }
        $volunteer->update($data);
        return $volunteer->load('user');
    }

    public function logHours(Request $r, Project $project, Volunteer $volunteer)
    {
        $this->authorizeManage($r, $project);
        abort_unless($volunteer->project_id === $project->id && $volunteer->status === 'approved', 422, 'Only approved volunteers can log hours.');
        $data = $r->validate(['hours' => 'required|integer|between:1,24']);
        $volunteer->increment('hours_logged', $data['hours']);
        return $volunteer;
    }

    /** "My volunteering" for a student profile. */
    public function myVolunteering(Request $r)
    {
        return Volunteer::with('project:id,title,status,progress')->where('user_id', $r->user()->id)->latest()->get();
    }

    protected function authorizeManage(Request $r, Project $project): void
    {
        $u = $r->user();
        abort_unless($u->isAdmin() || $u->id === $project->owner_id || ($u->isStaff() && $u->department_id === $project->department_id), 403);
    }
}
