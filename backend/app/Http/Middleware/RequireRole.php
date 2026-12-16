<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

/** Usage: ->middleware('role:staff,admin'). Admins always pass. */
class RequireRole
{
    public function handle(Request $request, Closure $next, string ...$roles)
    {
        $user = $request->user();
        if (!$user || ($user->role !== 'admin' && !in_array($user->role, $roles, true))) {
            return response()->json(['message' => 'You do not have permission for this action.'], 403);
        }
        return $next($request);
    }
}
