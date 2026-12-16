<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Booking extends Model
{
    protected $fillable = ['venue_id', 'user_id', 'title', 'purpose', 'starts_at', 'ends_at', 'attendees', 'status', 'workflow_instance_id'];
    protected $casts = ['starts_at' => 'datetime', 'ends_at' => 'datetime'];

    public function venue() { return $this->belongsTo(Venue::class); }
    public function user() { return $this->belongsTo(User::class)->select('id', 'name', 'email', 'role'); }
    public function workflowInstance() { return $this->belongsTo(WorkflowInstance::class); }

    /** Bookings that block a slot (pending ones hold it too, to avoid double requests). */
    public function scopeBlocking($q) { return $q->whereIn('status', ['pending', 'approved']); }

    public function scopeOverlapping($q, $start, $end)
    {
        return $q->where('starts_at', '<', $end)->where('ends_at', '>', $start);
    }
}
