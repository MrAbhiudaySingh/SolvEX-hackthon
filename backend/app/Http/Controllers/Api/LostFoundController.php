<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\ItemClaim;
use App\Models\LostFoundItem;
use App\Services\TextAnalyzer;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class LostFoundController extends Controller
{
    public function __construct(protected TextAnalyzer $text) {}

    public function index(Request $r)
    {
        return LostFoundItem::query()->with('location:id,name', 'user')
            ->when($r->type, fn ($q, $v) => $q->where('type', $v))
            ->when($r->input('status', 'open'), fn ($q, $v) => $v === 'all' ? $q : $q->where('status', $v))
            ->when($r->category, fn ($q, $v) => $q->where('category', $v))
            ->when($r->location_id, fn ($q, $v) => $q->where('location_id', $v))
            ->when($r->q, fn ($q, $v) => $q->where(fn ($w) => $w->where('title', 'like', "%$v%")->orWhere('description', 'like', "%$v%")))
            ->when($r->boolean('mine'), fn ($q) => $q->where('user_id', $r->user()?->id))
            ->latest()->paginate($r->integer('per_page', 20));
    }

    public function store(Request $r)
    {
        $data = $r->validate([
            'type' => ['required', Rule::in(['lost', 'found'])], 'title' => 'required|string|max:120',
            'description' => 'nullable|string|max:2000', 'category' => 'nullable|string|max:40', 'color' => 'nullable|string|max:30',
            'location_id' => 'nullable|exists:locations,id', 'occurred_on' => 'nullable|date|before_or_equal:today',
            'image_url' => 'nullable|url|max:500',
        ]);
        $item = LostFoundItem::create($data + ['user_id' => $r->user()->id]);
        return response()->json(['item' => $item, 'possible_matches' => $this->findMatches($item)], 201);
    }

    public function show(LostFoundItem $item)
    {
        return $item->load('location', 'user')->loadCount('claims');
    }

    /** Lost ↔ found matching by words, category, colour, place and date. */
    public function matches(LostFoundItem $item)
    {
        return ['matches' => $this->findMatches($item)];
    }

    public function claim(Request $r, LostFoundItem $item)
    {
        abort_unless($item->type === 'found' && $item->status === 'open', 422, 'Only open found items can be claimed.');
        abort_if($item->user_id === $r->user()->id, 422, 'You posted this item.');
        $data = $r->validate(['proof' => 'required|string|min:10|max:2000']);   // e.g. lock screen, contents, receipt
        $claim = $item->claims()->updateOrCreate(['claimant_id' => $r->user()->id], $data + ['status' => 'pending']);
        return response()->json($claim, 201);
    }

    public function claims(Request $r, LostFoundItem $item)
    {
        $this->authorizeManage($r, $item);
        return $item->claims()->with('claimant')->latest()->get();
    }

    public function myClaims(Request $r)
    {
        return ItemClaim::with('item:id,title,type,status')->where('claimant_id', $r->user()->id)->latest()->get();
    }

    public function decideClaim(Request $r, LostFoundItem $item, ItemClaim $claim)
    {
        $this->authorizeManage($r, $item);
        abort_unless($claim->item_id === $item->id, 404);
        $data = $r->validate(['status' => ['required', Rule::in(['approved', 'rejected'])]]);
        $claim->update($data + ['decided_by' => $r->user()->id]);
        if ($data['status'] === 'approved') {
            $item->update(['status' => 'claimed']);
            $item->claims()->where('id', '!=', $claim->id)->where('status', 'pending')->update(['status' => 'rejected', 'decided_by' => $r->user()->id]);
        }
        return $claim->load('claimant');
    }

    public function updateStatus(Request $r, LostFoundItem $item)
    {
        $this->authorizeManage($r, $item);
        $data = $r->validate(['status' => ['required', Rule::in(['open', 'claimed', 'returned', 'closed'])]]);
        $item->update($data);
        return $item;
    }

    protected function findMatches(LostFoundItem $item)
    {
        $opposite = $item->type === 'lost' ? 'found' : 'lost';
        $text = $item->title.' '.$item->description.' '.$item->color;
        return LostFoundItem::where('type', $opposite)->where('status', 'open')
            ->where('created_at', '>=', now()->subDays(60))->with('location:id,name')->get()
            ->map(function ($other) use ($item, $text) {
                $score = $this->text->similarity($text, $other->title.' '.$other->description.' '.$other->color);
                if ($item->category && $item->category === $other->category) $score += 0.2;
                if ($item->color && $other->color && strcasecmp($item->color, $other->color) === 0) $score += 0.15;
                if ($item->location_id && $item->location_id === $other->location_id) $score += 0.15;
                if ($item->occurred_on && $other->occurred_on && abs($item->occurred_on->diffInDays($other->occurred_on)) <= 3) $score += 0.1;
                return ['item' => $other, 'score' => round(min(1, $score), 2)];
            })
            ->where('score', '>=', 0.3)->sortByDesc('score')->take(5)->values();
    }

    protected function authorizeManage(Request $r, LostFoundItem $item): void
    {
        $u = $r->user();
        abort_unless($u->isStaff() || $u->id === $item->user_id, 403);
    }
}
