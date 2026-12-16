<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Complaint;
use App\Models\Department;
use App\Models\Location;
use App\Services\TextAnalyzer;
use Illuminate\Http\Request;

/** Reference data the UI needs for dropdowns, maps and QR codes. */
class MetaController extends Controller
{
    public function meta()
    {
        return [
            'categories' => array_merge(array_keys(TextAnalyzer::CATEGORIES), ['other']),
            'statuses' => Complaint::STATUSES,
            'priorities' => ['low', 'medium', 'high', 'critical'],
            'severity_scale' => [1 => 'minor', 2 => 'normal', 3 => 'significant', 4 => 'serious', 5 => 'emergency'],
            'departments' => Department::orderBy('name')->get(['id', 'name', 'slug', 'sla_hours']),
        ];
    }

    public function locations(Request $r)
    {
        return Location::query()
            ->when($r->type, fn ($q, $v) => $q->where('type', $v))
            ->orderBy('name')->get()
            ->map(fn ($l) => $l->toArray() + ['qr_url' => $l->qrUrl()]);
    }

    public function storeLocation(Request $r)
    {
        $data = $r->validate([
            'name' => 'required|string|max:120', 'code' => 'required|alpha_dash|unique:locations,code',
            'building' => 'nullable|string', 'type' => 'nullable|string', 'lat' => 'nullable|numeric', 'lng' => 'nullable|numeric',
            'map_x' => 'nullable|numeric|between:0,1', 'map_y' => 'nullable|numeric|between:0,1',
            'aliases' => 'nullable|array',
        ]);
        $loc = Location::create($data);
        return response()->json($loc->toArray() + ['qr_url' => $loc->qrUrl()], 201);
    }

    /** Printable list of every QR code (the UI renders the qr_url as a QR image). */
    public function qrSheet()
    {
        return Location::orderBy('building')->orderBy('name')->get()->map(fn ($l) => [
            'id' => $l->id, 'name' => $l->name, 'building' => $l->building, 'code' => $l->code, 'qr_url' => $l->qrUrl(),
        ]);
    }
}
