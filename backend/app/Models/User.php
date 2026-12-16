<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

class User extends Authenticatable
{
    use HasFactory, Notifiable;

    protected $fillable = ['name', 'email', 'password', 'role', 'department_id', 'can_reveal_identity'];

    protected $hidden = ['password', 'remember_token', 'api_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'can_reveal_identity' => 'boolean',
        ];
    }

    public function department() { return $this->belongsTo(Department::class); }

    public function isAdmin(): bool { return $this->role === 'admin'; }

    public function isStaff(): bool { return in_array($this->role, ['staff', 'admin'], true); }
}
