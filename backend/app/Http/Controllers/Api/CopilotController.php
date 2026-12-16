<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Services\CopilotService;
use Carbon\Carbon;
use Illuminate\Http\Request;

class CopilotController extends Controller
{
    public function __construct(protected CopilotService $copilot) {}

    public function ask(Request $r)
    {
        $data = $r->validate(['question' => 'required|string|max:500']);
        return $this->copilot->ask($data['question']);
    }

    public function examples()
    {
        return ['examples' => CopilotService::EXAMPLES];
    }

    /** GET /admin/reports?from=&to=&format=json|csv */
    public function report(Request $r)
    {
        $from = Carbon::parse($r->input('from', now()->subDays(7)->toDateString()))->startOfDay();
        $to = Carbon::parse($r->input('to', now()->toDateString()))->endOfDay();
        $report = $this->copilot->report($from, $to);
        if ($r->input('format') !== 'csv') return $report;

        $lines = [['section', 'metric', 'value']];
        $walk = function ($data, $prefix) use (&$walk, &$lines) {
            foreach ($data as $k => $v) {
                if (is_iterable($v)) $walk($v, $prefix ? "$prefix.$k" : $k);
                else $lines[] = [explode('.', $prefix)[0] ?: $k, $prefix ? "$prefix.$k" : $k, $v];
            }
        };
        $walk(json_decode(json_encode($report), true), '');
        $csv = implode("\n", array_map(fn ($row) => implode(',', array_map(fn ($c) => '"'.str_replace('"', '""', (string) $c).'"', $row)), $lines));
        return response($csv, 200, ['Content-Type' => 'text/csv', 'Content-Disposition' => "attachment; filename=report-{$from->toDateString()}-{$to->toDateString()}.csv"]);
    }
}
