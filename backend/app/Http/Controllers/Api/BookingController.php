<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Venue;
use App\Services\WorkflowEngine;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Venue Booking Calendar. */
class BookingController extends Controller
{
    public function __construct(protected WorkflowEngine $engine) {}

    /** Calendar feed (FullCalendar-friendly): GET /bookings/calendar?from=&to=&venue_id= */
    public function calendar(Request $r)
    {
        $from = Carbon::parse($r->input('from', now()->startOfWeek()->toDateString()));
        $to = Carbon::parse($r->input('to', now()->endOfWeek()->toDateString()))->endOfDay();
        return Booking::with('venue:id,name,type')
            ->blocking()->overlapping($from, $to)
            ->when($r->venue_id, fn ($q, $v) => $q->where('venue_id', $v))
            ->when($r->type, fn ($q, $v) => $q->whereHas('venue', fn ($x) => $x->where('type', $v)))
            ->orderBy('starts_at')->get()
            ->map(fn ($b) => [
                'id' => $b->id, 'title' => $b->title, 'start' => $b->starts_at->toIso8601String(), 'end' => $b->ends_at->toIso8601String(),
                'status' => $b->status, 'venue_id' => $b->venue_id, 'venue' => $b->venue->name, 'venue_type' => $b->venue->type,
            ]);
    }

    public function index(Request $r)
    {
        $u = $r->user();
        return Booking::with('venue:id,name,type', 'user', 'workflowInstance:id,status,current_node')
            ->when(!$u->isStaff() || $r->boolean('mine'), fn ($q) => $q->where('user_id', $u->id))
            ->when($r->status, fn ($q, $v) => $q->where('status', $v))
            ->when($r->venue_id, fn ($q, $v) => $q->where('venue_id', $v))
            ->orderByDesc('starts_at')->paginate(20);
    }

    public function store(Request $r)
    {
        $data = $r->validate([
            'venue_id' => 'required|exists:venues,id', 'title' => 'required|string|max:150', 'purpose' => 'nullable|string|max:2000',
            'starts_at' => 'required|date|after:now', 'ends_at' => 'required|date|after:starts_at', 'attendees' => 'required|integer|min:1',
        ]);
        $venue = Venue::findOrFail($data['venue_id']);
        $start = Carbon::parse($data['starts_at']);
        $end = Carbon::parse($data['ends_at']);

        $problems = [];
        if ($data['attendees'] > $venue->capacity) $problems[] = "{$venue->name} holds {$venue->capacity} people.";
        if (!$start->isSameDay($end)) $problems[] = 'A booking must start and end on the same day.';
        if ($start->format('H:i') < substr($venue->opens_at, 0, 5) || $end->format('H:i') > substr($venue->closes_at, 0, 5)) {
            $problems[] = "{$venue->name} is open {$venue->opens_at}–{$venue->closes_at}.";
        }
        if ($start->diffInMinutes($end) > 12 * 60) $problems[] = 'Bookings can be at most 12 hours.';

        return DB::transaction(function () use ($data, $venue, $start, $end, $problems, $r) {
            $clash = $venue->bookings()->blocking()->overlapping($start, $end)->lockForUpdate()->first(['id', 'title', 'starts_at', 'ends_at', 'status']);
            if ($clash) $problems[] = 'That time overlaps another booking.';
            if ($problems) {
                return response()->json(['message' => 'This slot cannot be booked.', 'problems' => $problems, 'conflict' => $clash,
                    'alternatives' => $this->alternatives($venue, $start, $end, $data['attendees'])], 422);
            }

            $booking = Booking::create($data + ['user_id' => $r->user()->id, 'status' => 'pending']);
            if ($wf = $this->engine->activeFor('booking')) {
                $instance = $this->engine->start($wf, $booking);
                $booking->update(['workflow_instance_id' => $instance->id]);
            }
            return response()->json($booking->fresh()->load('venue:id,name', 'workflowInstance'), 201);
        });
    }

    public function show(Request $r, Booking $booking)
    {
        abort_unless($r->user()->isStaff() || $booking->user_id === $r->user()->id, 404);
        return $booking->load('venue', 'user', 'workflowInstance');
    }

    public function cancel(Request $r, Booking $booking)
    {
        abort_unless($r->user()->isStaff() || $booking->user_id === $r->user()->id, 403);
        abort_if(in_array($booking->status, ['cancelled', 'rejected']), 422, 'Already '.$booking->status.'.');
        $booking->update(['status' => 'cancelled']);
        $booking->workflowInstance?->update(['status' => 'rejected']);
        return $booking;
    }

    /** Direct admin decision when no workflow is attached. */
    public function decide(Request $r, Booking $booking)
    {
        $data = $r->validate(['status' => ['required', Rule::in(['approved', 'rejected'])], 'comment' => 'nullable|string']);
        if ($booking->workflowInstance && $booking->workflowInstance->status === 'running') {
            $this->engine->decide($booking->workflowInstance, $r->user(), $data['status'], $data['comment'] ?? null);
            return $booking->fresh()->load('workflowInstance');
        }
        abort_unless($booking->status === 'pending', 422, 'Only pending bookings can be decided.');
        $booking->update(['status' => $data['status']]);
        return $booking;
    }

    /** Same kind of venue, big enough, free in the same slot. */
    protected function alternatives(Venue $venue, Carbon $start, Carbon $end, int $attendees)
    {
        return Venue::where('id', '!=', $venue->id)
            ->where('capacity', '>=', $attendees)
            ->where('type', $venue->type)
            ->whereDoesntHave('bookings', fn ($b) => $b->blocking()->overlapping($start, $end))
            ->orderBy('capacity')->limit(5)->get(['id', 'name', 'type', 'capacity']);
    }
}
