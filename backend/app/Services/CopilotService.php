<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Complaint;
use App\Models\Department;
use App\Models\LostFoundItem;
use App\Models\Project;
use App\Models\Suggestion;
use App\Models\Volunteer;
use Carbon\Carbon;
use Illuminate\Support\Str;

/**
 * Admin Copilot: answers operational questions in plain English using
 * rule-based intent matching over the live database (no paid AI needed).
 */
class CopilotService
{
    public function __construct(protected TextAnalyzer $text, protected InsightsService $insights) {}

    public const EXAMPLES = [
        'How many open complaints are there?',
        'How many plumbing complaints this week?',
        'Which locations have the most complaints this month?',
        'Which department has the most pending complaints?',
        'What is the average resolution time?',
        'Show overdue complaints',
        'Show critical complaints',
        'What recurring issues should we expect?',
        'Top suggestions',
        'Pending bookings',
        'Generate a report for last 7 days',
    ];

    public function ask(string $question): array
    {
        $q = Str::lower($question);
        [$from, $to, $periodLabel] = $this->period($q);
        $category = $this->mentionedCategory($q);
        $location = $this->text->detectLocation($question);
        $dept = $this->mentionedDepartment($q);

        $base = fn () => Complaint::query()->where('is_whistleblow', false)->where('status', '!=', 'merged')
            ->when($from, fn ($x) => $x->whereBetween('created_at', [$from, $to]))
            ->when($category, fn ($x) => $x->where('category', $category))
            ->when($location, fn ($x) => $x->where('location_id', $location->id))
            ->when($dept, fn ($x) => $x->where('department_id', $dept->id));
        $scope = trim(implode(' ', array_filter([$category ? Str::headline($category) : null, $location ? "at {$location->name}" : null,
            $dept ? "for {$dept->name}" : null, $periodLabel])));

        // --- report ---
        if (Str::contains($q, ['report', 'summary', 'summarise', 'summarize'])) {
            $report = $this->report($from ?? now()->subDays(7), $to);
            return $this->answer('report', "Here is the operations report for {$report['period']['from']} to {$report['period']['to']}.", $report);
        }

        // --- recurring / prediction ---
        if (Str::contains($q, ['recurring', 'repeat', 'predict', 'expect', 'again'])) {
            $r = $this->insights->recurring();
            $top = collect($r['patterns'])->take(5);
            $text = $top->isEmpty() ? 'No recurring patterns found yet.'
                : 'Likely next issues: '.$top->map(fn ($p) => "{$p['category']} at {$p['location']} around {$p['predicted_next']}")->implode('; ').'.';
            return $this->answer('recurring', $text, $top->values());
        }

        // --- average resolution time ---
        if (Str::contains($q, ['resolution time', 'resolve time', 'how long', 'average time', 'avg time', 'turnaround'])) {
            $rows = $base()->whereNotNull('resolved_at')->get(['created_at', 'resolved_at', 'department_id']);
            if ($rows->isEmpty()) return $this->answer('avg_resolution', "No resolved complaints {$scope} yet.", []);
            $avg = round($rows->avg(fn ($c) => $c->created_at->diffInHours($c->resolved_at)), 1);
            $byDept = $rows->groupBy('department_id')->map(fn ($g, $id) => [
                'department' => Department::find($id)?->name, 'avg_hours' => round($g->avg(fn ($c) => $c->created_at->diffInHours($c->resolved_at)), 1), 'resolved' => $g->count(),
            ])->sortBy('avg_hours')->values();
            return $this->answer('avg_resolution', "Average resolution time {$scope}: {$avg} hours across {$rows->count()} resolved complaints.", ['avg_hours' => $avg, 'by_department' => $byDept]);
        }

        // --- overdue (SLA breach) ---
        if (Str::contains($q, ['overdue', 'sla', 'late', 'delayed', 'breach'])) {
            $rows = $base()->active()->with('department:id,name,sla_hours', 'location:id,name')->get()
                ->filter(fn ($c) => $c->created_at->diffInHours(now()) > ($c->department?->sla_hours ?? 72))->sortByDesc('priority_score')->values();
            return $this->answer('overdue', "{$rows->count()} active complaint(s) {$scope} are past their SLA.", $this->list($rows));
        }

        // --- critical / urgent ---
        if (Str::contains($q, ['critical', 'urgent', 'high priority', 'emergency', 'most important'])) {
            $rows = $base()->active()->whereIn('priority', ['critical', 'high'])->orderByDesc('priority_score')->with('location:id,name')->limit(20)->get();
            return $this->answer('critical', "{$rows->count()} high/critical active complaint(s) {$scope}.", $this->list($rows));
        }

        // --- rankings ---
        if (Str::contains($q, ['which', 'top', 'most', 'worst', 'hotspot', 'ranking'])) {
            if (Str::contains($q, ['suggestion', 'idea'])) return $this->topSuggestions();
            if (Str::contains($q, ['department', 'team'])) {
                $rows = $base()->active()->selectRaw('department_id, count(*) as total')->groupBy('department_id')->orderByDesc('total')->get()
                    ->map(fn ($r) => ['department' => Department::find($r->department_id)?->name ?? 'Unassigned', 'pending' => $r->total]);
                $first = $rows->first();
                return $this->answer('department_ranking', $first ? "{$first['department']} has the most pending complaints ({$first['pending']}) {$periodLabel}." : 'No pending complaints.', $rows);
            }
            if (Str::contains($q, ['category', 'type', 'kind'])) {
                $rows = $base()->selectRaw('category, count(*) as total')->groupBy('category')->orderByDesc('total')->get();
                $first = $rows->first();
                return $this->answer('category_ranking', $first ? "Most common category {$periodLabel}: {$first->category} ({$first->total})." : 'No complaints found.', $rows);
            }
            $rows = $base()->whereNotNull('location_id')->selectRaw('location_id, count(*) as total, sum(upvotes_count) as upvotes')
                ->groupBy('location_id')->orderByDesc('total')->limit(10)->get()
                ->map(fn ($r) => ['location' => \App\Models\Location::find($r->location_id)?->name, 'complaints' => (int) $r->total, 'upvotes' => (int) $r->upvotes]);
            $first = $rows->first();
            return $this->answer('location_ranking', $first ? "{$first['location']} has the most complaints {$scope} ({$first['complaints']})." : 'No complaints found.', $rows);
        }

        // --- other modules ---
        if (Str::contains($q, ['suggestion', 'idea'])) return $this->topSuggestions();
        if (Str::contains($q, ['booking', 'venue', 'hall', 'auditorium'])) {
            $pending = Booking::with('venue:id,name', 'user:id,name')->where('status', 'pending')->where('starts_at', '>=', now())->orderBy('starts_at')->get();
            return $this->answer('bookings', "{$pending->count()} upcoming booking request(s) are waiting for approval.", $pending);
        }
        if (Str::contains($q, ['volunteer'])) {
            $rows = Project::withCount(['volunteers as approved_volunteers' => fn ($x) => $x->where('status', 'approved')])->get(['id', 'title', 'volunteer_slots', 'status']);
            return $this->answer('volunteers', Volunteer::where('status', 'applied')->count().' volunteer application(s) waiting for review.', $rows);
        }
        if (Str::contains($q, ['lost', 'found'])) {
            return $this->answer('lost_found', LostFoundItem::where('type', 'lost')->where('status', 'open')->count().' open lost reports and '
                .LostFoundItem::where('type', 'found')->where('status', 'open')->count().' unclaimed found items.', []);
        }

        // --- counting complaints (default) ---
        if (Str::contains($q, ['how many', 'count', 'number of', 'total', 'complaint', 'issue', 'request', 'ticket'])) {
            $status = $this->mentionedStatus($q);
            $query = $base();
            if ($status === 'active') $query->active(); elseif ($status) $query->where('status', $status);
            $n = $query->count();
            $label = $status ? ($status === 'active' ? 'open' : str_replace('_', ' ', $status)) : '';
            $catLabel = $category ? Str::lower(Str::headline($category)) : '';
            $where = implode(' ', array_filter([$location ? "at {$location->name}" : null, $dept ? "for {$dept->name}" : null, $periodLabel]));
            return $this->answer('count', "There are {$n} {$label} {$catLabel} complaint(s) {$where}.", ['count' => $n, 'filters' => array_filter([
                'status' => $status, 'category' => $category, 'location' => $location?->name, 'department' => $dept?->name,
                'from' => $from?->toDateString(), 'to' => $to?->toDateString(),
            ])]);
        }

        return $this->answer('help', "I didn't understand that yet. Try one of these questions.", self::EXAMPLES);
    }

