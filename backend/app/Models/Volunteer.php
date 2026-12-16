<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Volunteer extends Model
{
    protected $fillable = ['project_id', 'user_id', 'skills', 'availability', 'status', 'hours_logged'];
    public function user() { return $this->belongsTo(User::class)->select('id', 'name', 'email'); }
    public function project() { return $this->belongsTo(Project::class); }
}
