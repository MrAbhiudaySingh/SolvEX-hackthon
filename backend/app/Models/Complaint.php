<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Complaint extends Model
{
    public const STATUSES = ['open', 'assigned', 'in_progress', 'resolved', 'closed', 'rejected', 'merged'];
    public const ACTIVE = ['open', 'assigned', 'in_progress'];

    protected $fillable = [
        'code', 'title', 'description', 'category', 'severity', 'status', 'department_id', 'location_id',
        'reporter_id', 'assigned_to', 'merged_into_id', 'is_anonymous', 'is_whistleblow', 'is_public',
        'tracking_token', 'source', 'upvotes_count', 'priority_score', 'priority', 'resolved_at',
    ];

    protected $hidden = ['tracking_token'];

    protected $casts = [
        'is_anonymous' => 'boolean', 'is_whistleblow' => 'boolean', 'is_public' => 'boolean',
        'resolved_at' => 'datetime', 'priority_score' => 'float', 'severity' => 'integer',
    ];

    public function department() { return $this->belongsTo(Department::class); }
    public function location() { return $this->belongsTo(Location::class); }
    public function reporter() { return $this->belongsTo(User::class, 'reporter_id'); }
    public function assignee() { return $this->belongsTo(User::class, 'assigned_to'); }
    public function mergedInto() { return $this->belongsTo(Complaint::class, 'merged_into_id'); }
    public function merged() { return $this->hasMany(Complaint::class, 'merged_into_id'); }
    public function events() { return $this->hasMany(ComplaintEvent::class)->orderBy('id'); }
    public function upvotes() { return $this->hasMany(ComplaintUpvote::class); }

    public function scopeActive($q) { return $q->whereIn('status', self::ACTIVE); }

    /** Log an event in the request's DNA. */
    public function log(string $type, ?User $actor = null, ?string $note = null, array $data = [], bool $internal = false): ComplaintEvent
    {
        return $this->events()->create([
            'actor_id' => $actor?->id, 'type' => $type, 'note' => $note,
            'data' => $data ?: null, 'is_internal' => $internal,
        ]);
    }

    /** Hide who reported it unless the viewer is allowed to see. */
    public function toPublicArray(?User $viewer = null): array
    {
        $arr = $this->toArray();
        $ownsIt = $viewer && $viewer->id === $this->reporter_id;
        if ($this->is_anonymous && !$ownsIt) {
            unset($arr['reporter_id'], $arr['reporter']);
        }
        if (!$viewer?->isStaff() && !$ownsIt) {
            unset($arr['reporter_id'], $arr['reporter']);
        }
        return $arr;
    }
}
