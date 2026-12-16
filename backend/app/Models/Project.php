<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Project extends Model
{
    protected $fillable = ['title', 'description', 'suggestion_id', 'department_id', 'owner_id', 'status',
        'progress', 'target_date', 'budget', 'volunteer_slots'];
    protected $casts = ['target_date' => 'date', 'budget' => 'float'];

    public function suggestion() { return $this->belongsTo(Suggestion::class); }
    public function department() { return $this->belongsTo(Department::class); }
    public function owner() { return $this->belongsTo(User::class, 'owner_id')->select('id', 'name'); }
    public function updates() { return $this->hasMany(ProjectUpdate::class)->latest(); }
    public function volunteers() { return $this->hasMany(Volunteer::class); }
}
