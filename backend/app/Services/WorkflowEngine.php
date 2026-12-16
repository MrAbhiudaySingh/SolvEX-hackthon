<?php

namespace App\Services;

use App\Models\Booking;
use App\Models\Complaint;
use App\Models\Project;
use App\Models\Suggestion;
use App\Models\User;
use App\Models\Workflow;
use App\Models\WorkflowInstance;
use Illuminate\Database\Eloquent\Model;

/**
 * Runs approval processes drawn in the Visual Workflow Designer.
 *
 * Definition format (React Flow compatible):
 *   nodes: [{ id, type, position:{x,y}, data:{ label, ...config } }]
 *   edges: [{ id, source, target, label? }]   label = approved|rejected (after approval), true|false (after condition)
 *
 * Node types:
 *   start      – entry point (exactly one)
 *   approval   – waits for a person: data.role (staff|admin) and optional data.department (slug)
 *   condition  – data.field, data.op (> >= < <= == != contains in), data.value → follows "true"/"false" edge
 *   notify     – records a notification message (data.message, data.to)
 *   set_status – sets subject.status = data.status and continues
 *   end        – data.outcome (approved|rejected) finishes the process and applies it to the subject
 */
class WorkflowEngine
{
    public const SUBJECTS = [
        'booking' => Booking::class, 'complaint' => Complaint::class,
        'suggestion' => Suggestion::class, 'project' => Project::class,
    ];

    public const NODE_TYPES = [
        ['type' => 'start', 'label' => 'Start', 'inputs' => 0, 'outputs' => ['next'], 'fields' => []],
        ['type' => 'approval', 'label' => 'Approval', 'inputs' => 1, 'outputs' => ['approved', 'rejected'],
            'fields' => ['role' => 'staff|admin', 'department' => 'department slug (optional)', 'label' => 'text']],
        ['type' => 'condition', 'label' => 'Condition', 'inputs' => 1, 'outputs' => ['true', 'false'],
            'fields' => ['field' => 'subject field, e.g. attendees, severity, venue.type', 'op' => '> >= < <= == != contains in', 'value' => 'any']],
        ['type' => 'notify', 'label' => 'Notify', 'inputs' => 1, 'outputs' => ['next'], 'fields' => ['to' => 'role or email', 'message' => 'text']],
        ['type' => 'set_status', 'label' => 'Set status', 'inputs' => 1, 'outputs' => ['next'], 'fields' => ['status' => 'text']],
        ['type' => 'end', 'label' => 'End', 'inputs' => 1, 'outputs' => [], 'fields' => ['outcome' => 'approved|rejected']],
    ];

    /** @return string[] list of problems; empty = valid */
    public function validate(array $def): array
    {
        $errors = [];
        $nodes = collect($def['nodes'] ?? []);
        $edges = collect($def['edges'] ?? []);
        $ids = $nodes->pluck('id');
        $types = collect(self::NODE_TYPES)->pluck('type');

        if ($nodes->isEmpty()) return ['Workflow has no nodes.'];
        if ($ids->duplicates()->isNotEmpty()) $errors[] = 'Node ids must be unique.';
        if ($nodes->where('type', 'start')->count() !== 1) $errors[] = 'Exactly one start node is required.';
        if ($nodes->where('type', 'end')->isEmpty()) $errors[] = 'At least one end node is required.';

        foreach ($nodes as $n) {
            if (!$types->contains($n['type'] ?? null)) $errors[] = "Node {$n['id']}: unknown type '".($n['type'] ?? '')."'.";
            $out = $edges->where('source', $n['id']);
            $type = $n['type'] ?? '';
            if ($type === 'end' && $out->isNotEmpty()) $errors[] = "End node {$n['id']} cannot have outgoing edges.";
            if ($type !== 'end' && $out->isEmpty()) $errors[] = "Node {$n['id']} has no outgoing edge.";
            if ($type === 'approval' && !$out->firstWhere('label', 'approved') && $out->count() < 1) $errors[] = "Approval {$n['id']} needs an 'approved' edge.";
            if ($type === 'condition' && (!$out->firstWhere('label', 'true') || !$out->firstWhere('label', 'false'))) $errors[] = "Condition {$n['id']} needs both 'true' and 'false' edges.";
            if ($type === 'end' && !in_array($n['data']['outcome'] ?? null, ['approved', 'rejected'], true)) $errors[] = "End node {$n['id']} needs data.outcome approved|rejected.";
            if ($type === 'approval' && !in_array($n['data']['role'] ?? null, ['staff', 'admin'], true)) $errors[] = "Approval {$n['id']} needs data.role staff|admin.";
        }
        foreach ($edges as $e) {
            if (!$ids->contains($e['source'] ?? null) || !$ids->contains($e['target'] ?? null)) {
                $errors[] = 'Edge '.($e['id'] ?? '?').' points to a missing node.';
            }
        }

        // every node must be reachable from start
        $start = $nodes->firstWhere('type', 'start');
        if ($start) {
            $seen = [$start['id'] => true];
            $queue = [$start['id']];
            while ($queue) {
                $cur = array_shift($queue);
                foreach ($edges->where('source', $cur) as $e) {
                    if (!isset($seen[$e['target']])) { $seen[$e['target']] = true; $queue[] = $e['target']; }
                }
            }
            $unreachable = $ids->reject(fn ($id) => isset($seen[$id]));
            if ($unreachable->isNotEmpty()) $errors[] = 'Unreachable nodes: '.$unreachable->implode(', ').'.';
        }
        return array_values(array_unique($errors));
    }

