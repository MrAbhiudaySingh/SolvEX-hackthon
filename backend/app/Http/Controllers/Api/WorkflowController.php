<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Workflow;
use App\Models\WorkflowInstance;
use App\Services\WorkflowEngine;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Visual Workflow Designer backend: save/validate/simulate node graphs and act on approvals. */
class WorkflowController extends Controller
{
    public function __construct(protected WorkflowEngine $engine) {}

    /** Palette of node types for the drag-and-drop canvas. */
    public function nodeTypes()
    {
        return ['node_types' => WorkflowEngine::NODE_TYPES, 'applies_to' => array_keys(WorkflowEngine::SUBJECTS)];
    }

    public function index(Request $r)
    {
        return Workflow::when($r->applies_to, fn ($q, $v) => $q->where('applies_to', $v))
            ->withCount(['instances as running' => fn ($q) => $q->where('status', 'running')])->latest()->get();
    }

    public function show(Workflow $workflow)
    {
        return $workflow;
    }

    public function store(Request $r)
    {
        $data = $this->validated($r);
        $errors = $this->engine->validate($data['definition']);
        if ($errors) return response()->json(['message' => 'The workflow design has problems.', 'errors' => ['definition' => $errors]], 422);
        if ($data['is_active'] ?? true) Workflow::where('applies_to', $data['applies_to'])->update(['is_active' => false]);  // one active per type
        return response()->json(Workflow::create($data + ['created_by' => $r->user()->id]), 201);
    }

    public function update(Request $r, Workflow $workflow)
    {
        $data = $this->validated($r, partial: true);
        if (isset($data['definition']) && ($errors = $this->engine->validate($data['definition']))) {
            return response()->json(['message' => 'The workflow design has problems.', 'errors' => ['definition' => $errors]], 422);
        }
        if (($data['is_active'] ?? false) === true) {
            Workflow::where('applies_to', $data['applies_to'] ?? $workflow->applies_to)->where('id', '!=', $workflow->id)->update(['is_active' => false]);
        }
        $workflow->update($data);
        return $workflow;
    }

    public function destroy(Workflow $workflow)
    {
        abort_if($workflow->instances()->where('status', 'running')->exists(), 422, 'Workflow has running approvals; deactivate it instead.');
        $workflow->delete();
        return response()->noContent();
    }

    /** Check a design while drawing it (no save). */
    public function validateDesign(Request $r)
    {
        $data = $r->validate(['definition' => 'required|array']);
        $errors = $this->engine->validate($data['definition']);
        return ['valid' => !$errors, 'errors' => $errors];
    }

    /** "Test run" button in the designer. decisions = {nodeId: approved|rejected}. */
    public function simulate(Request $r)
    {
        $data = $r->validate(['definition' => 'required|array', 'subject' => 'array', 'decisions' => 'array']);
        if ($errors = $this->engine->validate($data['definition'])) return response()->json(['valid' => false, 'errors' => $errors], 422);
        return $this->engine->simulate($data['definition'], $data['subject'] ?? [], $data['decisions'] ?? []);
    }

    public function instances(Request $r)
    {
        return WorkflowInstance::with('workflow:id,name,applies_to')
            ->when($r->status, fn ($q, $v) => $q->where('status', $v))
            ->when($r->workflow_id, fn ($q, $v) => $q->where('workflow_id', $v))
            ->latest()->paginate(20);
    }

    public function instance(WorkflowInstance $instance)
    {
        return $instance->load('workflow', 'subject');
    }

    /** Approval inbox for the logged-in staff/admin. */
    public function pending(Request $r)
    {
        return $this->engine->pendingFor($r->user());
    }

    public function decide(Request $r, WorkflowInstance $instance)
    {
        $data = $r->validate(['decision' => ['required', Rule::in(['approved', 'rejected'])], 'comment' => 'nullable|string|max:1000']);
        return $this->engine->decide($instance, $r->user(), $data['decision'], $data['comment'] ?? null)->load('subject');
    }

    protected function validated(Request $r, bool $partial = false): array
    {
        $req = $partial ? 'sometimes' : 'required';
        return $r->validate([
            'name' => "$req|string|max:120",
            'applies_to' => [$req, Rule::in(array_keys(WorkflowEngine::SUBJECTS))],
            'definition' => "$req|array",
            'definition.nodes' => "$req|array|min:2",
            'definition.edges' => "$req|array",
            'is_active' => 'boolean',
        ]);
    }
}
