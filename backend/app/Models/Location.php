<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Location extends Model
{
    protected $fillable = ['name', 'code', 'building', 'type', 'lat', 'lng', 'aliases'];
    protected $casts = ['aliases' => 'array', 'lat' => 'float', 'lng' => 'float'];

    public function complaints() { return $this->hasMany(Complaint::class); }

    public function qrUrl(): string
    {
        return rtrim(config('app.frontend_url'), '/').'/report?loc='.$this->code;
    }
}
