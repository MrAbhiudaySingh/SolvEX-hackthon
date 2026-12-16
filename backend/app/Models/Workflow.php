<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Workflow extends Model
{
    protected $fillable = ['name', 'applies_to', 'definition', 'is_active', 'created_by'];
    protected $casts = ['definition' => 'array', 'is_active' => 'boolean'];

    public function instances() { return $this->hasMany(WorkflowInstance::class); }
}
