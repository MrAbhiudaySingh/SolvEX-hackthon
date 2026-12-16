<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Suggestion;
use App\Services\TextAnalyzer;
use App\Services\WorkflowEngine;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;

/** Community Suggestions + Idea-to-Implementation. */
class SuggestionController extends Controller
{
    public function index(Request $r)
    {
        $uid = $r->user()?->id;
        return Suggestion::query()->with('user', 'location:id,name', 'project:id,suggestion_id,title,status,progress')
            ->when($r->status, fn ($q, $v) => $q->where('status', $v))
            ->when($r->category, fn ($q, $v) => $q->where('category', $v))
            ->when($r->q, fn ($q, $v) => $q->where('title', 'like', "%$v%"))
            ->when($r->input('sort', 'popular') === 'popular', fn ($q) => $q->orderByDesc('votes_count')->latest(), fn ($q) => $q->latest())
            ->paginate($r->integer('per_page', 20))
            ->through(fn ($s) => $s->toArray() + ['has_voted' => $uid ? $s->votes()->where('user_id', $uid)->exists() : false]);
    }

    public function store(Request $r, TextAnalyzer $text)
    {
        $data = $r->validate([
            'title' => 'required|string|max:150', 'description' => 'required|string|max:5000',
            'category' => 'nullable|string|max:40', 'location_id' => 'nullable|exists:locations,id',
        ]);
        // point to similar ideas so people vote instead of duplicating
        $similar = Suggestion::whereIn('status', ['open', 'under_review', 'approved'])->get()
            ->map(fn ($s) => ['id' => $s->id, 'title' => $s->title, 'votes_count' => $s->votes_count,
                'similarity' => round($text->similarity($data['title'].' '.$data['description'], $s->title.' '.$s->description), 2)])
            ->where('similarity', '>=', 0.35)->sortByDesc('similarity')->take(3)->values();

        $s = Suggestion::create($data + ['user_id' => $r->user()->id, 'category' => $data['category'] ?? $text->categorize($data['description'])['category']]);
        return response()->json(['suggestion' => $s, 'similar_ideas' => $similar], 201);
    }

    public function show(Request $r, Suggestion $suggestion)
    {
        return $suggestion->load('user', 'location', 'project.updates')->toArray()
            + ['has_voted' => $r->user() ? $suggestion->votes()->where('user_id', $r->user()->id)->exists() : false];
    }

    public function vote(Request $r, Suggestion $suggestion)
    {
        abort_if(in_array($suggestion->status, ['rejected']), 422, 'Voting is closed for this idea.');
        if ($suggestion->votes()->firstOrCreate(['user_id' => $r->user()->id])->wasRecentlyCreated) $suggestion->increment('votes_count');
        return ['votes_count' => $suggestion->votes_count, 'has_voted' => true];
    }

    public function unvote(Request $r, Suggestion $suggestion)
    {
        if ($suggestion->votes()->where('user_id', $r->user()->id)->delete()) $suggestion->decrement('votes_count');
        return ['votes_count' => $suggestion->votes_count, 'has_voted' => false];
    }

    /** Admin review. If a "suggestion" workflow is active, it drives the decision instead. */
    public function review(Request $r, Suggestion $suggestion, WorkflowEngine $engine)
    {
        $data = $r->validate(['status' => ['required', Rule::in(['under_review', 'approved', 'rejected'])], 'admin_note' => 'nullable|string|max:2000']);
        if ($data['status'] === 'under_review' && ($wf = $engine->activeFor('suggestion'))) {
            $instance = $engine->start($wf, $suggestion);
            $suggestion->forceFill(['status' => $instance->status === 'running' ? 'under_review' : $instance->status, 'admin_note' => $data['admin_note'] ?? null])->save();
            return ['suggestion' => $suggestion, 'workflow_instance' => $instance];
        }
        $suggestion->update($data);
        return ['suggestion' => $suggestion];
    }

    /** Idea-to-Implementation: turn a popular suggestion into an official project. */
    public function convert(Request $r, Suggestion $suggestion)
    {
        abort_if($suggestion->status === 'converted', 422, 'Already converted.');
        abort_if($suggestion->status === 'rejected', 422, 'Rejected ideas cannot be converted.');
        $data = $r->validate([
            'title' => 'nullable|string|max:150', 'description' => 'nullable|string',
            'department_id' => 'nullable|exists:departments,id', 'owner_id' => 'nullable|exists:users,id',
            'target_date' => 'nullable|date', 'budget' => 'nullable|numeric|min:0', 'volunteer_slots' => 'nullable|integer|min:0',
        ]);
        return DB::transaction(function () use ($data, $suggestion, $r) {
            $project = Project::create([
                'title' => $data['title'] ?? $suggestion->title,
                'description' => $data['description'] ?? $suggestion->description,
                'suggestion_id' => $suggestion->id,
                'department_id' => $data['department_id'] ?? null,
                'owner_id' => $data['owner_id'] ?? $r->user()->id,
                'target_date' => $data['target_date'] ?? null,
                'budget' => $data['budget'] ?? null,
                'volunteer_slots' => $data['volunteer_slots'] ?? 0,
            ]);
            $project->updates()->create(['user_id' => $r->user()->id, 'note' => "Project created from community idea #{$suggestion->id} ({$suggestion->votes_count} votes).", 'progress' => 0]);
            $suggestion->update(['status' => 'converted']);
            return response()->json($project->load('suggestion:id,title,votes_count'), 201);
        });
    }
}
