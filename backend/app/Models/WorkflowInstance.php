<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class WorkflowInstance extends Model
{
    protected $fillable = ['workflow_id', 'subject_type', 'subject_id', 'current_node', 'status', 'history'];
    protected $casts = ['history' => 'array'];

    public function workflow() { return $this->belongsTo(Workflow::class); }
    public function subject() { return $this->morphTo(); }
}
