<?php

namespace App\Services;

use App\Models\Location;
use Illuminate\Support\Str;

/**
 * Free, rule-based language understanding used by routing, duplicate detection,
 * natural-language tickets, lost & found matching and the admin copilot.
 */
class TextAnalyzer
{
    public const CATEGORIES = [
        'electrical'   => ['light', 'fan', 'power', 'electric', 'electricity', 'switch', 'socket', 'wire', 'wiring', 'bulb', 'tubelight', 'spark', 'shock', 'current', 'ac', 'inverter', 'fuse', 'voltage', 'plug'],
        'plumbing'     => ['water', 'leak', 'leakage', 'tap', 'pipe', 'drain', 'toilet', 'washroom', 'bathroom', 'flush', 'geyser', 'shower', 'clog', 'sink', 'overflow', 'cooler', 'tank', 'seepage'],
        'internet'     => ['wifi', 'internet', 'network', 'lan', 'router', 'connection', 'connectivity', 'bandwidth', 'ethernet', 'login', 'portal'],
        'cleanliness'  => ['dirty', 'garbage', 'trash', 'dustbin', 'smell', 'stink', 'clean', 'sweep', 'waste', 'mosquito', 'pest', 'cockroach', 'rat', 'dust', 'hygiene', 'unclean'],
        'furniture'    => ['chair', 'table', 'bed', 'desk', 'cupboard', 'door', 'window', 'lock', 'almirah', 'mattress', 'bench', 'shelf', 'curtain', 'handle'],
        'food'         => ['food', 'mess', 'canteen', 'meal', 'stale', 'menu', 'taste', 'breakfast', 'lunch', 'dinner', 'cafeteria', 'oily', 'undercooked'],
        'security'     => ['theft', 'stolen', 'steal', 'harassment', 'harass', 'unsafe', 'fight', 'intruder', 'ragging', 'cctv', 'guard', 'threat', 'bully', 'stranger', 'abuse'],
        'it_equipment' => ['projector', 'computer', 'pc', 'printer', 'system', 'monitor', 'keyboard', 'mouse', 'laptop', 'speaker', 'mic', 'smartboard'],
        'academic'     => ['exam', 'marks', 'attendance', 'faculty', 'timetable', 'lecture', 'grade', 'syllabus', 'assignment', 'professor', 'result'],
        'transport'    => ['bus', 'transport', 'shuttle', 'parking', 'vehicle', 'driver', 'route'],
        'medical'      => ['injury', 'injured', 'sick', 'medical', 'doctor', 'ambulance', 'fever', 'medicine', 'clinic', 'first-aid', 'nurse'],
        'maintenance'  => ['broken', 'crack', 'repair', 'paint', 'ceiling', 'wall', 'roof', 'lift', 'elevator', 'stairs', 'floor', 'tile'],
    ];

    public const SEVERITY_WORDS = [
        5 => ['fire', 'shock', 'spark', 'sparking', 'injury', 'injured', 'flood', 'flooding', 'gas', 'harassment', 'emergency', 'unsafe', 'collapse', 'blood', 'electrocuted', 'smoke', 'ragging', 'assault', 'danger', 'dangerous'],
        4 => ['no water', 'no power', 'no electricity', 'leak', 'leaking', 'theft', 'stolen', 'overflow', 'overflowing', 'urgent', 'whole floor', 'entire', 'everyone', 'all rooms', 'since days', 'for days', 'week', 'stuck', 'lift stuck', 'sick'],
        3 => ['not working', 'broken', 'damaged', 'stopped', 'dirty', 'smell', 'slow', 'failed', 'faulty', 'stale'],
        1 => ['suggest', 'minor', 'small', 'whenever possible', 'cosmetic', 'request'],
    ];

    protected const STOPWORDS = ['the', 'a', 'an', 'is', 'are', 'was', 'were', 'in', 'on', 'at', 'of', 'to', 'for', 'and', 'or', 'it', 'its', 'this', 'that',
        'my', 'our', 'we', 'i', 'me', 'there', 'has', 'have', 'had', 'be', 'been', 'from', 'with', 'by', 'not', 'no', 'very', 'please', 'since',
        'room', 'near', 'also', 'so', 'but', 'they', 'them', 'he', 'she', 'you', 'your', 'can', 'could', 'will', 'would', 'do', 'does', 'did',
        'any', 'some', 'all', 'up', 'out', 'about', 'again', 'still', 'today', 'yesterday', 'hi', 'hello', 'sir', 'madam', 'kindly', 'issue', 'problem'];

