<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class LostFoundItem extends Model
{
    protected $fillable = ['type', 'title', 'description', 'category', 'color', 'location_id', 'user_id',
        'occurred_on', 'status', 'image_url'];
    protected $casts = ['occurred_on' => 'date'];

    public function location() { return $this->belongsTo(Location::class); }
    public function user() { return $this->belongsTo(User::class)->select('id', 'name'); }
    public function claims() { return $this->hasMany(ItemClaim::class, 'item_id'); }
}
