<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Department extends Model
{
    protected $fillable = ['name', 'slug', 'email', 'keywords', 'sla_hours'];
    protected $casts = ['keywords' => 'array'];

    public function complaints() { return $this->hasMany(Complaint::class); }
    public function staff() { return $this->hasMany(User::class); }
}
