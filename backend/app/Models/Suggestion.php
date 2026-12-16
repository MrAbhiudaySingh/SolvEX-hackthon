<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Suggestion extends Model
{
    protected $fillable = ['title', 'description', 'category', 'location_id', 'user_id', 'status', 'votes_count', 'admin_note'];

    public function user() { return $this->belongsTo(User::class)->select('id', 'name'); }
    public function location() { return $this->belongsTo(Location::class); }
    public function project() { return $this->hasOne(Project::class); }
    public function votes() { return $this->hasMany(SuggestionVote::class); }
}
