<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ComplaintEvent extends Model
{
    public const UPDATED_AT = null;
    protected $fillable = ['complaint_id', 'actor_id', 'type', 'note', 'data', 'is_internal', 'created_at'];
    protected $casts = ['data' => 'array', 'is_internal' => 'boolean'];

    public function actor() { return $this->belongsTo(User::class, 'actor_id')->select('id', 'name', 'role'); }
}
