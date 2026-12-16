<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Where a location sits on the rendered campus picture (frontend/public/woxsen-campus.webp),
 * as fractions of the image width and height (0 = left/top, 1 = right/bottom).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('locations', function (Blueprint $t) {
            $t->float('map_x')->nullable()->after('lng');
            $t->float('map_y')->nullable()->after('map_x');
        });
    }

    public function down(): void
    {
        Schema::table('locations', function (Blueprint $t) {
            $t->dropColumn(['map_x', 'map_y']);
        });
    }
};
