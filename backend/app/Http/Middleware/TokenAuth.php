<?php

namespace App\Http\Middleware;

use App\Models\User;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;

/**
 * Bearer-token auth. "auth.token" requires a valid token;
 * "auth.token:optional" lets guests through (used by QR, whistleblow and public pages).
 */
class TokenAuth
{
    public function handle(Request $request, Closure $next, string $mode = 'required')
    {
        $token = $request->bearerToken();
        $user = $token ? User::where('api_token', hash('sha256', $token))->first() : null;

        if ($user) {
            Auth::setUser($user);
            $request->setUserResolver(fn () => $user);
        } elseif ($mode !== 'optional') {
            return response()->json(['message' => 'Unauthenticated. Send "Authorization: Bearer <token>".'], 401);
        }
        return $next($request);
    }
}