    public function normalize(string $text): string
    {
        $text = Str::lower($text);
        $text = str_replace(['wi-fi', 'wi fi', 'a.c.', 'tube light'], ['wifi', 'wifi', 'ac', 'tubelight'], $text);
        return trim(preg_replace('/[^a-z0-9\-\s]+/', ' ', $text));
    }

    public function stem(string $w): string
    {
        foreach (['ing', 'ed', 'es', 's'] as $suffix) {
            if (strlen($w) > strlen($suffix) + 3 && str_ends_with($w, $suffix)) {
                return substr($w, 0, -strlen($suffix));
            }
        }
        return $w;
    }

    /** @return string[] unique stemmed content words */
    public function tokens(string $text): array
    {
        $words = preg_split('/\s+/', $this->normalize($text), -1, PREG_SPLIT_NO_EMPTY);
        $out = [];
        foreach ($words as $w) {
            if (strlen($w) < 2 || in_array($w, self::STOPWORDS, true)) continue;
            $out[$this->stem($w)] = true;
        }
        return array_keys($out);
    }

    /** Jaccard similarity of content words, 0..1 */
    public function similarity(string $a, string $b): float
    {
        $ta = $this->tokens($a);
        $tb = $this->tokens($b);
        if (!$ta || !$tb) return 0.0;
        $inter = count(array_intersect($ta, $tb));
        $union = count(array_unique(array_merge($ta, $tb)));
        return $union ? $inter / $union : 0.0;
    }

    /** @return array{category:string, confidence:float, scores:array<string,int>} */
    public function categorize(string $text): array
    {
        $tokens = $this->tokens($text);
        $norm = ' '.$this->normalize($text).' ';
        $scores = [];
        foreach (self::CATEGORIES as $cat => $words) {
            $score = 0;
            foreach ($words as $w) {
                if (in_array($this->stem($w), $tokens, true) || str_contains($norm, ' '.$w.' ')) $score++;
            }
            if ($score) $scores[$cat] = $score;
        }
        arsort($scores);
        if (!$scores) return ['category' => 'other', 'confidence' => 0.0, 'scores' => []];
        $top = array_key_first($scores);
        $total = array_sum($scores);
        return ['category' => $top, 'confidence' => round($scores[$top] / $total, 2), 'scores' => $scores];
    }

    /** @return array{severity:int, signals:string[]} */
    public function severity(string $text): array
    {
        $norm = ' '.$this->normalize($text).' ';
        foreach ([5, 4, 3, 1] as $level) {
            $hits = array_values(array_filter(self::SEVERITY_WORDS[$level], fn ($w) => str_contains($norm, ' '.$w.' ') || str_contains($norm, ' '.$w)));
            if ($hits) return ['severity' => $level, 'signals' => $hits];
        }
        return ['severity' => 2, 'signals' => []];
    }

    /** Find a campus location mentioned in free text (name, code or alias). */
    public function detectLocation(string $text): ?Location
    {
        $norm = ' '.$this->normalize($text).' ';
        $best = null;
        $bestLen = 0;
        foreach (Location::all() as $loc) {
            $names = array_merge([$loc->name, $loc->code], $loc->aliases ?? []);
            foreach ($names as $name) {
                $n = $this->normalize((string) $name);
                if ($n !== '' && str_contains($norm, ' '.$n.' ') && strlen($n) > $bestLen) {
                    $best = $loc;
                    $bestLen = strlen($n);
                }
            }
        }
        return $best;
    }

    /** Extract a room / block number like "room 214" or "B-block". */
    public function detectRoom(string $text): ?string
    {
        if (preg_match('/\b(room|rm|flat|lab|class(?:room)?)\s*(no\.?|number)?\s*([a-z]?-?\d{1,4}[a-z]?)\b/i', $text, $m)) {
            return strtoupper($m[3]);
        }
        return null;
    }

    /** Make a short title from free text. */
    public function title(string $text, string $category, ?Location $loc): string
    {
        $first = trim(preg_split('/[.!?\n]/', $text)[0] ?? $text);
        $first = Str::limit(Str::ucfirst($first), 70, '…');
        if (strlen($first) >= 12) return $first;
        $label = Str::headline($category);
        return $loc ? "$label issue at {$loc->name}" : "$label issue";
    }
}
