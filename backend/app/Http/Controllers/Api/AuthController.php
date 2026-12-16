<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

class AuthController extends Controller
{
    public function register(Request $r)
    {
        $data = $r->validate([
            'name' => 'required|string|max:100',
            'email' => 'required|email|unique:users,email',
            'password' => 'required|string|min:6',
        ]);
        $user = User::create($data + ['role' => 'student']);   // staff/admin accounts are created by an admin
        return response()->json($this->issue($user), 201);
    }

    public function login(Request $r)
    {
        $data = $r->validate(['email' => 'required|email', 'password' => 'required']);
        $user = User::where('email', $data['email'])->first();
        if (!$user || !Hash::check($data['password'], $user->password)) {
            return response()->json(['message' => 'Invalid email or password.'], 422);
        }
        return response()->json($this->issue($user));
    }

    public function logout(Request $r)
    {
        $r->user()->forceFill(['api_token' => null])->save();
        return response()->json(['message' => 'Logged out.']);
    }

    public function me(Request $r)
    {
        return $r->user()->load('department:id,name,slug');
    }

    protected function issue(User $user): array
    {
        $token = Str::random(60);
        $user->forceFill(['api_token' => hash('sha256', $token)])->save();
        return ['token' => $token, 'user' => $user->load('department:id,name,slug')];
    }
}
