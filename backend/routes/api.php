<?php

use App\Http\Controllers\Api\AdminController;
use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\BookingController;
use App\Http\Controllers\Api\ComplaintController;
use App\Http\Controllers\Api\CopilotController;
use App\Http\Controllers\Api\LostFoundController;
use App\Http\Controllers\Api\MetaController;
use App\Http\Controllers\Api\ProjectController;
use App\Http\Controllers\Api\PublicBoardController;
use App\Http\Controllers\Api\QrController;
use App\Http\Controllers\Api\SmartController;
use App\Http\Controllers\Api\SuggestionController;
use App\Http\Controllers\Api\VenueController;
use App\Http\Controllers\Api\WhistleblowController;
use App\Http\Controllers\Api\WorkflowController;
use Illuminate\Support\Facades\Route;

/*
| All routes are prefixed with /api. Auth: "Authorization: Bearer <token>" from /api/auth/login.
| See backend/API.md for request/response examples.
*/

// ---------- Public (no login) ----------
Route::post('auth/register', [AuthController::class, 'register']);
Route::post('auth/login', [AuthController::class, 'login']);

Route::get('meta', [MetaController::class, 'meta']);
Route::get('locations', [MetaController::class, 'locations']);

Route::get('public/issues', [PublicBoardController::class, 'index']);
Route::get('public/issues/{complaint}', [PublicBoardController::class, 'show']);
Route::get('public/stats', [PublicBoardController::class, 'stats']);
Route::get('public/heatmap', [SmartController::class, 'heatmap']);

Route::post('whistleblow/track', [WhistleblowController::class, 'track']);
Route::post('whistleblow/follow-up', [WhistleblowController::class, 'addInfo']);

// ---------- Login optional (guests are anonymous) ----------
Route::middleware('auth.token:optional')->group(function () {
    Route::get('qr/{code}', [QrController::class, 'show']);
    Route::post('qr/{code}/complaints', [QrController::class, 'submit']);
    Route::post('whistleblow', [WhistleblowController::class, 'store']);

    Route::get('suggestions', [SuggestionController::class, 'index']);
    Route::get('suggestions/{suggestion}', [SuggestionController::class, 'show']);
    Route::get('projects', [ProjectController::class, 'index']);
    Route::get('projects/{project}', [ProjectController::class, 'show']);
    Route::get('lost-found', [LostFoundController::class, 'index']);
    Route::get('lost-found/{item}', [LostFoundController::class, 'show']);
    Route::get('venues', [VenueController::class, 'index']);
    Route::get('venues/{venue}', [VenueController::class, 'show']);
    Route::get('venues/{venue}/availability', [VenueController::class, 'availability']);
    Route::get('bookings/calendar', [BookingController::class, 'calendar']);
});

