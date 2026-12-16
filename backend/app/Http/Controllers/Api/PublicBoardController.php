<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\Project;
use Illuminate\Http\Request;

/** Public Issue Board: anyone can see reported campus issues and follow progress. No identities. */
class PublicBoardController extends Controller
{
    protected const PUBLIC_FIELDS = ['id', 'code', 'title', 'description', 'category', 'status', 'priority', 'upvotes_count',
        'location_id', 'department_id', 'merged_into_id', 'created_at', 'updated_at', 'resolved_at'];

    public function index(Request $r)
    {
        return Complaint::query()
            ->where('is_public', true)->where('is_whistleblow', false)->where('status', '!=', 'merged')
            ->with('location:id,name,building', 'department:id,name')
            ->when($r->status, fn ($q, $v) => $v === 'active' ? $q->active() : $q->where('status', $v))
            ->when($r->category, fn ($q, $v) => $q->where('category', $v))
            ->when($r->location_id, fn ($q, $v) => $q->where('location_id', $v))
            ->when($r->q, fn ($q, $v) => $q->where('title', 'like', "%$v%"))
            ->when($r->input('sort') === 'newest', fn ($q) => $q->latest(), fn ($q) => $q->orderByDesc('upvotes_count')->latest())
            ->select(self::PUBLIC_FIELDS)
            ->paginate($r->integer('per_page', 20))
            ->through(fn ($c) => $c->toArray() + ['progress' => $this->progress($c->status)]);
    }

    public function show(Complaint $complaint)
    {
        abort_if(!$complaint->is_public || $complaint->is_whistleblow, 404);
        $complaint->load('location:id,name,building', 'department:id,name');
        $timeline = $complaint->events()->where('is_internal', false)
            ->whereIn('type', ['created', 'routed', 'assigned', 'status_changed', 'decision', 'merged'])
            ->get(['type', 'note', 'data', 'created_at'])
            ->map(fn ($e) => ['type' => $e->type, 'note' => $e->type === 'assigned' ? 'Assigned to a staff member' : $e->note,
                'to' => $e->data['to'] ?? null, 'at' => $e->created_at]);
        return collect($complaint->only(self::PUBLIC_FIELDS))->merge([
            'location' => $complaint->location, 'department' => $complaint->department,
            'progress' => $this->progress($complaint->status), 'timeline' => $timeline,
        ]);
    }

    public function stats()
    {
        $base = Complaint::where('is_whistleblow', false)->where('status', '!=', 'merged');
        $resolved30 = (clone $base)->whereNotNull('resolved_at')->where('resolved_at', '>=', now()->subDays(30))->get(['created_at', 'resolved_at']);
        return [
            'open' => (clone $base)->active()->count(),
            'resolved_last_30_days' => $resolved30->count(),
            'avg_resolution_hours_30d' => $resolved30->count() ? round($resolved30->avg(fn ($c) => $c->created_at->diffInHours($c->resolved_at)), 1) : null,
            'by_category' => (clone $base)->active()->selectRaw('category, count(*) as total')->groupBy('category')->pluck('total', 'category'),
            'projects_in_progress' => Project::where('status', 'in_progress')->count(),
        ];
    }

    protected function progress(string $status): int
    {
        return ['open' => 10, 'assigned' => 35, 'in_progress' => 65, 'resolved' => 100, 'closed' => 100, 'rejected' => 100, 'merged' => 100][$status] ?? 0;
    }
}