    /** Structured operations report for a date range. */
    public function report(Carbon $from, ?Carbon $to = null): array
    {
        $to ??= now();
        $c = Complaint::where('is_whistleblow', false)->whereBetween('created_at', [$from, $to]);
        $resolved = (clone $c)->whereNotNull('resolved_at')->get(['created_at', 'resolved_at']);

        return [
            'period' => ['from' => $from->toDateString(), 'to' => $to->toDateString()],
            'complaints' => [
                'received' => (clone $c)->count(),
                'resolved' => $resolved->count(),
                'still_active' => (clone $c)->active()->count(),
                'merged_duplicates' => (clone $c)->where('status', 'merged')->count(),
                'avg_resolution_hours' => $resolved->count() ? round($resolved->avg(fn ($x) => $x->created_at->diffInHours($x->resolved_at)), 1) : null,
                'by_category' => (clone $c)->selectRaw('category, count(*) as total')->groupBy('category')->orderByDesc('total')->pluck('total', 'category'),
                'by_priority' => (clone $c)->selectRaw('priority, count(*) as total')->groupBy('priority')->pluck('total', 'priority'),
                'by_department' => (clone $c)->selectRaw('department_id, count(*) as total')->groupBy('department_id')->get()
                    ->mapWithKeys(fn ($r) => [Department::find($r->department_id)?->name ?? 'Unassigned' => $r->total]),
            ],
            'whistleblow_reports' => Complaint::where('is_whistleblow', true)->whereBetween('created_at', [$from, $to])->count(),
            'hotspots' => collect($this->insights->heatmap(['from' => $from, 'to' => $to])['points'])->take(5)
                ->map(fn ($p) => ['location' => $p['name'], 'complaints' => $p['complaints'], 'affected_users' => $p['affected_users']]),
            'suggestions' => [
                'new' => Suggestion::whereBetween('created_at', [$from, $to])->count(),
                'converted_to_projects' => Suggestion::where('status', 'converted')->whereBetween('updated_at', [$from, $to])->count(),
            ],
            'projects_active' => Project::whereIn('status', ['planned', 'in_progress'])->count(),
            'bookings' => Booking::whereBetween('starts_at', [$from, $to])->selectRaw('status, count(*) as total')->groupBy('status')->pluck('total', 'status'),
            'lost_found' => ['reported' => LostFoundItem::whereBetween('created_at', [$from, $to])->count(),
                'returned' => LostFoundItem::where('status', 'returned')->whereBetween('updated_at', [$from, $to])->count()],
            'generated_at' => now()->toDateTimeString(),
        ];
    }