    public function activeFor(string $appliesTo): ?Workflow
    {
        return Workflow::where('applies_to', $appliesTo)->where('is_active', true)->latest('id')->first();
    }

    public function start(Workflow $wf, Model $subject): WorkflowInstance
    {
        $start = collect($wf->definition['nodes'])->firstWhere('type', 'start');
        $instance = WorkflowInstance::create([
            'workflow_id' => $wf->id, 'subject_type' => $subject::class, 'subject_id' => $subject->getKey(),
            'current_node' => $start['id'], 'status' => 'running',
            'history' => [['node' => $start['id'], 'type' => 'start', 'at' => now()->toDateTimeString()]],
        ]);
        return $this->run($instance, $this->nextNode($wf, $start['id'], null));
    }

    /** A person approves or rejects at the current approval node. */
    public function decide(WorkflowInstance $instance, User $actor, string $decision, ?string $comment = null): WorkflowInstance
    {
        abort_unless($instance->status === 'running', 422, 'This process has already finished.');
        $wf = $instance->workflow;
        $node = $this->node($wf, $instance->current_node);
        abort_unless(($node['type'] ?? null) === 'approval', 422, 'Nothing is waiting for approval.');
        abort_unless($this->canApprove($actor, $node), 403, 'You are not an approver for this step.');

        $this->push($instance, ['node' => $node['id'], 'type' => 'approval', 'decision' => $decision,
            'by' => ['id' => $actor->id, 'name' => $actor->name, 'role' => $actor->role], 'comment' => $comment]);

        $next = $this->nextNode($wf, $node['id'], $decision);
        if (!$next && $decision === 'rejected') {
            return $this->finish($instance, 'rejected');   // no explicit reject edge → reject the whole process
        }
        return $this->run($instance, $next);
    }

    public function canApprove(User $user, array $node): bool
    {
        if ($user->isAdmin()) return true;
        $role = $node['data']['role'] ?? 'admin';
        if ($role === 'admin' || !$user->isStaff()) return false;
        $dept = $node['data']['department'] ?? null;
        return !$dept || $user->department?->slug === $dept;
    }

    /** Waiting approvals the user can act on. */
    public function pendingFor(User $user)
    {
        return WorkflowInstance::with('workflow:id,name,applies_to,definition')
            ->where('status', 'running')->latest()->get()
            ->filter(fn ($i) => ($n = $this->node($i->workflow, $i->current_node)) && $n['type'] === 'approval' && $this->canApprove($user, $n))
            ->map(fn ($i) => [
                'instance_id' => $i->id, 'workflow' => $i->workflow->name, 'applies_to' => $i->workflow->applies_to,
                'step' => $this->node($i->workflow, $i->current_node)['data']['label'] ?? $i->current_node,
                'subject_type' => array_search($i->subject_type, self::SUBJECTS, true) ?: $i->subject_type,
                'subject_id' => $i->subject_id, 'subject' => $i->subject, 'waiting_since' => $i->updated_at,
            ])->values();
    }

    /** Dry-run a definition against sample data, without saving anything. */
    public function simulate(array $def, array $subject, array $decisions = []): array
    {
        $wf = new Workflow(['definition' => $def]);
        $nodeId = collect($def['nodes'])->firstWhere('type', 'start')['id'] ?? null;
        $path = [];
        for ($i = 0; $i < 50 && $nodeId; $i++) {
            $node = $this->node($wf, $nodeId);
            $path[] = ['node' => $nodeId, 'type' => $node['type'], 'label' => $node['data']['label'] ?? null];
            switch ($node['type']) {
                case 'end':
                    return ['path' => $path, 'outcome' => $node['data']['outcome'] ?? 'approved'];
                case 'condition':
                    $nodeId = $this->nextNode($wf, $nodeId, $this->evaluate($node['data'], $subject) ? 'true' : 'false');
                    break;
                case 'approval':
                    $d = $decisions[$nodeId] ?? 'approved';
                    $path[count($path) - 1]['decision'] = $d;
                    $nodeId = $this->nextNode($wf, $nodeId, $d);
                    if (!$nodeId && $d === 'rejected') return ['path' => $path, 'outcome' => 'rejected'];
                    break;
                default:
                    $nodeId = $this->nextNode($wf, $nodeId, null);
            }
        }
        return ['path' => $path, 'outcome' => null, 'error' => 'Did not reach an end node (loop or dead end).'];
    }

