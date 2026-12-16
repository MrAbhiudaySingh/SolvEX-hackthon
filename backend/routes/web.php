<?php

use Illuminate\Support\Facades\Route;

/*
| In production the built React app (frontend/dist) is copied to:
|   resources/spa.html  (its index.html)
|   public/assets/      (JS/CSS, served directly by the web server)
| Every non-API URL returns the app, so links like /report?loc=BH-A work.
*/
Route::get('/{any?}', function () {
    $spa = resource_path('spa.html');
    return is_file($spa) ? response()->file($spa, ['Content-Type' => 'text/html; charset=UTF-8']) : view('welcome');
})->where('any', '^(?!api(/|$)|up$).*');