// ---------- Logged in ----------
Route::middleware('auth.token')->group(function () {
    Route::get('auth/me', [AuthController::class, 'me']);
    Route::post('auth/logout', [AuthController::class, 'logout']);

    // Complaints + Request DNA + crowd support + duplicates
    Route::get('complaints', [ComplaintController::class, 'index']);
    Route::post('complaints', [ComplaintController::class, 'store']);
    Route::post('complaints/check-duplicates', [ComplaintController::class, 'checkDuplicates']);
    Route::get('complaints/{complaint}', [ComplaintController::class, 'show']);
    Route::get('complaints/{complaint}/dna', [ComplaintController::class, 'dna']);
    Route::get('complaints/{complaint}/duplicates', [ComplaintController::class, 'duplicatesOf']);
    Route::get('complaints/{complaint}/priority', [ComplaintController::class, 'priority']);
    Route::post('complaints/{complaint}/comments', [ComplaintController::class, 'comment']);
    Route::post('complaints/{complaint}/upvote', [ComplaintController::class, 'upvote']);
    Route::delete('complaints/{complaint}/upvote', [ComplaintController::class, 'removeUpvote']);

    // Natural language tickets
    Route::post('smart/parse', [SmartController::class, 'parse']);
    Route::post('smart/complaints', [SmartController::class, 'createFromText']);

    // Community
    Route::post('suggestions', [SuggestionController::class, 'store']);
    Route::post('suggestions/{suggestion}/vote', [SuggestionController::class, 'vote']);
    Route::delete('suggestions/{suggestion}/vote', [SuggestionController::class, 'unvote']);

    Route::post('projects/{project}/volunteer', [ProjectController::class, 'volunteer']);
    Route::delete('projects/{project}/volunteer', [ProjectController::class, 'withdraw']);
    Route::get('me/volunteering', [ProjectController::class, 'myVolunteering']);
    Route::post('projects/{project}/updates', [ProjectController::class, 'addUpdate']);
    Route::get('projects/{project}/volunteers', [ProjectController::class, 'volunteers']);
    Route::patch('projects/{project}/volunteers/{volunteer}', [ProjectController::class, 'decideVolunteer']);
    Route::post('projects/{project}/volunteers/{volunteer}/hours', [ProjectController::class, 'logHours']);

    Route::post('lost-found', [LostFoundController::class, 'store']);
    Route::get('lost-found/{item}/matches', [LostFoundController::class, 'matches']);
    Route::post('lost-found/{item}/claims', [LostFoundController::class, 'claim']);
    Route::get('lost-found/{item}/claims', [LostFoundController::class, 'claims']);
    Route::patch('lost-found/{item}/claims/{claim}', [LostFoundController::class, 'decideClaim']);
    Route::patch('lost-found/{item}', [LostFoundController::class, 'updateStatus']);
    Route::get('me/claims', [LostFoundController::class, 'myClaims']);

    // Venue booking
    Route::get('bookings', [BookingController::class, 'index']);
    Route::post('bookings', [BookingController::class, 'store']);
    Route::get('bookings/{booking}', [BookingController::class, 'show']);
    Route::post('bookings/{booking}/cancel', [BookingController::class, 'cancel']);

    // ---------- Staff + admin ----------
    Route::middleware('role:staff')->group(function () {
        Route::patch('complaints/{complaint}/status', [ComplaintController::class, 'updateStatus']);
        Route::patch('complaints/{complaint}/assign', [ComplaintController::class, 'assign']);
        Route::post('complaints/{complaint}/decisions', [ComplaintController::class, 'decision']);
        Route::post('complaints/{complaint}/merge', [ComplaintController::class, 'merge']);

        Route::get('insights/heatmap', [SmartController::class, 'heatmap']);
        Route::get('insights/recurring', [SmartController::class, 'recurring']);

        Route::get('approvals/pending', [WorkflowController::class, 'pending']);
        Route::post('approvals/{instance}/decide', [WorkflowController::class, 'decide']);

        Route::get('whistleblow', [WhistleblowController::class, 'index']);
        Route::get('admin/dashboard', [AdminController::class, 'dashboard']);
    });

    // ---------- Admin only ----------
    Route::middleware('role:admin')->prefix('admin')->group(function () {
        Route::post('complaints/recalculate-priority', [ComplaintController::class, 'recalculateAll']);
        Route::post('whistleblow/{complaint}/reveal', [WhistleblowController::class, 'reveal']);

        Route::post('locations', [MetaController::class, 'storeLocation']);
        Route::get('qr-sheet', [MetaController::class, 'qrSheet']);

        Route::patch('suggestions/{suggestion}/review', [SuggestionController::class, 'review']);
        Route::post('suggestions/{suggestion}/convert', [SuggestionController::class, 'convert']);
        Route::post('projects', [ProjectController::class, 'store']);

        Route::post('venues', [VenueController::class, 'store']);
        Route::patch('venues/{venue}', [VenueController::class, 'update']);
        Route::patch('bookings/{booking}/decide', [BookingController::class, 'decide']);

        Route::get('workflows/node-types', [WorkflowController::class, 'nodeTypes']);
        Route::post('workflows/validate', [WorkflowController::class, 'validateDesign']);
        Route::post('workflows/simulate', [WorkflowController::class, 'simulate']);
        Route::get('workflows/instances', [WorkflowController::class, 'instances']);
        Route::get('workflows/instances/{instance}', [WorkflowController::class, 'instance']);
        Route::apiResource('workflows', WorkflowController::class);

        Route::post('copilot/ask', [CopilotController::class, 'ask']);
        Route::get('copilot/examples', [CopilotController::class, 'examples']);
        Route::get('reports', [CopilotController::class, 'report']);

        Route::get('users', [AdminController::class, 'users']);
        Route::post('users', [AdminController::class, 'createUser']);
        Route::patch('users/{user}', [AdminController::class, 'updateUser']);
        Route::get('departments', [AdminController::class, 'departments']);
        Route::patch('departments/{department}', [AdminController::class, 'updateDepartment']);
    });
});
