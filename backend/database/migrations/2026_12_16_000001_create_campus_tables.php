<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('departments', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('slug')->unique();
            $t->string('email')->nullable();
            $t->json('keywords')->nullable();      // used by automatic routing
            $t->unsignedInteger('sla_hours')->default(72);
            $t->timestamps();
        });

        Schema::table('users', function (Blueprint $t) {
            $t->string('role')->default('student');  // student | staff | admin
            $t->foreignId('department_id')->nullable()->constrained()->nullOnDelete();
            $t->string('api_token', 64)->nullable()->unique();
            $t->boolean('can_reveal_identity')->default(false); // whistleblower vault access
        });

        Schema::create('locations', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('code')->unique();          // QR-to-Request slug
            $t->string('building')->nullable();
            $t->string('type')->nullable();        // hostel, academic, sports, canteen ...
            $t->decimal('lat', 10, 7)->nullable();
            $t->decimal('lng', 10, 7)->nullable();
            $t->json('aliases')->nullable();       // extra names used in NL parsing
            $t->timestamps();
        });

        Schema::create('complaints', function (Blueprint $t) {
            $t->id();
            $t->string('code')->unique();          // CMP-000123
            $t->string('title');
            $t->text('description');
            $t->string('category');
            $t->unsignedTinyInteger('severity')->default(2);  // 1..5
            $t->string('status')->default('open');
            $t->foreignId('department_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('reporter_id')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignId('assigned_to')->nullable()->constrained('users')->nullOnDelete();
            $t->foreignId('merged_into_id')->nullable()->constrained('complaints')->nullOnDelete();
            $t->boolean('is_anonymous')->default(false);
            $t->boolean('is_whistleblow')->default(false);
            $t->boolean('is_public')->default(true);
            $t->string('tracking_token', 64)->nullable()->unique(); // hashed, for anonymous follow-up
            $t->string('source')->default('web');  // web | qr | nl
            $t->unsignedInteger('upvotes_count')->default(0);
            $t->decimal('priority_score', 6, 2)->default(0);
            $t->string('priority')->default('low');
            $t->timestamp('resolved_at')->nullable();
            $t->timestamps();
            $t->index(['status', 'category']);
        });

        // Request DNA: append-only event log
        Schema::create('complaint_events', function (Blueprint $t) {
            $t->id();
            $t->foreignId('complaint_id')->constrained()->cascadeOnDelete();
            $t->foreignId('actor_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('type');   // created routed assigned status_changed comment decision merged upvoted priority_changed identity_revealed
            $t->text('note')->nullable();
            $t->json('data')->nullable();
            $t->boolean('is_internal')->default(false);
            $t->timestamp('created_at')->useCurrent();
        });

        Schema::create('complaint_upvotes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('complaint_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->timestamps();
            $t->unique(['complaint_id', 'user_id']);
        });

        // Whistleblower identity vault: encrypted, only revealable by privileged admins (logged)
        Schema::create('identity_vault', function (Blueprint $t) {
            $t->id();
            $t->foreignId('complaint_id')->unique()->constrained()->cascadeOnDelete();
            $t->text('encrypted_identity');
            $t->timestamps();
        });

        Schema::create('suggestions', function (Blueprint $t) {
            $t->id();
            $t->string('title');
            $t->text('description');
            $t->string('category')->nullable();
            $t->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->string('status')->default('open'); // open under_review approved rejected converted
            $t->unsignedInteger('votes_count')->default(0);
            $t->text('admin_note')->nullable();
            $t->timestamps();
        });

        Schema::create('suggestion_votes', function (Blueprint $t) {
            $t->id();
            $t->foreignId('suggestion_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->timestamps();
            $t->unique(['suggestion_id', 'user_id']);
        });

        Schema::create('projects', function (Blueprint $t) {
            $t->id();
            $t->string('title');
            $t->text('description')->nullable();
            $t->foreignId('suggestion_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('department_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('owner_id')->nullable()->constrained('users')->nullOnDelete();
            $t->string('status')->default('planned'); // planned in_progress completed cancelled
            $t->unsignedTinyInteger('progress')->default(0);
            $t->date('target_date')->nullable();
            $t->decimal('budget', 12, 2)->nullable();
            $t->unsignedInteger('volunteer_slots')->default(0);
            $t->timestamps();
        });

        Schema::create('project_updates', function (Blueprint $t) {
            $t->id();
            $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->text('note');
            $t->unsignedTinyInteger('progress')->nullable();
            $t->timestamps();
        });

        Schema::create('volunteers', function (Blueprint $t) {
            $t->id();
            $t->foreignId('project_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('skills')->nullable();
            $t->string('availability')->nullable();
            $t->string('status')->default('applied'); // applied approved rejected withdrawn
            $t->unsignedInteger('hours_logged')->default(0);
            $t->timestamps();
            $t->unique(['project_id', 'user_id']);
        });

        Schema::create('lost_found_items', function (Blueprint $t) {
            $t->id();
            $t->string('type');      // lost | found
            $t->string('title');
            $t->text('description')->nullable();
            $t->string('category')->nullable();
            $t->string('color')->nullable();
            $t->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $t->foreignId('user_id')->nullable()->constrained()->nullOnDelete();
            $t->date('occurred_on')->nullable();
            $t->string('status')->default('open'); // open claimed returned closed
            $t->string('image_url')->nullable();
            $t->timestamps();
        });

        Schema::create('item_claims', function (Blueprint $t) {
            $t->id();
            $t->foreignId('item_id')->constrained('lost_found_items')->cascadeOnDelete();
            $t->foreignId('claimant_id')->constrained('users')->cascadeOnDelete();
            $t->text('proof');
            $t->string('status')->default('pending'); // pending approved rejected
            $t->foreignId('decided_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('workflows', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('applies_to');   // booking | complaint | suggestion | project
            $t->json('definition');     // {nodes:[...], edges:[...]} from the drag-and-drop designer
            $t->boolean('is_active')->default(true);
            $t->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $t->timestamps();
        });

        Schema::create('workflow_instances', function (Blueprint $t) {
            $t->id();
            $t->foreignId('workflow_id')->constrained()->cascadeOnDelete();
            $t->string('subject_type');
            $t->unsignedBigInteger('subject_id');
            $t->string('current_node')->nullable();
            $t->string('status')->default('running'); // running approved rejected
            $t->json('history')->nullable();
            $t->timestamps();
            $t->index(['subject_type', 'subject_id']);
        });

        Schema::create('venues', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->string('type');      // classroom auditorium sports event_space lab
            $t->unsignedInteger('capacity')->default(0);
            $t->foreignId('location_id')->nullable()->constrained()->nullOnDelete();
            $t->json('amenities')->nullable();
            $t->time('opens_at')->default('08:00');
            $t->time('closes_at')->default('21:00');
            $t->timestamps();
        });

        Schema::create('bookings', function (Blueprint $t) {
            $t->id();
            $t->foreignId('venue_id')->constrained()->cascadeOnDelete();
            $t->foreignId('user_id')->constrained()->cascadeOnDelete();
            $t->string('title');
            $t->text('purpose')->nullable();
            $t->dateTime('starts_at');
            $t->dateTime('ends_at');
            $t->unsignedInteger('attendees')->default(1);
            $t->string('status')->default('pending'); // pending approved rejected cancelled
            $t->foreignId('workflow_instance_id')->nullable()->constrained()->nullOnDelete();
            $t->timestamps();
            $t->index(['venue_id', 'starts_at']);
        });
    }

    public function down(): void
    {
        foreach (['bookings', 'venues', 'workflow_instances', 'workflows', 'item_claims', 'lost_found_items',
            'volunteers', 'project_updates', 'projects', 'suggestion_votes', 'suggestions', 'identity_vault',
            'complaint_upvotes', 'complaint_events', 'complaints', 'locations'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('users', function (Blueprint $t) {
            $t->dropConstrainedForeignId('department_id');
            $t->dropColumn(['role', 'api_token', 'can_reveal_identity']);
        });
        Schema::dropIfExists('departments');
    }
};
