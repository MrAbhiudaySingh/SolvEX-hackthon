<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class IdentityVault extends Model
{
    protected $table = 'identity_vault';
    protected $fillable = ['complaint_id', 'encrypted_identity'];
    protected $hidden = ['encrypted_identity'];
}
