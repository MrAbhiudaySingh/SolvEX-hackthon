<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\ComplaintService;
use App\Services\InsightsService;
use App\Services\TextAnalyzer;
use Illuminate\Http\Request;

class SmartController extends Controller
{
    public function __construct(protected TextAnalyzer $text, protected ComplaintService $complaints, protected InsightsService $insights) {}

    /** Natural language → structured ticket preview (nothing is saved). */
    public function parse(Request $r)
    {
        $data = $r->validate(['text' => 'required|string|min:5|max:5000', 'location_id' => 'nullable|exists:locations,id']);
        return $this->buildTicket($data['text'], $data['location_id'] ?? null);
    }

    /** Natural language → ticket, saved. The UI can show parse() first and let the user edit. */
    public function createFromText(Request $r)
    {
        $data = $r->validate([
            'text' => 'required|string|min:5|max:5000', 'location_id' => 'nullable|exists:locations,id',
            'is_anonymous' => 'boolean', 'overrides' => 'array',
        ]);
        $ticket = $this->buildTicket($data['text'], $data['location_id'] ?? null);
        $fields = array_merge([
            'title' => $ticket['title'], 'description' => $data['text'], 'category' => $ticket['category'],
            'severity' => $ticket['severity'], 'location_id' => $ticket['location']['id'] ?? null,
        ], array_intersect_key($data['overrides'] ?? [], array_flip(['title', 'category', 'severity', 'location_id'])));
        $result = $this->complaints->create($fields + ['is_anonymous' => $data['is_anonymous'] ?? false, 'source' => 'nl'], $r->user());
        return response()->json(ComplaintController::createdPayload($result, $r->user()) + ['parsed' => $ticket], 201);
    }

    public function heatmap(Request $r)
    {
        return $this->insights->heatmap($r->only(['from', 'to', 'category', 'status']));
    }

    public function recurring(Request $r)
    {
        return $this->insights->recurring($r->integer('days', 180), max(2, $r->integer('min', 3)));
    }

    protected function buildTicket(string $text, ?int $locationId): array
    {
        $cat = $this->text->categorize($text);
        $sev = $this->text->severity($text);
        $loc = $locationId ? \App\Models\Location::find($locationId) : $this->text->detectLocation($text);
        $route = $this->complaints->route($cat['category'], $text);
        $room = $this->text->detectRoom($text);
        $title = $this->text->title($text, $cat['category'], $loc);
        if ($room && !str_contains(strtoupper($title), $room)) $title .= " (Room {$room})";

        $missing = [];
        if (!$loc) $missing[] = 'location';
        if ($cat['category'] === 'other') $missing[] = 'category';

        return [
            'title' => $title,
            'category' => $cat['category'],
            'category_confidence' => $cat['confidence'],
            'category_scores' => $cat['scores'],
            'severity' => $sev['severity'],
            'severity_signals' => $sev['signals'],
            'location' => $loc ? ['id' => $loc->id, 'name' => $loc->name, 'code' => $loc->code] : null,
            'room' => $room,
            'department' => $route['department'] ? ['id' => $route['department']->id, 'name' => $route['department']->name] : null,
            'routing_reason' => $route['reason'],
            'keywords' => array_slice($this->text->tokens($text), 0, 12),
            'possible_duplicates' => $this->complaints->findDuplicates($title, $text, $loc?->id, $cat['category']),
            'missing_fields' => $missing,
            'follow_up_question' => $missing ? 'Please tell us the '.implode(' and ', $missing).'.' : null,
        ];
    }
}
