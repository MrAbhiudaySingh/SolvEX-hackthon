<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Venue extends Model
{
    protected $fillable = ['name', 'type', 'capacity', 'location_id', 'amenities', 'opens_at', 'closes_at'];
    protected $casts = ['amenities' => 'array'];

    public function location() { return $this->belongsTo(Location::class); }
    public function bookings() { return $this->hasMany(Booking::class); }
}
