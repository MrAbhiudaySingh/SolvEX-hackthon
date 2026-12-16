<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\Location;
use App\Services\ComplaintService;
use Illuminate\Http\Request;

/** QR-to-Request: each room/block has a QR that opens /report?loc=CODE in the UI. */
class QrController extends Controller
{
    public function __construct(protected ComplaintService $service) {}

    public function show(string $code)
    {
        $loc = Location::where('code', $code)->firstOrFail();
        $recent = Complaint::active()->where('location_id', $loc->id)->where('is_whistleblow', false)
            ->orderByDesc('upvotes_count')->limit(5)->get(['id', 'code', 'title', 'category', 'status', 'upvotes_count', 'created_at']);

        $common = match ($loc->type) {
            'hostel' => ['plumbing', 'electrical', 'cleanliness', 'furniture', 'internet'],
            'academic' => ['it_equipment', 'electrical', 'furniture', 'internet', 'cleanliness'],
            'canteen' => ['food', 'cleanliness', 'plumbing'],
            'sports' => ['maintenance', 'electrical', 'cleanliness'],
            default => ['maintenance', 'electrical', 'plumbing', 'cleanliness'],
        };
        return [
            'location' => $loc,
            'quick_categories' => $common,
            // show "already reported?" so students upvote instead of re-filing
            'open_issues_here' => $recent,
        ];
    }

    public function submit(Request $r, string $code)
    {
        $loc = Location::where('code', $code)->firstOrFail();
        $data = $r->validate([
            'title' => 'nullable|string|max:150', 'description' => 'required|string|max:5000',
            'category' => 'nullable|string|max:40', 'severity' => 'nullable|integer|between:1,5', 'is_anonymous' => 'boolean',
        ]);
        $user = $r->user();
        // guests scanning a QR are filed anonymously and get a tracking token
        $data['is_anonymous'] = !$user || ($data['is_anonymous'] ?? false);
        $result = $this->service->create($data + ['location_id' => $loc->id, 'source' => 'qr'], $user);
        return response()->json(ComplaintController::createdPayload($result, $user), 201);
    }
}
