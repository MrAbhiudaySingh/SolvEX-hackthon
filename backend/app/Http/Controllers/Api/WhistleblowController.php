<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\IdentityVault;
use App\Services\ComplaintService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Crypt;

/**
 * Anonymous Whistleblowing:
 * - can be filed without logging in; reporter gets a one-time tracking token
 * - if filed while logged in, identity is encrypted in a vault, never on the complaint
 * - only admins with can_reveal_identity may reveal it, with a mandatory reason that is logged
 */
class WhistleblowController extends Controller
{
    public function __construct(protected ComplaintService $service) {}

    public function store(Request $r)
    {
        $data = $r->validate([
            'title' => 'required|string|max:150',
            'description' => 'required|string|max:10000',
            'category' => 'nullable|string|max:40',
            'severity' => 'nullable|integer|between:1,5',
            'location_id' => 'nullable|exists:locations,id',
            'allow_identity_vault' => 'boolean',   // false = store nothing about who sent it
        ]);
        $user = ($data['allow_identity_vault'] ?? false) ? $r->user() : null;
        $result = $this->service->create($data + ['is_whistleblow' => true, 'category' => $data['category'] ?? 'security'], $user);
        return response()->json([
            'code' => $result['complaint']->code,
            'tracking_token' => $result['tracking_token'],
            'message' => 'Your report was received confidentially. Save the code and tracking token: it is the only way to follow up.',
        ], 201);
    }

    /** Reporter follows up with code + token (no login, nothing identifying). */
    public function track(Request $r)
    {
        $data = $r->validate(['code' => 'required|string', 'token' => 'required|string']);
        $c = Complaint::where('code', $data['code'])->where('tracking_token', hash('sha256', $data['token']))->firstOrFail();
        return [
            'code' => $c->code, 'title' => $c->title, 'status' => $c->status, 'priority' => $c->priority,
            'updated_at' => $c->updated_at,
            'updates' => $c->events()->where('is_internal', false)->whereIn('type', ['status_changed', 'comment', 'decision'])
                ->get(['type', 'note', 'data', 'created_at']),
        ];
    }

    /** Anonymous reporter adds information using the token. */
    public function addInfo(Request $r)
    {
        $data = $r->validate(['code' => 'required|string', 'token' => 'required|string', 'note' => 'required|string|max:5000']);
        $c = Complaint::where('code', $data['code'])->where('tracking_token', hash('sha256', $data['token']))->firstOrFail();
        $c->log('comment', null, $data['note'], ['from' => 'reporter']);
        return response()->json(['message' => 'Added.'], 201);
    }

    /** Committee/admin list (identity never included). */
    public function index(Request $r)
    {
        $u = $r->user();
        abort_unless($u->isAdmin() || ($u->isStaff() && $u->department?->slug === 'internal-committee'), 403);
        return Complaint::where('is_whistleblow', true)
            ->when($r->status, fn ($q, $v) => $q->where('status', $v))
            ->orderByDesc('priority_score')->paginate(20)
            ->through(fn ($c) => collect($c->toArray())->except(['reporter_id'])->put('identity_on_file', IdentityVault::where('complaint_id', $c->id)->exists()));
    }

    public function reveal(Request $r, Complaint $complaint)
    {
        $u = $r->user();
        abort_unless($u->isAdmin() && $u->can_reveal_identity, 403, 'Identity access is restricted.');
        abort_unless($complaint->is_whistleblow || $complaint->is_anonymous, 404);
        $data = $r->validate(['reason' => 'required|string|min:15|max:1000']);
        $vault = IdentityVault::where('complaint_id', $complaint->id)->first();
        abort_unless($vault, 404, 'The reporter chose not to leave any identity.');

        $complaint->log('identity_revealed', $u, $data['reason'], ['by' => $u->email], true);   // permanent audit trail
        return ['identity' => json_decode(Crypt::decryptString($vault->encrypted_identity), true), 'audited' => true];
    }
}
