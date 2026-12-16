<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\User;
use App\Services\ComplaintService;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class ComplaintController extends Controller
{
    public function __construct(protected ComplaintService $service) {}

    /** Students: their own. Staff: their department. Admin: everything. */
    public function index(Request $r)
    {
        $u = $r->user();
        $q = Complaint::query()->with('location:id,name,code', 'department:id,name,slug', 'assignee:id,name');

        if ($u->isAdmin()) {
            if (!$r->boolean('include_whistleblow')) $q->where('is_whistleblow', false);
        } elseif ($u->isStaff() && $r->input('scope') !== 'mine') {
            $q->where('department_id', $u->department_id)->where('is_whistleblow', false);
        } else {
            $q->where('reporter_id', $u->id);
        }

        $q->when($r->status, fn ($x, $v) => $v === 'active' ? $x->active() : $x->where('status', $v))
            ->when($r->category, fn ($x, $v) => $x->where('category', $v))
            ->when($r->priority, fn ($x, $v) => $x->where('priority', $v))
            ->when($r->location_id, fn ($x, $v) => $x->where('location_id', $v))
            ->when($r->department_id, fn ($x, $v) => $x->where('department_id', $v))
            ->when($r->assigned_to_me, fn ($x) => $x->where('assigned_to', $u->id))
            ->when($r->q, fn ($x, $v) => $x->where(fn ($w) => $w->where('title', 'like', "%$v%")->orWhere('description', 'like', "%$v%")->orWhere('code', $v)));

        match ($r->input('sort', 'priority')) {
            'newest' => $q->latest(),
            'oldest' => $q->oldest(),
            'upvotes' => $q->orderByDesc('upvotes_count'),
            default => $q->orderByDesc('priority_score')->latest(),
        };

        return $q->paginate($r->integer('per_page', 20))->through(fn ($c) => $c->toPublicArray($u));
    }

    public function store(Request $r)
    {
        $data = $r->validate([
            'title' => 'required|string|max:150',
            'description' => 'required|string|max:5000',
            'category' => 'nullable|string|max:40',
            'severity' => 'nullable|integer|between:1,5',
            'location_id' => 'nullable|exists:locations,id',
            'is_anonymous' => 'boolean',
        ]);
        $result = $this->service->create($data, $r->user());
        return response()->json($this->createdPayload($result, $r->user()), 201);
    }

    /** Check for duplicates before submitting ("12 people already reported this — upvote instead?"). */
    public function checkDuplicates(Request $r)
    {
        $data = $r->validate([
            'title' => 'nullable|string', 'description' => 'required|string',
            'location_id' => 'nullable|exists:locations,id', 'category' => 'nullable|string',
        ]);
        return ['duplicates' => $this->service->findDuplicates($data['title'] ?? '', $data['description'], $data['location_id'] ?? null, $data['category'] ?? null)];
    }

    public function show(Request $r, Complaint $complaint)
    {
        $this->authorizeView($r->user(), $complaint);
        $u = $r->user();
        $complaint->load('location', 'department:id,name,slug,sla_hours', 'assignee:id,name', 'mergedInto:id,code,title', 'merged:id,code,title,merged_into_id');
        return $complaint->toPublicArray($u) + [
            'has_upvoted' => $complaint->upvotes()->where('user_id', $u->id)->exists(),
            'priority_breakdown' => $this->service->priority($complaint)['breakdown'],
        ];
    }

    /** Request DNA: every assignment, comment, decision and status change. */
    public function dna(Request $r, Complaint $complaint)
    {
        $u = $r->user();
        $this->authorizeView($u, $complaint);
        $events = $complaint->events()->with('actor')
            ->when(!$u->isStaff(), fn ($q) => $q->where('is_internal', false))->get()
            ->map(function ($e) use ($complaint, $u) {
                // never leak the anonymous reporter through the timeline
                if ($complaint->is_anonymous && $e->type === 'created' && !$u->isAdmin()) $e->setRelation('actor', null);
                return $e;
            });

        $first = $complaint->created_at;
        $resolvedEvent = $events->firstWhere(fn ($e) => $e->type === 'status_changed' && in_array($e->data['to'] ?? null, ['resolved', 'closed']));
        return [
            'complaint' => ['id' => $complaint->id, 'code' => $complaint->code, 'title' => $complaint->title, 'status' => $complaint->status],
            'summary' => [
                'events' => $events->count(),
                'assignments' => $events->where('type', 'assigned')->count(),
                'status_changes' => $events->where('type', 'status_changed')->count(),
                'comments' => $events->where('type', 'comment')->count(),
                'age_hours' => round($first->diffInHours(now()), 1),
                'time_to_first_response_hours' => ($fr = $events->first(fn ($e) => in_array($e->type, ['assigned', 'comment', 'status_changed']) && $e->actor_id))
                    ? round($first->diffInHours($fr->created_at), 1) : null,
                'time_to_resolution_hours' => $resolvedEvent ? round($first->diffInHours($resolvedEvent->created_at), 1) : null,
            ],
            'timeline' => $events,
        ];
    }

    public function updateStatus(Request $r, Complaint $complaint)
    {
        $this->authorizeHandle($r->user(), $complaint);
        $data = $r->validate([
            'status' => ['required', Rule::in(['open', 'assigned', 'in_progress', 'resolved', 'closed', 'rejected'])],
            'note' => 'nullable|string|max:2000',
        ]);
        $from = $complaint->status;
        abort_if($from === 'merged', 422, 'Merged complaints are handled through their parent.');
        $complaint->status = $data['status'];
        $complaint->resolved_at = in_array($data['status'], ['resolved', 'closed']) ? ($complaint->resolved_at ?? now()) : null;
        $complaint->save();
        $complaint->log('status_changed', $r->user(), $data['note'] ?? null, ['from' => $from, 'to' => $data['status']]);

        // children merged into this one follow the parent's resolution
        if (in_array($data['status'], ['resolved', 'closed'])) {
            foreach ($complaint->merged as $child) $child->log('status_changed', $r->user(), "Parent {$complaint->code} {$data['status']}", ['from' => 'merged', 'to' => 'merged', 'parent_status' => $data['status']]);
        }
        return $this->service->refreshPriority($complaint, $r->user());
    }

    public function assign(Request $r, Complaint $complaint)
    {
        $this->authorizeHandle($r->user(), $complaint);
        $data = $r->validate([
            'assigned_to' => 'nullable|exists:users,id',
            'department_id' => 'nullable|exists:departments,id',
            'note' => 'nullable|string|max:1000',
        ]);
        if (!empty($data['department_id']) && $data['department_id'] != $complaint->department_id) {
            $complaint->department_id = $data['department_id'];
            $complaint->log('routed', $r->user(), 'Re-routed manually', ['department_id' => $data['department_id']]);
        }
        if (array_key_exists('assigned_to', $data)) {
            $assignee = $data['assigned_to'] ? User::find($data['assigned_to']) : null;
            abort_if($assignee && !$assignee->isStaff(), 422, 'Complaints can only be assigned to staff.');
            $complaint->assigned_to = $assignee?->id;
            if ($assignee && $complaint->status === 'open') $complaint->status = 'assigned';
            $complaint->log('assigned', $r->user(), $data['note'] ?? null, ['assigned_to' => $assignee?->id, 'name' => $assignee?->name]);
        }
        $complaint->save();
        return $complaint->load('assignee:id,name', 'department:id,name');
    }

    public function comment(Request $r, Complaint $complaint)
    {
        $u = $r->user();
        $this->authorizeView($u, $complaint);
        $data = $r->validate(['note' => 'required|string|max:2000', 'internal' => 'boolean']);
        $internal = $u->isStaff() && ($data['internal'] ?? false);
        return response()->json($complaint->log('comment', $u, $data['note'], [], $internal)->load('actor'), 201);
    }

    /** Staff decision with reasoning, e.g. "approved budget for replacement". */
    public function decision(Request $r, Complaint $complaint)
    {
        $this->authorizeHandle($r->user(), $complaint);
        $data = $r->validate(['decision' => 'required|string|max:100', 'note' => 'nullable|string|max:2000']);
        return response()->json($complaint->log('decision', $r->user(), $data['note'] ?? null, ['decision' => $data['decision']]), 201);
    }

    public function merge(Request $r, Complaint $complaint)
    {
        $this->authorizeHandle($r->user(), $complaint);
        $data = $r->validate(['into_id' => 'required|exists:complaints,id', 'note' => 'nullable|string']);
        return $this->service->merge($complaint, Complaint::findOrFail($data['into_id']), $r->user(), $data['note'] ?? null);
    }

    /** Suggested merges for staff: duplicates of this complaint. */
    public function duplicatesOf(Request $r, Complaint $complaint)
    {
        $this->authorizeView($r->user(), $complaint);
        return ['duplicates' => $this->service->findDuplicates($complaint->title, $complaint->description, $complaint->location_id, $complaint->category, $complaint->id)];
    }

    /** Crowd support: "this affects me too". */
    public function upvote(Request $r, Complaint $complaint)
    {
        $u = $r->user();
        abort_if($complaint->is_whistleblow, 404);
        abort_if($complaint->status === 'merged', 422, 'This complaint was merged into '.$complaint->mergedInto?->code.'; upvote that one.');
        abort_if($complaint->reporter_id === $u->id, 422, 'You reported this complaint.');
        $vote = $complaint->upvotes()->firstOrCreate(['user_id' => $u->id]);
        if ($vote->wasRecentlyCreated) {
            $complaint->increment('upvotes_count');
            $complaint->log('upvoted', null, null, ['count' => $complaint->upvotes_count], true);
            $this->service->refreshPriority($complaint);
        }
        return ['upvotes_count' => $complaint->upvotes_count, 'has_upvoted' => true, 'priority' => $complaint->priority];
    }

    public function removeUpvote(Request $r, Complaint $complaint)
    {
        if ($complaint->upvotes()->where('user_id', $r->user()->id)->delete()) {
            $complaint->decrement('upvotes_count');
            $this->service->refreshPriority($complaint);
        }
        return ['upvotes_count' => $complaint->upvotes_count, 'has_upvoted' => false, 'priority' => $complaint->priority];
    }

    public function priority(Request $r, Complaint $complaint)
    {
        $this->authorizeView($r->user(), $complaint);
        $this->service->refreshPriority($complaint);
        return $this->service->priority($complaint);
    }

    /** Recalculate every active complaint's priority (waiting time keeps growing). */
    public function recalculateAll()
    {
        $n = 0;
        Complaint::active()->with('department')->chunkById(200, function ($rows) use (&$n) {
            foreach ($rows as $c) { $this->service->refreshPriority($c); $n++; }
        });
        return ['recalculated' => $n];
    }

    // ----- shared helpers -----

    public static function createdPayload(array $result, ?User $user): array
    {
        return [
            'complaint' => $result['complaint']->toPublicArray($user),
            'routing' => $result['routing'],
            'possible_duplicates' => $result['duplicates'],
            'tracking_token' => $result['tracking_token'],   // shown once; needed to follow an anonymous report
        ];
    }

    protected function authorizeView(?User $u, Complaint $c): void
    {
        if ($u?->isAdmin()) return;
        if ($c->is_whistleblow) {
            abort_unless($u && $u->isStaff() && $u->department?->slug === 'internal-committee', 404);
            return;
        }
        if ($c->is_public) return;
        abort_unless($u && ($u->id === $c->reporter_id || ($u->isStaff() && $u->department_id === $c->department_id)), 404);
    }

    protected function authorizeHandle(User $u, Complaint $c): void
    {
        if ($u->isAdmin()) return;
        abort_unless($u->isStaff() && $u->department_id === $c->department_id, 403, 'Only staff of the assigned department can do this.');
    }
}