    // ----- helpers -----

    protected function answer(string $intent, string $text, $data): array
    {
        $text = preg_replace('/\s+([.,:;)])/', '$1', Str::squish($text));
        return ['intent' => $intent, 'answer' => $text, 'data' => $data];
    }

    protected function topSuggestions(): array
    {
        $rows = Suggestion::orderByDesc('votes_count')->limit(10)->get(['id', 'title', 'votes_count', 'status']);
        return $this->answer('suggestions', $rows->isEmpty() ? 'No suggestions yet.' : "The most supported idea is \"{$rows->first()->title}\" with {$rows->first()->votes_count} votes.", $rows);
    }

    protected function list($rows)
    {
        return $rows->map(fn ($c) => ['code' => $c->code, 'title' => $c->title, 'priority' => $c->priority, 'status' => $c->status,
            'location' => $c->location?->name, 'age_hours' => round($c->created_at->diffInHours(now()), 1)])->values();
    }

    /** @return array{0:?Carbon,1:?Carbon,2:string} */
    protected function period(string $q): array
    {
        if (preg_match('/(?:last|past)\s+(\d+)\s+days?/', $q, $m)) return [now()->subDays((int) $m[1])->startOfDay(), now(), "in the last {$m[1]} days"];
        if (preg_match('/(?:last|past)\s+(\d+)\s+weeks?/', $q, $m)) return [now()->subWeeks((int) $m[1])->startOfDay(), now(), "in the last {$m[1]} weeks"];
        return match (true) {
            str_contains($q, 'today') => [now()->startOfDay(), now(), 'today'],
            str_contains($q, 'yesterday') => [now()->subDay()->startOfDay(), now()->subDay()->endOfDay(), 'yesterday'],
            str_contains($q, 'this week') => [now()->startOfWeek(), now(), 'this week'],
            str_contains($q, 'last week') => [now()->subWeek()->startOfWeek(), now()->subWeek()->endOfWeek(), 'last week'],
            str_contains($q, 'this month') => [now()->startOfMonth(), now(), 'this month'],
            str_contains($q, 'last month') => [now()->subMonth()->startOfMonth(), now()->subMonth()->endOfMonth(), 'last month'],
            str_contains($q, 'this year') => [now()->startOfYear(), now(), 'this year'],
            default => [null, null, ''],
        };
    }

    protected function mentionedCategory(string $q): ?string
    {
        foreach (array_keys(TextAnalyzer::CATEGORIES) as $cat) {
            if (str_contains($q, str_replace('_', ' ', $cat))) return $cat;
        }
        $aliases = ['wifi' => 'internet', 'water' => 'plumbing', 'electric' => 'electrical', 'mess' => 'food', 'canteen' => 'food',
            'clean' => 'cleanliness', 'projector' => 'it_equipment', 'bus' => 'transport'];
        foreach ($aliases as $word => $cat) if (str_contains($q, $word)) return $cat;
        return null;
    }

    protected function mentionedStatus(string $q): ?string
    {
        return match (true) {
            Str::contains($q, ['in progress', 'in-progress', 'ongoing']) => 'in_progress',
            Str::contains($q, ['resolved', 'fixed', 'solved', 'completed']) => 'resolved',
            Str::contains($q, ['closed']) => 'closed',
            Str::contains($q, ['rejected']) => 'rejected',
            Str::contains($q, ['open', 'pending', 'unresolved', 'active']) => 'active',
            default => null,
        };
    }

    protected function mentionedDepartment(string $q): ?Department
    {
        foreach (Department::all() as $d) {
            if (str_contains($q, Str::lower($d->name)) || str_contains($q, str_replace('-', ' ', $d->slug).' department')) return $d;
        }
        return null;
    }
}
