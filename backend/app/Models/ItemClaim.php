<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class ItemClaim extends Model
{
    protected $fillable = ['item_id', 'claimant_id', 'proof', 'status', 'decided_by'];
    public function item() { return $this->belongsTo(LostFoundItem::class, 'item_id'); }
    public function claimant() { return $this->belongsTo(User::class, 'claimant_id')->select('id', 'name', 'email'); }
}
