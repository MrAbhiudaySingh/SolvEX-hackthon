<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ComplaintUpvote extends Model
{
    protected $fillable = ['complaint_id', 'user_id'];
}
