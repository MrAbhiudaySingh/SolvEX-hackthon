<?php

namespace App\Services;

use App\Models\Complaint;
use App\Models\Department;
use App\Models\IdentityVault;
use App\Models\User;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class ComplaintService
{
    /** Category → default department slug, used when no department keyword matches better. */
    public const CATEGORY_DEPARTMENT = [
        'electrical' => 'maintenance', 'plumbing' => 'maintenance', 'furniture' => 'maintenance', 'maintenance' => 'maintenance',
        'internet' => 'it', 'it_equipment' => 'it',
        'cleanliness' => 'housekeeping', 'food' => 'mess',
        'security' => 'security', 'transport' => 'transport', 'medical' => 'health',
        'academic' => 'academics', 'other' => 'admin-office',
    ];

    public function __construct(protected TextAnalyzer $text) {}

    // ---------- Automatic routing ----------

    /** @return array{department:?Department, reason:string} */
    public function route(string $category, string $text): array
    {
        $tokens = $this->text->tokens($text);
        $best = null;
        $bestScore = 0;
        foreach (Department::all() as $dept) {
            $score = 0;
            foreach ($dept->keywords ?? [] as $kw) {
                if (in_array($this->text->stem(Str::lower($kw)), $tokens, true)) $score++;
            }
            if ($score > $bestScore) { $best = $dept; $bestScore = $score; }
        }
        $slug = self::CATEGORY_DEPARTMENT[$category] ?? 'admin-office';
        $byCategory = Department::where('slug', $slug)->first();

        if ($best && ($bestScore >= 2 || !$byCategory)) {
            return ['department' => $best, 'reason' => "matched {$bestScore} keyword(s) of {$best->name}"];
        }
        if ($byCategory) {
            return ['department' => $byCategory, 'reason' => "category '{$category}' handled by {$byCategory->name}"];
        }
        return ['department' => $best ?? Department::first(), 'reason' => 'fallback department'];
    }

    // ---------- Duplicate detection ----------

    /** Open complaints that look like the same issue, best first. */
    public function findDuplicates(string $title, string $description, ?int $locationId, ?string $category, ?int $excludeId = null, int $limit = 5): Collection
    {
        $text = $title.' '.$description;
        return Complaint::query()
            ->active()
            ->where('is_whistleblow', false)
            ->when($excludeId, fn ($q) => $q->where('id', '!=', $excludeId))
            ->where('created_at', '>=', now()->subDays(60))
            ->when($locationId || $category, fn ($q) => $q->where(fn ($w) => $w
                ->when($locationId, fn ($x) => $x->orWhere('location_id', $locationId))
                ->when($category, fn ($x) => $x->orWhere('category', $category))))
            ->with('location:id,name,code')
            ->limit(300)->get()
            ->map(function (Complaint $c) use ($text, $locationId, $category) {
                $score = $this->text->similarity($text, $c->title.' '.$c->description);
                if ($locationId && $c->location_id === $locationId) $score += 0.25;
                if ($category && $c->category === $category) $score += 0.15;
                $c->similarity = round(min(1, $score), 2);
                return $c;
            })
            ->filter(fn ($c) => $c->similarity >= 0.45)
            ->sortByDesc('similarity')->take($limit)->values()
            ->map(fn ($c) => [
                'id' => $c->id, 'code' => $c->code, 'title' => $c->title, 'status' => $c->status,
                'location' => $c->location?->name, 'upvotes_count' => $c->upvotes_count,
                'similarity' => $c->similarity, 'created_at' => $c->created_at,
            ]);
    }

    public function merge(Complaint $source, Complaint $target, User $actor, ?string $note = null): Complaint
    {
        abort_if($source->id === $target->id, 422, 'Cannot merge a complaint into itself.');
        abort_if($target->status === 'merged', 422, 'Target is itself merged; merge into its parent instead.');

        return DB::transaction(function () use ($source, $target, $actor, $note) {
            // carry over supporters (reporter + upvoters) without double counting
            $supporters = $source->upvotes()->pluck('user_id')->push($source->reporter_id)->filter()->unique();
            foreach ($supporters as $uid) {
                if ($uid !== $target->reporter_id) {
                    $target->upvotes()->firstOrCreate(['user_id' => $uid]);
                }
            }
            $target->upvotes_count = $target->upvotes()->count();
            $target->save();

            $source->update(['status' => 'merged', 'merged_into_id' => $target->id]);
            $source->log('merged', $actor, $note ?? "Merged into {$target->code}", ['into' => $target->code]);
            $target->log('merged', $actor, "Absorbed duplicate {$source->code}", ['from' => $source->code]);
            $this->refreshPriority($target, $actor);
            return $target->fresh();
        });
    }

    // ---------- Smart priority ----------

    /** @return array{score:float, label:string, breakdown:array} */
    public function priority(Complaint $c): array
    {
        $affected = 1 + $c->upvotes_count + $c->merged()->count();
        $sla = max(1, $c->department?->sla_hours ?? 72);
        $waitingHours = $c->resolved_at ? $c->created_at->diffInHours($c->resolved_at) : $c->created_at->diffInHours(now());

        $severityPts = $c->severity * 12;                              // up to 60
        $affectedPts = min(25, 7 * log($affected, 2));                  // 1 person = 0, 16 people ≈ 25
        $waitingPts = min(15, ($waitingHours / $sla) * 10);             // reaches 10 at SLA, 15 when 50% overdue
        $extra = $c->is_whistleblow ? 10 : 0;
        $score = round(min(100, $severityPts + $affectedPts + $waitingPts + $extra), 2);

        $label = match (true) {
            $score >= 70 => 'critical', $score >= 50 => 'high', $score >= 30 => 'medium', default => 'low',
        };

        return ['score' => $score, 'label' => $label, 'breakdown' => [
            'severity' => ['value' => $c->severity, 'points' => $severityPts],
            'affected_users' => ['value' => $affected, 'points' => round($affectedPts, 2)],
            'waiting_hours' => ['value' => round($waitingHours, 1), 'sla_hours' => $sla, 'points' => round($waitingPts, 2)],
            'whistleblow_boost' => $extra,
        ]];
    }

    public function refreshPriority(Complaint $c, ?User $actor = null): Complaint
    {
        $p = $this->priority($c);
        $old = $c->priority;
        $c->forceFill(['priority_score' => $p['score'], 'priority' => $p['label']])->save();
        if ($old !== $p['label'] && $c->exists && $c->events()->exists()) {
            $c->log('priority_changed', $actor, "Priority {$old} → {$p['label']}", ['score' => $p['score']], true);
        }
        return $c;
    }

    // ---------- Creation (used by web, QR, NL and whistleblow paths) ----------

    /**
     * @param array $data title, description, category?, severity?, location_id?, is_anonymous?, is_whistleblow?, source?
     * @return array{complaint:Complaint, tracking_token:?string, duplicates:Collection, routing:array}
     */
    public function create(array $data, ?User $user): array
    {
        $text = ($data['title'] ?? '').' '.$data['description'];
        $category = $data['category'] ?? $this->text->categorize($text)['category'];
        $severity = $data['severity'] ?? $this->text->severity($text)['severity'];
        $whistle = (bool) ($data['is_whistleblow'] ?? false);
        $anonymous = $whistle || (bool) ($data['is_anonymous'] ?? false);

        $routing = $whistle
            ? ['department' => Department::where('slug', 'internal-committee')->first() ?? Department::where('slug', 'admin-office')->first(), 'reason' => 'whistleblow reports go to the internal committee']
            : $this->route($category, $text);

        $duplicates = $whistle ? collect() : $this->findDuplicates($data['title'] ?? '', $data['description'], $data['location_id'] ?? null, $category);

        $token = null;
        $complaint = DB::transaction(function () use ($data, $user, $category, $severity, $whistle, $anonymous, $routing, &$token) {
            if ($anonymous) $token = Str::random(32);
            $c = Complaint::create([
                'code' => 'TMP-'.Str::random(10),
                'title' => $data['title'] ?? $this->text->title($data['description'], $category, null),
                'description' => $data['description'],
                'category' => $category,
                'severity' => $severity,
                'location_id' => $data['location_id'] ?? null,
                'department_id' => $routing['department']?->id,
                'reporter_id' => $anonymous ? null : $user?->id,
                'is_anonymous' => $anonymous,
                'is_whistleblow' => $whistle,
                'is_public' => !$whistle,
                'tracking_token' => $token ? hash('sha256', $token) : null,
                'source' => $data['source'] ?? 'web',
            ]);
            $c->code = ($whistle ? 'WB-' : 'CMP-').str_pad((string) $c->id, 6, '0', STR_PAD_LEFT);
            $c->save();

            if ($anonymous && $user) {
                IdentityVault::create(['complaint_id' => $c->id, 'encrypted_identity' => Crypt::encryptString(json_encode([
                    'user_id' => $user->id, 'name' => $user->name, 'email' => $user->email,
                ]))]);
            }

            $c->log('created', $anonymous ? null : $user, $anonymous ? 'Submitted anonymously' : 'Complaint submitted', ['source' => $c->source]);
            $c->log('routed', null, "Auto-routed to {$routing['department']?->name}", ['reason' => $routing['reason']]);
            return $this->refreshPriority($c);
        });

        return ['complaint' => $complaint->load('department:id,name,slug', 'location:id,name,code'), 'tracking_token' => $token,
            'duplicates' => $duplicates, 'routing' => ['department' => $routing['department']?->name, 'reason' => $routing['reason']]];
    }
}
