<?php

namespace App\Services;

use App\Models\Complaint;
use App\Models\Location;
use Carbon\Carbon;
use Illuminate\Support\Collection;

class InsightsService
{
    /** Complaint concentration per location, ready for a map or grid heatmap. */
    public function heatmap(array $filters = []): array
    {
        $from = isset($filters['from']) ? Carbon::parse($filters['from']) : now()->subDays(30);
        $to = isset($filters['to']) ? Carbon::parse($filters['to'])->endOfDay() : now();

        $rows = Complaint::query()
            ->where('is_whistleblow', false)
            ->where('status', '!=', 'merged')
            ->whereNotNull('location_id')
            ->whereBetween('created_at', [$from, $to])
            ->when($filters['category'] ?? null, fn ($q, $v) => $q->where('category', $v))
            ->when($filters['status'] ?? null, fn ($q, $v) => $v === 'active' ? $q->active() : $q->where('status', $v))
            ->get(['location_id', 'category', 'severity', 'upvotes_count', 'status']);

        $max = 0;
        $points = $rows->groupBy('location_id')->map(function (Collection $g, $locId) use (&$max) {
            // weight = complaints + people affected, scaled by average severity
            $weight = round(($g->count() + $g->sum('upvotes_count')) * ($g->avg('severity') / 3), 2);
            $max = max($max, $weight);
            return [
                'location_id' => (int) $locId,
                'complaints' => $g->count(),
                'active' => $g->whereIn('status', Complaint::ACTIVE)->count(),
                'affected_users' => $g->count() + $g->sum('upvotes_count'),
                'avg_severity' => round($g->avg('severity'), 2),
                'top_categories' => $g->countBy('category')->sortDesc()->take(3),
                'weight' => $weight,
            ];
        })->values();

        $locations = Location::whereIn('id', $points->pluck('location_id'))->get()->keyBy('id');

        return [
            'range' => ['from' => $from->toDateString(), 'to' => $to->toDateString()],
            'max_weight' => $max,
            'points' => $points->map(function ($p) use ($locations, $max) {
                $loc = $locations[$p['location_id']] ?? null;
                return $p + [
                    'name' => $loc?->name, 'building' => $loc?->building, 'type' => $loc?->type,
                    'lat' => $loc?->lat, 'lng' => $loc?->lng,
                    'map_x' => $loc?->map_x, 'map_y' => $loc?->map_y,
                    'intensity' => $max ? round($p['weight'] / $max, 3) : 0,  // 0..1 for colour scale
                ];
            })->sortByDesc('weight')->values(),
        ];
    }

    /**
     * Recurring issue prediction: same category at the same place again and again.
     * Uses the average gap between past occurrences to predict the next one.
     */
    public function recurring(int $days = 180, int $minOccurrences = 3): array
    {
        $rows = Complaint::query()
            ->where('is_whistleblow', false)
            ->whereNotNull('location_id')
            ->where('created_at', '>=', now()->subDays($days))
            ->where(fn ($q) => $q->whereNull('merged_into_id'))
            ->orderBy('created_at')
            ->get(['id', 'code', 'location_id', 'category', 'created_at', 'resolved_at', 'severity']);

        $locations = Location::pluck('name', 'id');

        $patterns = $rows->groupBy(fn ($c) => $c->location_id.'|'.$c->category)
            ->filter(fn ($g) => $g->count() >= $minOccurrences)
            ->map(function (Collection $g) use ($locations) {
                $dates = $g->pluck('created_at')->values();
                $gaps = [];
                for ($i = 1; $i < $dates->count(); $i++) {
                    $gaps[] = $dates[$i - 1]->diffInHours($dates[$i]) / 24;
                }
                $avgGap = max(0.5, array_sum($gaps) / count($gaps));
                $variance = array_sum(array_map(fn ($x) => ($x - $avgGap) ** 2, $gaps)) / count($gaps);
                $stdDev = sqrt($variance);
                $regularity = max(0, 1 - ($stdDev / $avgGap));          // 1 = perfectly periodic
                $confidence = round(min(0.95, 0.35 + 0.1 * $g->count() + 0.3 * $regularity), 2);

                $last = $dates->last();
                $next = $last->copy()->addHours((int) round($avgGap * 24));
                $daysUntil = round(now()->diffInHours($next, false) / 24, 1);

                $resolved = $g->whereNotNull('resolved_at');
                $avgFix = $resolved->count()
                    ? round($resolved->avg(fn ($c) => $c->created_at->diffInHours($c->resolved_at)), 1) : null;

                $first = $g->first();
                return [
                    'location_id' => $first->location_id,
                    'location' => $locations[$first->location_id] ?? null,
                    'category' => $first->category,
                    'occurrences' => $g->count(),
                    'avg_gap_days' => round($avgGap, 1),
                    'last_seen' => $last->toDateTimeString(),
                    'predicted_next' => $next->toDateString(),
                    'days_until_next' => $daysUntil,
                    'overdue' => $daysUntil < 0,
                    'confidence' => $confidence,
                    'avg_resolution_hours' => $avgFix,
                    'risk' => $daysUntil <= 7 ? 'high' : ($daysUntil <= 21 ? 'medium' : 'low'),
                    'recommendation' => $this->recommend($first->category, $g->count(), $avgGap),
                    'complaint_codes' => $g->pluck('code')->values(),
                ];
            })
            ->sortBy('days_until_next')->values();

        return ['window_days' => $days, 'patterns' => $patterns];
    }

    protected function recommend(string $category, int $count, float $gap): string
    {
        $base = match ($category) {
            'plumbing' => 'Schedule a preventive pipe/drain inspection and replace worn fittings',
            'electrical' => 'Get an electrician to audit wiring and load on this circuit',
            'internet' => 'Check the access point capacity and add/relocate a router',
            'cleanliness' => 'Increase housekeeping frequency and add dustbins here',
            'furniture', 'maintenance' => 'Replace instead of repeatedly repairing the same items',
            'food' => 'Run a hygiene audit of the mess/canteen supplier',
            'it_equipment' => 'Replace ageing equipment and keep a spare unit on site',
            default => 'Investigate the root cause instead of fixing each ticket separately',
        };
        return sprintf('%s (%d reports, roughly every %.0f days).', $base, $count, $gap);
    }
}