    // ----- internals -----

    protected function run(WorkflowInstance $instance, ?string $nodeId): WorkflowInstance
    {
        $wf = $instance->workflow;
        $subject = $instance->subject;
        for ($guard = 0; $guard < 50; $guard++) {
            if (!$nodeId) return $this->finish($instance, 'approved');
            $node = $this->node($wf, $nodeId);
            $instance->current_node = $nodeId;

            switch ($node['type']) {
                case 'approval':
                    $this->push($instance, ['node' => $nodeId, 'type' => 'waiting', 'role' => $node['data']['role'] ?? 'admin']);
                    return $instance;
                case 'condition':
                    $result = $this->evaluate($node['data'], $this->subjectData($subject));
                    $this->push($instance, ['node' => $nodeId, 'type' => 'condition', 'result' => $result]);
                    $nodeId = $this->nextNode($wf, $nodeId, $result ? 'true' : 'false');
                    break;
                case 'notify':
                    $this->push($instance, ['node' => $nodeId, 'type' => 'notify', 'to' => $node['data']['to'] ?? null, 'message' => $node['data']['message'] ?? null]);
                    $nodeId = $this->nextNode($wf, $nodeId, null);
                    break;
                case 'set_status':
                    if ($subject && isset($node['data']['status'])) $subject->forceFill(['status' => $node['data']['status']])->save();
                    $this->push($instance, ['node' => $nodeId, 'type' => 'set_status', 'status' => $node['data']['status'] ?? null]);
                    $nodeId = $this->nextNode($wf, $nodeId, null);
                    break;
                case 'end':
                    return $this->finish($instance, $node['data']['outcome'] ?? 'approved', $nodeId);
                default:
                    $nodeId = $this->nextNode($wf, $nodeId, null);
            }
        }
        abort(422, 'Workflow looped too many times; check the design.');
    }

    protected function finish(WorkflowInstance $instance, string $outcome, ?string $nodeId = null): WorkflowInstance
    {
        $instance->status = $outcome;
        if ($nodeId) $instance->current_node = $nodeId;
        $this->push($instance, ['node' => $nodeId, 'type' => 'end', 'outcome' => $outcome]);

        $subject = $instance->subject;
        if ($subject instanceof Booking || $subject instanceof Suggestion) {
            $subject->forceFill(['status' => $outcome])->save();
        } elseif ($subject instanceof Complaint) {
            $subject->log('decision', null, "Workflow '{$instance->workflow->name}' finished: {$outcome}");
        }
        return $instance;
    }

    protected function push(WorkflowInstance $instance, array $entry): void
    {
        $h = $instance->history ?? [];
        $h[] = $entry + ['at' => now()->toDateTimeString()];
        $instance->history = $h;
        $instance->save();
    }

    protected function node(Workflow $wf, ?string $id): ?array
    {
        return collect($wf->definition['nodes'] ?? [])->firstWhere('id', $id);
    }

    protected function nextNode(Workflow $wf, string $from, ?string $label): ?string
    {
        $edges = collect($wf->definition['edges'] ?? [])->where('source', $from);
        $edge = $label ? ($edges->firstWhere('label', $label) ?? ($label === 'approved' ? $edges->whereNull('label')->first() : null))
            : $edges->first();
        return $edge['target'] ?? null;
    }

    protected function subjectData(?Model $subject): array
    {
        if (!$subject) return [];
        if ($subject instanceof Booking) $subject->loadMissing('venue', 'user');
        if ($subject instanceof Complaint) $subject->loadMissing('location', 'department');
        $data = $subject->toArray();
        if ($subject instanceof Booking) {
            $data['duration_hours'] = round($subject->starts_at->diffInMinutes($subject->ends_at) / 60, 2);
        }
        return $data;
    }

    public function evaluate(array $cfg, array $subject): bool
    {
        $actual = data_get($subject, $cfg['field'] ?? '');
        $value = $cfg['value'] ?? null;
        return match ($cfg['op'] ?? '==') {
            '>' => $actual > $value, '>=' => $actual >= $value,
            '<' => $actual < $value, '<=' => $actual <= $value,
            '!=' => $actual != $value,
            'contains' => is_string($actual) && stripos($actual, (string) $value) !== false,
            'in' => in_array($actual, is_array($value) ? $value : array_map('trim', explode(',', (string) $value))),
            default => $actual == $value,
        };
    }
}
