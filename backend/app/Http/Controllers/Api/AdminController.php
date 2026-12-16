<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Complaint;
use App\Models\Department;
use App\Models\User;
use App\Services\WorkflowEngine;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    /** Admin/staff dashboard cards. */
    public function dashboard(Request $r, WorkflowEngine $engine)
    {
        $u = $r->user();
        $c = Complaint::where('is_whistleblow', false)->when(!$u->isAdmin(), fn ($q) => $q->where('department_id', $u->department_id));
        $active = (clone $c)->active()->with('department:id,sla_hours')->get(['id', 'created_at', 'department_id', 'priority']);
        return [
            'complaints' => [
                'active' => $active->count(),
                'critical' => $active->where('priority', 'critical')->count(),
                'high' => $active->where('priority', 'high')->count(),
                'overdue' => $active->filter(fn ($x) => $x->created_at->diffInHours(now()) > ($x->department?->sla_hours ?? 72))->count(),
                'new_today' => (clone $c)->whereDate('created_at', today())->count(),
                'resolved_this_week' => (clone $c)->where('resolved_at', '>=', now()->startOfWeek())->count(),
            ],
            'by_department' => $u->isAdmin() ? Department::withCount(['complaints as active' => fn ($q) => $q->active()->where('is_whistleblow', false)])->get(['id', 'name']) : null,
            'pending_approvals' => $engine->pendingFor($u)->count(),
            'pending_bookings' => Booking::where('status', 'pending')->where('starts_at', '>=', now())->count(),
            'whistleblow_open' => $u->isAdmin() ? Complaint::where('is_whistleblow', true)->active()->count() : null,
        ];
    }

    public function users(Request $r)
    {
        return User::with('department:id,name')
            ->when($r->role, fn ($q, $v) => $q->where('role', $v))
            ->when($r->department_id, fn ($q, $v) => $q->where('department_id', $v))
            ->when($r->q, fn ($q, $v) => $q->where(fn ($w) => $w->where('name', 'like', "%$v%")->orWhere('email', 'like', "%$v%")))
            ->orderBy('name')->paginate(50);
    }

    public function createUser(Request $r)
    {
        $data = $r->validate([
            'name' => 'required|string|max:100', 'email' => 'required|email|unique:users,email', 'password' => 'required|min:6',
            'role' => ['required', Rule::in(['student', 'staff', 'admin'])], 'department_id' => 'nullable|exists:departments,id',
        ]);
        return response()->json(User::create($data), 201);
    }

    public function updateUser(Request $r, User $user)
    {
        $data = $r->validate([
            'role' => ['sometimes', Rule::in(['student', 'staff', 'admin'])], 'department_id' => 'sometimes|nullable|exists:departments,id',
            'can_reveal_identity' => 'sometimes|boolean',
        ]);
        $user->forceFill($data)->save();
        return $user->load('department:id,name');
    }

    public function departments()
    {
        return Department::withCount('staff')->orderBy('name')->get();
    }

    public function updateDepartment(Request $r, Department $department)
    {
        $department->update($r->validate([
            'name' => 'sometimes|string', 'email' => 'sometimes|nullable|email', 'keywords' => 'sometimes|array', 'sla_hours' => 'sometimes|integer|min:1',
        ]));
        return $department;
    }
}
