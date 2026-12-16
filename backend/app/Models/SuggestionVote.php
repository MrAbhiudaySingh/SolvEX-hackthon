<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SuggestionVote extends Model
{
    protected $fillable = ['suggestion_id', 'user_id'];
}
