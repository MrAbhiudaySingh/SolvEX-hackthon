<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Booking;
use App\Models\Venue;
use Carbon\Carbon;
use Illuminate\Http\Request;

class VenueController extends Controller
{
    /** Filter by type/capacity and, with from+to, only venues free in that slot. */
    public function index(Request $r)
    {
        $from = $r->from ? Carbon::parse($r->from) : null;
        $to = $r->to ? Carbon::parse($r->to) : null;
        return Venue::with('location:id,name,building')
            ->when($r->type, fn ($q, $v) => $q->where('type', $v))
            ->when($r->min_capacity, fn ($q, $v) => $q->where('capacity', '>=', $v))
            ->when($from && $to, fn ($q) => $q->whereDoesntHave('bookings', fn ($b) => $b->blocking()->overlapping($from, $to)))
            ->orderBy('type')->orderBy('name')->get();
    }

    public function show(Venue $venue)
    {
        return $venue->load('location');
    }

    public function store(Request $r)
    {
        $data = $r->validate([
            'name' => 'required|string|max:120', 'type' => 'required|string|max:40', 'capacity' => 'required|integer|min:1',
            'location_id' => 'nullable|exists:locations,id', 'amenities' => 'nullable|array',
            'opens_at' => 'nullable|date_format:H:i', 'closes_at' => 'nullable|date_format:H:i',
        ]);
        return response()->json(Venue::create(array_filter($data, fn ($v) => $v !== null)), 201);
    }

    public function update(Request $r, Venue $venue)
    {
        $venue->update($r->validate([
            'name' => 'sometimes|string|max:120', 'type' => 'sometimes|string|max:40', 'capacity' => 'sometimes|integer|min:1',
            'amenities' => 'sometimes|array', 'opens_at' => 'sometimes|date_format:H:i', 'closes_at' => 'sometimes|date_format:H:i',
        ]));
        return $venue;
    }

    /** One day of a venue: bookings plus free hourly slots. */
    public function availability(Request $r, Venue $venue)
    {
        $day = Carbon::parse($r->input('date', today()->toDateString()))->startOfDay();
        $open = $day->copy()->setTimeFromTimeString($venue->opens_at);
        $close = $day->copy()->setTimeFromTimeString($venue->closes_at);
        $bookings = $venue->bookings()->blocking()->overlapping($open, $close)->orderBy('starts_at')
            ->get(['id', 'title', 'starts_at', 'ends_at', 'status']);

        $slots = [];
        for ($t = $open->copy(); $t->lt($close); $t->addHour()) {
            $end = $t->copy()->addHour();
            $clash = $bookings->first(fn ($b) => $b->starts_at->lt($end) && $b->ends_at->gt($t));
            $slots[] = ['start' => $t->format('H:i'), 'end' => $end->format('H:i'), 'free' => !$clash, 'booking_status' => $clash?->status];
        }
        return ['venue' => $venue->only(['id', 'name', 'type', 'capacity']), 'date' => $day->toDateString(),
            'opens_at' => $venue->opens_at, 'closes_at' => $venue->closes_at, 'bookings' => $bookings, 'slots' => $slots];
    }
}
