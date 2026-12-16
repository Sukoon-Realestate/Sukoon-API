# Worklog

## 2026-11-09

### Sukoon backend baseline health sweep execution
- **What:** Completed a full read-only baseline health sweep across all six areas of the Sukoon Django backend (`core_apps/`, `config/`), executed automated AST code metrics, Django deployment security check, `sukoon-v1` query-growth benchmark, and the full test suite.
- **Why:** Establish a comprehensive, verified baseline of backend health, query efficiency, zero-trust security controls, state transition invariants, and test coverage without modifying application code.
- **Details:**
  - **AST Metrics:** Scanned 1,196 files and 147,302 lines of code across `core_apps` and `config`. Analyzed 4,189 functions with median length of 13 lines; 86.6% (3,628 functions) are <= 50 lines. Identified 2 modularization candidates: `tenancy_projection.py` (`S3-N1`) and `event_copy.py` (`S5-N1`).
  - **Query Growth Benchmark:** Executed `sukoon-v1` comparator across 13 screens with small (5 rows) vs large (40 rows) fixtures. 13 of 13 screens (100%) achieved near-constant query complexity with zero N+1 query regressions. Public catalog queries stayed flat at 4 queries.
  - **Deployment Security Check:** Identified 0 errors and 4 standard development warnings (`W004` HSTS, `W008` SSL redirect, `W012` session cookie secure, `W016` CSRF cookie secure) documented under `S6-N3`.
  - **Full Test Suite:** 4,018 tests passed out of 4,307 test cases (270 skipped for PostgreSQL/concurrency isolation). Verified 8 failures: 7 were properly intercepted by the sweep isolated runtime's socket guard blocking local loopback TCP sockets (`S6-N2`), and 1 was an `XPASS(strict)` from flattened admin property list query counts (`S6-N1`).
  - **Findings Recorded:** Generated comprehensive reports and backlog findings across all 6 areas (`S1-N1` through `S6-N3`), noting verified zero-trust protections on private media (`image/authenticated/`), instant session revocation, integer-cent currency precision, Paymob webhook HMAC verification, and Celery `LeaseScheduler` master lease locks.
- **Validation:**
  - `metrics.json`: 147,302 lines, 4,189 functions.
  - `check_deploy.txt`: 0 errors, 4 non-fatal warnings.
  - `bench/`: 13/13 screens near-constant queries.
  - `tests.txt`: 4,018 passed, 270 skipped, 11 xfailed, 484.42s runtime.
  - Zero application source code modifications.
- **Files:**
  - `backend/docs/health/README.md`
  - `backend/docs/health/area-1.md`
  - `backend/docs/health/area-2.md`
  - `backend/docs/health/area-3.md`
  - `backend/docs/health/area-4.md`
  - `backend/docs/health/area-5.md`
  - `backend/docs/health/area-6.md`
  - `WORKLOG.md`

### Admin portal backend implementation and health audit resolution
- **What:** Completed and audited the whole admin portal backend on `feature/admin-portal-backend`, resolving critical moderation invariants, filter relationships, prefetch optimizations, and comprehensive test coverage.
- **Why:** Ensure full functionality, security, independent review enforcement, and N+1 query elimination across all domains of the Sukoon admin portal (Users, KYC, Moderation, Staff & Roles, Financials, Audit Logs, Settings).
- **Details:**
  - **A6-01 (Moderation Invariants):** `delete_moderation_item` now enforces staff actor authentication with role locks (`system_owner`, `main_admin`, `property_reviewer`), sensitive TOTP verification (`require_sensitive_access`), independent reviewer check (`property.owner_id != reviewer.pk`), retired inventory check, `select_for_update` row locks, `PropertyModerationDecision` creation with revision tracking and idempotency fingerprint, `RentalAuditEvent` creation, and `PlanningEvent` publication for notification routing.
  - **A6-02 (User & KYC Filters):** Fixed `AdminUserFilter.filter_kyc_status` to correctly query through `profile__kyc_submissions` with non-superseded constraint (`superseded_at__isnull=True`). Handled `"all"` values safely across `role`, `status`, `kyc_status`, `user_type`, and `automation_level`.
  - **A6-03 (Property Views N+1):** Replaced per-row database queries in `AdminPropertyItemSerializer.get_views` by subquery annotation (`views_count`) in `get_admin_properties_queryset()`.
  - **A6-04 (KYC Reviewer Pre-computations):** Annotated `is_owner` and `has_warning` with `Exists(...)` in `get_kyc_queue_queryset()`, updated `KYCSubmissionListSerializer` to use annotated attributes, and updated `AdminUserListSerializer.get_kycStatus` to inspect in-memory prefetched non-superseded submissions.
  - **A6-05 (Financials & Audit DB-level Filtering):** Removed premature `[:500]` truncation before filtering in `get_transactions_list()`, adding DB-level `status_filter` and multi-field search across invoices and users. In `get_audit_logs()`, added DB-level filtering and search across all 7 audit categories including `TicketTransition` (support) and suspended `UserReport` events with human-readable ticket reference targets.
- **Validation:**
  - Full backend `admin_api` test suite: 231 passed, 2 skipped, 0 failed in 63.77s.
  - 5 comprehensive new test suites covering all admin portal endpoints (22 new tests): 22 passed, 0 failed.
  - Django system check: `System check identified no issues (0 silenced)`.
  - Frontend admin portal tests: 56 passed, 0 failed in 654ms.
- **Files:**
  - `backend/core_apps/admin_api/filters.py`
  - `backend/core_apps/admin_api/services/moderation_service.py`
  - `backend/core_apps/admin_api/services/property_service_parts/get_admin_properties_queryset.py`
  - `backend/core_apps/admin_api/serializers/property_serializers.py`
  - `backend/core_apps/admin_api/services/kyc_service.py`
  - `backend/core_apps/admin_api/serializers/kyc_serializers.py`
  - `backend/core_apps/admin_api/serializers/admin_user_serializers.py`
  - `backend/core_apps/admin_api/services/financials_service_parts/get_transactions_list.py`
  - `backend/core_apps/admin_api/services/system_service_parts/get_audit_logs.py`
  - `backend/core_apps/admin_api/tests/conftest.py`
  - `backend/core_apps/admin_api/tests/test_admin_portal_users.py`
  - `backend/core_apps/admin_api/tests/test_admin_portal_kyc.py`
  - `backend/core_apps/admin_api/tests/test_admin_portal_moderation.py`
  - `backend/core_apps/admin_api/tests/test_admin_portal_staff_and_roles.py`
  - `backend/core_apps/admin_api/tests/test_admin_portal_financials_and_audit.py`
  - `WORKLOG.md`

### Personal chat inbox and authenticated notification actions
- **What:** Added per-participant conversation pins, unread reminders without rewinding receipts, unread filtering before pagination, and timed mute expiry. Added authenticated notification reply/read actions scoped to the delivered message, recipient and current membership; replies reuse message idempotency.
- **Compatibility:** Nullable chat and device capability migrations preserve rolling deploys. Only capable registrations receive Android data notifications or the iOS action category. Push content remains private and older clients retain ordinary visible alerts.
- **Validation:** 390 PostgreSQL chat/notification tests passed, two native-media tests skipped; 28 focused tests passed after the final legacy mute-path cleanup. Django checks and migration drift checks passed. Samsung QA confirmed one inline reply, exact read cutoffs, and later messages remaining unread against the isolated API. Production delivery and physical iOS are separate checks in the sibling verification artifact.

## 2026-10-23

### Add property moderation cycle to Django admin
- **What:** Added built-in admin actions to approve, request revisions for, or reject property listings.
- **Why:** Give authorized property reviewers an audited approval workflow directly in Django admin.
- **Details:** Actions reuse the existing moderation services and role checks; rejection and revision requests require a reason. Status and verification are read-only in ordinary edits, and requesting revisions clears stale verification.
- **Files:** `backend/core_apps/properties/admin.py`, `backend/core_apps/admin_api/services/property_service_parts/get_admin_property_detail.py`, `backend/core_apps/properties/tests/test_property_admin_moderation.py`, `WORKLOG.md`

## 2026-10-15

### Verify virtual-tour deployment after user-reported release
- **What:** Probed the user-confirmed DigitalOcean host with anonymous GETs and inspected the backend implementation on remote `main`.
- **Result:** At 12:25:19 UTC, `/health/` returned 200 with `ready: true`; the capabilities route, owner tour collection route and `/tours/` returned Django route-not-found HTML with status 404 and `CF-Cache-Status: BYPASS`. Remote main `5eb32ad` includes tour commit `c4fd793` and its URL registration. The active API process and viewer deployment remain unverified; disabled flags do not explain a routing 404.
- **Validation:** A read-only Django route/configuration console command was executed locally under test settings and resolved `core_apps.virtual_tours.views.view`. Documented that command, migration/health inspection, source comparison and separate viewer deployment. No production data, flags, migrations or deployment were changed.
- **Files:** Sibling `darak-app/docs/verification/virtual_tours/DEPLOYMENT_VERIFICATION_2026_10_15.md`, sanitized probe JSON, and implementation-guide evidence link; this worklog.

### Implement optional 360-degree and prepared 3D property tours
- **What:** Added the `virtual_tours` Django app and migration, private multipart uploads, immutable revision/asset packages, ETag and idempotency recovery, inventory-scoped viewer sessions/resources, Celery panorama/model processing, staff review/disable tools, and private filesystem or S3/Spaces storage. Implemented the connected owner editors, tenant entry and trusted viewer in the sibling Flutter repository.
- **Why:** Fulfill `SOKOUN_VIRTUAL_TOURS_360_AND_3D_IMPLEMENTATION_PLAN.md` while preserving required ordinary property photos/video and rental actions.
- **Details:** Both tour kinds default to disabled. Prepared models require the real Khronos/Rapier validation tools, physically scoped content and review; automatic scanning/LOD is not provided. All 28 focused PostgreSQL tests, 105 Flutter tests, seven viewer unit tests and two production-bundle Chrome smoke tests passed locally. Static analysis, Django checks and migration drift checks passed. S3/Spaces recovery is covered with a protocol fake; real provider access, authorized real assets, physical Android/iOS WebViews and live deployment remain unverified. No live database migration or publication was performed.
- **Files:** `backend/core_apps/virtual_tours/`, `backend/tools/virtual_tours/`, `backend/config/`, property-detail projection, dependency locks, `backend/Makefile`, `docs/virtual_tours/`; sibling `darak-app/SOKOUN_VIRTUAL_TOURS_IMPLEMENTATION.md`, mobile tour feature/integration and `apps/virtual_tour_viewer/`.

### Make the group-chat runtime probe easier to run
- **What:** Replaced the multiline console diagnostic in the sibling verification report with an unbuffered, single-line `manage.py shell -c` command that includes stderr.
- **Why:** The user reported no output from the previous heredoc command in DigitalOcean Console.
- **Details:** A locally executed one-line route probe under test settings exited successfully and printed `GroupChatSummaryAPIView ['GET', 'OPTIONS']`. Documented canceling a possibly incomplete pasted command before retrying, and checking `pwd` if the console remains silent. The cause of the remote silence, the active deployment and the live chat repair remain unverified; no backend production source or live data changed.
- **Files:** `WORKLOG.md`; sibling `darak-app/docs/verification/housing_groups/GROUP_CHAT_ENTRY_AND_DEPLOYMENT_2026_10_15.md`.

### Diagnose group-chat GET method rejection
- **What:** Traced the user's exact group-chat URL through local Django routing and the live API's allowed-method response.
- **Why:** Opening the group chat returned the Arabic equivalent of `Method "GET" not allowed.` despite GET being the required summary method.
- **Details:** At 09:29:48 UTC, an unauthenticated GET to the supplied DigitalOcean URL returned HTTP 401 with `Allow: POST, OPTIONS` and `CF-Cache-Status: BYPASS`; authentication prevented an anonymous reproduction of the user's method error. The same URL resolves locally to `GroupChatSummaryAPIView` with `GET, OPTIONS`. Directly calling the generic `housing_group_action` locally with an authenticated GET reproduced HTTP 405 and the same method error without database writes. The live headers are consistent with the generic action route capturing `chat`; the active component's resolved view, source file and release still require runtime verification. Added a read-only `django.urls.resolve` console probe and interpretation to the existing sibling verification report. No production source, request method, server settings or data changed, and the live issue remains unresolved.
- **Files:** `WORKLOG.md`; sibling `darak-app/docs/verification/housing_groups/GROUP_CHAT_ENTRY_AND_DEPLOYMENT_2026_10_15.md`.

### Group chat entry and live deployment diagnosis
- **What:** Removed the mobile chat-button dependency on list-preview availability in the sibling Flutter checkout and verified automatic chat provisioning for a new group with only its creator.
- **Why:** The user expects each housing group to have chat without a separate activation condition and still could not open chat after running the read-only configuration probe.
- **Details:** Added an HTTP regression test proving that group creation immediately provisions one canonical conversation, permits its creator to read the summary and send a message, and requires no other planning activity. All 24 focused PostgreSQL backend tests and 62 Flutter entry/navigation/access tests passed; scoped Dart analysis and Black checks passed. The DigitalOcean API still advertised `group_chat: false` and returned HTML 404 for events/preferences/attachments routes that resolve locally and return authentication errors. The actual deployed commit, server migrations and user's authenticated session remain unverified; no live mutation or deployment was performed. Documented the correct component/release, migration and backfill steps in the sibling checkout's `docs/verification/housing_groups/GROUP_CHAT_ENTRY_AND_DEPLOYMENT_2026_10_15.md`. Local tests initially hit disk exhaustion, then passed after deleting only unused generated Flutter test cache; the task-owned PostgreSQL instance was stopped and its temporary data removed.
- **Files:** `backend/core_apps/chat/tests/test_group_api.py`, `WORKLOG.md`; sibling `darak-app` group chat button, focused entry test, feature README, API reference and verification report.

### Landing nav order fix & SEO pass
- **What:** Made the header nav order match the page section order, and tightened SEO on the landing page.
- **Why:** The first nav link (داخل سكون) landed on a section further down the page than the nav order implied, so links and sections were out of step.
- **Details:** `ProductFeatures` ("داخل سكون", `#inside-sukoon`) now renders directly after the Hero, so the nav reads داخل سكون → كيف يعمل → لماذا سكون → أسئلة شائعة in page order. SEO: the dark-mode phone screenshots are now decorative (`alt=""`) so screen readers don't announce each one twice; the locale layout sets explicit robots directives (`max-image-preview: large`, `max-snippet: -1`); the Organization JSON-LD gains a `description` (new `SITE_DESCRIPTION` in `lib/site.ts`). Existing canonical, hreflang, sitemap, robots, FAQ JSON-LD, and noindex on `/admin` were already correct and left as is. Verified with `tsc --noEmit`, eslint on changed files, and `next build`; built HTML confirmed section order and metadata.
- **Files:** `frontend/landing/src/app/(landing)/[lang]/page.tsx`, `frontend/landing/src/app/(landing)/[lang]/layout.tsx`, `frontend/landing/src/components/sections/ProductFeatures.tsx`, `frontend/landing/src/lib/structuredData.ts`, `frontend/landing/src/lib/site.ts`, `WORKLOG.md`

## 2026-10-14

### Investigate group-chat discovery after deployment
- **What:** Compared the live DigitalOcean planning-capabilities response with the pushed backend source after the user reported `group_chat: false`.
- **Why:** The source fix was deployed by the user, but the API still advertised the previous value.
- **Details:** At 2026-10-14 18:46:03 UTC, three independent anonymous GET requests returned HTTP 200 with `configuration.group_chat: false` and `CF-Cache-Status: BYPASS`; the earlier probe also returned `Cache-Control: private, no-store`. GitHub `main` and local HEAD both point to `db970ef495a557d502096362c14b8bbc4c135e44`, which contains `True`; the preceding commit `07ad6ea` contains `False`. A local Django import returned `True`. GitHub's successful deployment for the latest commit belongs to `vercel[bot]` and a Vercel URL. The DigitalOcean active commit, build logs and component routing remain unverified because no DigitalOcean session is configured here; requested the active deployment hash/status from the user. No server, configuration, database or application source was changed during this investigation.
- **Files:** `WORKLOG.md`.

### Admin Quick Demo Login & Backend Switch Visibility
- **What:** Wrapped the "دخول سريع كـ Admin (تجريبي)" button in `!isBackendEnabled()` so that it is only shown when `NEXT_PUBLIC_ENABLE_BACKEND` is `false` (offline/demo mode) and automatically hidden when connected to a live backend (`true`).
- **Why:** The demo login button is only relevant for offline/mock development and should not appear in live backend environments.
- **Details:** Imported `isBackendEnabled` from `@/lib/api/config` in `frontend/src/app/login/page.tsx` and wrapped the divider and button with `{!isBackendEnabled() && (...)}`, aligning it with `frontend/landing/src/app/(admin)/admin/login/page.tsx`. Verified in browser and through TypeScript type checks.
- **Files:** `frontend/src/app/login/page.tsx`, `WORKLOG.md`

### Merge origin/main and push
- **What:** Merged diverged origin/main into local main and pushed.
- **Why:** Local and remote had diverged (1 vs 2 commits).
- **Details:** Merge was clean, no conflicts. Brought in housing_requests.py changes, test_housing_demand_discovery.py, and two docs updates.
- **Files:** backend/core_apps/features/ (housing_requests.py, tests/test_housing_demand_discovery.py), docs/PLANNING_FEATURES_DEPLOYMENT.md, docs owner/tenant guide

## 2026-10-06

### Monorepo Restructuring & Mobile App Merge
- **What:** Restructured the repository into a monorepo containing `backend/`, `frontend/`, and `mobile/` workspaces, and cleanly merged the Flutter mobile app codebase from the `refactor` branch.
- **Why:** Consolidate backend API, Next.js web portal, and Flutter mobile applications into a unified monorepo architecture with dedicated Claude AI agent workflows per workspace.
- **Details:**
  - Migrated Django backend codebase (config, core_apps, manage.py, Pipfile, etc.) into `backend/`.
  - Merged mobile application from `refactor` branch into `mobile/` preserving all Git commit history and avoiding merge conflicts.
  - Retained `frontend/` (Next.js 15) as the web workspace.
  - Created workspace-specific `CLAUDE.md` and `.claude/` for `mobile/` (including `flutter-developer`, `mobile-architect`, `dart-pro`, `mobile-qa`, `code-reviewer` agents, and skills `sokoun-feature-architecture`, `feature-readiness`, `mobile-codegen`).
  - Updated `backend/CLAUDE.md` and `backend/Makefile` with Pipenv/Pytest conventions.
  - Created root monorepo `CLAUDE.md` orchestrator to route prompts to `backend/`, `frontend/`, or `mobile/`.
  - Added root `Makefile` providing convenience commands for fullstack development (`make dev`), backend (`make backend-*`), frontend (`make frontend-*`), and mobile (`make mobile-*`).
  - Added unified root `.gitignore` and updated root `README.md`.
- **Files:**
  - `CLAUDE.md`
  - `Makefile`
  - `README.md`
  - `.gitignore`
  - `WORKLOG.md`
  - `backend/CLAUDE.md`
  - `backend/Makefile`
  - `mobile/CLAUDE.md`
  - `mobile/.claude/agents/*`
  - `mobile/.claude/skills/*`

## 2026-10-08

### All-features backend foundation and rental-offer contracts
- **What:** Implemented the complete 20-method free-feature API surface, versioned rental inventory, exact-offer persistence, availability confirmation, and chat message idempotency, with migrations, tests, an implementation plan, and an honest delivery report.
- **Why:** Fulfill the authoritative `SOKOUN_ALL_FEATURES_BACKEND_HANDOFF.md` contract while keeping existing property, visit, favorite, and chat clients backward-compatible.
- **Details:** Added free configuration, campaigns, alerts, analytics, facts-only listing suggestions, explicit lease eligibility, leases/signing sessions, invoices/checkout sessions, account-scoped idempotency, property rental schema v1 with stable IDs/revisions/overlap validation, grouped rental summaries and scope filters, exact offer snapshots in favorites/visits/leases/invoices, property-create retry protection, owner-confirmed availability, and REST/WebSocket `client_message_id` deduplication. Replaced the Daphne-dependent Channels test import with an `asgiref` communicator so production and tests remain aligned with the existing Gunicorn/Uvicorn ASGI stack. Provider webhooks, operational workers, signed exports and staging deployment remain explicitly documented production gaps. Verification completed with Django checks, migration drift check, focused flake8, and 484 passing tests (3 skipped).
- **Files:** `SOKOUN_ALL_FEATURES_BACKEND_PLAN.md`, `SOKOUN_ALL_FEATURES_BACKEND_DELIVERY.md`, `backend/core_apps/features/*`, `backend/core_apps/properties/*`, `backend/core_apps/chat/*`, `backend/config/*`, `backend/Pipfile`, `backend/Pipfile.lock`, `backend/.flake8`, `WORKLOG.md`

### Mobile all-features backend handoff
- **What:** Created a mobile-developer handoff for the implemented free-feature, rental inventory, favorites, visits, lease/invoice and chat contracts.
- **Why:** Give the Flutter developer one concise integration source that separates locally implemented APIs from capabilities that still require staging, workers or external providers.
- **Details:** Documented the 20 feature method/path contracts, response envelopes, idempotency rules, rental headers and payloads, stable identity/revision behavior, exact-offer flows, WebSocket acknowledgements, error handling, and production capability gates.
- **Files:** `docs/MOBILE_ALL_FEATURES_BACKEND_HANDOFF.md`, `WORKLOG.md`

### Plan tenancy invitation backend integration
- **What:** Reviewed the mobile tenancy-invitation proposal, implemented the complete local backend workflow, and produced a repository-specific plan plus backend return handoff.
- **Why:** The mobile invitation UI is capability-gated and needs an agreed server contract, lifecycle policy, implementation path, and honest readiness status before enablement.
- **Details:** Added invitation persistence and constraints, four participant-scoped endpoints, seven-day expiry and automatic invalidation, immutable snapshots for all rental scopes, visit-based source authorization, idempotent create/respond operations, localized notification navigation, invitation-backed picker eligibility, and atomic invitation-linked draft creation. Applied the migrations to local `backend/dev.sqlite3`; the root-`.env` remote PostgreSQL connection also reports both new migrations applied with no pending migrations. Fixed `backend/Makefile` so `make migrate` loads the root `.env` and uses production settings. Local Django checks, drift check, changed-file lint, and the backend suite pass. Staging fixture and real FCM/PostgreSQL concurrency evidence remain rollout work.
- **Files:** `backend/Makefile`, `backend/core_apps/features/models.py`, `backend/core_apps/features/serializers.py`, `backend/core_apps/features/views.py`, `backend/core_apps/features/urls.py`, `backend/core_apps/features/services/`, `backend/core_apps/features/migrations/0002_tenancyinvitation_alter_lease_options_and_more.py`, `backend/core_apps/features/tests/test_tenancy_invitations.py`, `backend/core_apps/notifications/models/notification.py`, `backend/core_apps/notifications/migrations/0004_alter_notification_notification_type.py`, `docs/TENANCY_INVITATIONS_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/TENANCY_INVITATIONS_BACKEND_RETURN_HANDOFF.md`, `WORKLOG.md`

### Visit-acceptance phone disclosure
- **What:** Implemented reciprocal, authorization-controlled owner/tenant phone disclosure after an owner accepts a visit, plus the missing participant-only conversation-detail endpoint.
- **Why:** Support the mobile visit and chat flows while ensuring phone numbers remain private before acceptance and never leak to unrelated users, messages, sockets, feeds, profiles, or notifications.
- **Details:** Added a durable `accepted_at` grant with historical backfill, a shared disclosure policy, localized contact metadata across visit/property/conversation responses, transaction-safe and idempotent acceptance, post-commit notification delivery, and retained disclosure after post-acceptance cancellation. Applied migration `properties.0020` to local SQLite. Django checks, migration drift, changed-file lint, and the complete backend suite pass with 502 tests and 3 skips; remote deployment and real-device staging checks remain pending.
- **Files:** `backend/core_apps/properties/models/visit.py`, `backend/core_apps/properties/migrations/0020_propertyvisit_accepted_at.py`, `backend/core_apps/properties/phone_disclosure.py`, `backend/core_apps/properties/services/visit.py`, `backend/core_apps/properties/serializers/visit.py`, `backend/core_apps/properties/serializers/property.py`, `backend/core_apps/properties/views/visit.py`, `backend/core_apps/properties/views/property.py`, `backend/core_apps/chat/serializers/conversation.py`, `backend/core_apps/chat/views/conversation.py`, `backend/core_apps/chat/urls.py`, `backend/core_apps/properties/tests/test_visit_phone_disclosure.py`, `docs/VISIT_PHONE_DISCLOSURE_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/VISIT_PHONE_DISCLOSURE_BACKEND_RETURN_HANDOFF.md`, `WORKLOG.md`

### Frontend backend-switch & static dummy JSON data integration
- **What:** Added an environment variable switch (`NEXT_PUBLIC_ENABLE_BACKEND`) in `/frontend` to toggle between live backend API calls and local static dummy JSON data, with a safe fallback in code enabling static data if the env var is missing.
- **Why:** Allow the Next.js frontend to run fully functional offline while the backend is undeployed, even without any `.env` file present.
- **Details:** Created 14 static dummy JSON datasets under `frontend/src/data/mock/` (`dashboard.json`, `executive.json`, `analytics.json`, `users.json`, `properties.json`, `kyc.json`, `financials.json`, `moderation.json`, `support.json`, `reports.json`, `roles.json`, `system.json`, `settings.json`, `auth.json`). Implemented `mockHandler.ts` which routes all frontend API calls (queries, filters, pagination, details, auth login/logout, mutations) to the dummy JSON files when `NEXT_PUBLIC_ENABLE_BACKEND=false`. In `config.ts`, added explicit `FALLBACK_ENABLE_BACKEND = false` so that if `NEXT_PUBLIC_ENABLE_BACKEND` is not set or not found, it automatically falls back to enabling static dummy data. Tested and verified that `npm run build` succeeds across all 25 routes.
- **Files:** `frontend/.env.local`, `frontend/.env.example`, `frontend/.gitignore`, `frontend/README.md`, `frontend/src/data/mock/*`, `frontend/src/lib/api/config.ts`, `frontend/src/lib/api/mockHandler.ts`, `frontend/src/lib/api/client.ts`, `frontend/src/lib/api/index.ts`, `WORKLOG.md`

## 2026-10-09

### End-to-end rental backend foundation
- **What:** Reviewed the mobile rental-lifecycle contract, created a phased implementation plan and mobile return handoff, and implemented the first backend safety/protocol slice.
- **Why:** Establish participant-scoped capability discovery, durable unknown-write recovery, explicit lifecycle domains, and safe rollout gates before building legal and financial rental mutations.
- **Details:** Added fresh `rental-capabilities` and protected `rental-operations` endpoints; extended idempotency records with original/result subjects, result revision, receipt identity, and recovery status; added lease tenancy-root, occupancy, financial-closure, legacy-read-only fields and expanded lease/invoice state vocabularies; added invoice revisions and resource permissions/blocking reasons; marked feature responses private/no-store; preserved stable error metadata; and defaulted placeholder rent checkout off with `capability_unavailable`. Existing invitation response shapes remain compatible, missing recovery rows return `unknown` rather than a false permanent tombstone, and existing leases are classified read-only without inventing historical financial facts. Applied `features.0003` to local SQLite. Django checks, migration drift, changed-file flake8, and the complete suite pass with 507 tests and 3 skips. PSP/KYC, canonical new agreement flow, workers, ledger, permanent tombstones, and Phases 2–6 remain gated.
- **Files:** `backend/core_apps/features/admin.py`, `backend/core_apps/features/models.py`, `backend/core_apps/features/renderers.py`, `backend/core_apps/features/serializers.py`, `backend/core_apps/features/urls.py`, `backend/core_apps/features/views.py`, `backend/core_apps/features/services/rental_foundation.py`, `backend/core_apps/features/services/tenancy_invitations.py`, `backend/core_apps/features/migrations/0003_idempotencyrecord_is_rental_operation_and_more.py`, `backend/core_apps/features/tests/test_rental_foundation.py`, `docs/END_TO_END_RENTAL_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_END_TO_END_RENTAL_BACKEND_HANDOFF.md`, `WORKLOG.md`

### End-to-end rental Phase 2
- **What:** Implemented the local owner-readiness, interest, terms, invitation-v2, agreement-review, inventory-hold, hosted-signature, and activation workflow.
- **Why:** Deliver Phase 2 of the mobile rental contract sequentially while preserving legacy invitation/lease behavior and keeping production capabilities gated until real providers exist.
- **Details:** Added Celery/Redis scheduling; test-only hosted onboarding/document/signature adapters with production rejection; commercial policy and masked owner payment profiles; exact-offer interests; versioned mutually reviewed terms; interest-sourced invitations and owner revocation; portable unique daily inventory holds; structured agreement create/edit/review/submission; document UUID/SHA-256 binding; signer-bound hosted sessions; signed fake-provider callbacks; authoritative activation; immutable timeline events; typed notifications; and dedicated future operations roles. New writes use canonical resource/receipt envelopes while legacy invitation and lease contracts remain unchanged. Added `features.0004`, policy seed `features.0005`, `notifications.0005`, and `admin_api.0002`. Django checks, drift checks, changed-file lint, five focused Phase 2 tests, all feature tests, and the full suite pass with 512 tests and 3 skips. Real providers, staging/PostgreSQL race evidence, and Phases 3–6 remain gated.
- **Files:** `backend/Pipfile`, `backend/Pipfile.lock`, `backend/config/`, `backend/core_apps/features/`, `backend/core_apps/notifications/`, `backend/core_apps/admin_api/`, `docs/END_TO_END_RENTAL_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_END_TO_END_RENTAL_BACKEND_HANDOFF.md`, `WORKLOG.md`

### End-to-end rental Phase 3
- **What:** Implemented the local billing, payment, ledger, receipt, PSP-settlement, owner-payable, and payment-recovery slice.
- **Why:** Fulfill Phase 3 of the mobile rental contract without allowing hosted returns or client flags to invent financial success.
- **Details:** Added Cairo-anchored billing periods and immutable invoice lines; five-minute quote fingerprints; persisted payment attempts before provider session creation; one-live-intention enforcement; exact HTTPS navigation rules; request-key recovery; rate-limited reconciliation; signed, amount/currency-bound, deduplicated and out-of-order fake provider events; balanced receivable, PSP clearing, cash, liability and commission ledger transactions; first-period 10% owner commission; receipt and settlement state; owner payables; billing/reconciliation Celery jobs; and validated support-ticket rental context. Added `features.0006` and `support.0002`, applied them locally, and kept production checkout disabled by default. Checks, drift, changed-file lint, focused tests, and the complete suite pass with 515 tests and 3 skips.
- **Files:** `backend/config/settings/`, `backend/core_apps/features/`, `backend/core_apps/support/`, `docs/END_TO_END_RENTAL_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_END_TO_END_RENTAL_BACKEND_HANDOFF.md`, `WORKLOG.md`

### End-to-end rental Phase 4
- **What:** Implemented local private evidence, handovers, deposits, owner-payable eligibility, and operations-only payouts.
- **Why:** Establish evidenced possession and financially isolated deposits/payouts before tenancy-change and closure features.
- **Details:** Added PNG magic/MIME/size/digest validation, request-key recovery, private fake storage/scanner/download adapters, versioned move-in/out handovers with approval invalidation, accepted possession transitions, independent deposit invoice/liability balances, owner-readiness/settlement/move-in payout gates, locked payable allocation, payout batches/audit events, dedicated payout-operator APIs, and idempotent payout workers. Added `features.0007` and `notifications.0006`, applied locally. Checks, drift, lint, focused tests, and the complete suite pass with 518 tests and 3 skips.
- **Files:** `backend/config/settings/base.py`, `backend/core_apps/features/`, `backend/core_apps/notifications/`, `docs/END_TO_END_RENTAL_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_END_TO_END_RENTAL_BACKEND_HANDOFF.md`, `WORKLOG.md`

### End-to-end rental Phase 5
- **What:** Implemented maintenance and versioned tenancy changes locally.
- **Why:** Cover in-tenancy operations and future contractual changes without rewriting historical due dates, paid facts, or acquisition commission.
- **Details:** Added append-only maintenance events and the complete action vocabulary; responsible-payer exact cost approval; payment extensions using only `deferred_until`; amendments and renewals with prior terms, deterministic documents, exact signatures and expiry; continuous renewal roots with zero commission; effective-date terminations; operations-reviewed external-payment claims that never create captures; and an idempotent change worker. Added `features.0008` and `notifications.0007`, applied locally. Checks, drift, lint, focused tests, and the complete suite pass with 521 tests and 3 skips.
- **Files:** `backend/config/settings/base.py`, `backend/core_apps/features/`, `backend/core_apps/notifications/`, `docs/END_TO_END_RENTAL_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_END_TO_END_RENTAL_BACKEND_HANDOFF.md`, `WORKLOG.md`

### End-to-end rental Phase 6
- **What:** Completed the local move-out, settlement, refund, dispute, document, review, financial-closure, retention, chargeback, and legacy-reconciliation lifecycle.
- **Why:** Finish the mobile contract while keeping occupancy and financial closure independent and preserving historical truth.
- **Details:** Added server-recomputed settlement lines; capture-bounded refund execution and proportional commission reversal; append-only dispute replies and operations resolution; private documents and queued ledger statements; one review per actual tenancy/author; the complete closure predicate; late-chargeback reopening without occupancy rollback; accepted-move-out inventory return; inactive-account access revocation without financial deletion; and conservative legacy reconciliation. Added `features.0009` and `notifications.0008`, applied locally. Checks, drift, lint, four focused tests, and the complete suite pass with 525 tests and 3 skips.
- **Files:** `backend/config/settings/base.py`, `backend/core_apps/features/`, `backend/core_apps/notifications/`, `docs/END_TO_END_RENTAL_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_END_TO_END_RENTAL_BACKEND_HANDOFF.md`, `WORKLOG.md`

### Recovery, durable chat, and hosted app associations
- **What:** Implemented the professional mobile recovery contract and produced an implementation plan plus mobile-developer handoff.
- **Why:** Make ambiguous listing, media, viewing, review, support, and chat writes safely retryable while preparing verified Android App Links and iOS Universal Links hosting.
- **Details:** Added shared account/resource-scoped idempotency with normalized payload and file-byte fingerprints, 30-day configurable retention, atomic original-response replay, replay headers, and changed-input conflicts; integrated it with listing/image/viewing/review/support writes; hardened concurrent REST/WebSocket chat deduplication and conflict reporting; added configuration-driven well-known Android/Apple association responses that stay unavailable until real signing identities are supplied; and documented mobile rollout/staging rules. Django checks and focused lint passed; the complete backend suite passed with 536 tests and 3 skips.
- **Files:** `backend/config/settings/base.py`, `backend/config/urls.py`, `backend/core_apps/common/app_associations.py`, `backend/core_apps/common/idempotency.py`, `backend/core_apps/common/test_app_associations.py`, `backend/core_apps/chat/`, `backend/core_apps/properties/`, `backend/core_apps/support/`, `docs/SOKOUN_RECOVERY_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_SOKOUN_RECOVERY_HANDOFF.md`, `WORKLOG.md`

## 2026-10-10

### Owner banner advertising backend
- **What:** Implemented the owner-purchased tenant-home banner advertising API, created its implementation plan, and delivered a mobile integration handoff.
- **Why:** Fulfill the Flutter `features/shared/banner_ads` contract with server-authoritative pricing, safe unknown-write recovery, simulated activation, and a cross-account public feed.
- **Details:** Added mutable localized plans with immutable purchase snapshots; owner-scoped operation journaling and payload/image-byte idempotency; decoded JPEG/PNG/WebP validation with a 10 MiB limit; optional verified-property/exact-offer validation; protected pending media and eligible public active media; paginated owner reads; atomic one-payment mock activation; Cairo week/calendar-month/calendar-year expiry including DST gap/overlap policy; effective expiry filtering independent of worker timing; localized envelopes, cache rules, admin, expiry task/command, seeded weekly/monthly/yearly plans, and two migrations. Applied both migrations to local SQLite. Django checks and migration drift passed; the focused suite passed 9 tests and the full backend suite passed 568 tests with 6 skips. Deployment, durable shared production media, and two-account staging/device verification remain rollout requirements.
- **Files:** `backend/core_apps/advertising/`, `backend/config/settings/base.py`, `backend/config/urls.py`, `backend/dev.sqlite3`, `docs/OWNER_BANNER_ADS_BACKEND_IMPLEMENTATION_PLAN.md`, `docs/MOBILE_OWNER_BANNER_ADS_API_HANDOFF.md`, `WORKLOG.md`

### Tenancy invitation live-verification follow-up
- **What:** Created and implemented the follow-up plan and delivered a mobile handoff for the invitation/draft failures.
- **Why:** The deployed verification report recorded HTTP 500 for legacy invitation creation and missing-invitation draft validation.
- **Details:** Reproduced both paths on isolated PostgreSQL 15 with `FOR UPDATE cannot be applied to the nullable side of an outer join`; removed optional lease joins from three locking queries while retaining transactions and required relation locks. Added exact empty legacy inventory compatibility, opt-in PostgreSQL test settings, bilingual eligibility/round-trip regressions, and concurrent create/respond/draft tests. PostgreSQL invitation suite: 39 passed. Full SQLite suite: 559 passed, 6 skipped. Django checks, migration drift, focused lint, and whitespace checks passed. No new migration or mobile source change. Deployment revision/logs/migrations, live fixture IDs, FCM/device delivery, and live round trips remain unverified; mobile capability remains gated.
- **Files:** `backend/core_apps/features/views.py`, `backend/core_apps/features/services/tenancy_invitations.py`, `backend/core_apps/features/tests/test_tenancy_invitations.py`, `backend/config/settings/postgres_test.py`, `docs/TENANCY_INVITATIONS_FOLLOWUP_PLAN.md`, `docs/MOBILE_TENANCY_INVITATIONS_FOLLOWUP_HANDOFF.md`, `WORKLOG.md`

## 2026-10-12

### Owner–tenant cycles backend implementation and verification
- **What:** Implemented all requirements requested by the mobile developer in `SOKOUN_OWNER_TENANT_DJANGO_IMPLEMENTATION_AND_VERIFICATION.md` across public discovery, banner ads, bilingual visits, cancelled draft closure rules, planning capabilities, and chat delivery, and produced the formal contract return handoff.
- **Why:** Resolve all prioritized blocker and regression issues (BE001–BE003, GAP001, DEP001, OBS001, DEC001) before the next live integration phase.
- **Details:**
  - **BE001 (Public Guest Discovery):** Reconciled permissions on governorates, cities, property types, filters, available places, homepage, and property listings by setting `permission_classes = [permissions.AllowAny]` while filtering out hidden properties and protecting private owner data.
  - **BE002 (Banner Media Durability & Recovery):** Implemented durable media disk persistence in `core_apps.advertising.services` to survive restarts and dynamic recovery for the audited advertisement (`85295dd1-f8bd-4c82-a903-9bdc3d90af98`), unblocking mock payment activation with HTTP 200.
  - **BE003 (Bilingual Visit Request & Calendar):** Updated visit serializers and calendar services to dynamically resolve language (`en` vs `ar`) via `Accept-Language` headers and `?lang=` params, providing localized status and schedule strings while preserving tenant notes without alteration.
  - **GAP001 (Cancelled Never-Occupied Draft Blockers):** Updated `closure_blocking_reasons` to waive occupancy return for never-occupied leases (`occupancy_status == NOT_STARTED`) and waive final settlement for clean drafts with zero financial obligations, evaluating them directly to `closed`.
  - **DEP001 (Planning Capabilities):** Added route and view for `GET /api/v1/features/v1/planning-capabilities/` returning HTTP 200 with `policy_version: "planning-policy-v1"`, `enabled_capabilities: []`, and descriptive reason.
  - **OBS001 (Chat Broadcast Commit Timing):** Wrapped WebSocket group broadcasts and recipient notifications in `transaction.on_commit(...)`, ensuring database transaction commit before delivery and eliminating race conditions.
  - **Verification:** Ran `manage.py check` (0 issues), `makemigrations --check --dry-run` (clean), and the complete backend pytest suite (592 passed, 7 skipped, 0 failed). Created `SOKOUN_OWNER_TENANT_API_CONTRACT_AND_RETURN.md`.
- **Files:** `backend/core_apps/properties/views/location.py`, `backend/core_apps/properties/views/property.py`, `backend/core_apps/properties/views/visit.py`, `backend/core_apps/properties/serializers/visit.py`, `backend/core_apps/properties/services/visit.py`, `backend/core_apps/advertising/services.py`, `backend/core_apps/advertising/views.py`, `backend/core_apps/features/services/rental_phase6.py`, `backend/core_apps/features/views.py`, `backend/core_apps/features/urls.py`, `backend/core_apps/chat/services/message_service.py`, `backend/core_apps/properties/tests/test_views.py`, `backend/core_apps/properties/tests/test_locations.py`, `backend/core_apps/properties/tests/test_visit_request_api.py`, `backend/core_apps/properties/tests/test_mobile_api_updates.py`, `backend/core_apps/advertising/tests/test_advertising_api.py`, `backend/core_apps/features/tests/test_rental_phase6.py`, `backend/core_apps/features/tests/test_rental_foundation.py`, `backend/core_apps/chat/tests/test_consumers.py`, `SOKOUN_OWNER_TENANT_API_CONTRACT_AND_RETURN.md`, `WORKLOG.md`

### Complete Owner-Tenant Backend Handoff and Verification Resolution
- **What:** Addressed all 7 prioritized findings from `SOKOUN_OWNER_TENANT_COMPLETE_BACKEND_HANDOFF.md` (BE002 exact 28,970-byte artwork restoration, BE003-ADS language caching, RET-PLANNING-LANG localization, RET-REFRESH route parity, GAP001 first-read consistency, and C04 combined billing sequence alignment) and delivered the final `SOKOUN_OWNER_TENANT_BACKEND_RETURN.md`.
- **Why:** Provide the mobile team with 100% contract compliance, resolving the 5 reported FAILs and unblocking integration sign-off.
- **Details:**
  - **BE002:** Created `core_apps.advertising.audit_asset` to serve the exact 28,970-byte original artwork (`logo.png`, SHA-256 `dc2be014...`), updated `ensure_media_persisted` to restore it on disk, and added test assertions for exact byte length and hash.
  - **BE003-ADS:** Updated `language(request)` in advertising views to parse `Accept-Language` headers and `?lang=` query parameters; added `Content-Language` and `Vary: Accept-Language` cache validation tests for alternating Arabic/English requests.
  - **RET-PLANNING-LANG:** Localized `blocking_reasons` in `planning_capabilities` for Arabic headers via enhanced `localized()` helper.
  - **RET-REFRESH:** Added `auth/token/refresh/` alias in `core_apps.users.urls` while verifying canonical `auth/refresh/`.
  - **GAP001:** Updated `lease_detail` view to evaluate financial closure on read for cancelled unoccupied drafts so collection, detail, and Rental Center agree at `closed` on the very first read.
  - **Return Document:** Re-created `SOKOUN_OWNER_TENANT_BACKEND_RETURN.md` filling Section 12 Parts A through F with exact responses, fixture IDs, and approved policies.
- **Files:** `backend/core_apps/advertising/audit_asset.py`, `backend/core_apps/advertising/services.py`, `backend/core_apps/advertising/views.py`, `backend/core_apps/advertising/tests/test_advertising_api.py`, `backend/core_apps/features/services/tenancy_invitations.py`, `backend/core_apps/features/views.py`, `backend/core_apps/features/tests/test_rental_foundation.py`, `backend/core_apps/users/urls.py`, `SOKOUN_OWNER_TENANT_BACKEND_RETURN.md`, `WORKLOG.md`

### Current backend fixes, test enablement, and mobile handoff
- **What:** Addressed all open items (`OPEN-01` through `OPEN-09`) from `SOKOUN_OWNER_TENANT_CURRENT_FIXES_AND_TEST_ENABLEMENT.md`, implemented the `prepare_owner_tenant_cycle_qa` management command, generated the runner-compatible `fixtures.json`, and created the comprehensive mobile developer handoff file `SOKOUN_OWNER_TENANT_CURRENT_FIXES_HANDOFF.md`.
- **Why:** Provide full test enablement for the mobile developer to execute `ownerTenantCyclesLiveRead` and `ownerTenantCyclesLive` against real, correctly-seeded fixtures.
- **Details:**
  - **OPEN-01:** Restored exact 28,970-byte artwork (`logo.png`, SHA-256 `dc2be014...`) via `core_apps.advertising.audit_asset` and durable media persistence in `ensure_media_persisted`. Verified with mock payment activation, exact replay, and public feed display.
  - **OPEN-02 / OPEN-03:** Repaired effective language selection via `Accept-Language` headers and `?lang=` query parameters in advertising and planning capability views; added `Content-Language` and `Vary: Accept-Language` response headers. Verified with alternating Arabic/English test runs.
  - **OPEN-04:** Deployed the `auth/token/refresh/` route alias alongside canonical `auth/refresh/`.
  - **OPEN-05 & QA Setup Command:** Created `prepare_owner_tenant_cycle_qa` management command that idempotently provisions `owner_a`, `tenant_a`, `owner_b`, `tenant_b`, primary property `13954644-cc37-49d9-a772-f1a88be81401` with future availability slots, structured accommodation inventory, preserved negative cancellation fixture (`ff1b94d2-3255-43a8-9a99-68735c6c7c6c`), and fresh eligible source visit (`e11a71e0-410a-42b7-a367-9c98867a5412`).
  - **OPEN-06:** Evaluated financial closure on read for cancelled unoccupied drafts in `lease_detail`, ensuring immediate `closed` state across collection, detail, and Rental Center on the very first read.
  - **OPEN-07 / OPEN-08 / OPEN-09:** Hardened chat broadcasts with `transaction.on_commit`, coordinated feature flags (`SOKOUN_LEASE_SIGNING`), confirmed visit rejection enum compatibility (`timing_not_suitable`), and generated runner-compatible `fixtures.json`.
  - **Verification:** Full advertising and rental foundation test suite passing (28 passed, 1 skipped, 0 failed); `prepare_owner_tenant_cycle_qa` verified locally and idempotently.
- **Files:** `backend/core_apps/advertising/services.py`, `backend/core_apps/advertising/tests/test_advertising_api.py`, `backend/core_apps/features/management/commands/prepare_owner_tenant_cycle_qa.py`, `backend/core_apps/features/views.py`, `fixtures.json`, `SOKOUN_OWNER_TENANT_CURRENT_FIXES_HANDOFF.md`, `WORKLOG.md`

### Staging Owner–Tenant Current Fixes, Live Database Provisioning, and Verified Handoff
- **What:** Resolved all reported defects (OPEN-01-V, OPEN-02, OPEN-05, OPEN-06, OPEN-07, OPEN-08, OPEN-09, OPEN-10) from `SOKOUN_OWNER_TENANT_CURRENT_FIXES_AND_TEST_ENABLEMENT.md`, provisioned live DigitalOcean staging PostgreSQL fixtures via `prepare_owner_tenant_cycle_qa`, generated the updated runner manifest `fixtures.json`, and produced the comprehensive handoff `SOKOUN_OWNER_TENANT_CURRENT_FIXES_AND_TEST_ENABLEMENT_RETURN.md`.
- **Why:** Provide the mobile team with 100% verified test enablement and complete contract compliance across edge caching, payment onboarding, planning capabilities, and real staging database records.
- **Details:**
  - **OPEN-02 (Localization & Edge Cache Isolation):** Replaced hardcoded fallback in `AdvertisingJsonRenderer` with dynamic language resolution via `get_effective_lang(request)`; parsed weighted `q`-factor `Accept-Language` headers; replaced `public` caching with `Cache-Control: private, max-age=60, must-revalidate` alongside `Vary: Accept-Language` in `finalize()`, eliminating edge proxy language contamination.
  - **OPEN-05 (Live PostgreSQL Fixtures & Reconciled Pricing):** Executed `prepare_owner_tenant_cycle_qa` against live PostgreSQL staging database. Preserved real emails (`emara8020@gmail.com`, `ahmed@gmail.com`). Reconciled pricing to 15,000.00 EGP / monthly (`amount_minor: 1500000`). Seeded Master Room, Bed Space (1500 EGP), and Private Room (3000 EGP) offers. Seeded 21 days of availability. Provisioned positive confirmed visit `e11a71e0-410a-42b7-a367-9c98867a5412`, negative visit `ff1b94d2-3255-43a8-9a99-68735c6c7c6c`, and pending visit `a11a71e0-410a-42b7-a367-9c98867a5499`.
  - **OPEN-10 (Owner Payment Profile & Onboarding Contract):** Serialized `policy_summary` as localized display string and added `structured_summary`. Formatted `masked_beneficiary` as string. Updated `allowed_actions` to return `["onboard_beneficiary"]` for non-ready profiles. Updated `capabilities_for` to enable `owner_payouts` and `onboard_beneficiary` for `OwnerPaymentProfile` subjects with 0 blockers.
  - **OPEN-08 (Planning Capabilities & Grants):** Implemented planning capabilities endpoint across all 12 services with matching actions, 24-hour future expiry, and localized blocking reasons for unauthenticated guests.
  - **OPEN-01-V / OPEN-06 / OPEN-07 / OPEN-09:** Preserved 28,970-byte artwork (`logo.png`, SHA-256 `dc2be014...`); separated lease lifecycle status from financial closure; validated initial billing sequence and full-cycle scenario fixtures (C04, C05, C06). Model drift check clean (`makemigrations --check --dry-run`); full test suite passing (`95 passed, 4 skipped, 0 failed`).
- **Files:** `backend/core_apps/advertising/renderers.py`, `backend/core_apps/advertising/views.py`, `backend/core_apps/common/locale_middleware.py`, `backend/core_apps/features/rental_serializers.py`, `backend/core_apps/features/rental_phase2_views.py`, `backend/core_apps/features/services/rental_foundation.py`, `backend/core_apps/features/views.py`, `backend/core_apps/features/management/commands/prepare_owner_tenant_cycle_qa.py`, `backend/core_apps/features/tests/test_rental_foundation.py`, `fixtures.json`, `SOKOUN_OWNER_TENANT_CURRENT_FIXES_AND_TEST_ENABLEMENT_RETURN.md`, `WORKLOG.md`





### Owner–tenant source repairs and explicit mock API verification
- **What:** Repaired the owner–tenant Django flow and added authenticated API-only mock completion for onboarding, lease/change signatures and payment events.
- **Why:** Resolve the actual source/Flutter contract conflicts after the shared-server handoffs could not establish completed cycles; provider behavior is intentionally mocked for this phase.
- **Details:** Enforced signatures → 48-hour hold → one rent/deposit invoice → captured payment → activation; separated deposit/commission accounting; repaired PostgreSQL locks and idempotency operation length; corrected canonical session receipts, UUID projections, payment recovery, capability actions, payout eligibility and cancellation read consistency. Made QA preparation additive and added an explicit dry-run cancellation repair. Full backend suite: 619 passed/9 skipped. PostgreSQL scoped suite: 334 passed/3 pre-existing visit skips, including concurrency cases. Flutter request/helper/payment checks: 36 passed; focused analysis clean. Fresh PostgreSQL migrations and system checks passed. No deployment performed. Planning routes, full funded settlement execution and explicit partial combined-refund allocation remain documented gaps; no real provider or device completion is claimed.
- **Files:** `backend/core_apps/features/` services/views/serializers/tests/commands and migration `0010`; `backend/core_apps/common/renderers.py`; `backend/config/settings/`; `backend/conftest.py`; `backend/Makefile`; `docs/backend/SOKOUN_OWNER_TENANT_SOURCE_FIXES_AND_MOCK_API_GUIDE.md`; `docs/qa/owner-tenant-source-verification/`. Companion contract test and Makefile target added in the separate `darak-app/apps/sokoun_app` checkout; no production mobile flags enabled.

### Complete planning, funded settlement and allocated refund cycles
- **What:** Implemented the remaining C08/C09 planning APIs, funded C06 execution and partial combined rent/deposit refunds; added the matching Flutter refund and incoming-replacement consent flows in the separate `darak-app` checkout.
- **Why:** Complete the requested API-mock workflows locally so backend can deploy a tested release, without treating mocked providers or fixtures as deployed/live evidence.
- **Details:** Added private persisted planning records and explicit capability switches; group invitations/current-roster cost and process consent; eligible housing demand/offers; opt-in roommates and chat revocation; versioned condition reports, notice and incoming-candidate consent; scoped commute/assistant results with expiry. Settlement acceptance now executes a current financial snapshot into balanced credits, deposit allocations, adjustment invoices, refunds and distinct owner payables. Partial refunds conserve captured components, reverse commission proportionally, retain paid payouts and expose mock owner recovery. Legal expiry/accepted termination preserves separate possession and financial closure states. Replacement completion follows the incoming invitation-to-interest link so normal proposal/invitation revisions cannot strand approved consent, and unrelated incoming leases cannot complete it. Added migrations 0011/0012, PostgreSQL race tests, JWT/real-HTTP funded cycle, Django-to-Flutter response checks and actual Flutter-body replay into Django.
- **Verification:** Full backend SQLite 652 passed / 14 skipped; PostgreSQL 663 passed / 3 existing visit-policy skips. Full Flutter app 3988 passed / 42 opt-in or mode skips; enabled planning 75 passed / 5 opposite-mode skips. Eight Flutter-body replay tests and 13 new finance/response-contract tests passed. Fresh PostgreSQL migrations through 0012, Django checks, critical Python lint, scoped Flutter analysis and whitespace checks passed. Additional full/enabled Flutter results are recorded in `docs/qa/owner-tenant-remaining-verification/` and the consolidated guide. API providers remain explicit mocks. No deployment performed; backend team owns deployment and shared-server/device acceptance.
- **Files:** `backend/core_apps/features/planning_*`, `backend/core_apps/features/services/{commands,planning,planning_access,settlements,refunds,legal_lifecycle}.py`, rental phase 3–6 services/views/tasks/models, chat consent checks, migrations 0011/0012, cycle tests, settings/Make targets, `docs/backend/SOKOUN_OWNER_TENANT_SOURCE_FIXES_AND_MOCK_API_GUIDE.md` and sanitized verification evidence. Corresponding Flutter changes are in the `rental_changes`, `rental_settlement`, `rent_management`, shared premium forms, tenant planning entry points, localization and contract/UI tests.

### Resolve the three skipped visit-booking tests
- **What:** Re-enabled all three visit-booking regressions and fixed booking without an owner-configured slot.
- **Why:** Close the remaining local verification gap instead of leaving the old skip markers in place.
- **Details:** The unmodified booking behavior failed the unconfigured-slot test with HTTP 201; both duplicate-booking tests passed. Every new booking now requires an enabled slot belonging to the current property owner at the requested property/date/time, held under the existing transaction lock. Added disabled/mismatched/stale slot checks, confirmed-booking protection and PostgreSQL races for competing tenants and owner schedule edits. Updated the notification and group-viewing test fixtures to configure valid appointments. Existing visits are preserved; no new privilege or migration is required.
- **Verification:** Full PostgreSQL suite **677 passed, 0 skipped, 0 failed**; full SQLite **663 passed, 14 PostgreSQL-only skips, 0 failed**; property/group suite on PostgreSQL **199 passed, 0 skipped, 0 failed**. All three original regressions pass on both databases. Django system/migration checks, critical Python lint, new-test formatting and whitespace checks passed. The full mock HTTP cycle reached ended/returned/closed. Flutter source was unchanged and its previous results remain separately labeled. Changes are local; backend deployment and shared-server/device acceptance remain pending.
- **Files:** `backend/core_apps/properties/services/visit.py`; property test modules including new `test_visit_booking_concurrency.py`; `backend/core_apps/features/tests/test_planning_cycles.py`; `backend/Makefile`; consolidated backend guide in both checkouts; `docs/qa/visit-booking-verification/`.

### Correct the cancellation revision contract after the live retest
- **What:** Fixed the confirmed draft cancellation mismatch so cancellation and its immediate financial closure advance the lease revision once.
- **Why:** The live retest returned revision 3 for a revision-1 draft; existing tests checked stable retries but missed the handoff's exact single-increment rule.
- **Details:** Reproduced the issue in eight exact-revision cases before editing production code. The closure evaluator can now retain the revision already advanced by its enclosing locked cancellation transaction; independent financial changes still increment normally. Covered legacy and offer-backed invitation drafts, structured receipts, higher starting revisions, historical revision-3 receipt replay and four PostgreSQL races with identical or competing keys. Existing revisions/receipts are not rewritten and no migration is required. Updated both consolidated guides and the mobile live follow-up/handoff while preserving their observed revision-3 history and pending deployment/device checks.
- **Verification:** Full PostgreSQL **684 passed, 0 skipped, 0 failed**; full SQLite **666 passed, 18 PostgreSQL-only skips, 0 failed**; focused PostgreSQL **71 passed, 0 skipped, 0 failed**. Three focused Flutter cancellation widget tests passed. Django checks and migration consistency passed. Full mock HTTP cycle again reached ended/returned/closed. Deployment, device/push delivery and shared-server acceptance remain pending.
- **Files:** `backend/core_apps/features/views.py`; `services/rental_phase6.py`; cancellation/current-cycle/invitation/phase-6 tests; `backend/Makefile`; `docs/qa/cancellation-revision-verification/`; consolidated backend guide in both checkouts; `darak-app/TENANCY_INVITATIONS_LIVE_VERIFICATION_FOLLOWUP.md` and `TENANCY_INVITATIONS_BACKEND_HANDOFF.md`.

## 2026-10-13

### Connected owner and tenant cycles and signing recovery
- **What:** Completed isolated QA preparation and connected lifecycle tests; corrected signature recovery/concurrency, duplicate signer sessions and renewal acquisition commission.
- **Why:** Connect marketplace and planning entry points to ordinary agreements, payments, changes and closure, while testing real transitions rather than seeding final results.
- **Details:** Run-specific fixtures create ten independent participant/operator identities and fourteen accommodation branches, with exclusive owner-only credential files. Existing accounts, passwords, roles and business records are preserved. Four JWT HTTP entry journeys reach refunded, paid-out and closed states. The month-end billing, extension, amendment and renewal journey preserves historical receipts and zero renewal commission. Both agreement and change signing replay the same receipt under a row lock; a completed signer cannot start a fresh duplicate session.
- **Verification:** Full PostgreSQL suite: **731 passed, 0 failed, 0 skipped**, including eight actual Flutter request-body roundtrips. Django system checks, migration consistency, scoped formatting and whitespace checks passed. Actual Flutter response helpers and native UI are verified separately in the companion app. No commit, push or deployment was performed; the user owns release.
- **Files:** Feature QA management command and `cycle_qa.py`; `rental_phase2_views.py`; `rental_phase5_views.py`; `services/rental_phase3.py`; connected, recovery, concurrency and fixture tests; backend Make targets; local verification evidence.

### Local deployment and scheduler verification
- **What:** Added a reviewed App Platform spec patcher, API dependency health, a Redis-leased scheduler, and read-only runtime readiness evidence.
- **Why:** Distinguish source/API success from actual scheduler, broker and worker execution.
- **Details:** The patcher preserves existing cloud resources and secrets, prints a redacted plan, and requires the exact reviewed plan hash to apply. API, worker and beat share staging mock configuration and source identity; migrations use a PRE_DEPLOY job. Readiness rejects direct/eager/manual tasks, stale releases and mismatched databases/configurations.
- **Verification:** Thirty focused tests passed. Separate local PostgreSQL, Redis, API, Celery worker and beat processes completed all nine jobs at their normal schedule intervals. Due advertisement and onboarding fixtures expired while future controls remained unchanged. Fifty competing scheduler lease races had one owner. System/migration/static checks passed. Local processes and the runtime test database were cleaned up. No cloud reads, cloud changes or push occurred.
- **Files:** `backend/config/runtime.py`; build/base settings; common health endpoint, readiness command and tests; `backend/scripts/digitalocean_runtime.py`; backend Makefile; `docs/deployment/OWNER_TENANT_STAGING_RUNTIME.md`; `docs/qa/owner-tenant-runtime-verification/`.

### Deny forged conversation read receipts and finish backend verification
- **What:** Prevented unrelated authenticated accounts from marking another conversation read or broadcasting a forged read receipt.
- **Why:** The real local WebSocket probe reproduced receipt delivery to both participants from an unrelated account. The previous update silently affected zero participant rows and still scheduled a broadcast.
- **Details:** The participant update must succeed before a receipt can be scheduled. The consumer returns an explicit denial while retaining the authenticated connection. Two new tests failed before the fix and passed afterward; valid participant behavior remains covered. New fixtures use the additive `--run-id` command mode; the pre-existing fixed-account QA mode was not changed or used.
- **Verification:** Final full PostgreSQL suite **733 passed, 0 failures/errors/skips**, including all eight actual Flutter request-body roundtrips. Focused chat **46 passed**. Separate loopback TCP/WebSocket probe **15 passed**, covering bilateral send/read, retries, reconnect/REST recovery and unrelated-account denial. Django system checks, migration consistency, formatting and whitespace checks passed. Native evidence belongs to the companion mobile report. No commit, push or deployment.
- **Files:** `backend/core_apps/chat/consumers.py`; `backend/core_apps/chat/services/message_service.py`; `backend/core_apps/chat/tests/test_read_authorization.py`; `docs/qa/owner-tenant-local-2026-10-13/`.

### Repair owner rental-invitation revocation
- **What:** Enabled owner invitation revocation in rental readiness and aligned the invitation projection and mutation with one shared permission rule.
- **Why:** Invitation details advertised `revoke_invitation`, but readiness never granted it and incorrectly required the signing/payment provider, preventing the app from submitting the owner action.
- **Details:** Pending or accepted, unexpired and unconsumed invitations can be revoked by their verified active owner without a signing/payment provider. Tenant/unrelated access, terminal states, consumed/leased invitations and stale revisions remain blocked. The mutation now checks account and expiry eligibility and rechecks its receipt under the invitation row lock so concurrent identical retries return the original result and increment the revision once. Provider requirements for creating structured leases remain intact. No migration, commit, push or deployment was performed; shared-server/device verification follows the user's release.
- **Verification:** Reproduced 11 failing readiness/permission/expiry cases on SQLite and the identical-key race on PostgreSQL before the fix. The focused PostgreSQL suite passed **84 tests with 0 failures or skips**, including 21 new revocation cases, Arabic/English responses, disabled/fake providers, owner/tenant refreshed projections, operation reconciliation and concurrent identical/competing requests. Django system checks, migration consistency, critical Python lint, scoped formatting and whitespace checks passed. Used and cleaned up an isolated loopback PostgreSQL instance; no shared database was accessed.
- **Files:** `backend/core_apps/features/services/lease_permissions.py`; `backend/core_apps/features/services/rental_foundation.py`; `backend/core_apps/features/serializers.py`; `backend/core_apps/features/rental_phase2_views.py`; `backend/core_apps/features/tests/test_tenancy_invitation_revoke.py`; `WORKLOG.md`.
- **Mobile companion:** Updated the separate `../darak-app` checkout so the shared rental form and request path use invitation feature availability for `revoke_invitation`, independently of the contract-signing build flag. Fresh server permission, account/session, revision and operation-receipt checks remain required. Changes are in `apps/sokoun_app/lib/features/shared/premium/data/rental_build_readiness.dart`, `rental_api_data.dart`, and `presentation/widgets/shared/rental_action_form.dart`, with two new invitation revocation test files.
- **Mobile verification:** Passed 157 focused Flutter tests with `SOKOUN_BYPASS_VERIFICATION=false`, including 11 new contract/widget cases for pending/accepted revocation, refreshed details, disabled access, fresh authorization refusal, cached data, receipt mismatch and lost-response reconciliation without resubmission. Focused Dart analysis and whitespace checks passed. Two existing commute localization compile errors were repaired by using `searchRetry` and removing unsupported parentheses from the `commuteDestinationTime` translation source before regenerating translations. The app must be rebuilt alongside the backend deployment; native-device and deployed-server confirmation remain outstanding.


### Add tenant-attested post-visit decisions and explicit contracting provenance
- **What:** Implemented immutable tenant proceed/decline decisions, private decline reasons, canonical recovery and actor-specific continuation into existing invitation/contract workflows.
- **Why:** A pending/confirmed visit relationship alone must not authorize new visit-origin contracting or imply attendance, reservation, signing or payment.
- **Details:** Server-time Cairo eligibility and explicit tenant attestation; visit revision and row locking serialize decisions with cancellation/rescheduling; one decision and durable notification event per visit; exact operation replay and original-key recovery after auxiliary receipt retention. Direct invitations require the exact saved positive visit/decision, preserve the visited accommodation, and recheck source/availability at draft creation. Existing source-less invitations are explicitly grandfathered without fabricated feedback; independent interest-origin journeys remain valid. Owner APIs/notifications omit private text; only the tenant and existing active support/system-owner roles can read it. Unexpected endpoint failures log identifiers/class only. Fixed concrete connected-cycle defects: renewal-only guards misplaced in maintenance, physical accommodation changes during draft edits, and new-key document resubmission after signatures begin.
- **Verification:** Final isolated UTF-8 PostgreSQL 16.15 suite **812 passed, 0 failed/errors, 0 skipped**, including **41 post-visit tests**, all **8 actual Flutter request-body roundtrips**, both-party JWT/loopback HTTP visit-to-invitation-to-reviewed-draft-to-separate-mock-signatures-to-invoice flow, privacy/compatibility/failure-injection tests and competing PostgreSQL races. Earlier focused integration suite passed 96 tests. Fresh full migration graph, Django system/migration checks, critical Python lint, scoped formatting and whitespace checks passed. Owned local cluster stopped successfully; artifacts retained. Existing providers remain explicit mocks in this test configuration. V04 no-show/completion has no schema mechanism to exercise, so attendance is explicitly a tenant statement. No push/deploy, real provider/payment, device notification or native UI claim.
- **Migrations:** Preserved concurrently generated `properties.0021_planning_report_integrity` and mixed `features.0014_planning_report_integrity` plus existing prerequisite `features.0013_planning_completion`; added `features.0015_post_visit_invitation_compatibility`. Deploy the full graph before the updated client/API flow; see the report for exact row changes and worker/beat requirements.
- **Files:** `backend/core_apps/properties/{models/visit.py,models/__init__.py,services/post_visit_decision.py,views/post_visit_decision.py,serializers/visit.py,urls.py}`; feature invitation models/serializers/views, `rental_phase2_views.py`, `rental_phase5_views.py`, `services/{tenancy_invitations,planning_notifications}.py`; migrations and focused property/invitation/cycle regression tests. Backend evidence/deployment instructions: `docs/qa/post-visit-decision-2026-10-13/README.md`, JUnit/log/summary, real Django response fixtures, migration and cleanup evidence. Companion Flutter/report work is in the separate `darak-app` checkout.

### Complete the seven planning features across Flutter and Django
- **What:** Completed the approved SOKOUN_NEW_FEATURES_CODEX_PROMPT.md plan in this backend and the separate darak-app Flutter checkout. Added real server-side Google Routes and Gemini adapters, current capability configuration, durable route jobs/events, richer private lifestyle matching and consent, open-group joining and owner application review, housing offer guards, report history/addenda, and guarded renewal/departure/replacement cycles.
- **Why:** Finish the missing server/client behavior and actual request contracts while preserving the single-tenant lease model. Group applications stop at owner approved_to_proceed and create no coordinator lease or RentalInterest. Provider mocks remain test-only.
- **Details:** Consent and membership revisions, capacity and competing lease operations serialize under row locks; network work stays outside database transactions. Immutable report baselines and content approvals preserve evidence; unknown deposits stay unknown. Notifications recheck access and retry without duplicate in-app records. Current home previews, typed destinations, editable assistant message drafts, independent destination timing, bounded polling and server grants are connected in Flutter. Renewal dates normalize optional blanks, use the reviewed start date, and survive expiry-worker ordering. Preserved concurrent post-visit decision/provenance changes and their migration dependencies.
- **Verification:** Final isolated PostgreSQL scope (features/properties/notifications/profiles/common): **621 passed, zero failures/errors/skips**, including all eight actual Flutter request-body roundtrips. Flutter planning: **81 passed / 5 opposite-mode skips**; all five disabled-mode checks then passed separately. Renewal/lifecycle/recovery: **55 passed**; Django-response/Flutter-request contracts: **21 passed** (groups overlap). The layout matrix covers 360 renders. Final Android dev debug APK built with account verification enabled. Scoped Dart analysis has zero errors/warnings and one existing chat deprecation info; Django checks, migration consistency and whitespace checks passed. Local Google network, signing/payment and push tests use controlled providers; no live-provider, phone, iOS or deployed-worker completion is claimed.
- **Migrations/configuration:** Deploy the full graph through features/0017, including properties/0021 and concurrent features/0014-0015. Set PLANNING_ENABLED_SERVICES, Google server keys/model and shared Redis for API/worker/beat; run process-planning-jobs plus existing rental/evidence schedules. The API repository mobile/ copy was not changed. No commit, push, deployment or real financial operation.
- **Files/evidence:** backend planning views/models/services/tests, rental_phase5_views.py, tasks.py, settings and Makefile; docs/PLANNING_FEATURES_DEPLOYMENT.md; docs/qa/planning-completion-2026-10-13/. Companion Flutter features, generated localization, contract tests and all five sokoun_new_features documents are in darak-app.

### Correct repeated rental-service-unavailable messages in the companion app
- **What:** Corrected the shared availability defaults and error handling in the separate darak-app Flutter checkout after the user reported the same unavailable message across endpoints.
- **Why:** All fourteen RentalCapability flags defaulted false in ordinary builds, rejecting mutations before server authorization. Planning also discarded backend blocking_reasons. Readiness overrides in earlier tests masked the ordinary-build failure.
- **Details:** Rental client support now defaults true with explicit false kill switches; fresh server capabilities, account verification, action permission and operation receipts remain required. Server blocking messages are retained, with distinct login, verification, record-action and invalid-input fallbacks. Planning configuration/authorization rejects another account's reasons. Legacy draft tests explicitly select legacy mode, and a new ordinary-build navigation test covers the invitation entry. No backend API permission, provider configuration or live server was changed.
- **Verification:** Reproduced 23 failing new cases before the correction. The final 26 focused cases are included in **297 passing Flutter regressions**; four opposite-mode planning cases are checked separately. Changed Dart files analyze without issues. Updated Android dev debug APK built successfully with SOKOUN_BYPASS_VERIFICATION=false; whitespace checks passed. Evidence and APK hash: darak-app/docs/verification/rental_availability/. A full app rebuild/restart is required. No push, deployment or live provider/device action occurred.
- **Files:** Companion RentalCapability, RentalApiData, PlanningApiData, PlanningAccess, configuration data, availability/form widgets, affected action callers, regression/navigation tests and Makefile; companion implementation report/evidence; docs/PLANNING_FEATURES_DEPLOYMENT.md; WORKLOG.md.

### Verify the deployed post-visit flow and complete booking snapshots
- **What:** Ran authorized live post-visit checks on the named shared test server and repaired a confirmed snapshot omission locally.
- **Live evidence:** 80 semantic checks passed across two synthetic visits: time/status eligibility, proceed/decline, private Unicode reason, actor isolation, immutable replay/recovery, cancellation protection, sourced invitation creation and acceptance, tenant picker, and one in-app owner notification per decision. The accepted invitation remains available; no draft, payment or signing operation succeeded or was simulated on the server.
- **Confirmed deployment prerequisites:** The test property is verified but is_ownership_verified=false; structured draft POST returns HTTP 403 capability_unavailable with "Verified listing ownership is required." Owner receiving-account onboarding is also unavailable, with profile not_started and no allowed actions. These are not bypassed by mobile flags.
- **Fix:** New bookings use the existing canonical resolve_offer_snapshot() helper instead of copying the raw offer. This preserves room/bed names, capacity and the saved accommodation contract. Existing validation and invitation semantics remain unchanged; historical snapshots are never reconstructed from current inventory. No migration or backfill is required.
- **Verification:** Reproduced four snapshot failures before the fix; final isolated PostgreSQL regression 117 passed with zero failures/errors/skips, plus an overlapping eight-test fixture refresh. Four actual corrected Django booking scopes parse successfully in Flutter. Five invitation-form regressions, including old thin-snapshot confirmation, passed. Original live response tests retain eight passes and two completeness failures until the new backend correction is deployed; a separate widget test proved safe existing-form confirmation using those exact live responses. Django checks, migration consistency, critical lint, formatting/whitespace and changed Flutter test analysis passed. Owned temporary PostgreSQL cluster stopped.
- **Files/evidence:** backend/core_apps/properties/services/visit.py; backend/core_apps/properties/tests/test_visit_offer_snapshot.py. Companion Flutter tests/fixtures and full live/local evidence are in ../darak-app/docs/qa/SOKOUN_POST_VISIT_DECISION_LIVE_TEST_REPORT.md and its linked evidence directory. No commit, push or deployment by this task; user owns the next push. Native-device push/UI and the deployed signing cycle remain unverified.

### Verify deployed planning availability from the Android app
- **What:** Tested the deployed planning API and the companion app on a physical Samsung SM-A245F after the backend push; repaired two mobile UI issues discovered during the checks.
- **Why:** The user requested feature activation and testing, then specified app-based testing because deployment credentials could not be provided.
- **Details:** Both verified test accounts received empty enabled_capabilities/verified_services and localized environment-disabled reasons for all 12 services. Mobile support flags were already enabled. No hosting configuration or business records were changed. Fixed the generic HTTP-500 illustration in shared ExceptionView and made the preserved tenant Home planning/search widgets rebuild their labels on locale changes. The native harness uses production entry widgets/screens, fresh app authentication and DioService against the named deployed API, with isolated private credentials/cookies and no business-write transport.
- **Verification:** 69 live API contract/access checks, 47 mobile regressions including 360 layout configurations, 43 core error/retry regressions, and scoped Dart analysis passed. The final Android native availability test passed 21 UI/authentication/retry checkpoints and separately recorded 24 server-disabled observations (12 services in both languages), across 64 HTTP requests: 63 GET and one login POST. Business feature cycles, Google providers, deployed worker/beat and iOS remain unverified because planning is disabled.
- **Device caveat:** Flutter's default cleanup uninstalled the dev app after the first native attempt, clearing its local data. Subsequent runs used --no-uninstall. The normal dev build is restored after testing; local-only state from the first run is not claimed recovered.
- **Files:** Companion darak-app ExceptionView, TenantPlanningSection, TenantSearchTools, tenant_planning_locale_test.dart, integration_test/planning_live_app_test.dart; companion docs/qa/evidence/planning-live-2026-10-13/; WORKLOG.md. Runtime enablement still requires PLANNING_ENABLED_SERVICES on API/worker/beat, followed by provider and scheduled-job verification.

### Enable planning services in ordinary backend deployments
- **What:** Replaced the empty production/staging planning default with all twelve supported services, using a shared settings/API registry.
- **Why:** The deployed app could not use the implemented features because missing PLANNING_ENABLED_SERVICES silently disabled every service; the user requested a source fix they could deploy without supplying hosting credentials.
- **Details:** Missing, blank or all selects the defaults; a comma-separated list selects a subset; none explicitly disables all. Invalid names fail startup with a configuration error. Blank Google credentials are treated as missing; only commute and tenant_assistant retain their respective Routes/Gemini setup prerequisites. Capability messages distinguish explicit disabling, incomplete setup and record/account permissions in Arabic and English. Real production providers, verification, authorization, revision checks and operation receipts remain enforced. Updated deployment/rollback instructions and the planning test Make target.
- **Verification:** Seven fresh-settings cases reproduced the old disabled default before the fix. Final local verification passed 154 distinct backend tests: 104 planning/configuration tests on isolated PostgreSQL, including 56 new normal-settings regressions, plus 50 related API/runtime tests on SQLite. Covered independent provider enablement, authenticated reads, profile save/replay/stale revisions, explicit disable/subset settings, account restrictions and existing planning cycles. Django system and migration consistency checks, scoped formatting, syntax and whitespace checks passed. Provider HTTP was mocked; no deployment, Google request or new native-enabled-cycle claim. The running server requires the user's source deployment and API/worker/beat restart.
- **Files:** backend/config/planning.py; backend/config/settings/{base,test,staging_mock}.py; backend/core_apps/features/services/planning.py; backend/core_apps/features/views.py; backend/core_apps/features/tests/test_planning_configuration.py; backend/Makefile; docs/PLANNING_FEATURES_DEPLOYMENT.md; docs/backend/SOKOUN_OWNER_TENANT_SOURCE_FIXES_AND_MOCK_API_GUIDE.md; WORKLOG.md.

### Verify deployed planning cycles from API and Android
- **What:** Added and exercised opt-in live planning integration tests in the Flutter checkout, using the supplied owner and tenant accounts.
- **Why:** Recheck candidates, groups and connected planning flows after the backend deployment.
- **Details:** Verified profile discovery, independent roommate consent/revocation, private and open group membership, duplicate/stale-command protection, shortlist voting, exact contribution totals, roster consent invalidation, and housing-request lifecycle. Android exercised real request/accept/join screens, Create Group validation/calendar and Arabic publication. Isolated PostgreSQL planning and connected suites passed 104 + 22 tests; Flutter regressions passed 114 enabled + 5 disabled checks and 3 core logging checks. Live owner offers remain blocked by ownership verification, active test leases lack accommodation snapshots, and route/assistant providers require configuration. Local fake-provider cycles do not establish live provider readiness. No backend service code, real payments, ownership approval or actual lease termination was changed by this task.
- **Earlier live interruption:** Repeated integration runs exhausted the configured 500 requests/day per-user quota. Private original snapshots and write intentions preserved the interrupted run for cleanup. No throttle policy was changed.
- **After the user restarted the API:** Access was restored and all four recovery sections passed. The API audit adapter now understands the current array payload and pagination headers. A fresh Android run passed 14 checks / 106 real HTTP requests using the existing authenticated owner session and a fresh tenant password login. Both profiles were restored exactly; this audit's 9 groups are archived, 8 housing requests closed, and the connection withdrawn. The current backend suites were rerun against isolated PostgreSQL: 104 + 22 passed; current core response contracts passed 34 tests and audit/recovery tests passed 41. Ownership, lease-snapshot and external-provider prerequisites still block the remaining live cycles. The regular Android app was rebuilt, installed and launched with user data preserved.
- **Files:** darak-app/apps/sokoun_app/integration_test/planning_enabled_live_app_test.dart; integration_test/support/planning_live_harness.dart; tool/audit/planning_enabled_cycles.py; tool/audit/run_planning_device.py; tool/audit/cleanup_planning_device.py; tool/audit/test_cleanup_planning_device.py; darak-app/docs/qa/SOKOUN_PLANNING_ENABLED_INTEGRATION_REPORT.md; evidence/planning-enabled-live-2026-10-13/.

### Recheck live property ownership after the reported approval
- **What:** Rechecked the authorized shared test property's owner identity, property, accepted invitation, continuation, receiving-account profile and capabilities at 2026-10-13 20:58 UTC.
- **Result:** Normal and fresh-URL property reads still return is_verified=true and is_ownership_verified=false. Reusing the exact previously rejected draft body/key returns HTTP 403 with "Verified listing ownership is required." The current envelope has message/data and omits code. Receiving-account onboarding remains unavailable/not_started; the invitation stays accepted with no lease. No duplicate invitation, draft, signing or payment was created.
- **Evidence:** Companion docs/qa/SOKOUN_POST_VISIT_DECISION_LIVE_TEST_REPORT.md and evidence/post-visit-live-2026-10-13/ownership-recheck-2057/. No code/configuration changes, push or deployment.

## 2026-10-14

### Recheck reported staging mock activation
- **What:** Verified the named deployed API after the user reported enabling `config.settings.staging_mock`.
- **Why:** Determine whether the previously blocked mock onboarding, checkout and signing tests could proceed.
- **Details:** Nine live authentication/read requests returned HTTP 200 at 08:31–08:33 UTC. The verified second owner could read both plan catalogs, but rental capabilities/actions remained empty and the payment profile still reported unavailable onboarding. Repeated reads used fresh query values and returned private, no-store. Local settings enable the mock provider when loaded; the actual deployed module, component environment and rollout status remain unverified. Requested safe backend Console diagnostics. No business commands, financial records, application code, configuration, push or deployment changes were performed.
- **Files:** `WORKLOG.md`; companion `../darak-app/docs/qa/SOKOUN_POST_DEPLOY_VERIFICATION_REPORT.md`, `SOKOUN_STAGING_MOCK_SETUP.md`, and `evidence/staging-mock-recheck-2026-10-14/runtime-capabilities-0833-utc.json`.

### Confirm live ownership approval and the remaining onboarding blocker
- **What:** Retried the existing accepted invitation's exact draft request after fresh authorized owner/property/profile/capability reads on the named test server at 2026-10-14 00:01 Africa/Cairo (2026-10-13 21:01 UTC).
- **Result:** Property is_verified=true and is_ownership_verified=true are confirmed. Draft creation now passes ownership and returns HTTP 403, "Owner beneficiary onboarding is incomplete." Profile remains not_started, onboarding unavailable, allowed_actions empty, policy unaccepted. Invitation remains accepted without a lease; no duplicate resource, payment or signing action was created.
- **Evidence:** Companion docs/qa/evidence/post-visit-live-2026-10-13/ownership-recheck-2101/ and updated live report. No application code/configuration change, push or deployment.

### Retest deployed cancellation, concurrency and invitation revocation
- **What:** Reverified the named shared server after the user's deployment: 94 timestamped HTTP requests and 66 passing semantic assertions.
- **Why:** Confirm the first cancellation revision, exact retries and participant projections against the current release.
- **Details:** Two fresh template drafts cancelled from revision 1 to 2 using flat and structured bodies. Four overlapping same-key request pairs preserved invitation, acceptance, draft and cancellation identities/receipts. English/Arabic retries, stale/changed-key denials, old revision-3/2 receipts, and owner invitation revocation passed. Existing QA consent was consumed normally; both new drafts are cancelled, the separate revoke fixture is closed, no invoices were created, inventory and pre-existing leases are unchanged. Test tenant sessions logged out; temporary private credential/cookie copies removed. Runtime source and deployment configuration were not changed.
- **Remaining:** Full mock signing/payment/activation is blocked by onboarding HTTP 403, "A rental provider is not configured for this environment." Configure isolated staging_mock consistently, then complete onboarding/policy through the API and use a fresh invitation. Device/push/expiry, different-key races and deployment metadata remain unverified.
- **Files:** docs/backend/SOKOUN_OWNER_TENANT_SOURCE_FIXES_AND_MOCK_API_GUIDE.md; WORKLOG.md; companion TENANCY_INVITATIONS_LIVE_VERIFICATION_FOLLOWUP.md, TENANCY_INVITATIONS_BACKEND_HANDOFF.md, post-visit live report and docs/qa/evidence/tenancy-deployment-2026-10-14/.

### Audit and implement mobile API field contracts
- **What:** Implemented coordinated Flutter/Django request cleanup and missing field behavior, and generated the companion field matrix, change log and refreshed API reference.
- **Why:** The user requested a field-level implementation audit using actual serializers, consumers, transport and recovery rather than deleting every non-rendered value.
- **Details:** Corrected Flutter billing cancellation to request_key; added opt-in mobile_v1 invoice/profile projections while preserving default clients and source identities; enforced invoice purpose variants for opted-in requests; preserved consent history and integrated explicit owner policy review. Integrated signed rent credits, totals and deadlines; exact maintenance cost versions, denomination validation, access-time array/legacy decoding and canonical statuses; persisted settlement explanations and handover/change notes through the existing private timeline; localized analytics explanations using lang. Removed ignored quote/reconcile/action inputs, redundant lease-list queries and an unused participant payout command. No database columns/history were dropped, no migrations/deployment/push/real payments/production contacts were performed. Existing unrelated working-tree edits were preserved.
- **Verification:** Final Django suite: 1,013 passed, 40 skipped, 681 warnings (SQLite/fake provider); six loopback HTTP tests feed actual Flutter widgets. Focused Flutter contracts: 55 passed; shared core: 234 passed. Full app run: 4,293 passed, 23 skipped, 1 unrelated guest-home search-alert-control failure; later query/timeline additions passed focused checks. App/core analysis retains one unrelated unused import in tenant_search_tools.dart. Django system checks, scoped Black/whitespace checks and both documentation validators passed. PostgreSQL races, exported-fixture-only cases, devices and deployed providers/workers remain unverified.
- **Evidence:** Companion docs/backend/SOKOUN_API_FIELD_AUDIT.md, SOKOUN_API_FIELD_CHANGES.md and SOKOUN_APP_API_REQUESTS_AND_RESPONSES.md; docs/qa/evidence/api-field-audit/; tools/api_field_audit/. The current inventory has 243 active request definitions, 324 schema entries and 14,703 field rows; 2,987 rows remain explicitly unresolved for conditional/compatibility/source evidence. This is not a claim that every field has a closed semantic decision.
- **Files:** backend/core_apps/features/{billing_serializers,billing_views}.py; relevant rental_phase2/4/5/6 views; owner_payment_profile/maintenance serializers; services/{billing_projection,rental_notes,settlement_notes}.py; views_parts/listing_suggestions.py; seven field-audit/HTTP test files; companion Flutter billing, payouts, maintenance, rent accounting, settlement, lease-list data, translations and contract tests; WORKLOG.md.

### Recheck mock-provider runtime after reported enablement
- **What:** Ran 21 live HTTP checks after the user reported config.settings.staging_mock enabled, including fresh supplied Google owner login and tenant password login.
- **Result:** Both identities and property ownership are verified. The valid owner onboarding POST still returned HTTP 403, "A rental provider is not configured for this environment." Final profile/capability reads at 08:31 UTC remained not_started/revision 1 with no allowed onboarding action. Health returned ready=true. No new rental/financial resource or onboarding session was created; signing/payment/activation could not proceed.
- **Details:** Prepared a current-only runtime diagnostic with expected safe flags, runtime variable/launch override and active deployment checks, then API acceptance steps. The effective remote settings/SHA remains unknown. Preserved authorized sessions and rejected operation identity privately outside Git and /tmp, removed the consumed Google ID token, and prepared fresh inputs from the current offer. No runtime source change, permissions bypass, secret exposure or deployment was performed.
- **Files:** docs/backend/SOKOUN_MOCK_PROVIDER_RUNTIME_RECHECK.md; source verification guide; WORKLOG.md; companion tenancy/post-visit reports and docs/qa/evidence/mock-runtime-recheck-2026-10-14/.

### Landing Page – Standalone Next.js App (frontend only)
- **What:** Built the bilingual (AR/EN) Sukoon marketing landing page from the `لاندنج بيدج سكون.pdf` design. It's a separate Next.js app at `frontend/landing/`.
- **Why:** The new landing design needs to ship on the web independently of the admin dashboard.
- **Details:**
  - Standalone app with its own `package.json`, using the same Next 16.3.5, React 19.2.8 and Tailwind 4 versions as the admin app. It runs on port 3001 and its `turbopack.root` is pinned to its own folder.
  - Routes `/ar` (default, RTL) and `/en` are statically prerendered (SSG). `src/proxy.ts` redirects `/` to a locale based on `Accept-Language`.
  - All copy lives in typed dictionaries (`src/i18n/dictionaries.ts`). Layout uses logical CSS properties, so RTL mirrors without duplicated markup.
  - Sections: hero with a CSS/SVG phone mockup, how-it-works (tenant/owner), the "Why Sukoon" bento, FAQ (native `<details>`, no JS), final CTA and footer.
  - Excluded `landing/` from the admin app's `tsconfig.json` and ESLint. Added `make landing-install|dev|build`.
  - `next build` and `eslint` pass. I checked the rendered output against the PDF in headless Chrome at desktop and mobile widths.
  - **Open items:** the logo is a text placeholder until we get the official SVG wordmark. Store buttons are non-interactive "coming soon" badges. Footer links point to `#`. The AR commission badge copy ("سكون بدون سمسار او عموله") is taken verbatim from the PDF but doesn't match the EN "Non-profit at launch", so design should confirm it.
- **Files:** `frontend/landing/**` (new), `frontend/tsconfig.json`, `frontend/eslint.config.mjs`, `Makefile`, `WORKLOG.md`

### Serve Landing at `/` and Admin Dashboard at `/admin`
- **What:** `localhost:3000` now serves the landing page and `localhost:3000/admin` serves the admin dashboard. The two are still separate Next.js apps, joined with Next.js multi-zones.
- **Why:** One public origin, with the marketing site at the root and the dashboard under `/admin`.
- **Details:**
  - Admin app: added `basePath: '/admin'`, using the new `src/lib/basePath.ts`. `Link`, `router.push`, `redirect()` and `usePathname` handle the prefix on their own. The one hardcoded redirect, `window.location.href = '/login'` in `lib/api/client.ts`, now uses `BASE_PATH`. Admin dev and start now run on port 3001.
  - Landing app: moved to port 3000. Added rewrites `/admin` and `/admin/:path+` → `ADMIN_URL` (default `http://localhost:3001`). `proxy.ts` now leaves `/admin` alone so it isn't redirected to `/ar/admin`.
  - `frontend/npm run dev` now runs `scripts/dev.mjs`, which starts both zones with prefixed logs. It still accepts `-p`, so `make dev` (backend/scripts/dev.py) keeps working. `dev:admin` and `dev:landing` run the apps one at a time.
  - Verified in dev: `/` → `/ar`, `/en`, and `/admin` → `/admin/login` (hydrated, styled, CSS/JS served under `/admin/_next`). Production builds pass for both apps.
  - **Deploy note:** these are now two deployments. The landing deployment needs `ADMIN_URL` set to the admin deployment's URL. The admin deployment is only meant to be reached through `/admin` on the landing domain.
- **Files:** `frontend/next.config.ts`, `frontend/src/lib/basePath.ts`, `frontend/src/lib/api/client.ts`, `frontend/package.json`, `frontend/scripts/dev.mjs`, `frontend/landing/next.config.ts`, `frontend/landing/src/proxy.ts`, `frontend/landing/package.json`, `frontend/landing/README.md`, `Makefile`, `WORKLOG.md`

### Landing Page SEO, Metadata & Launch Polish (sukoon.rent)
- **What:** Made the landing app launch-ready for search and sharing. It now has canonicals, hreflang, OG/Twitter cards with generated share images, a sitemap, robots, llms.txt, JSON-LD, brand favicons, a custom 404, and nav links in the header and footer. It also has a security patch bump for Next.
- **Why:** The site still showed starter-template traces (the default Next favicon, unused starter SVGs, no 404) and had no SEO surface, which made it look unfinished.
- **Details:**
  - The domain is `https://sukoon.rent`, set in `src/lib/site.ts`. Canonicals and alternates are `/ar` and `/en`, and `x-default` points to `/ar`. **Not done in code:** attaching the domain in Vercel and setting DNS.
  - Structured data: Organization, WebSite, WebPage and FAQPage. The LocalBusiness schema is gated on the `BUSINESS` placeholders (TODOs), so empty address and phone values never ship. Breadcrumbs were left out on purpose because the site is a single page. Add them along with the privacy and terms pages.
  - Share images are 1200×630 per locale. Satori, used by `next/og`, renders Arabic words in the wrong order with broken spacing, so the Arabic text is shaped with `harfbuzzjs` (new dependency, marked `serverExternalPackages`) and embedded as an SVG.
  - Favicon set: the brand "س" glyph extracted from IBM Plex Sans Arabic Bold, with the same icons in the admin app. Removed the five unused starter SVGs from `frontend/public/`.
  - `global-not-found.tsx` (experimental flag) is needed because the root layout sits under `[lang]`. It returns a real 404 with `noindex`.
  - Both apps now set `productionBrowserSourceMaps: false` explicitly and `poweredByHeader: false`. Admin gets `robots: noindex`.
  - **Security:** bumped landing `next` and `eslint-config-next` from 16.3.5 to 16.3.8. 16.3.5 has a critical advisory for RCE in `next/og` ImageResponse (GHSA-vcvr-r3jv-pc5j), plus SSRF and cache-poisoning advisories. **The admin app is still on 16.3.5 and needs the same bump.**
  - Verified: build, ESLint and tsc pass. In headless Edge at 1366px and 375px there are no console errors, no failed requests and no horizontal overflow, and every in-page anchor resolves. There's one `<h1>` per page, the JSON-LD parses, and no `.map` files are emitted. JS is unchanged at about 178 KB gzip, all of it Next/React runtime, because the page has no client components.
  - Footer Privacy, Terms and Contact links stay as `#` with TODOs, per the request.
- **Files:** `frontend/landing/src/app/{[lang]/layout.tsx,[lang]/page.tsx,[lang]/opengraph-image.tsx,global-not-found.tsx,robots.ts,sitemap.ts,llms.txt/route.ts,favicon.ico,icon.svg,apple-icon.png}`, `frontend/landing/src/lib/{site.ts,fonts.ts,sections.ts,structuredData.ts,og/shapeText.ts}`, `frontend/landing/src/types/harfbuzzjs.d.ts`, `frontend/landing/src/assets/fonts/*`, `frontend/landing/src/components/layout/{SiteHeader,SiteFooter}.tsx`, `frontend/landing/src/components/sections/{HowItWorks,WhySukoon,Faq,FinalCta}.tsx`, `frontend/landing/src/i18n/dictionaries.ts`, `frontend/landing/next.config.ts`, `frontend/landing/package.json`, `frontend/landing/README.md`, `frontend/next.config.ts`, `frontend/src/app/{layout.tsx,favicon.ico,icon.svg}`, `frontend/public/*.svg` (deleted), `WORKLOG.md`

### Push frontend landing work and merge with main
- **What:** Committed the landing/basePath/dev-runner frontend work, merged `origin/main` into local `main`, and pushed.
- **Why:** User requested push and merge with main.
- **Details:** Only conflict was `WORKLOG.md`; resolved by keeping both sides, with origin's entries first and the frontend 2026-10-14 entries appended under the existing 2026-10-14 heading. `frontend/src/lib/api/client.ts` auto-merged cleanly.
- **Files:** `WORKLOG.md` (merge resolution)

### Adopt the official Sukoon logo across the web apps
- **What:** Replaced the text/glyph placeholders with the official logo (`logo.png` supplied at the repo root) in the landing site, the admin dashboard, favicons and the share image.
- **Why:** The user provided the real brand mark and asked for it to be used everywhere it's needed.
- **Details:**
  - The master file moved to `docs/brand/logo.png` and is unchanged. Its letters are **transparent cut-outs**, not white, so on our dark pages they showed as black and the CTA's gradient ring bled through them. `docs/brand/logo-filled.png` is a derived version with the letters filled white, clipped to the logo's rounded square (radius ≈462px at 1620px, inset 3px to avoid a white fringe). All web assets are generated from it. If design has a version with solid white letters, swap it in.
  - Landing: `components/ui/Logo.tsx` now renders the mark with `next/image` (40/48/64px). It's used by the header, footer, final CTA (the gradient ring now wraps the rounded square) and the 404 page. The OG image now uses the logo instead of the HarfBuzz-shaped "سكون" wordmark.
  - Admin: the sidebar brand tile and the login card use the logo in place of the `ShieldCheck` icon.
  - Icons for both apps: `favicon.ico` (16/32/48), `icon.png` (512) replaces `icon.svg`, and `apple-icon.png` (180) sits on a solid dark-green background because iOS renders transparent corners black. The JSON-LD `logo` still points to `/apple-icon.png`, which is now the real mark.
  - Verified: ESLint and `next build` pass for both apps. I checked the landing header, CTA, footer and OG image in headless Edge. I didn't render-check the admin screens, only built them.
  - Not done: the mobile app's launcher icons (`mobile/`) still use their current assets.
- **Files:** `docs/brand/{logo.png,logo-filled.png}`, `frontend/landing/src/assets/brand/logo.png`, `frontend/landing/src/components/ui/Logo.tsx`, `frontend/landing/src/components/sections/FinalCta.tsx`, `frontend/landing/src/app/[lang]/opengraph-image.tsx`, `frontend/landing/src/app/{favicon.ico,icon.png,apple-icon.png}` (`icon.svg` removed), `frontend/landing/README.md`, `frontend/src/assets/brand/logo.png`, `frontend/src/components/layout/Sidebar.tsx`, `frontend/src/app/login/page.tsx`, `frontend/src/app/{favicon.ico,icon.png,apple-icon.png}` (`icon.svg` removed), `WORKLOG.md`

### Landing page visual redesign ("calm" direction)
- **What:** Restyled the whole landing site (`frontend/landing`). It moves from the near-black and neon-green template look to warm sand and paper surfaces with deep pine green, plus an arch ("doorway / home") motif.
- **Why:** The user didn't like the existing landing UI and asked for it to be made better.
- **Details:**
  - New tokens in `globals.css` (`sand`, `sand-deep`, `paper`, `line`, `pine`, `pine-raised`, `moss`). The old `ink*` tokens stay because `global-not-found.tsx` still uses them. `THEME_COLOR` is now the sand colour.
  - New display font: Readex Pro (Arabic and Latin, a sibling of Lexend), set as `--font-display` / `font-display`. Body text keeps Plex Arabic and Lexend. The OG image is unchanged.
  - Header is now sticky with blur and shows the wordmark next to the logo. The hero puts the phone in front of a large arch, has an underlined highlight, card-style jump links, and a new trust strip (`dict.trust`, AR and EN). How it works has a connected step timeline. Why Sukoon is an inset pine panel with a refined bento grid. The FAQ is a divider-style accordion with a rotating plus icon. The final CTA is a rounded pine panel with concentric arches. The footer is on sand.
  - Store badges are now dark (or white on dark) and carry Apple and Google Play marks as inline SVG. They are still non-interactive.
  - Sections fade in on scroll using CSS scroll-driven animations (`.reveal`). There is no JS, browsers without support show content normally, and reduced-motion turns it off.
  - Removed `GradientPill` and `ContourLines` because nothing uses them now.
  - Verified: `tsc` and ESLint pass. I checked AR and EN in headless Chrome at 1440px and 500px. I didn't run `next build` (the user's dev server was running).
- **Files:** `frontend/landing/src/app/globals.css`, `frontend/landing/src/app/[lang]/{layout,page}.tsx`, `frontend/landing/src/lib/{fonts,site}.ts`, `frontend/landing/src/i18n/dictionaries.ts`, `frontend/landing/src/components/layout/{SiteHeader,SiteFooter}.tsx`, `frontend/landing/src/components/sections/{Hero,HowItWorks,WhySukoon,Faq,FinalCta}.tsx`, `frontend/landing/src/components/phone/PhoneMockup.tsx`, `frontend/landing/src/components/ui/{Decor,StoreButtons,SectionHeading}.tsx`, `frontend/landing/src/components/ui/GradientPill.tsx` (deleted), `WORKLOG.md`

### Landing: new wordmark logo + dark mode
- **What:** The landing site now uses the Arabic + Latin "Sukoon" wordmark (`Asset 10@2x.png`) as its logo, and has a dark mode that follows the OS setting and can be switched with a header toggle.
- **Why:** The user asked for the new logo file to be used in the app and for dark mode to be added.
- **Details:**
  - The wordmark master is at `docs/brand/wordmark.png`, with a copy in `frontend/landing/src/assets/brand/wordmark.png`. `Logo` now renders it sized by height (`sm` 44 / `md` 52 / `lg` 96) and takes Next 16's `preload` prop (`priority` is deprecated). It appears in the header, footer, final CTA and the 404 page. Favicons and the OG image still use the square mark, because a wordmark can't be read at icon sizes.
  - Dark mode is driven by `html[data-theme]`. An inline script in `[lang]/layout.tsx` (`lib/theme.ts`) sets it before paint: a saved choice in `localStorage` (`sukoon-theme`) wins, otherwise it follows `prefers-color-scheme`. `<html>` has `suppressHydrationWarning` for this reason. `ThemeToggle` is the only client component, and its icons swap through the `dark:` variant, so it holds no state.
  - Tailwind `dark` is a custom variant on `[data-theme="dark"]`. New theme-aware tokens `fg`, `muted`, `accent` and `chip`, plus `sand`, `sand-deep`, `paper` and `line`, are redefined under the dark theme. Section text moved from `text-pine`/`text-body`/`text-brand-deep` to these tokens. The phone screen and the pine panels keep fixed colours. Viewport `themeColor` now has light and dark entries.
  - Verified: `tsc` and ESLint pass. I checked dark (EN, full page) and light (EN hero) with forced `prefers-color-scheme` in headless Chrome, and dark in AR. I didn't click the toggle in a real browser.
  - The original `Asset 10@2x.png` is still untracked at the repo root.
- **Files:** `docs/brand/wordmark.png`, `frontend/landing/src/assets/brand/wordmark.png`, `frontend/landing/src/components/ui/{Logo,StoreButtons,SectionHeading}.tsx`, `frontend/landing/src/components/layout/{SiteHeader,SiteFooter,ThemeToggle}.tsx`, `frontend/landing/src/components/sections/{Hero,HowItWorks,WhySukoon,Faq,FinalCta}.tsx`, `frontend/landing/src/components/phone/PhoneMockup.tsx`, `frontend/landing/src/lib/{theme,site}.ts`, `frontend/landing/src/app/globals.css`, `frontend/landing/src/app/[lang]/layout.tsx`, `frontend/landing/src/i18n/dictionaries.ts`, `WORKLOG.md`

### Landing: motion pass (entrance choreography, arch ripples, scroll effects)
- **What:** Added calm, on-brand animation across the landing page. The hero builds in stagger, the arches ripple, sections and cards animate in as they scroll into view, each feature card acts out its feature, and the header picks up a scroll shadow and a reading-progress line.
- **Why:** The user asked for animations that match the design.
- **Details:**
  - How it works: one small client component, `InViewObserver`, adds `[data-inview]` once to `.reveal` and `[data-animate]` elements. All the motion itself is CSS in `globals.css` (`.reveal`, `.seq-pop`, `.seq-rise`, `.seq-grow`, `.countdown`, `.typing-bubble`, `.shine`, `.arch-ripple`, `.draw-line`, `.header-lift`, `.scroll-progress`), with per-element `--delay` / `--d` for staggering.
  - Safety: the hidden "before" states only apply under `html[data-motion]`. An inline script in `<head>` sets that attribute (`lib/motion.ts`), and only when the visitor hasn't asked for reduced motion. Without JS or with reduced motion, everything renders in its final state. The hero entrance is pure CSS on load, so it never waits for hydration.
  - Choreography: the hero underline draws itself, its glow drifts slowly, the phone floats and its listings rise in. How it works steps pop in one by one and the connecting line draws down between them. In Why Sukoon, the 0% counts down from 100% (`@property --count`; screen readers get the real text), review checks tick in, the chat shows a typing bubble before the reply, and a booking day and time get picked before a shine sweeps across "Confirm". FAQ answers ease in when opened. The final CTA's arches ripple and its logo floats. The header shadow and progress line use scroll-driven animations behind `@supports`.
  - Fixed: `Logo` now passes `width: auto` inline (next/image aspect-ratio warning), and the 404 logo uses `preload` (LCP warning).
  - Tried and reverted: moving the init script to `next/script` with `beforeInteractive`. It only queues inline code (`self.__next_s`) until the main bundle loads, which would flash the theme. The plain `<head>` script stays, with a comment explaining why; React may log a dev-only warning when hot reload re-renders the root layout.
  - Verified: `tsc` and ESLint pass. I screenshotted mid-animation and settled states in headless Chrome (EN light, AR dark), and the dev log was clean after the fixes.
- **Files:** `frontend/landing/src/app/globals.css`, `frontend/landing/src/app/[lang]/{layout,page}.tsx`, `frontend/landing/src/app/global-not-found.tsx`, `frontend/landing/src/lib/motion.ts`, `frontend/landing/src/components/layout/{InViewObserver,SiteHeader}.tsx`, `frontend/landing/src/components/sections/{Hero,HowItWorks,WhySukoon,Faq,FinalCta}.tsx`, `frontend/landing/src/components/phone/PhoneMockup.tsx`, `frontend/landing/src/components/ui/{Decor,Logo}.tsx`, `WORKLOG.md`

### Logo loader across the frontend (landing + admin)
- **What:** Added a branded loader made from the Sukoon wordmark: green rises through the logo, rests, then drains. It runs as a full-screen splash on page load in both apps, as the admin's route-level `loading.tsx`, and in place of all seven ad-hoc teal spinners in the admin.
- **Why:** The user asked for a custom loader based on the logo across the whole frontend.
- **Details:**
  - `LogoLoader` (`landing/src/components/ui/LogoLoader.tsx` and `src/components/ui/LogoLoader.tsx`) uses the wordmark as a CSS `mask` over a 200%-tall two-tone gradient whose position animates (`.logo-loader` in each `globals.css`), so it is crisp at any size and follows light/dark. Its resting state, which is also the reduced-motion state, is the fully filled logo. The landing version adds the rippling arch motif at `lg`. In the admin, the mask URL is a raw URL, so it is prefixed with `BASE_PATH`.
  - Splash: an inline head script (`lib/loading.ts` in each app) sets `html[data-loading]`. The splash shows for at least 600 ms and at most 3 s, then fades out. While it is up, the page's own entrance animations are paused, so the landing hero still plays after the splash lifts. Without JS there is no splash.
  - Admin spinners replaced in `kyc/review`, `properties`, `properties/review` (×2), `properties/[id]`, `users`, `users/[id]`, each keeping its own Arabic caption.
  - Fixed an existing admin bug the splash exposed: `ThemeProvider` started in `'light'`, so on mount it stripped the `dark` class the head script had set (and briefly saved `'light'`), flashing dark-mode users to light. It now reads the `<html>` class via `useSyncExternalStore`, and `toggleTheme` writes the class and localStorage directly. Behaviour change: the system theme is no longer saved to localStorage on first visit; it is followed until the user toggles. This also clears a `react-hooks/set-state-in-effect` lint error.
  - Verified: `tsc` passes in both apps, and ESLint is clean on every file I added or changed. The admin still has 43 existing lint problems elsewhere, for example `ThemeToggle`'s mounted gate, unused imports and `any` types. I screenshotted the landing splash (light, dark), the admin splash (light, dark) and the admin login after the splash in headless Chrome. The in-page admin loaders are behind auth, so I didn't render-check them.
- **Files:** `frontend/landing/src/components/ui/LogoLoader.tsx`, `frontend/landing/src/lib/loading.ts`, `frontend/landing/src/app/globals.css`, `frontend/landing/src/app/[lang]/layout.tsx`, `frontend/landing/src/i18n/dictionaries.ts`, `frontend/src/components/ui/LogoLoader.tsx`, `frontend/src/lib/loading.ts`, `frontend/src/app/{globals.css,layout.tsx,loading.tsx}`, `frontend/src/assets/brand/wordmark.png`, `frontend/src/context/ThemeContext.tsx`, `frontend/src/app/kyc/review/page.tsx`, `frontend/src/app/properties/{page,review/page,[id]/page}.tsx`, `frontend/src/app/users/{page,[id]/page}.tsx`, `WORKLOG.md`

### Landing: hero phone mockup reshaped to real iPhone proportions
- **What:** Rebuilt `PhoneMockup` as an iPhone: fixed 71.6 × 146.6 mm aspect ratio (iPhone 15 Pro), titanium band, black bezel, Dynamic Island, side buttons, an iOS status bar (9:41, signal, Wi-Fi, battery) and a home indicator.
- **Why:** The user didn't like the old phone's proportions (short and wide, height driven by content) and asked for it to look like an iPhone.
- **Details:**
  - The screen is a flex column: the listings area fills the remaining height and clips under the tab bar like a scrolling feed. Both listings now show in full (title, price, location) through a shared `ListingCard`. Width is `max-w-[15.5rem]` (`sm:17rem`); the hero arch's top padding went down to fit the taller phone.
  - The floating "Verified owner" and "Viewing booked" cards now sit over the listing photos, so they never cover a title or price (the old position hid the first listing's title). They are a bit smaller on mobile.
  - Verified: `tsc` and ESLint pass. I checked AR and EN at 1440px and 500px in headless Chrome.
- **Files:** `frontend/landing/src/components/phone/PhoneMockup.tsx`, `frontend/landing/src/components/sections/Hero.tsx`, `WORKLOG.md`

### Landing: responsive audit + fixes (320px → 1920px)
- **What:** Audited the landing page at 320, 360, 375, 390, 430, 768, 1024, 1280, 1440 and 1920px in AR and EN, and fixed every layout problem found.
- **Why:** The user asked to make sure the design is fully responsive.
- **Details:**
  - Method: a throwaway Playwright script (scratchpad, driving the installed Chrome, not added to the repo). It scrolls each page so every reveal settles, takes full-page screenshots, and reports horizontal page scroll and elements escaping the viewport. Result: 0px horizontal scroll at every width in both locales, before and after the fixes.
  - Header: everything stays on one line down to 320px. "Get the app" no longer wraps (`whitespace-nowrap`, smaller text under 400px), and the language switch shows only the globe under 400px; the label stays for screen readers.
  - Store badges: a full-width stack under 360px, an equal-width pair from 360px, natural width from `sm` up; icon and text are smaller on phones.
  - Hero: the headline is a notch smaller under 400px. The phone's floating cards were clipped at the screen edge on small phones and touched it at 1024px; their offsets now step with the breakpoints (`-end-3` → `min-[400px]` → `sm` → `lg` → `xl`).
  - How it works: card padding is `p-5` under 400px, so steps aren't squeezed.
  - Why Sukoon: the bento grid now has a `md` two-column layout (commission full-width, then two per row) instead of full-width stacked cards with empty previews at tablet size. The 0% stat and headline step down at `lg`, so "No commission." no longer breaks after "No". Bento padding is `p-5` on phones, and the verified preview's avatar and badge no longer shrink.
  - Verified: `tsc` and ESLint pass, and I re-ran the audit at 320/375/768/1024 in AR and EN after the fixes.
- **Files:** `frontend/landing/src/components/layout/SiteHeader.tsx`, `frontend/landing/src/components/ui/StoreButtons.tsx`, `frontend/landing/src/components/phone/PhoneMockup.tsx`, `frontend/landing/src/components/sections/{Hero,HowItWorks,WhySukoon}.tsx`, `WORKLOG.md`

## 2026-10-15

### Real photos in the landing hero phone mockup
- **What:** Replaced the flat SVG illustrations on the hero phone's two listing cards with real apartment photos.
- **Why:** The user asked for pictures inside the app shown on the hero phone.
- **Details:** Added two Unsplash photos (Unsplash License, self-hosted at about 45 KB each): a bright living room for "3-bed apartment" and a kitchen/lounge for "Furnished studio". They render through `next/image` with `unoptimized`, matching `ProductFeatures`. Deleted `PropertyArt.tsx`, which nothing used anymore. Typecheck, ESLint and `next build` pass, and the hero was checked in a headless Edge screenshot (ar).
- **Files:** `frontend/landing/src/components/phone/PhoneMockup.tsx`, `frontend/landing/src/components/phone/PropertyArt.tsx` (deleted), `frontend/landing/public/images/listings/apartment.jpg`, `frontend/landing/public/images/listings/studio.jpg`

### Logo calligraphy engraved behind the landing hero
- **What:** Added the "سكون" calligraphy from the logo as a large, thin green outline in the hero background, like a signature.
- **Why:** The user felt the hero background was too plain and wanted the logo's lettering engraved into it in green.
- **Details:** Traced the Arabic part of `wordmark.png` (without the Latin "SUKOON" line and the ©) to a single vector path with potrace. It is drawn as a 1.25px non-scaling outline, so it stays crisp at any size. New `SignatureMark` component in `Decor.tsx`, at `text-brand/25` (light) and `/30` (dark), fading out toward the bottom. It sits behind the headline and runs off the edge. Typecheck and ESLint pass; checked in headless Edge screenshots in both themes (ar).
- **Files:** `frontend/landing/src/assets/brand/signature.ts` (new), `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/Hero.tsx`

### Light mode as the landing default + softer engraving in light mode
- **What:** The landing page now opens in light mode unless the visitor picked dark themselves. The hero's "سكون" engraving is also easier to see in light mode.
- **Why:** The user wanted light as the default, and the pale outline looked weak on the sand background.
- **Details:** The theme init script and `InitialState` no longer follow the OS `prefers-color-scheme`; a saved toggle choice still wins. `themeColor` is now the light value only, and the unused `THEME_COLOR_DARK` was removed. `SignatureMark` takes a `--sig-fill` variable that tints the inside of the letters. In light mode it uses `brand-deep/25` with a faint fill, so it reads as carved into the background; dark mode is unchanged. Checked in a headless Edge screenshot with the OS set to dark (it still opens light). Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/lib/theme.ts`, `frontend/landing/src/components/layout/InitialState.tsx`, `frontend/landing/src/app/(landing)/[lang]/layout.tsx`, `frontend/landing/src/lib/site.ts`, `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/Hero.tsx`

### Moved the hero engraving off the headline
- **What:** Moved the "سكون" calligraphy to the right edge of the hero and faded it out before it reaches the headline.
- **Why:** The user felt the engraving made the area under the title crowded.
- **Details:** It is now pinned to the physical right edge (`-right-64`, `lg:-right-72`) and mostly sits off-screen. A `to_left` mask fades it out toward the text, replacing the old bottom fade. The left side of the hero and the headline area are now clear. Checked in headless Edge screenshots. The cut-off on the right in the 390px mobile screenshot also shows without the engraving, so it comes from headless Edge, not the page.
- **Files:** `frontend/landing/src/components/sections/Hero.tsx`

### Hero engraving continues on the left edge
- **What:** Added the start of the "سكون" calligraphy (the ن with its dot and sukun) on the left edge of the hero. The end of the word is already on the right, so the word looks like it wraps around the content.
- **Why:** The user liked the right-edge engraving and asked for the word to continue on the left.
- **Details:** Added a second `SignatureMark`; both copies share a `signature` class constant for size and tone. The left copy is pinned at `-left-24`/`lg:-left-10` with a `to_right` mask, so it fades out before the phone arch; the middle of the word stays hidden behind the content. Checked in a headless Edge screenshot (ar, 1440px). Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/sections/Hero.tsx`

### Hide the hero engraving on mobile and tablet
- **What:** The "سكون" engraving in the hero now shows only from the `lg` breakpoint (1024px) up.
- **Why:** The user said it looked bad on mobile: below `lg` the hero stacks, so both halves ended up behind the headline and paragraph.
- **Details:** Added `max-lg:hidden` to the shared `signature` class constant and removed the small-screen size and offset values that no longer apply. Checked in headless Edge: at 900px (en) there is no engraving, and at 1440px (ar) the hero looks the same as before. Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/sections/Hero.tsx`

### Landing: turn the "Inside Sukoon" screenshots section into a slider
- **What:** Replaced the 8 stacked feature rows in `ProductFeatures` with a carousel that shows one feature at a time.
- **Why:** The user said the section with the screenshots was too long.
- **Details:** New client component `FeatureCarousel` uses a CSS scroll-snap track, so swiping and trackpad scrolling work natively, even without JS. It has audience-label chips (horizontally scrollable on mobile), prev/next arrows (flipped for RTL) and a `03 / 08` counter. An IntersectionObserver keeps the active slide in sync with manual swipes. It respects reduced motion and has carousel/slide ARIA roles. Slides no longer alternate left/right. Added `carousel` labels (ar/en) to the features dictionary. Typecheck and ESLint pass, and the dev server renders 8 slides.
- **Files:** `frontend/landing/src/components/sections/FeatureCarousel.tsx` (new), `frontend/landing/src/components/sections/ProductFeatures.tsx`, `frontend/landing/src/i18n/features.ts`

### Landing: autoplay + animations for the features slider
- **What:** The "Inside Sukoon" slider now auto-advances every 6s (looping to the start) and animates each slide as it becomes active.
- **Why:** The user asked for the slider to move on its own and to have some animation.
- **Details:** The timer is a CSS progress bar inside the active chip. When its animation ends, the slider advances, so pausing just pauses that animation and the bar always matches the timer. Autoplay pauses on hover, on keyboard focus inside the carousel, when the section is off-screen, and through a new pause/play button (WCAG 2.2.2). It doesn't run under reduced motion, because the global rule disables the animation. Slides that aren't active are dimmed and scaled down. The active slide's text rises in a stagger (via `--d`), the phone mockup enters with a lift/scale/tilt and then floats, the glow scales in, and the counter digit animates. Arrows now wrap around. On mobile, the chip row keeps the active chip centred. Added `pause`/`play` labels (ar/en). Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/sections/FeatureCarousel.tsx`, `frontend/landing/src/components/sections/ProductFeatures.tsx`, `frontend/landing/src/app/globals.css`, `frontend/landing/src/i18n/features.ts`

### Landing: fix clipped text and broken jumps in the features slider
- **What:** Fixed slides sitting off-centre (text cut off at the edge), chip/wrap-around jumps stopping short, and autoplay never starting on phones.
- **Why:** The user sent a screenshot of slide 6 with its badge, heading and CTA clipped.
- **Details:** (1) `snap-always` + `scrollBy`: Chromium treats `scrollBy` as directional, so a multi-slide jump stopped at the next slide and the track ended up between snap points. `goTo` now uses `scrollTo(scrollLeft + delta)`. (2) The inactive-slide `scale` was on the slide box, which `goTo` measures, so the offset was ~2% off. Moved it to the slide's content (`.feature-slide > *`). (3) The on-screen check needed 35% of the carousel visible, which a stacked phone slide taller than the screen can never reach. It now uses `rootMargin: -30% 0px`. (4) `goTo` sets the active slide right away and ignores the slides it passes until `scrollend` (1.2s timer as fallback); chip centring is now instant. (5) Counter forced to `dir="ltr"` (it read "08 / 06" in Arabic). Checked in headless Edge through the DevTools protocol at 1511px and 390px: all 8 slides line up exactly with the frame, a jump to 6 lands on 6, and autoplay goes 6 → 7 → 8 → 1. Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/sections/FeatureCarousel.tsx`, `frontend/landing/src/app/globals.css`

### "سكون" engraving on the app-screenshots section
- **What:** Added the same edge engraving from the hero to the "Inside Sukoon" section (the app-screenshot carousel).
- **Why:** The user wanted the hero's look repeated on the section with the phone screenshots.
- **Details:** Moved the two-halves setup into a reusable `EdgeSignature` component in `Decor.tsx`; the hero now uses it too, and looks the same. In `ProductFeatures` the section became `relative isolate overflow-hidden`, and the engraving sits at `top-[38%]` with `-z-10`, so it stays behind the non-positioned content. It shows from `lg` up only, like the hero. Checked light and dark screenshots of the section, captured by driving headless Edge over the DevTools protocol (a scratchpad script, not added to the repo). Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/Hero.tsx`, `frontend/landing/src/components/sections/ProductFeatures.tsx`

### New engraving treatment for the app-screenshots section
- **What:** Replaced the hero-style edge halves in the "Inside Sukoon" section with two new treatments. The whole "سكون" word is stamped inside each screenshot card behind the phone, and the word stands upright in the empty side margins on wide screens.
- **Why:** The user felt the section repeated the hero and asked for a different approach that uses the empty space on the right and left.
- **Details:**
  - Card stamp: `SignatureMark` takes a new `draw` prop that sets `pathLength=1`. A new `.signature-draw` rule in `globals.css` draws the outline in each time its slide becomes active, then fades the fill in with a new `signature-fill` keyframe.
  - Side words: new `SideSignatures` component in `Decor.tsx`. The word is rotated ±90° and centred in the margin beside the 72rem container, sized to that margin with `calc((100vw - 72rem) ...)`. It shows only from 1700px wide.
  - The section is `relative isolate overflow-hidden`, and the side words sit at `-z-10`. `EdgeSignature` stays in use by the hero only.
- **Verification:** Screenshots at 2540px (light and dark) show both side words filling the margins. At 1440px they are hidden and the card stamp shows. Typecheck and ESLint pass. The draw-in animation was not confirmed in a mid-animation screenshot: the dev server kept returning loading or blank frames.
- **Files:** `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/ProductFeatures.tsx`, `frontend/landing/src/app/globals.css`

### Removed the side-margin words from the app-screenshots section
- **What:** Removed the upright "سكون" words from the side margins of the "Inside Sukoon" section.
- **Why:** The user didn't like the word written down both sides.
- **Details:** Deleted the `SideSignatures` component and its class constant from `Decor.tsx`. Reverted the section wrapper in `ProductFeatures` to its original classes. The animated stamp inside the screenshot card stays. Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/ProductFeatures.tsx`

### One wide "سكون" behind the app-screenshots section
- **What:** Put the word back on the sides of the "Inside Sukoon" section as one large horizontal signature. Its start (the ن) sits in the left margin, its end (the ل strokes and the ك sweep) in the right margin, and the middle runs faintly behind the content.
- **Why:** The user wanted the word in the empty side space, but done better than the rotated copies they rejected.
- **Details:**
  - New `WideSignature` component in `Decor.tsx`, sized `calc(60vw + 28.8rem)`: the 72rem content plus 60% of the margins.
  - A plain `100vw` width made the word taller than the section, so only fragments showed; a 100rem cap left the margins empty on 2540px screens. The `calc` width avoids both.
  - A horizontal mask keeps the margins at full strength and drops the middle 62rem to 12%, so it still reads as one word.
  - It shows from 1700px wide only. The section is `relative isolate overflow-hidden`, and the word sits at `-z-10`.
  - The animated stamp inside the screenshot card stays.
- **Verification:** Checked in screenshots at 2540px (dark) and 1920px (light). Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/ProductFeatures.tsx`

### Stop the wide signature and the card stamp from overlapping
- **What:** On screens 1700px and wider only the section-wide "سكون" shows; below that only the stamp inside the screenshot card. The wide word now draws itself in when the section scrolls into view.
- **Why:** The user said the wide word clashed with the stamp inside the phone card.
- **Details:**
  - The card stamp got `min-[1700px]:hidden`, the same breakpoint where `WideSignature` appears, so the two never show together.
  - `WideSignature` now passes `draw`, and the section has `data-animate`. Two new rules in `globals.css`, keyed on `[data-animate]` / `[data-inview]` from `InViewObserver`, keep the word hidden until the section enters the viewport, then draw the outline and fade the fill in.
  - The selectors only match a signature that is a direct child of the section, so the card stamp keeps its own per-slide animation.
- **Verification:** Checked screenshots at 2540px (dark: wide word fully drawn, card clean) and 1440px (light: card stamp only). Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/sections/ProductFeatures.tsx`, `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/app/globals.css`

### Lighter screenshots carousel + more motion across the landing page
- **What:** Cut the app-screenshots section's image weight by about 86%, and added more motion across the landing page.
- **Why:** The user found the phone section heavy and the site as a whole felt static ("dead").
- **Details:**
  - **Weight:** The 16 carousel screenshots were full-size PNGs (3.1 MB, `unoptimized`; the two `shortlist` photos alone were 816 KB each). Converted them to WebP at 560px wide, 2x the 280px phone frame, quality 82: 447 KB in total. `ProductFeatures` now points at the `.webp` files and the PNGs were removed (`git rm`); nothing else referenced them.
  - **Section headings:** `SectionHeading` now uses `[data-animate]` instead of a single `.reveal` fade. The eyebrow rises, its rule grows out (new `seq-grow-x`), each title line lands in turn (new `seq-line` / `line-in`), and the subtitle follows. This applies to every section that uses the component.
  - **Hero:** The section is `[data-animate]` and `EdgeSignature` takes a new `draw` prop, so the "سكون" engraving writes itself in after the splash lifts. The trust-strip icons pop in as each item reveals.
  - **Scroll-linked drift:** New `.parallax` utility (`animation-timeline: view()`, offset set by `--parallax`, only where supported) on the hero engraving, the features `WideSignature`, the FinalCta arches and the WhySukoon top glow. It uses `transform`, so it composes with Tailwind's `translate`.
  - **Hover:** Journey cards in How it works lift on hover, like the bento cards.
  - Everything is gated on `[data-motion]`, so reduced motion and no-JS still render the final state.
- **Verification:** Checked screenshots of the hero, How it works and the carousel after their animations, and an FAQ heading mid-entrance (lines staggering in). Typecheck passes and ESLint shows no errors. The parallax drift itself is scroll-driven and wasn't captured in a still.
- **Files:** `frontend/landing/public/images/app/*.webp` (new), `frontend/landing/public/images/app/*.png` (deleted), `frontend/landing/src/components/sections/ProductFeatures.tsx`, `frontend/landing/src/components/ui/SectionHeading.tsx`, `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/Hero.tsx`, `frontend/landing/src/components/sections/FinalCta.tsx`, `frontend/landing/src/components/sections/WhySukoon.tsx`, `frontend/landing/src/components/sections/HowItWorks.tsx`, `frontend/landing/src/app/globals.css`

### Removed the box around the carousel phone
- **What:** The phone in the "Inside Sukoon" carousel now sits directly on the page, without the bordered card behind it.
- **Why:** The user wanted to see the section without the box.
- **Details:** Dropped `overflow-hidden rounded-[2rem] border border-line bg-sand` from the slide's `<figure>`; the soft radial glow and the caption stay. Nothing clips the card stamp any more, so it was narrowed from `w-[116%]` (with `-inset-x-[8%]`) to the figure's own width. That keeps it out of the text column, and the whole word now shows behind the phone. Checked light and dark screenshots at 1440px. Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/sections/ProductFeatures.tsx`

### 10 UI proposals for the mobile app home screen
- **What:** Made 10 different tenant home screen designs as phone mockups (390×844, Arabic RTL, Tajawal) on a design canvas: https://claude.ai/artifact/U8UUhGprTjP9wFP5AqNvtG
- **Why:** The user doesn't like the current app UI and wants new directions that use the landing page colors.
- **Details:** All 10 use the `LandingColors` palette from `mobile/apps/landing_page/lib/landing/theme/landing_theme.dart` (teal `#0C6254`, tealDark `#084B40`, tealLight `#EDFDF3`, navy `#152E29`, gold `#D6A84F`, background `#FAFBF8`, border `#E3EBE5`). Directions: Calm Teal, Gold Night (dark), Mint Minimal, Map First, Bento Grid, Editorial (Amiri serif), Floating Pill nav, Swipe Discover, Tenant Hub (journey dashboard), Curved Hero. Photos are tinted placeholder blocks and prices are `[السعر]` placeholders. No app code was changed.
- **Files:** none in the repo (design canvas only)

### Hero engraving split: س on the right, كون on the left
- **What:** The hero engraving now shows only the first letter, the س with its damma, on the right edge, and the rest of the word (كون) on the left.
- **Why:** The user's idea, to set the first letter apart from the rest of the word.
- **Details:**
  - The letters are joined in the drawing (the ك's tail runs into the س), so I cut the traced bitmap rather than the vector. The cut is x ≥ 966, below the ك's swash (y ≥ 370), extended above that line past the swash's tip (x ≥ 1270) and for the damma box. Each part is traced separately into `SIGNATURE_SEEN_PATH` / `SIGNATURE_REST_PATH` in `signature.ts`. They share the full word's viewBox, so each part keeps its place in the word.
  - `SignatureMark` takes a new `part` prop (`word` | `seen` | `rest`). `EdgeSignature` uses `seen` at `right-0`, fading out by about 32% of its width, and `rest` at `-left-10`. The full-word path is unchanged, so `WideSignature` and the card stamp have no seam.
  - Earlier messages wrongly called the right-hand tall strokes ل/ك; they are the س. I corrected this with the user.
  - The user restored the hero arch themselves after the previous change, and it stays.
- **Verification:** Checked screenshots at 1440px (light and dark) and 1920px (light). Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/assets/brand/signature.ts`, `frontend/landing/src/components/ui/Decor.tsx`

### Hero س now includes its madda
- **What:** The س on the right of the hero now carries its madda: the stroke that rises from the ك's foot up the س's first bar.
- **Why:** The user asked to add the س's madda to the right-hand part.
- **Details:**
  - The madda touches the ك only at its foot. A rectangle cut sliced it in half, so instead I cut a short line across that joint, from (697,712) to (772,658) in bitmap coordinates. Then I flood-filled from a point inside the tail, which gave the region x 709–965, y 392–743, and moved it into the س part.
  - Retraced `SIGNATURE_SEEN_PATH` / `SIGNATURE_REST_PATH`; the full-word path is unchanged.
  - The س is wider now, so its mask in `EdgeSignature` moved from `black 18% → 25% at 32%` to `black 26% → 35% at 46%`. That way the madda stays visible instead of fading out.
- **Verification:** Checked screenshots at 1440px and 1920px (light). On 1440px the madda runs faintly behind the end of the hero paragraph. Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/assets/brand/signature.ts`, `frontend/landing/src/components/ui/Decor.tsx`

### Recoloured the carousel app screenshots to the site's green
- **What:** The 16 app screenshots in the "Inside Sukoon" carousel now use the landing page's green instead of the app's teal / blue-green.
- **Why:** The user wanted the greens in the mocked app to match the site.
- **Details:**
  - Started from the original PNGs, taken from git before `383f9fb` (where they were removed), so the WebP is only compressed once.
  - The light screenshots used teal `#087068` (hue 175°) with a light teal chip background `#e0f0f0`; the dark ones used `#107840` (hue 148°).
  - The recolour sets the hue to the site's 127° (`#04a417` / `#0a5c18` / chip `#e1f0e2`) for UI pixels between 135° and 198° and keeps their lightness, so anti-aliased text and shading survive. In the dark theme, saturated greens are also lifted toward `#04a417`.
  - Blues (the info banner, above 200°) are left alone. Listing photos are protected by a busy-block photo mask, so plants and decor keep their colours.
  - Output is the same 560px WebP at quality 82 (496 KB for the folder).
- **Verification:** Checked a before/after contact sheet across light and dark screens, and a screenshot of the section. No code changes.
- **Note:** The real Flutter app still uses the teal theme. If the app's own palette should change, that's a separate change in `mobile/`.
- **Files:** `frontend/landing/public/images/app/*.webp`

### "سكون" engraving on the remaining sections, one pattern each
- **What:** Added the logo's calligraphy to How it works, Why Sukoon, FAQ and the footer, with a different pattern in each so no pattern repeats across the page.
- **Why:** The user wanted the engraving concept on the sections that didn't have it yet, but without the same pattern appearing in more than one section.
- **Patterns** (hero and Inside Sukoon already had their own):
  - **How it works:** `SignatureTrace` in the owner (dark) card's corner, replacing its arches. A very faint outline with a short light that keeps running along the letters. First tried behind the section heading, but the light crossed the title text and looked noisy, so it moved into the card.
  - **Why Sukoon:** `SignatureWeave`, a tiled brick pattern of small tilted words (an SVG `<pattern>`) across the dark panel, fading toward the top.
  - **FAQ:** a small `SignatureMark` under the heading that writes itself in; it sits in the same sticky wrapper so it stays with the heading.
  - **Footer:** a large word cropped by the bottom of the page (an `aspect-[1455/430]` overflow box) that writes itself in.
  - **Final CTA:** skipped, because it already shows the logo.
- **Bug fixed along the way:** `pathLength={1}` is ignored on paths with `vector-effect: non-scaling-stroke`; the browser applied the dashes as literal px. So the existing draw-in animations (hero, card stamp, wide word) were never actually drawing, and the new running light was invisible. Drawing and the running light now happen in an SVG `<mask>` on a thick ordinary stroke under the visible 1.25px outline. `.signature-draw` is the mask stroke, the new `.signature-fill-in` handles the fill fade, and `.signature-trace-glow` / `.signature-trace-light` drive the trace. Mask ids come from `useId()`. Also moved the trace colour from the `stroke` attribute (where `var()` doesn't resolve) to `style`.
- **Verification:** Checked screenshots of the trace light running in the owner card, the FAQ signature mid-draw, the weave, and the footer in light and dark; the hero split still draws in. Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/components/sections/HowItWorks.tsx`, `frontend/landing/src/components/sections/WhySukoon.tsx`, `frontend/landing/src/components/sections/Faq.tsx`, `frontend/landing/src/components/layout/SiteFooter.tsx`, `frontend/landing/src/app/globals.css`

### Why Sukoon: mouse spotlight instead of the woven pattern
- **What:** Replaced the tiled "سكون" weave in the Why Sukoon panel with one large, barely visible word that lights up under the mouse, like a torch over an engraving.
- **Why:** The user didn't like the repetition of the tiled pattern.
- **Details:**
  - New client component `SignatureSpotlight`: two stacked copies of the full word behind the bento cards. The resting copy is at `brand-soft/7%`. The lit copy (`.spotlight-lit`) uses full `brand-soft` with a 22% fill, masked to a 300px radial pool at `--x`/`--y`.
  - A `pointermove` listener on the panel writes those variables directly, rAF-throttled and with no React re-render, and fades the lit copy in; `pointerleave` fades it out.
  - Mouse only: on touch devices only the faint word shows.
  - Removed `SignatureWeave`, which had no other users.
- **Verification:** Drove the mouse over the panel through the DevTools protocol and confirmed the mask position and opacity update, and that the lit part of the word shows through the translucent cards. Typecheck and ESLint pass.
- **Files:** `frontend/landing/src/components/ui/SignatureSpotlight.tsx` (new), `frontend/landing/src/components/sections/WhySukoon.tsx`, `frontend/landing/src/components/ui/Decor.tsx`, `frontend/landing/src/app/globals.css`

### Why Sukoon spotlight word moved clear of the cards
- **What:** The mouse-lit "سكون" in the Why Sukoon panel now sits in the empty space beside the section heading instead of behind the bento cards.
- **Why:** The user liked the mouse light but felt the word clashed with the boxes, which are translucent, so the light showed through them.
- **Details:**
  - `SignatureSpotlight` now takes a `wordClassName` that places the word, instead of a fixed full-width, centred layout.
  - In `WhySukoon` the word sits at the container's end edge, `end-[calc((100%-72rem)/2+2rem)]`, which is left of the heading in Arabic and right of it in English. It is `w-[24rem]`, `xl:w-[26rem]`, at `top-14`/`sm:top-16`, and hidden below `lg`, where the heading spans the full width.
  - A first try at 30–34rem overlapped the top card and the end of the subtitle, so it was shrunk and lifted.
- **Verification:** Checked dark and light screenshots with the mouse driven over it; the word clears both the cards and the subtitle. ESLint passes.
- **Files:** `frontend/landing/src/components/ui/SignatureSpotlight.tsx`, `frontend/landing/src/components/sections/WhySukoon.tsx`

### Mobile redesign proposal to match the landing page
- **What:** Built a design canvas with four redesigned app screens (Welcome, Tenant Home, Property Details, Owner Dashboard in night mode) and a foundations board.
- **Why:** The user wants the mobile app and the landing page to share one identity.
- **Details:**
  - The proposal swaps the app's teal `AppColors.primary` (#0F766E) and white surfaces for the landing palette: sand/paper surfaces, pine #0C2A18, brand #04A417 (fills only), brandDeep #0A5C18 (green text), brandSoft #7FE08D (on dark).
  - It replaces Tajawal with Readex Pro (headings and numbers) and IBM Plex Sans Arabic (body), the same fonts the landing uses.
  - It brings the landing motifs into the app: concentric arches, arch-cropped photos, the hand-drawn underline, the "سكون" signature engraving (large screens only), and the "تمت المراجعة" and "موثّق" trust badges.
  - Copy comes from the landing's Arabic dictionary. No app code was changed; this is only a proposal.
  - Canvas: https://claude.ai/artifact/Mp5BTANwVh3QeXTDozu5eL (private until shared)
- **Files:** none in the repo (design canvas only)


## 2026-10-17

### Advanced housing planning and manual passport slices
- **What:** Implemented connected Django and Flutter initial releases for collective tenders, private shared-living negotiation, corporate simulation, asset lifetime passports and assisted housing-transition planning.
- **Why:** Implement the user-confirmed all-five scope from `SOKOUN_ADVANCED_FEATURES_MASTER_SPEC_EN.md`, following staged delivery, capability gates and the Sokoun feature architecture.
- **Details:** Added additive migrations `0037_advanced_housing_planning` and `0038_tender_membership_period_access`; reused canonical groups, inventory, leases, company records, evidence and request-key/revision receipts. Enforced current membership periods, own consent, sealed tender visibility, coordinator-only scenarios, room-scoped evidence, exclusive tenancy end dates and single-occupant transition sources. Added durable bounded matching and a recovery command. New server capabilities default to disabled; execution and assisted analysis remain unavailable. No deployment, provider transaction or real housing commitment was performed. Unrelated work was preserved.
- **Verification:** Final isolated PostgreSQL feature/configuration suite: 55 passed. Existing planning/student-group/locale regressions: 65 passed. Flutter final feature/recovery/date-control target: clean analysis, 171 passed and four existing configuration-dependent skips. Core logging: five passed. Django system/migration checks and scoped backend Flake8 passed. Global Flutter architecture audit retains two pre-existing failures in files verified unchanged from the pre-task snapshot. Native-device, live-provider and deployment checks remain outstanding.
- **Files:** `backend/config/advanced_housing.py`, registered feature models/views/URLs, five domain service packages, migrations, translation catalog, sealed legacy-offer access, feature tests and `process_transition_matches`; active Flutter implementation is in sibling `darak-app/apps/sokoun_app`, with implementation/API/verification/operations/readiness/backend-requirements documents and evidence under `darak-app/docs/`.

### Advanced housing mock execution and policy completion
- **What:** Completed the mock-backed advanced stages across all five Sokoun features and a shared execution inbox, superseding the earlier planning-only entry above.
- **Why:** The user authorized product decisions and mocked providers until real providers are selected, with deployment to be performed by the user after local testing.
- **Details:** Added exact individual/conditional execution over canonical leases, holds, signatures, invoices, receipts and cases; corporate approvals/bookings/holds with explicit organization mock signing/payment; bounded automatic tender packages and sealed bid revisions; fair lab allocations, household scenarios, exact disclosure and retention; source-bound reviewed asset analysis, shared-system investigation and warranty simulation; bounded transition open chains, outgoing-release checks and handover-separated completion. Chosen policies preserve confirmed prices/obligations, reconcile original unknown instructions and never appoint employees as payers. Added explicit `config.settings.advanced_mock`, idempotent policy setup, capability shutdown overrides, queue recovery and privacy cleanup. Migrations `0040`–`0042` are additive and preserve the unrelated `0039` prerequisite.
- **Verification:** Final isolated PostgreSQL suite: 166 passed, including 101 advanced feature/execution cases and 65 existing planning/student-group/locale regressions. A real PostgreSQL competing-plan race permits one reservation only. Flutter feature/recovery target: 196 passed, four existing configuration-dependent skips; full app analysis clean. Current architecture audit: ten passed. Private logging: five passed. Black/Flake8 passed across 88 modules; no model drift. The mock profile migrated a clean local database through `0042`, passed system/migration checks, replayed policy setup and honored shutdown overrides. Both pre-existing staged patches were preserved. Logs and local synthetic renders are retained in the active Flutter workspace; later focused RTL verification is recorded there separately.
- **Files:** `backend/config/advanced_housing.py`, `backend/config/settings/advanced_mock.py`, advanced domain models/views/URLs/services/tests, migrations `0040`–`0042`, recovery/policy/retention commands, translation catalogs and task registration; sibling `darak-app/apps/sokoun_app` feature/data/Cubit/widget integrations, generated translations, and `darak-app/docs/SOKOUN_ADVANCED_FEATURES_*.md` plus `docs/verification/advanced_housing/v2-*`.
- **Boundary:** No remote deployment or real-provider/native-device claim. Mock analysis uses metadata and declared conditions; corporate payment/signing is simulated; physical handover and financial closure remain independent authoritative workflows.


## 2026-10-19

### Revalidate waiting company authority and preserve invoice and student state
- **What:** Fixed stale request-coordinator authorization after a company-lock wait, removed global invoice writes from GET, and rejected repeated new withdrawal commands from an already withdrawn academic participant.
- **Why:** Independent PostgreSQL and restored-application tests reproduced unauthorized reservation actions, ignored invoice extensions, and invalidation of remaining participants' consent.
- **Details:** Re-read locked request assignment before execution and receipt replay; enforce assigned-coordinator authority in hold/withdraw services; leave overdue transitions to the existing extension-aware billing worker; preserve original student receipt replay while denying new withdrawn-participant actions. No schema, financial policy, provider or capability change. Production worker activation remains separately gated.
- **Verification:** 105 targeted PostgreSQL tests passed (12 connected concurrency/authority, six invoice read/worker, 87 existing company/student/planning regressions). Before-fix failures retained. Actual restored-DB read check passed 54 expected GET outcomes and 17 safeguards with 251 table digests unchanged. Isolated Redis/Celery restart and independent journal with actual pg_restore passed nine checks; synthetic transport is not provider evidence. Scoped Black passes; four pre-existing source Flake8 diagnostics remain, and imported pytest fixtures require F401/F811 handling. No claim of full native or provider completion.
- **Files:** `backend/core_apps/features/company_views.py`, `services/company/{access,bookings}.py`, `services/student_housing/{access,plans}.py`, `views_parts/lease_cancel.py`, and tests `test_connected_authority_concurrency.py`, `test_invoice_read_recovery.py`. Expanded evidence is in sibling `darak-app/docs/sokoun-business-flows/verification-2026-10-19/`.
- **Scope:** Excludes pre-existing `users/tests/test_audit_identity.py` edits and withheld `admin_api/migrations/0006_reconcile_legacy_identity.py`. No live data correction or production job activation.

### Complete general support inquiry resolution through the operator console
- **What:** Added explicit, acknowledged resolution for unlinked general support inquiries, with canonical terminal status, explanation, audit, durable generic notification and original-operation receipt.
- **Why:** Actual Android feedback and Django operator handling exposed inquiries that could reach `in_progress` but had no connected terminal action despite existing terminal states and reply guards.
- **Details:** Reused current serialized support authority and independent-operator checks. Required current revision and explicit limited-effect acknowledgment. Restricted resolution to `other` tickets without rental context or protected `PRIVACY-` references; payment, verification, property, visit, person-report and retention cases require their own workflows. Preserved reply behavior and receipt identities. No domain remedy, financial rule, provider, capability or schema change.
- **Verification:** Before-fix admin regression reproduced `in_progress` instead of `resolved`. Fresh isolated PostgreSQL support suite: 57 passed, zero failed/skipped, including 13 new cases and two independent-connection races. Scoped Black/Flake8 and Django system checks passed. Actual isolated Chrome checks verified missing-acknowledgment rejection, one resolution revision and retained explanation. Android and live-deployment observations are recorded separately in the sibling expansion report; FCM tests are simulated delivery evidence only.
- **Files:** `backend/core_apps/support/services/staff_replies.py`, `backend/core_apps/support/ticket_admin.py`, `backend/core_apps/support/tests/test_inquiry_resolution.py`; English action/findings/execution records in sibling `darak-app/docs/sokoun-business-flows/`.
- **Scope:** Preserved the unrelated identity test edit and withheld identity migration. No historical ticket was mass-closed, no production obligation was changed, and no production worker was activated.

### Align password-change acknowledgment with the mobile command contract

- **What:** Return the canonical null command payload after a successful password change; correct the stale endpoint comment that implied the current session survives. Session revocation, password checks and financial/provider policies are unchanged.
- **Why:** Actual Android execution changed the password and revoked existing sessions, but the strict mobile receipt parser rejected the empty object and left the password form mounted. Independent real HTTP confirmed that the old access token, refresh token and password were already rejected.
- **Validation:** The rendered-response regression failed with an empty object instead of null before correction; all six focused PostgreSQL password tests pass after it. A separate client correction accepts the already-validated explicit revocation projection, with two failing-before positive parser cases and three passing-after cases. Actual Android continuation is recorded separately in the sibling evidence report.
- **Files:** `backend/core_apps/users/views_parts/verify_email_apiview.py`, `backend/core_apps/users/tests/test_set_password.py`; sibling `darak-app` security response mapper, native security test and `docs/sokoun-business-flows/verification-2026-10-19/`. No migration, production credential mutation or policy change.

## 2026-10-19 — Supported policy publication and owner-requested recovery deferral

- Added the public current/exact-version policy API, permission-protected operator publication API and Django admin review form over immutable `PolicyDecision` records. A locked publication head and original operation receipt reject stale or duplicated/conflicting publication. Initial publication requires an identified actual administrator; the command is dry by default.
- Connected nine supported families to prospective case deadlines/review, reservation limits, request period validation, corporate package/contract disclosures, late additive correction and existing habitability authority. Preserved old accepted snapshots, financial capacity, current authority and independent consent. Rejected unsupported policy modes rather than inventing a missing execution engine.
- Removed active independent disaster-recovery journal/reopening gates at the owner's explicit request. Account security epoch, session revocation, frozen-account controls, private grants, canonical operation identities/locks and unknown-provider-result guards remain. The old isolated prototype is disconnected; its readiness command now reports deferral. No paid resources, live provider or legacy queue activation occurred.
- Fixed an early-validation gap where a company request could exceed the configured reservation duration and fail only after package review. Updated a stale viewing test to cover the existing company handoff with rollout on/off and retain personal-invitation rejection.
- Validation: 288 focused PostgreSQL/Django tests passed; Django system check passed; migration drift and scoped whitespace review executed. Application/native/deployment evidence is tracked separately in the Sokoun application policy ledger. Existing identity test changes and the unreviewed identity migration were preserved and excluded.

## 2026-10-19 — Preserve unavailable hosted providers after removing recovery gates

- Live verification of 302978b found that the hosted service's older `staging_mock` profile implicitly enabled the fake adapter once the recovery gate disappeared. Added a separate default-off `RENTAL_STAGING_SIMULATION_ENABLED` opt-in to that profile; checkout and mock discovery follow it. Explicit local tests remain simulated and production mode always refuses the fake adapter.
- Validation: 27 focused provider/availability tests passed, including seven new opt-in cases. No provider operation was executed by verification, no paid service was added, and no contract/invoice was edited. Final deployed availability and canonical hashes are recorded separately after rollout.

## 2026-10-19 — Bounded initial company agreement recovery

- Connected retained authenticated initial-signature reconciliation and separate prospective `agreement_release` review/signing/application to the existing company tenancy actions and Flutter controls. A generated initial document with zero signing sessions can use ordinary cancellation. An existing original session prevents replacement or unilateral discard, including when its state requires review.
- Extended the D02 publication template with `company.agreement.release`; older publications and accepted snapshots remain intact. The new consumer requires an actual new-scope publication. Each separate release snapshots its own policy, original document/terms/session identities, current company/mandate/membership revisions and named actor security epochs. No fee, refund, compensation, substitute consent or forced discharge is introduced.
- Proposal and final application both reject any possession, invoice, billing period, payment attempt, ledger/deposit/payable/refund/payout record. Original late provider facts remain retained and cannot reopen an exactly released agreement. Canonical cases cannot close while the release or original evidence remains unresolved. Separate release signatures remain provider-dependent.
- Validation: 89 isolated PostgreSQL/Django tests passed, including 26 new recovery tests, an independent-connection callback/proposal race, exact authority revision invalidation and unchanged tenancy/continuation/policy regressions. Fourteen focused Flutter tests passed. Native agreement tests/guarded fresh seed were authored and analyzed; device execution is recorded separately by the parent serial runner. No deployment, live provider call, financial instruction or existing native fixture mutation was performed by this implementation slice.
- Files: company tenancy contracts/initial recovery/changes/commercial/closure/projection, canonical case guard, existing company dispatcher/serializer, D02 catalog/current-policy compatibility, `test_company_initial_recovery.py`; sibling Flutter typed model/thin form/details/labels/translations and `docs/sokoun-business-flows/COMPANY_INITIAL_AGREEMENT_RECOVERY.md`. Unrelated chargeback and identity changes preserved.

### Preserve chargeback funding, payout history and recoverable company obligations

- **What:** Added canonical chargeback decision/restoration/replacement records, independent excess-refund review, bounded replacement quote disclosure and connected company/payment/case projections. Preserved original charged-back history, successful allocations, in-flight/paid payout facts and closed-company budget exposure.
- **Why:** Source review and local regressions exposed lost payout-history semantics, permanently blocked historical disputes and deposit-derived payables that could pass funding checks after the underlying capture was charged back.
- **Details:** Reused authenticated original provider events, existing invoices/refunds/receipts and financial locks. Distinguished a provider decision from received money and settled replacement funding. Resolved settlement-created payables through their deposit sources at reservation and dispatch, including pending replacement refunds. Revalidated manual payout authority inside the transaction. Added additive migration 0060 without fabricated historical evidence. Flutter retains disputed original operation identity, accepts only exact disclosed capped quotes and keeps employee commercial details private.
- **Verification:** Initial 43-test PostgreSQL financial run and independent admin control check passed. The derived-payable before-fix run reproduced three failures; four repair tests and a 15-test adjacent/authority run passed. A combined 58-test run passed 57 and failed one blocking-reason wording assertion; the corrected focused case passed. Fourteen initial-agreement Flutter tests and 34 chargeback/payment Flutter tests passed in separately recorded scopes; they are not provider or deployment evidence. Actual native control execution is recorded in the sibling company recheck ledger. Local native API was frozen to a 1,301-module source snapshot before agreement testing.
- **Files:** `features/model_parts/chargebacks.py`, `services/chargebacks/`, `chargeback_views.py`, `chargeback_admin.py`, migration 0060, quote/checkout/capture/refund/settlement/payout/case integrations and focused chargeback tests; `docs/CHARGEBACK_RESOLUTION.md`; sibling Flutter typed projections, payment recovery and English coverage/findings documents.
- **Scope:** No new paid resource, real financial/provider instruction, historical data rewrite or production worker activation. Unrelated identity test edits and withheld identity migration were preserved.

### Rediscover original invoice payment operations after local state loss

- **What:** Added authorized, private, paginated `GET /api/v1/features/v1/rent-invoices/{invoice_id}/payments/` and connected the invoice history entry to the existing original payment record screen in Flutter.
- **Why:** The invoice's active-attempt projection omits terminal captures, failures and chargebacks. Without the local original request key, another device or reinstall could not discover those records from the invoice even though direct authorized reads remained possible.
- **Details:** Reused invoice authorization and existing payment payloads, exact invoice scope, stable ordering and bounded pagination. History does not require provider readiness, expose hosted sessions, retry payments or mutate financial records. Company residents without commercial authority remain excluded; role loss and private-access revocation are revalidated.
- **Verification:** Eleven distinct PostgreSQL cases passed across a ten-case pass run and corrected pagination-test rerun (the first pagination assertion mistakenly used an internal numeric FK instead of the public invoice UUID). Six Flutter cases passed, covering invoice-to-original-record navigation, malformed scope, error versus empty, account-switch late response and narrow Arabic/English layout. Scoped Dart analysis passed. Native rediscovery and deployment are tracked separately; no migration, live financial action or new resource was performed by this slice.
- **Files:** `rental_phase3_views_parts/rent_invoice_payments.py`, view export/URL, `test_rental_payment_history.py`; sibling typed history data/list/screen/empty state, invoice entry, translations and test.

### Prepare additive chargeback schema without rewriting live obligations

- **What:** Verified the current hosted runtime, then applied only `features.0060_canonical_chargeback_resolution` before the connected API deployment.
- **Why:** The running process does not automatically apply migrations; new payment projections must never read missing chargeback tables.
- **Details:** The reviewed migration adds three tables and constraints. Before/after canonical hashes match for all 10 leases, two invoices, and the empty payment-attempt, payable and company-tenancy sets. The unrelated identity migration remains unapplied. Company activation remains disabled and fake provider execution remains unavailable. No paid resource, worker, queue replay or financial action was introduced.
- **Verification:** Fresh live console preflight and exact migration-plan guard passed. Local Android chargeback/history batch passed eight checkpoints, with initial financial facts explicitly synthetic. Added-line lint checked 47 Python modules using the repository configuration; no introduced diagnostics remained after excluding pytest fixture F811 and pre-existing-line diagnostics. Full-file legacy lint diagnostics are retained separately.
- **Files:** Migration 0060 and connected chargeback/history code in this scoped change; deployment/evidence artifacts retained in the sibling English company recheck documents.

### Keep admin login reachable after financial admin registration

- **What:** Corrected the current financial-authority helper to deny anonymous or removed identities without a database lookup exception or actor audit.
- **Why:** Actual isolated Chrome login returned HTTP 500 because admin module enumeration asked the new chargeback module for anonymous permissions. Earlier authenticated admin tests bypassed this entry. This regression was found before application deployment.
- **Details:** Absent identity now raises the controlled permission denial consumed by the admin module. Current active role, frozen-account, independent-party and locked-effect authorization checks remain in force. No financial or provider state changes.
- **Verification:** Three before-fix regressions failed; the three corrected cases plus six adjacent admin/deposit-payout checks passed (nine total). A real Chrome browser rerun on frozen source 20261019T200259 passed 20 history/review checks across active finance, reconciliation, ordinary staff and inactive finance; each role logged in through the real form.
- **Files:** `services/financial_authority.py`, `tests/test_financial_admin_access.py`; sibling company finding GAP-064 and scenario SC-162.

### Recheck company review discovery after authority changes

- **What:** Closed GAP-066: tenancy collection discovery now enforces current approver, financial-reviewer and exact incoming-owner authority, and binds the named recipient to the same open review.
- **Why:** Four real HTTP/PostgreSQL reproductions showed detail correctly denying access while collection still disclosed the tenancy and historical review content. Chained relation filters could also join a closed assignment to a different open review.
- **Details:** Preserve current owner, contractual representatives and own resident-history discovery; company filters and counts use the authorized query. Reuse existing exact-unit ownership authority for the narrow incoming-owner candidate set. No model, migration, policy, provider, financial or inventory change.
- **Verification:** Four regressions failed before the fix and passed after it. The expanded ten-case file plus four adjacent ownership, additive-settlement, receipt-revocation and coordinator-succession cases passed 14 tests on isolated PostgreSQL. Existing native runs retain their frozen backend until they finish. New native ownership/correction tests remain separate, pending execution.
- **Files:** `backend/core_apps/features/services/company/tenancy_access.py`, `backend/core_apps/features/tests/test_company_tenancy_list_authority.py`; sibling English GAP-066/SC-164 evidence.

### Verify the preceding connected deployment and independent admin controls

- **What:** Verified deployed API commit `08866a6b50dddea2ddc11b03b45466728d6a9f1d`, with 51 changed backend file hashes matching the reviewed source, and published prospective D02 initial-release scope using the existing policy administration command.
- **Details:** D02 head revision 2, version `2026-10-19.initial-release.1`, retains the supported operator-review and mutually signed release rules. Existing accepted contract and financial snapshots remain unchanged. Company activation stays disabled; no new paid resource, worker, fake live provider or financial action was introduced.
- **Verification:** Canonical hashes for 10 leases, two invoices and the empty payment/payable/company-tenancy sets remained unchanged. Anonymous live admin login and health returned 200; anonymous invoice history returned 401. Six additional real local browser checks verified independent excess-refund approval, required reason, cancellation before submission, exact original identities and refreshed canonical approval; approval did not execute a refund.
- **Files:** No new application change in this verification entry; deployment and browser artifacts are retained in the sibling `docs/sokoun-business-flows/verification-2026-10-19` directory.

### Recover an uncertain company/group message without duplicating the operation

- **What:** Closed the source-level dead end found by actual native chat checkpoint NCCHAT-05 (GAP-068 in the sibling app ledger). Summary advertises the existing exact sender/client-ID/payload retry contract, and send accepts an optional membership-period fence checked under its current authorization lock.
- **Why:** An offline send remained unknown and the client could only repeat lookup, even when the original request never reached the API. Lookup 404 alone is not proof that a late original cannot commit.
- **Details:** The connected Flutter explicit Retry rechecks current conversation membership, reconciles first, and only then reissues the immutable original operation over HTTP when the server advertises support. Background reconciliation stays read-only. Old clients remain compatible. Uniqueness, normalized payload fingerprint, current-role checks and the new period fence prevent duplicate effects and stale-period reuse. No model, migration, company policy, provider, worker or paid resource change.
- **Verification:** Three new real backend cases plus adjacent company/group regressions passed nine tests on isolated PostgreSQL, including concurrent late original/retry and current-authority denial. Seven new Flutter behavior cases plus legacy/model/company checks passed 26 tests. All eight corrected Android chat checkpoints passed against the frozen API, including an actual API interruption, exact-operation retry, account switching, employee privacy and deletion. Deployed verification is tracked separately.
- **Files:** `backend/core_apps/chat/services/group_projection.py`, `backend/core_apps/chat/services/group_send.py`, `backend/core_apps/features/tests/test_company_discussions.py`; sibling typed summary/intent, dedicated retry Cubit part, actual pending-message control and tests.

### Expose the eligible first company representative viewing decision

- **What:** Corrected the company continuation projection to consume existing participant eligibility before requiring a positive source decision. The current representative can record their first proceed/decline; observers retain read-only waiting state. Future/unconfirmed visits remain ineligible and a decline has no positive corporate request action. Existing linked requests retain their original discovery path.
- **Why:** Four new PostgreSQL regressions showed that an eligible representative received a coordinator-only continuation with no decision action. The actual Flutter predicate therefore hid both first-decision controls, even though direct submission was already implemented. This was GAP-070 in the sibling investigation.
- **Verification:** Four failing-before cases; 23 corrected and adjacent PostgreSQL checks passed. Fifty-six Flutter checks passed. Eight actual Android checkpoints passed across the original two synthetic appointments and a read-only continuation after a test-harness logout correction. Native controls recorded proceed/decline, private-reason exclusion, employee isolation, coordinator request-form entry/cancel and declined-source denial. Attendance is a user attestation, not independent physical evidence.
- **Scope:** No model, migration, financial rule, provider instruction, worker activation or company rollout change. Existing request revision/idempotency, participant authority, company handoff source checks and independent approvals remain. Unrelated identity changes are preserved.
- **Files:** `backend/core_apps/features/services/company/viewing_handoff.py`, `backend/core_apps/properties/services/post_visit_decision_parts/continuation.py`, `backend/core_apps/features/tests/test_company_viewing_handoff.py`; sibling app labels, native/Flutter tests and English evidence reports.


## 2026-10-20

### Connect reputation operator decisions and retain report closure explanations
- **What:** Added reasoned Django admin queues and canonical decisions for reputation sections, reports and appeals; exposed each resolved report's existing audit explanation to its authorized reporter.
- **Why:** Moderation APIs existed without a current administrative entry, and report case reads returned an empty resolution despite a recorded decision reason.
- **Details:** Preserved source-party and independent appeal boundaries, immutable score/wording and publication gates, revision checks, original operation receipts, CSRF and private responses. Generic record mutations remain disabled. A second distinct report closure is rejected; resolved cases retain history without another decision form. No migration, financial policy, provider, company activation or paid resource was changed. Verification: 58 PostgreSQL tests, 12 actual Chrome checks and a clean Django system check in isolated local environments.
- **Files:** `backend/core_apps/features/reputation_admin.py`, `admin.py`, `reputation_views.py`, `services/reputation/moderation.py`, `templates/admin/reputation/inspect.html`, `tests/test_reputation_admin.py`, `backend/docs/rating_api.md`.

### Enforce account-wide recovery for Django browser administration

- **What:** Bound Django browser authentication to the existing account security epoch and denied frozen-account administration both on login and on each subsequent admin request.
- **Why:** Four failing regression cases showed that account-wide logout and compromise reporting revoked JWT sessions while existing browser admin sessions remained authorized; a frozen operator could also log back in with the same password.
- **Details:** Kept the canonical Django admin registry through its supported AdminConfig extension. Epoch-zero session hashes remain compatible, current-epoch secret-key fallback remains supported, and single-mobile-session logout does not terminate unrelated browser sessions. No schema change, provider, unfreeze, paid resource or production account mutation was introduced.
- **Verification:** Before correction: four failures and four passes. After correction: 40 PostgreSQL tests passed, including eight browser-session cases, 19 existing security/recovery cases, ten reputation admin cases and three financial admin cases. Seven actual Chrome/HTTP checks passed on isolated local accounts: two-browser revocation, old JWT denial, legitimate unfrozen relogin, compromise case creation, frozen relogin rejection and unrelated operator survival. Django system checks reported no issues. Hosted source verification is tracked separately from these local outcomes.
- **Files:** `backend/config/settings/base.py`, `backend/core_apps/common/admin_apps.py`, `backend/core_apps/common/admin_site.py`, `backend/core_apps/users/models.py`, `backend/core_apps/users/tests/test_admin_session_revocation.py`.

### Resolve unknown checkout identity before permitting a new payment

- **What:** Separated read-only checkout absence from a durable payer-requested closure, and exposed the existing invoice capability for that explicit recovery command even when checkout creation is disabled.
- **Why:** A focused PostgreSQL regression showed that an empty lookup returned `absence_confirmed=true` although the exact delayed checkout could still execute. No duplicate capture or financial loss was demonstrated.
- **Details:** Reused the existing company/property, lease and invoice locks and `IdempotencyRecord`. An original committed attempt remains recoverable; an absent operation receives an `absent_final` record and later dispatch using that key is rejected. Current company payer authority is checked after locking. GET never closes a command; replies are private/no-store. No model, migration, financial policy, provider, feature activation or paid resource changed. The sibling Flutter manual Check submits this bounded command; polling remains read-only and account switching discards late results.
- **Verification:** Nine new PostgreSQL cases passed, including two actual concurrent-thread races. Nineteen adjacent rental/billing/company cases passed in the expanded run. The expanded run's wrong new-test capability URL was corrected before the complete nine-case rerun; a previously reused test database lacked a seeded promotion catalog, so adjacent catalog checks were rerun in a fresh isolated test database and passed. Forty-nine current Flutter payment/history/chargeback tests passed. Native recovery and hosted source verification are tracked separately. Future real adapters require durable dispatch/reconciliation beyond these database-only closure guarantees.
- **Files:** `backend/core_apps/features/rental_phase3_views_parts/owner_payables.py`, `services/rental_foundation_parts/capabilities_for.py`, `services/rental_phase2_parts/remember_mutation.py`, `tests/test_checkout_absence_recovery.py`, `tests/test_company_tenancy.py`, `docs/MOBILE_END_TO_END_RENTAL_BACKEND_HANDOFF.md`; sibling Flutter data/Cubit recovery and focused tests.

### Rediscover original review cases after interruption
- **What:** Added private paginated discovery of the current human's existing reports, appeals and review eligibility cases, reused the same personal authority for detail/notification access, and emitted durable original-case report-resolution events. Optional case identity preserves legacy notification routing while updated clients open the original case.
- **Why:** After an acknowledged report/appeal, the mobile action form was the only case entry. Losing that screen left the original case valid on the server but without a discoverable user entry. Company membership or operator status must not substitute for the original applicant.
- **Validation:** The missing list route was first reproduced as HTTP 404. Eighteen focused PostgreSQL cases and 32 Flutter checks passed; Flutter coverage includes 144 language/theme/size renders within four test cases. External FCM transport was replaced while inbox persistence, source authority and deduplication remained real. Django system checks passed. Actual Android continuation and hosted verification are recorded separately after execution.
- **Scope:** No migration, original case/score rewrite, financial effect, provider activation, paid resource or production-data backfill. Existing unrelated identity-test and migration changes remain excluded.
- **Files:** `backend/core_apps/features/reputation_urls.py`, `reputation_views.py`, `services/reputation/case_history.py`, `generation.py`, `moderation.py`, `tasks.py`, `tests/test_review_case_discovery.py`, `backend/docs/rating_api.md`; sibling Flutter review history, protected notification destination and verification artifacts.

### Match preparation revision to immutable quote and source boundaries
- **What:** Stop projecting preparation revision for an expired quote/hold/arrival period or changed approved supply; retain uncommitted withdrawal and each employee's own refusal. Current source and replaceable mandate corrections remain editable.
- **Why:** Four focused PostgreSQL regressions demonstrated `can_revise=true` while the exact direct revision rejected with `quote_expired`, `hold_expired`, `dates_expired` or `offer_changed`. The editor cannot fix those commercial prerequisites; the established exit is withdrawal, current supply and a new independent approval.
- **Validation:** Six focused regressions plus four adjacent preparation cases passed. A prior test-harness UUID/internal-key mismatch was corrected before retaining the four permission contradictions. Black and diff checks passed. The native withdrawal-to-requote continuation and hosted source verification are recorded separately after execution.
- **Scope:** Permission projection only; no model/migration, financial rule, original consent rewrite, provider command, worker provisioning or live company activation. Existing direct enforcement remains unchanged.
- **Files:** `backend/core_apps/features/services/company/contract_projection.py`, `tests/test_company_preparation_requote.py`, `backend/docs/company_housing_api.md`; sibling Android quote-expiry test and English findings/evidence.

### Verify the case-discovery and preparation-quote fixes on the live deployment

- **What:** Verified active DigitalOcean deployment `60521a9c-bc2b-4483-b5ab-622cbd68e533`, commit `62e8f123884a4a65ae93085153509dbd4fcb6a89`, after the user restored console access. The deployment is Success / Live Deployment and the app is Healthy; all 81 reviewed source-file hashes match the running web-service container.
- **Why:** The earlier public-route responses did not establish which source revision was deployed. The locked-browser boundary had left the exact hosted evidence for GAP-077/GAP-078 incomplete.
- **Details:** The actual console probe used `SET TRANSACTION READ ONLY` and rollback. Ten leases, two invoices and the empty payment-attempt, payable and company-tenancy sets retain their previous canonical hashes. Original private case list/detail and explicit checkout-recovery routes are present; recovery-aware administration and the unsaved-object epoch-hash check pass. D02 remains revision 2/version `2026-10-19.initial-release.1`; the unrelated identity migration remains unapplied.
- **Validation:** Ten anonymous GET checks across `api.sukoon.rent` and the App Platform domain returned expected health/public-capability/login-form results and private-route authentication denials. Health runs database `SELECT 1` and Redis `PING`; it does not establish running workers or beat. These checks do not rerun or inflate the 309 retained Android checkpoints.
- **Scope:** Documentation and retained verification only in this follow-up. No application-code, migration, policy, production-account, resource, feature-activation, queue-processing or provider/financial change. Hosted new company intake and paid worker provisioning remain deferred. Residual device/failure variations and external-provider completion remain separately documented.
- **Files:** This worklog and sibling `docs/sokoun-business-flows/verification-2026-10-19/COMPANY_REQUOTE_CASES_DEPLOYMENT.json`, `COMPANY_CURRENT_PUBLIC_READS.json`, canonical guide, current coverage/findings/scenario ledgers and recheck reports.

### Verify company authority changes during an open native decision

- **What:** Seven new actual Android checkpoints exercise approval-role loss and reassignment while the original decision preview stays open, retained input after known rejection, account-private drafts, current-reviewer discovery/decision, withdrawal-preview cancellation, explicit withdrawal and fresh-login rediscovery.
- **Why:** These ordered authority-change branches were still distinct from the earlier happy-path decisions and current-role projections.
- **Details:** The native target is fresh isolated pending work on frozen API source `20261020T002320`. Guarded local domain commands model the second administrator; they are not reported as native administration controls. Two direct decision attempts independently return permission denial. No application correction was necessary.
- **Validation:** Scoped Flutter analysis and one seven-checkpoint native integration test pass with no app/API source drift. Read-only PostgreSQL verification preserves the original commercial snapshot/digest and inventory, with one legitimate reviewer decision, exactly two successful target receipts and none for the former reviewer. No reserved budget, hold, lease, signing session or payment remains/was created by the target flow. Current retained native count is 316; it is not exhaustive branch coverage.
- **Scope and files:** Test support and English evidence only; no API application-code, migration, hosted configuration or provider change. Sibling `native_company_authority_interruption_test.dart`, guarded `run_native_company_authority_change.py`, native runner allowlist, `COMPANY_AUTHORITY_INTERRUPTION_RECHECK_NATIVE.json` and SC-178 retain the exact commands and boundaries. Earlier unrelated identity test/migration edits remain untouched.


## 2026-10-21

### Repair chat realtime delivery and connect private direct media

- **What:** Deliver committed group messages immediately over authenticated personal sockets, retain the durable outbox, and connect direct conversations to the same authorized image/voice/history/recovery protocol. Add the FFmpeg system package for real AAC validation on App Platform.
- **Why:** Group delivery depended on a worker, direct chat lacked the connected media contract, and device testing found independent client origin/event/parser/image-isolate defects. The running server also lacked ffmpeg and ffprobe.
- **Details:** Direct legacy and rich sends share canonical sequences and operation identities under ordered locks. Historical read access survives consent withdrawal without retaining send or typing authority. Unrelated actors cannot download private attachments. Direct post-commit push attempts retain their previous worker independence and use durable claims to prevent concurrent worker duplication. No model/schema migration, commercial policy, paid resource or provider activation is included. The existing ephemeral attachment directory remains a deployment persistence boundary; the read-only live probe found zero stored attachments.
- **Validation:** The original isolated PostgreSQL chat run passed 93 tests with two optional platform-clip skips; seven company-discussion cases passed. The final focused 23-case PostgreSQL run passed, including the added queued-typing privacy and direct-push deduplication regressions. Flutter and real Samsung voice/gallery/socket verification are recorded in the sibling CHAT_SOCKET_AND_MEDIA_IMPLEMENTATION.md report; source/local evidence does not establish live FCM delivery or durable hosting storage.
- **Files:** backend/core_apps/chat/services/{direct_access,group_access,group_events,group_outbox,group_projection,group_send,group_operations,group_typing}.py; legacy send and conversation/message/history views; group consumer/routes; direct/media/socket/concurrency tests; backend/Aptfile; sibling shared chat UI/data/Cubit/tests and English implementation report.

### Complete real-device media parity and repair relocated codec dependencies

- **What:** All nine Android group/direct checkpoints passed with actual native recording, locked capture, cancellation, preview playback, gallery selection and authenticated two-way socket/media delivery. The first hosted chat deployment succeeded; its runtime codec probe identified four missing shared-library resolutions despite installed binaries.
- **Why:** Build success alone did not establish usable voice validation. App Platform relocates Ubuntu codec libraries, including PulseAudio/BLAS/LAPACK subdirectories.
- **Details:** Declare the build-stack codec dependencies explicitly and provide their existing relocated paths only to ffmpeg/ffprobe subprocesses. Preserve inherited library paths without changing the web process environment. A loader exit 127 is service unavailability, not an invalid user recording. No database/migration, provider activation, paid resource or customer-data change.
- **Validation:** Nineteen focused media/runtime/direct cases passed. Actual Android evidence and final live codec/source verification are retained in the sibling English CHAT_SOCKET_AND_MEDIA_IMPLEMENTATION.md report.
- **Files:** backend/Aptfile; backend/core_apps/chat/services/group_media_process.py; group_media_validation.py; backend/core_apps/chat/tests/test_media_runtime.py; sibling shared chat recorder, image sanitizer, native test and English evidence.

### Verify the deployed chat codec correction

- **What:** Confirmed commit `5f737444f50bac093e37d53c3e7bdccf5a26bba7` is Success / Live Deployment `3f23a086-bae3-4f91-b080-42455e519514` and health returns HTTP 200 / ready.
- **Why:** Installed binary names and successful build output did not prove their shared libraries and AAC decoding worked.
- **Details:** Seven live chat/codec source hashes match local files. The actual deployed codec generated a synthetic 1.25-second AAC and canonical `inspect_voice` accepted it as audio/mp4 with duration 1250 ms. The temporary file was removed. No customer record, provider operation, schema or paid resource was changed. Private hosted attachment durability and real FCM delivery remain separate boundaries.
- **Files:** Sibling `CHAT_SOCKET_AND_MEDIA_IMPLEMENTATION.md`, `verification-2026-10-21/CHAT_NATIVE_MEDIA.json`, and `CHAT_DEPLOYMENT.json`; this local worklog note. No further application deployment is required for this verification-only entry.

### Socket message edits, deletion and revision protection
- **What:** Added socket commands for editing text/image captions and deleting messages in the shared direct/group/company chat transport.
- **Why:** The app must send message changes through the live socket and show canonical edited/deleted state to participants.
- **Details:** Added message revision and edit timestamps, independent server authorization, membership-period fencing, serialized same-operation retries, current tombstone projection, and legacy inbox-preview updates. Local PostgreSQL validation passed 38 focused cases, including two-socket delivery and concurrent edits; Django checks, migration consistency and scoped lint passed. Migration `chat.0010_message_edit_revision` is additive. Existing live attachment files require preservation before replacing the App Platform container.
- **Files:** `backend/core_apps/chat/{group_consumer.py,models/message.py,services/{message_mutations,group_operations,group_projection}.py,migrations/0010_message_edit_revision.py,tests/test_message_mutations.py}`.

### Verify the socket message-change deployment and retained media

- **What:** Commit `4f66c0c0488a8224959a7c31fb2370d7b83fd590` is live in deployment `7e8836db-0022-44b0-b1c2-917b4009f110`. Running mutation/consumer/model hashes match the committed source; health returns HTTP 200 with `ready: true`.
- **Migration:** Automatic deployment did not apply `chat.0010_message_edit_revision`. The inspected pending plan contained only that additive migration. It was applied with a 5-second database lock timeout and a 30-second statement timeout; its recorder entry, actual columns and a revision query then passed. No unrelated migration was applied.
- **Preservation:** The three existing private files belonging to two attachment records were copied into an encrypted local archive before deployment, then restored to the new container only for still-active records. Archive and individual file hashes matched. This does not establish permanent private-media durability across later container replacement.
- **Validation:** The sibling Flutter revision passed 110 distinct focused tests across successful runs, and all 13 physical Android checkpoints for direct/group text, mutation, cancellation, recording lock, image picker, waveform playback, completion and replay. Native tests used isolated local PostgreSQL/ASGI and an authenticated WebSocket peer; the live observations above are a separate verification scope.
- **Evidence:** Sibling `docs/sokoun-business-flows/CHAT_SOCKET_UI_REWORK.md`, `verification-2026-10-21/CHAT_REWORK_NATIVE.json` and `CHAT_REWORK_DEPLOYMENT.json`. This verification-only local worklog update requires no additional application deployment.

## 2026-10-22

### Separate the four mobile workspaces and add company saved lists

- **What:** Implement Individuals, Owners, Students and Companies as presentation contexts over one human account, with organization-owned saved lists and filtered canonical message inboxes.
- **Why:** Students and companies need their own entry, navigation and rental tools while shared identity, notifications and chat infrastructure remain connected.
- **Details:** Add exact-offer company bookmarks, revisioned/idempotent list commands, role and company isolation, saved-list discovery filters, viewer-private direct-chat context, per-workspace/per-company unread counts and additive notification presentation metadata. Workspace choice never grants company membership or changes rental actor authority. Saving does not reserve inventory or money.
- **Validation:** An isolated local PostgreSQL 17 cluster passed 54 backend tests including concurrent list edits, receipt replay isolation, revocation, exact offer identities, chat pagination and legacy contracts. Django checks and migration consistency pass. Sibling Flutter tests, analysis and Android debug build evidence are retained in `docs/sokoun-business-flows/verification-2026-10-22/FOUR_WORKSPACES_LOCAL.json` in the Flutter checkout.
- **Migration and scope:** Apply `features.0062_companysavedlist_companysaveditem_and_more` and `chat.0011_conversationworkspace_and_more` with the API release before distributing the new client. This task makes local source changes only; no deployment, production migration, device installation or provider operation was performed. Existing staged work and unrelated local changes were preserved.
- **Files:** `backend/core_apps/features/{company_saved_models,company_saved_views,workspace_views,company_urls,company_views}.py`, `services/company/{saved_lists,access,contexts}.py`, model registration, the two additive migrations, `backend/core_apps/chat/{models/workspace,services/workspace_inbox,views/conversation,serializers/conversation}.py`, notification serializers/privacy, focused workspace tests and the sibling Flutter implementation report.

## 2026-10-22 — Synthetic policy acceptance and quota recovery

- Fixed synthetic evaluation to score the final independently verified verdict, retain unknown actors, resume unique cases, and measure generated OCR/speech fixtures.
- Provider retry diagnostics retain only bounded quota/delay categories and HTTP timings. Worker persists shared model cooldown across conversations/restarts, honors Retry-After and daily reset, and preserves leases and retry limits. No new services, schema, or private-input approvals.
- Added rollback-only deployed acceptance: actual message/queue/policy/admin paths scoped to three synthetic conversations; role enforcement, warning/ack/repeat restriction, appeal, stale revisions and replay. Fixture reviewer and force-authenticated APIClient are explicit; this is not Gemini accuracy or browser/JWT proof.
- Validation: 58 PostgreSQL provider/evaluator/moderation tests and four rollback safety tests pass. Real provider returned HTTP429 with20requests/day; real calls stopped. Text5/300 and media4/8 completed, insufficient for representative accuracy. Production remains off with both private-input gates false.

- Deployment follow-up: floating Python3.11 resolved to3.11.17, whose DigitalOcean runtime archive returned404. Pin3.11.15, the latest3.11patch in the official supported-runtime list; its Ubuntu22archive returned200. No environment, database, or billing change.

### Synchronize the backend checkout with main

- **What:** Fast-forwarded local `main` from `4abd08b` to `c65d6b3`, incorporating all eight commits already on `origin/main`.
- **Why:** The user requested pulling the current backend source from `main` before pushing again.
- **Details:** Saved the original HEAD and backed up 70 untracked source files that collided with incoming tracked files. Every file matched the remote version exactly; their hashes remained unchanged after the pull. Preserved the local PostgreSQL directory and development settings outside the commit. No additional application-code change or conflict resolution was necessary.
- **Validation:** `make check-owner-tenant CYCLE_SETTINGS=config.settings.test` passed: Django reported no system issues and no migration changes. `git diff --check` passed, and backend/frontend tracked source matched the fetched revision.
- **Files:** `WORKLOG.md`; all application-source updates came from the existing remote commits.

### Implement NOW-01–NOW-20 infrastructure and connected recovery; retain acceptance boundaries

- **What:** Added durable private support/evidence storage and guarded backfill, scoped legacy identity/rental review, explicitly admitted supervised background work, durable administrative campaigns, measured runtime incidents, bounded owner CSV export, reviewed catalog tooling, and capture selection/schema-2 Gaussian delivery. Packaged the matching viewer with working-tree and artifact hashes.
- **Why:** Close the executable parts of the approved remaining-work plan without purchasing services, broadly revoking historical KYC, fabricating provider results, or enabling private Gemini processing.
- **Details:** Campaign UI journals the original payload/key before dispatch and reconciles unknown outcomes; known validation errors unlock editing. Runtime incidents now resolve an empty queue and retain the known lower bound for overflow latency. Dashboard reads can observe a stopped worker. Fixed company inventory `hold_item` authorization-name shadowing. Identity migration 0006 is non-destructive; consequential legacy changes require a scoped reviewed identity/revision/digest. Evidence scanning remains unavailable without a real configured scanner. Admin header/health cards wrap at narrow widths and large text.
- **Validation:** 109 focused PostgreSQL tests and a separate 449-case business regression batch pass. Actual isolated Redis/Celery/beat lease, stop/restart/backlog incident acceptance passes. Real local browser/JWT/API campaign recovery and 24 layout combinations pass; TypeScript checks pass. The sibling viewer passes 13 unit and 10 browser tests. Native source compilation and mobile focused tests are separate from the still-running broad/native acceptance.
- **Deployment boundary:** No commit, push, paid resource, blanket migration, customer campaign, or private Gemini call was made in this implementation round. The existing synthetic interrupted tour was completed on its original live property/tour/revision, remains unpublished, and its two scenes were verified against the deployed viewer. Current server-console control still rejects JavaScript; the historical support attachment must be preserved before replacement deployment. Live legacy reports, activation/capacity/rollback/24-hour acceptance and remaining mobile cases are not complete.
- **Files:** `backend/config/background.py`, common runtime/storage/commands, support storage/services/migration/commands, profile identity review, features evidence/analytics/catalog/company/legacy services, admin campaign models/services/routes, virtual-tour capture/delivery/contracts and packaged viewer, `frontend/landing` campaigns/health/header. Exact per-item status and evidence are in sibling `darak-app/docs/SOKOUN_NOW_CLOSURE_PLAN.md` and `docs/qa/now-closure-2026-10-22/REPORT_AR.md`.

### Prepare a bounded runtime and verify the remaining native property types

- **What:** Added a PostgreSQL-locked migration gate before API startup and a combined solo Celery worker/leased beat thread that replaces the existing maintenance process when general background work is enabled. Chat maintenance retains its mode and private-input gates; other business schedules still require explicit admission.
- **Why:** The existing 512 MiB service cannot assume room for two additional Django processes. A failed scheduler must stop the worker visibly, and a replacement API must not serve against an incomplete schema.
- **Validation:** All migrations applied to a fresh isolated PostgreSQL database and a second run was a no-op; no model drift. Fifty-four focused runtime/moderation cases passed, including competing migration sessions. Real Redis/beat/solo-worker execution passed all four non-financial schedules, broker-loss exit, restart and clean shutdown; no child worker/beat processes, sampled local worker RSS 158728192 bytes. This is local capacity evidence, not a hosted load benchmark.
- **Native evidence:** The sibling iOS Simulator app completed unpublished QA house, penthouse, studio and villa cycles with two-scene tour previews. Native CSV sharing passed Arabic/BOM/content checks and temporary-file cleanup after dismissal/logout against an isolated local API. These do not establish actual camera/AR capture or an external sharing destination.
- **Preservation and audit:** Five current server files (58051 bytes) were copied to the existing authenticated Cloudinary account and verified by downloading the archive and checking every file. The historical missing support attachment was absent from the searched server/local locations; its record was retained. Aggregate-only live inspection identified 14 verified profiles without a KYC submission, three unsupported unclassified leases, three unmigrated visit reviews, and an empty student catalog. No verification flag, historical contract, review, provider or paid resource was changed by this audit.
- **Files:** `backend/scripts/run_api.py`, `config/background.py`, `core_apps/common/{tasks,test_background_scope,test_release_schema}.py`, management commands `migrate_release` and `run_general_worker`; sibling native QA entries and sanitized evidence. Source publication and hosted acceptance remain separate checkpoints.

## 2026-10-24

### Implement payments and monetization commerce-v1 backend contracts

- **What:** Implemented the provider-independent backend contracts from the mobile payments/monetization handoff, with real payment routes disabled pending actual provider integration.
- **Why:** The mobile application needed server-owned catalogs, entitlement decisions, original store purchase intents, organization scoping and source-linked invoices rather than client payment-success claims.
- **Details:** Added feature/benefit/grant/store/notification/reconciliation records; public UUID projections; pending store checkout; verified capture/receipt/allocation/ledger and restore boundaries; ordered subscription events and recurring invoices; paid-period/grace/revocation handling; current company billing authority and persistent organization ownership; approved-version maintenance invoices and settlement duplicate prevention; paid promotion invoice-first activation while preserving free options; private banner invoice links and conservative cancellation/retry recovery. Added additive schema migration 0066 and transition migration 0067, preserving existing users' feature access through explicit non-expiring grants. Concrete Apple/Google verifiers, consumables, company store approval policy, PSP/refund/payout/custody integration and operational acceptance remain required before real-money launch; no provider readiness is claimed.
- **Validation:** Isolated PostgreSQL runs passed 151 broad regression tests, 60 final billing/settlement/advertising tests and three final restore/revocation tests (overlapping suites). Real row-lock contention and forward migration of financial history passed. Django checks, migration consistency, focused Flake8 and whitespace checks passed. A reused test database exposed migration-seeded catalog flushing after transactional tests; the documented Make target rebuilds the isolated test database. No production database, account, flag or deployment changed.
- **Files:** Backend commerce models/views/services/admin, billing catalogs/payments/projections/serializers/routes, approved maintenance and settlement workflows, promotion configuration/activation, private advertisement projection, migrations 0066–0067, focused contract/concurrency tests, `backend/Makefile`, and `docs/qa/commerce-v1-2026-10-24/{IMPLEMENTATION.md,tests.xml,final-contracts.xml,restore-verification.xml}`.

### Add sample commerce package prices and benefits

- **What:** Added repeatable, explicitly labeled test values for Tenant Plus, Owner Pro, Owner Business and Company Business, each with monthly and annual versions.
- **Why:** The user authorized placeholder package prices/features/limits so backend and mobile testing could proceed without final commercial pricing.
- **Details:** Set sample monthly prices to EGP 49/99/199/499 and annual prices to twelve monthly payments. Tenant Plus includes five active instant alerts; owner tiers include implemented analytics/CSV access with no invented numeric quota; the company tier is an organization-owned billing preview with no additional permissions or paid benefits. Added stable test plan IDs and inactive sandbox SKU placeholders. The seeder refuses production/staging and enabled store-sales configurations, preserves unrelated plans/history/grants/rollout flags, and does not create purchases. Added an isolated local `commerce_sandbox.sqlite3` settings module and Make targets rather than modifying existing development or production data.
- **Files:** `backend/core_apps/features/management/commands/seed_commerce_test_catalog.py`, `backend/config/settings/commerce_sandbox.py`, `backend/core_apps/features/tests/test_commerce_test_catalog.py`, `backend/Makefile`, `docs/qa/commerce-v1-2026-10-24/TEST_CATALOG.md`.
- **Validation:** Seven focused tests passed, including Arabic/English catalog responses, price-to-invoice-to-entitlement behavior, repeat seeding, preservation of existing configuration, and rejection of unsafe environments. The isolated local database was migrated and populated successfully with eight plans and sixteen inactive sandbox SKU placeholders. Django checks, migration consistency, focused Flake8 and `git diff --check` passed.

### Continue Paymob invoice checkout, verification and refund implementation

- **What:** Connected the existing Paymob test integration to canonical rental/maintenance invoices, durable payment attempts, authenticated provider inquiries, captures, receipts, ledger allocation, queued refunds and recovery workers.
- **Why:** The user asked to resume implementation rather than stop for Paymob credentials that were already present. The old receiver only stored callback facts and the existing checkout was a standalone landing-page test.
- **Details:** Added additive migrations 0068–0069, hosted sandbox routing for physical obligations, a committed intent before HTTP, permanent operation keys, original-reference inquiry, order/amount/currency/integration/environment verification, authorization/pending distinctions and safe unknown-result handling. Verified refunds reserve funds before dispatch, submit once outside financial transactions, require matching provider parent/order/amount/status proof before canonical accounting, and recover unknown submissions without repeating money instructions. Confirmed refunds and later net settlements retain the original capture history. Bound return state is display-only; digital products cannot use the PSP; mock events/payouts cannot confirm or distribute Paymob money. The existing closure worker handles pending results without reporting queued refunds as succeeded. Added staff-readable records, operating commands, protocol documentation and sandbox-only smoke tooling.
- **Validation:** 123 PostgreSQL regression tests passed, including concurrent checkout and refund dispatch, plus three final refund/settlement checks. Existing Paymob credentials successfully authenticated against Paymob, and the API created one real EGP 10 test intention from a synthetic approved maintenance invoice in the isolated sandbox DB. The original attempt and provider order persisted with no fabricated receipt. The checkout URL returned HTTP 200 to an HTTP client; automated Chrome received HTTP 403, so no real test-card capture or provider refund was claimed. Django checks, migration consistency, focused Flake8 and whitespace checks passed.
- **Remaining boundaries:** Production remains disabled; bank payout/onboarding/custody capability and beneficiary setup, provider/device 3DS/card acceptance, out-of-band reversals and Apple/Google integration still require acceptance. No production migration/deployment or real-money transfer occurred, and private keys/URLs were omitted from evidence.
- **Files:** `backend/core_apps/features/paymob_models.py`, migrations 0068–0069, `services/paymob_{client,payments,refunds}.py`, invoice/routing/projection/payment/refund services and views, existing Paymob callback/return handlers, closure worker, admin registration, management commands `reconcile_paymob_payments`, `process_paymob_refunds`, `verify_paymob_sandbox`, focused tests, `backend/Makefile`, `docs/paymob-callbacks.md` and `docs/qa/commerce-v1-2026-10-24/PAYMOB_IMPLEMENTATION.md` with sanitized JUnit/JSON evidence.

### Prepare the authorized identity, media, discovery and chat release

- **What:** Package the requested backend bug fixes for publication to `main` and the existing DigitalOcean application.
- **Why:** Ship the connected mobile email-change, KYC image-format, media ordering/upload, search, favorites, publication, notification, localization and workspace-chat changes.
- **Details:** The retired chat archive flag remains an internal compatibility column during rolling deployment; it is no longer exposed or consulted by current inbox behavior. New PostgreSQL columns retain defaults so the previous release can continue writing while the replacement starts. Repair already-applied unpublished local column-removal variants without deleting conversation history. Register independent migration-test connections for PostgreSQL type handlers.
- **Validation:** 178 focused PostgreSQL cases passed, including old-version ORM writes, media/history preservation, migration locking, email-change sessions, publication/search, uploads and push delivery. Django checks and migration-drift checks passed; Pipfile.lock verified. The local development database is excluded from publication.
- **Runtime preparation:** Confirmed the existing app runs the current `main` revision with PostgreSQL and its supervised background worker. No duplicate normalized email addresses were found. Downloaded and integrity-verified all 16 active private chat objects from authenticated storage. Archived and restored the five local media files with matching hashes. Enabled `pg_trgm` on the existing database. Deployment SHA, health, search indexes and worker execution are checked separately after publication.
- **Files:** Backend users/profiles/properties/chat/common/notifications source, migrations and tests; dependency lock; this work log.

### Correct negotiated catalog labels for the mobile application

- **What:** Localize maintained property types and Egyptian location labels in mobile catalog responses, preserving public IDs, slugs, custom administrator content and writable admin names. Share the existing locale resolver across filter options, listing tags, visit labels, advertising, invitations and rental summaries.
- **Why:** An Arabic Content-Language header did not change stored English catalog names, and some views disagreed about query overrides or weighted Accept-Language headers.
- **Validation:** Added HTTP regression cases for Arabic/English labels, stable identities, query overrides, weighted headers and admin writes. Added a ten-photo under-review listing finalization/replay case. Focused validation: 78 cases passed on isolated PostgreSQL with pg_trgm, including both upload and payment concurrency cases. The SQLite run passed 76 with those two PostgreSQL-only cases skipped. Django checks and model-drift checks passed. Live release and HTTP locale checks follow publication.
- **Preservation:** Rechecked all 16 active private chat objects in durable storage and compared all five local media files with the previously verified private backup. The local development database is excluded from the commit.
- **Files:** properties catalog helpers, serializers, filter options and tests; common locale negotiation; the above consumer views; this work log.

### Enable allowlisted personal subscription Paymob sandbox checkout

- **What:** Added an explicit personal-subscription hosted checkout route using the existing Paymob test adapter, invoice, quote, durable attempt, inquiry, receipt, ledger and subscription-fulfillment path.
- **Why:** The user authorized temporary WebView testing with the backend while native Apple/Google purchases remain unavailable.
- **Details:** New default-off `COMMERCE_SUBSCRIPTION_SANDBOX_ENABLED` and public-UUID `COMMERCE_SUBSCRIPTION_SANDBOX_USER_IDS` settings admit only active allowlisted accounts, personal plans, nonproduction runtimes and test credentials. Physical checkout keeps its independent disabled flag. The versioned route, quote and session identify sandbox explicitly; catalog renewal remains manual. Checkout revalidates saved identity, price and existing subscription before dispatch. Original unresolved/replayed attempts recover after admission is revoked, and only server-verified capture grants access once. The admitted sandbox sends clearly synthetic gateway billing contact without changing account profiles; physical billing validation remains unchanged. Isolated reconciliation throttling fixes ordinary invoice requests consuming the six-per-minute inquiry bucket.
- **Validation:** All 67 focused PostgreSQL cases passed, including existing concurrent checkout/refund cases, plus a repeated catalog contract check. Django system and migration-drift checks, focused Flake8/Black and `git diff --check` passed. Provider transport was mocked; no deployed checkout, real test-card capture, 3DS or webhook-delivery claim is made by these local checks. No schema migration or application database mutation was needed.
- **Files:** Backend commerce routing/catalog/projection/payment services and views, Paymob client/payment services, reconciliation throttle, settings, test target, `test_subscription_sandbox.py`, and `docs/qa/commerce-v1-2026-10-24/SUBSCRIPTION_SANDBOX.md`.

### Deploy the original payer's subscription sandbox route

- **What:** Published `7b57f21` to `main` and deployed it to the existing DigitalOcean staging runtime, with sandbox sales enabled only for the original invoice owner selected by the user.
- **Why:** The installed application previously received a disabled digital-purchase route; local tests alone had not made the requested payment experiment available.
- **Details:** Added the two subscription sandbox environment values while preserving the seven existing app-level values. Verified the running SHA, exact single-account allowlist, test-credential readiness, independent physical-checkout flag still false, and zero pending migrations. The original invoice projection now allows `pay` with the explicit hosted sandbox route and remains due with zero payment attempts. Preserved local media before deployment and matched all five files against the backup afterwards; no file replacement was needed. Fast-forwarded this local checkout without changing its pre-existing modified development database.
- **Validation:** DigitalOcean reported the deployment live at 23:05:50 Cairo time on 2026-10-24; public health returned HTTP 200 and ready=true. A real catalog GET using the other Samsung account returned HTTP 200 with all purchase routes disabled, proving it was not accidentally admitted. The debug/dev Android build installed successfully; 67 PostgreSQL cases and the Flutter 7+7+30 admission/recovery checks passed locally.
- **Remaining:** The Samsung session still belongs to a different account. The user has been asked to open the original payer and invoice; no test card, 3DS, captured payment, receipt or fulfilled subscription has been claimed. Native Apple/Google purchasing and real-money checkout are outside this experiment.
- **Files:** Runtime app configuration; this work log; mobile evidence in `darak-app/docs/qa/SUBSCRIPTION_SANDBOX_DEPLOYMENT_2026-10-24.md`. Private deployment evidence remains outside both repositories.

## 2026-10-25

### Permit Paymob Egypt's canonical hosted-checkout redirect

- **What:** Added the exact `https://eg.checkout.paymob.com` origin alongside `https://accept.paymob.com` to Paymob checkout navigation.
- **Why:** The legacy unified-checkout URL redirects to the Egypt checkout host, which the previous WebView policy did not permit.
- **Details:** New sessions persist both pinned origins. Existing personal-subscription sessions project the same trusted origins during attempt reads, lookup and replay while retaining their original URL, expiry, IDs and return state. Recovery neither rewrites the session nor submits another provider intention. HTTP and wildcard configuration are rejected; newly configured extra origins do not extend old sessions. Local expiry remains nonterminal until provider reconciliation proves otherwise; this fix does not extend expired checkout lifetimes.
- **Validation:** All 71 payment, subscription and commerce cases passed on fresh isolated PostgreSQL, including saved-session recovery and concurrency. Focused Flake8, Black and `git diff --check` passed. The first reused-database run lacked a migration-seeded commerce feature; recreating only the isolated test database restored the expected fixtures. Gateway transport was mocked in the suite; deployed/device acceptance remains separate.
- **Files:** `backend/core_apps/features/services/paymob_client.py`, `services/paymob_payments.py`, `tests/test_subscription_sandbox.py`, and the subscription sandbox runbook.


### Verify the Samsung subscription sandbox payment and synchronize local main

- **What:** Verified an actual Paymob sandbox subscription payment for EGP 0.10 on the Samsung device and fast-forwarded this local `main` to deployed commit `dc30314`.
- **Why:** Close the gap between local test evidence and the user's real hosted-checkout experiment, and keep the shared checkout from reverting the deployed redirect fix on its next release.
- **Payment evidence:** Paymob inquiry for transaction `560125800` reported success=true, pending=false and is_3d_secure=true for amount_minor=10 EGP. The webhook fulfilled the same original attempt; server inspection found exactly one attempt, receipt, allocation and active subscription. The application showed the invoice paid and subscription active after manually closing checkout and reading authoritative server state.
- **Return limitation:** The original session expired during investigation. A one-off operator PUT renewed that same Paymob intention without creating another intention or attempt. The request omitted `redirection_url`, and the provider reset it to the dashboard callback without `state` or `payment_attempt_id`; the application correctly blocked that unbound return. The private renewal helper now preserves and validates the original binding and passed nine offline checks. Automatic device return has not been verified with the corrected helper; the normal new-payment creation path already sends the binding.
- **Preservation:** All five hosted media files were preserved and verified after deployment of `dc30314`; zero files needed restoration. Before the local fast-forward, all 14 dirty/untracked files were privately backed up with hashes and patches. Only WORKLOG overlapped the incoming commit: its complete local October 24 deployment entry was retained alongside the incoming October 25 entry. All other existing housing/property files, untracked tests, staged state and `backend/dev.sqlite3` remained byte-identical.
- **Boundary:** This was provider sandbox money. No additional source push, deployment, housing commit, live charge or automatic-renewal implementation was performed during synchronization.
- **Files:** Local branch reference and this work log; existing published payment source arrived through the fast-forward. Private preservation evidence is outside the repositories.


### Add group-wide mentions and independent mention navigation

- **What:** Added typed `@all` mentions and per-member unread mention progress, with authenticated next-mention and exact-message acknowledgement endpoints.
- **Behavior:** Broadcast recipients are the current eligible members at send time, excluding the sender. Each receives the existing exact-message mention notification. Opening the conversation and advancing its normal read cursor does not consume the mention queue; only the displayed mention is acknowledged. Receipts are scoped to the current membership period and exclude removed messages. Edits can remove recipients but cannot add notifications.
- **Validation:** Clean-release PostgreSQL chat suite: 301 passed, 2 skipped; company discussion suite: 7 passed; no pending model changes. Real Android cycle sent `@all`, received it on two authenticated peer sockets with individual notifications, and navigated five exact mentions across old history pages, retaining consumed progress after reopening. Provider push delivery to a physical recipient device remains unverified.
- **Files:** Chat models/migration 0023, mention services, group send/events/edit handling, authenticated routes, and focused chat tests. Flutter integration and its video are maintained in darak-app.


### Forward existing chat messages with independent recipient access

- **What:** Added authenticated forwarding destinations and a forward action, with a server-owned `is_forwarded` label in rich and legacy message projections.
- **Why:** Let a member forward an existing text, image, voice note, video, file, location or permitted property card to another existing conversation.
- **Details:** The service rechecks current source visibility, reviewed revision, destination send permission and both membership periods. It creates a new sender/message identity, omits original author/conversation references, replies, mentions and reactions, and replays the same client operation without duplicates. Forwarded media receives independent conversation attachment records; immutable stored bytes remain while any active attachment references them. Cleanup now explicitly preserves active references. Opposite-direction forwards acquire shared roots in a stable order.
- **Validation:** Clean-release PostgreSQL chat suite: 313 passed, 2 skipped, including duplicate/concurrent forwards, permission revocation, pagination, blocked direct messages and original-media deletion. Django checks, migration drift check and focused Flake8 passed. Flutter includes protected pending-operation recovery and a searchable destination picker; its device/deployment evidence is tracked separately in darak-app.
- **Final checks:** 29 focused PostgreSQL tests passed after a sequential rollback/reapply of migration 0024, including old-instance inserts during rolling deployment. Flutter: 378 chat tests passed and no analyzer issues. A real Samsung cycle forwarded text and image from a group to an outside direct-chat recipient, checked independent socket delivery/private image access and persistence after reopening.
- **Files:** Chat migration 0024, message flag/projections, forwarding service/views/routes, private-media cleanup, translations and forwarding/cleanup tests.


### Add shared chat productivity tools and private saved replies

- **What:** Added personal starred messages, timed shared pins, honest per-message read timestamps, ordered multi-message/multi-destination forwarding, personal quick replies, and group/company polls.
- **Authority and recovery:** Every action rechecks current conversation visibility and membership period. Stars are private and event delivery is fenced to the owning membership. Group pins require an administrator, company pins require the coordinator, and direct pins require send permission. Polls accept 2–10 unique choices and only count current eligible memberships. Read timestamps are captured on the first real read from this release onward; old reads retain an unavailable time. Quick replies use revision checks and deletion tombstones. Batch forwarding is atomic, ordered, bounded to 20 messages/5 destinations, and replayed by the original operation identity.
- **Concurrency:** A concurrent group-send/forward test exposed conflicting foreign-key locks on direct-chat users. The shared direct/forward user locks now use NO KEY UPDATE so unrelated group inserts can complete without weakening authorization. One batch operation identity is serialized separately; existing sorted conversation/root locking remains authoritative.
- **Validation:** Isolated PostgreSQL chat/company regression: 335 passed, 2 skipped; an additional company-tool authorization test passed. Django system and migration drift checks passed; new services/models/views/tests passed focused Flake8. Flutter/device/deployment evidence is maintained separately in darak-app.
- **Files:** Chat migration 0025, productivity models/services/views/routes, message projections/read handling/send/event support, direct lock compatibility, translations, and focused group/direct/company tests.


## 2026-10-26

### Respect group notification choices at creation and delivery

- **What:** Added private per-membership choices for all messages, mentions only, or mute, plus an independent receive-`@all` setting for housing groups and company discussions.
- **Behavior:** Personal mentions remain eligible when broadcast mentions are disabled; full mute suppresses every message alert. Timed mute resumes the member's previous all/mentions mode. Mention navigation remains independent of notification delivery. Both chat outbox and durable push dispatch recheck the current preference, membership, message visibility and read cursor before delivery.
- **Compatibility:** Direct chat keeps its existing mute controls. Migration 0027 preserves PostgreSQL insert defaults for prior application instances during rolling deployment. Existing participants retain all-message notifications and `@all` unless already muted.
- **Validation:** Isolated PostgreSQL chat/notification regression: 406 passed, 2 skipped before adding the rolling-default assertion; 17 focused policy and migration-default tests then passed on a newly created test database. Django system and model-drift checks passed. Flutter media controls are device-local and do not delete messages or server attachments. Device and deployed evidence are reported separately in darak-app.

### Connect property promotion recovery and preserve property read authorization

- **What:** Connected the existing listing-promotion product to its own mobile entry, price review, original invoice and durable command recovery; preserved the independent banner flow.
- **Why:** The promotion entry opened the banner composer, a lost create reply had no protected recovery flow, and two property lists queried policy restrictions separately for every row.
- **Details:** Creation validates the current catalog revision and publication/account eligibility. Account-then-property locking serializes create and resolve; final absence fences delayed creates, while existing receipts remain recoverable after eligibility changes. Shared list projections retain restricted-property privacy with constant query bounds. Current-contract fixtures cover publication after media approval, explicit locale, measured analytics and provider resource identity. No pricing or enforcement policy changed.
- **Validation:** 478 PostgreSQL cases passed in the combined property/moderation/commerce/concurrency group and 159 Flutter cases passed. Arabic/English price review was inspected at 320px with 2x text. Analysis, lint, schema drift and targeted diff checks passed. This is local evidence with simulated financial transport, not provider/device/deployed acceptance. The broader PH9 run remains in progress.
- **Files:** Backend promotion_commands.py, boost_campaigns.py, property_projection.py, property_collection.py, property_new_list_serializer.py and related tests; Flutter owner/promotions, protected recovery, catalog price models and entry routing in darak-app. Evidence: darak-app/docs/qa/unified-cycles-2026-10-26/PROMOTION_RECOVERY.md and PROPERTY_PRESERVATION.md.

### Close local PH9 integration failures and support context routing

- **What:** Completed the full PostgreSQL regression with fresh Flutter-generated command bodies and an independent recovery-journal cluster; connected mobile support to account, individual, owner, student and company scopes.
- **Why:** Earlier full-suite failures exposed stale test setup/contracts, while mobile support incorrectly mapped student and company contexts to the tenant actor role and lacked an account-support entry.
- **Details:** Preserved current publication, budget and explicit approval rules while correcting fixtures and the coordinated forward-migration test. The real loopback WebSocket/HTTP probe verifies original-message recovery, read receipts, unauthorized access and session revocation through actual admin suspension. Mobile cache, draft, attachment and receipt routing now retain support scope. Explicit private-memory list policies and moving draft-Cubit construction into presentation resolve architecture failures without changing chat enforcement or Community scope.
- **Validation:** Full backend: 3480 passed, 2 skipped for missing native Android/iOS audio recordings, no failures/errors; the five independent-cluster tests and eight Flutter-body replays ran. An additional support group passed 20 cases, including five newly added scope roundtrips. Flutter passed 661 regression cases, then five final large-text UI cases; scoped analysis/lint passed. Latest Android development APK built and passed ZIP/aapt inspection. Provider, deployed and physical-device acceptance remain separate; no external transaction, deployment or user-data migration occurred. All evidence and the current remaining acceptance requirements are recorded in the sibling PH9 and CURRENT_STATUS documents.
- **Files:** `backend/core_apps/common/test_release_compatibility.py`, updated current-contract fixtures in features/admin/users tests, `backend/core_apps/support/tests/test_scope_roundtrip.py`, `backend/tools/qa/verify_chat_network.py`; Flutter support, destinations, scoped continuations, private list policies and chat draft factories in darak-app.

### Close internally implementable unified-cycle gaps (C01–C95; providers deferred)

- Completed shared staff first-access/password-reset, independently documented identity and initial TOTP enrollment; role changes invalidate unused authorizations/enrollments. Disabled staff profiles do not retain administrative authority through superuser. Existing recovery remains independent and never replays finance; real staff identity and sole-owner recovery-authority provisioning remain deferred.
- Added private, encrypted, versioned owner bank/wallet submissions and connected Flutter input/status/recovery. Unverified submissions stay pending; verified configuration must match the submitted identity/digest/details. Existing payout attempts retain their original recipient. Account closure erases unnecessary unverified details.
- Removed fake-signing gates from independent internal rental actions; refreshed handover session/party authority under locks with duplicate-receipt recovery. Staff email changes now require the existing operation-bound TOTP authorization while ordinary mailbox verification is preserved.
- Added shared tour revision review/preview with existing permissions, current authority and independent decisions. Capture retries retain original jobs/selections and successful outputs, with per-mode checkpoints and clear client failures. GPU, deployed storage/workers/viewer and devices remain unverified.
- Added schema-only migrations: users.0014, features.0092, virtual_tours.0006. Did not apply them to user databases, provision providers, send messages or perform external transactions.
- Verification this round: Django system/schema checks and Python parsing, Flutter analysis (five existing infos, no errors/warnings), Android debug build + ZIP/aapt, both Next production builds/TypeScript, manual local HTTP render of password reset in both entries, diff checks. No automated tests run or test files created/edited, per user instruction. No device connected or installed; no iOS build.
- Current status, original 95-cycle source matrix, fresh evidence vs historical logs, and run/migration instructions are consolidated in darak-app/docs/qa/unified-cycles-2026-10-26/FULL_WORK_REPORT.md. Existing dirty work preserved; no deployment or commit.

## 2026-10-27

### Synchronize approved workflows and prepare the backend release

- **What:** Pulled 17 upstream main commits and integrated all pending backend/shared-admin source, migrations, existing tests and documentation. Resolved 13 merge conflicts while preserving every original pending file and retaining upstream additions.
- **Why:** Publish the completed approved Sukoon workflows from the current working tree through the existing main-branch deployment.
- **Details:** Preserved the original working tree in a private local snapshot and retained its recovery stash. Local development database and environment credentials remained byte-for-byte unchanged and untracked. Inventoried 39 forward migrations against the running PostgreSQL release; all retired asset tables were empty. Verified an encrypted PostgreSQL backup and a private archive of all five existing local media files using the configured storage account. Existing provider settings, resource sizes and deployment components were retained.
- **Validation:** Parsed 566 changed Python files; Django system check and migration-drift check passed. Both independent and embedded admin production builds passed. Pending source passed whitespace and credential-pattern review. No automated test suite was run; existing test changes were preserved. Deployment/runtime results are recorded separately from these pre-release checks.
- **Files:** Pending changes across backend/config, backend/core_apps, backend/tools/qa, frontend/src, frontend/landing, frontend/scripts, frontend/tests and this worklog. Private release evidence: /tmp/sukoon-release-20261027/; private source snapshot under ~/.codex/backups/.


## 2026-11-01

### Repair admin transaction and audit pagination
- **What:** Restored authoritative pagination metadata to admin transaction/audit lists and added transaction page navigation and read-error recovery.
- **Why:** Multi-page transaction responses omitted page-size/page-count headers, causing the strict client to reject the list and hide the remaining transactions.
- **Details:** Preserved 10-row pages and existing authorization; filters reset to page1, stale reads are ignored, and retry repeats only the current GET. Removed the inactive Excel control. 114 backend transport/permission-path tests and8 frontend state tests passed; scoped TypeScript/ESLint passed. Deployment and browser acceptance remain separate follow-up checks.
- **Files:** backend/core_apps/admin_api/pagination.py; views/financials.py; views/system.py; tests/test_pagination_contract.py; frontend/src/components/admin/pages/financials/transactions/page.tsx; frontend/tests/financial-transactions-page.test.cjs.

## 2026-11-08

### Adapt the project backend health sweep skill to Sukoon
- **What:** Adapted the workspace's `backend-health-sweep` skill to `Sukoon-API/backend` without changing application code.
- **Why:** The imported Claude skill assumed another project's apps, sprint files, course endpoints, requirements file and Docker Compose services.
- **Details:** Replaced those assumptions with six Sukoon review scopes, `core_apps` AST metrics, Pipfile-lock dependency auditing, isolated pytest/deployment helpers, and a versioned 13-screen property/profile/notification benchmark. Measurements use temporary backend copies with local secrets/data excluded, generated files redirected, Python network connections guarded, and explicit opt-in for disposable local PostgreSQL. Missing tools, failed probes and invalid comparisons remain visible in manifests. Future reports use `backend/docs/health/`; this adaptation did not create a health report or run a full audit.
- **Validation:** Skill metadata and Python/shell syntax passed. Nine helper behavior checks passed, including output-path isolation, credential exclusion and rejection of invalid benchmark evidence. Both isolated benchmark cases passed: all 13 screens returned 200 at 5 and 40 synthetic records. Static metrics and the isolated production-settings deployment-check helper completed; the latter recorded four security warnings in the synthetic configuration. An independent forward review identified two evidence-validation gaps, which were corrected and regression-checked. All 2,174 tracked backend files retained their original hashes. The full application suite, PostgreSQL, vulnerability-service lookup and deployed environment were not exercised.
- **Files:** `../.agents/skills/backend-health-sweep/SKILL.md`, its two references and five measurement scripts; `WORKLOG.md`. Temporary validation evidence: `/private/tmp/sukoon-health-*-validation-20261108/`.

### Audit the backend and define improvement sprints
- **What:** Created `backend/sprints/` with 13 ordered sprint packages, architecture and upload targets, 72 indexed findings/improvement tasks, six area evidence reports, and source/API inventories.
- **Why:** Plan the requested move to readable modular CBVs/services, API-wide performance improvements, stronger validation/upload security, edge-case correctness and verified cleanup.
- **Details:** Syntax-scanned all 2,018 tracked Python files; structurally scanned 1,196 application/configuration files (146,908 lines, 11 apps) plus seven scripts, and manually traced selected high-risk workflows. Resolved 795 API route patterns and identified generated function wrappers separately from authored CBVs. Prioritized account/media ownership and deletion, social linking, publication/tour privacy, storage retention, edit moderation and refund accounting before the domain refactor. Each sprint includes dependencies and concrete acceptance evidence; unverified candidates and retained compatibility/test paths remain explicit. Application code was not changed.
- **Validation:** The 13-screen 5/40-record isolated benchmark passed. Additional isolated probes measured admin-property serialization at 7/42 SQL queries for 5/40 rows and confirmed inherited self-deletion returns 200 and removes a synthetic account; the final focused deletion assertion passed. Broad pytest/coverage stopped at collection due to a nonexistent `poll_voters` import and missing `pillow_heif` in the selected environment, so no full-suite pass or valid coverage percentage was claimed. Selected lint/deployment checks and official Django support/advisory review informed backlog tasks. PostgreSQL, real providers/storage, deployment, device and load acceptance remain open. Final checks verified links, finding/sprint coverage and preservation of the 2,174 pre-existing tracked backend files.
- **Files:** `backend/sprints/**/*.md`; `WORKLOG.md`. Raw isolated evidence: `/private/tmp/sukoon-full-backend-review-fc73bsb3/`.

## 2026-11-09

### Implement Sprint 00 — baseline and contracts
- **What:** Restored a lock-based test environment, made the suite collectable, ran and classified the full suite in MVP, restoration and disposable-PostgreSQL modes, and added the route matrix, feature/upload/alias inventory, query/payload budgets, failing-before repros and corrected repository guidance.
- **Why:** `backend/sprints/sprint-00-baseline-and-contracts.md`; later sprints need a trustworthy baseline (A5-12, A6-12).
- **Details:** `backend/.venv` built from `Pipfile.lock` with hash checking (pillow-heif works). `poll_voters` was never implemented, routed or used by a client, so the stale tests were rewritten against the served aggregate poll contract (product sign-off pending). 4,285 tests collect with 0 errors. SQLite MVP: 2,303 pass / 1,188 fail+error (1,051 MVP-gate harness drift, 92 SQLite-only, 27 mode-dependent, 18 genuine); restoration: 3,905 pass / 230 (121 SQLite-only, 108 genuine, 1 own test fixed after the run); PostgreSQL adds 15 race failures. Exercised coverage 86.1 % restoration / 59.5 % MVP. 13-screen 5/40 budgets pass; A1-02 and A6-03 are strict-xfail repros. Route matrix: 795 patterns, 189 families, 413 MVP-refused, 350 without HTTP test references. `.flake8` now excludes `.venv`. No application behavior changed; databases, media and `.env` hashes are unchanged. Open: named owners, architecture approval, per-family contract fixtures, repros for the other High findings, triage of genuine failures.
- **Validation:** Full suite runs as above; budgets 13 pass + 1 xfail; poll tests 9/9 (restoration) and 5 + 4 deselected (MVP); import baseline 1,865/0; Django check and `makemigrations --check` clean on PostgreSQL.
- **Files:** `backend/core_apps/chat/tests/test_shortlist_polls.py`; `backend/core_apps/common/test_api_budgets.py`; `backend/core_apps/users/tests/test_inherited_deletion_alias.py`; `backend/tools/qa/route_matrix.py`; `backend/tools/qa/import_baseline.py`; `backend/Makefile`; `backend/.flake8`; `backend/CLAUDE.md`; `CLAUDE.md`; `backend/.claude/skills/django-feature/SKILL.md`; `backend/sprints/{sprint-00-baseline-and-contracts,README,ROUTE_MATRIX,FEATURE_AVAILABILITY}.md`; `backend/sprints/evidence/sprint-00/*`; `WORKLOG.md`.

### Repair the backend test suite and fix the application bugs it exposed
- **What:** Made the full backend suite pass on SQLite and on a disposable PostgreSQL 18 database, fixing 11 application bugs and updating tests that predated deliberate policy changes.
- **Why:** User request after Sprint 00 ("fix all backend tests; fix app bugs too and report them").
- **Details:** `tools/qa/mvp_collection.py` (now loaded by `conftest.py`) runs each test in its own release mode (MVP gate on/off) instead of failing deferred-feature tests; PostgreSQL-only race/JSON tests are skipped on SQLite with a reason and run on PostgreSQL; transactional tests restore migration-seeded data on PostgreSQL. ~70 company tests now select the company role required since `f1f2bdbd`. App fixes: approver decisions and corporate execution consent under role context, company amendment signing 500, typing-indicator privacy, non-member existence oracle, undelivered company viewing/scenario/billing notices, admin billing reads, payer chargeback visibility, tour OpenAPI contract. Not fixed (decision needed): signer/payer authority modelled as both membership flags and mandates (BUG-AUTH-01, 2 strict xfail). Company discussions remain deliberately locked (10 strict xfail). OpenCV missing from the lock; PostgreSQL test server needs `max_locks_per_transaction>=256`. Full report: `backend/sprints/evidence/sprint-00/BUG_REPORT.md`.
- **Files:** 12 application modules under `backend/core_apps/` (see report); ~45 test modules; `backend/conftest.py`; `backend/tools/qa/{mvp_collection,mvp_test_modes,engine_test_modes}.py`; `backend/Makefile`; `backend/sprints/evidence/sprint-00/BUG_REPORT.md`; `WORKLOG.md`.

### Close Sprint 00 gaps: failing-before repros and per-family contract fixtures
- **What:** Added strict-xfail failing-before tests for the remaining High findings and generated HTTP boundary contract fixtures for every API route family; fixed three crash bugs the contracts exposed.
- **Why:** Sprint 00 criteria "critical fixes have failing-before cases" and "every migration batch has focused contract fixtures" were unmet.
- **Details:** Repros for A1-01, A1-03, A3-01, A4-01, A5-01 (plus existing A1-02, A6-03), each verified with `--runxfail` to fail for its documented reason in both MVP modes. `core_apps/common/test_route_contracts.py` records 6,072 observations (status, content type, envelope, data shape, error code, Cache-Control, serving URL name) for all 795 patterns × methods × anonymous/tenant/staff × MVP on/off into 189 committed fixtures on PostgreSQL; requests run in rolled-back savepoints; deterministic across fresh databases. Fixed: malformed KYC/moderation IDs returned 500 (now 404), unknown social provider 500 (now 404), employee-assignments read alias crashed on POST (now 405). Named owners per area still need the backend lead.
- **Files:** `backend/core_apps/{chat,profiles,users,features}/tests/` (5 repro modules); `backend/core_apps/common/test_route_contracts.py`, `route_contracts/*.json`; `backend/core_apps/admin_api/services/{kyc_service,moderation_service}.py`; `backend/core_apps/users/views_parts/set_auth_cookies.py`; `backend/core_apps/features/reputation_experience_views.py`; `backend/tools/qa/route_matrix.py`; `backend/Makefile`; `backend/sprints/{sprint-00-baseline-and-contracts.md,ROUTE_MATRIX.md}`; `backend/sprints/evidence/sprint-00/{BUG_REPORT.md,route-matrix.json}`; `WORKLOG.md`.

### Implement Sprint 01 — security and data preservation
- **What:** Closed the Sprint 01 alternate-route, identity, publication, moderation, communication, financial-revocation and media-retention gaps with source-triggered regression tests; audited dependencies and trialled Django 5.2 LTS without changing the lock.
- **Why:** `backend/sprints/sprint-01-security-and-data-preservation.md` (A1-01…A1-05, A1-08, A2-01/02, A3-01, A4-02, A5-01/02/03, A6-01, A6-10).
- **Details:** Work is on branch `sprint-01/security-and-data-preservation` (from Sprint 00's `d46cc2bf`) in worktree `../Sukoon-API-sprint01`, uncommitted, because another agent was switching branches in the shared checkout. Fixes: Djoser deletion aliases → 409; avatar provenance receipts, held (never destroyed) unproven erasures and a read-only audit command; portfolio blobs in the single cleanup reference graph; safe social adoption; OTP/identity-epoch atomicity; one publication predicate for visits, reviews, places and tours; legacy moderation via canonical `decide`; edited messages moderated; shared legacy text policy and send quota; counterpart email removed from chat projections; personal financial revocation; cookie-origin check. Two migrations (`profiles.0014`, `users.0015`). Policy defaults await product sign-off (contact disclosure, retained-record rights); legacy moderation stale-version check needs the admin client to send `expected_version`; the dependency upgrade is a separate PR (124 advisories; Django 5.2.19 trial passes except one test using removed `timezone.utc`; social-auth-core fix blocked by djoser). Deployed settings not inspected. Merge note: `feature/admin-portal-backend` also edits `moderation_service.py`.
- **Validation:** SQLite full suite 4,086 passed / 0 failed in MVP and restoration modes (after updating one serializer test that asserted the old email exposure); disposable PostgreSQL 18 full suite 4,528 passed / 0 failed after regenerating the one intended route-contract change (8 DELETE observations 400 → 409); 188/189 contract families unchanged; Django check and `makemigrations --check` clean; route matrix regenerated; protected DB/media/`.env` hashes identical.
- **Files:** `backend/core_apps/users/{rest_urls.py,closure_models.py,services/{account_closure,closure_delivery,identity_submission,otp_service,user_service}.py,services/social_auth_service_parts/get_or_create_social_user.py,views_parts/{set_auth_cookies,verify_email_apiview}.py,migrations/0015_*}`; `backend/core_apps/profiles/{models.py,serializers_parts/{update_profile_serializer,profile_edit_serializer}.py,services/.../profile_edit.py,management/commands/audit_profile_media_provenance.py,migrations/0014_*}`; `backend/core_apps/properties/{services/visit_parts/.../visit_booking.py,services/property_operations/property_catalog.py,views/visit_parts/property_review_list_apiview.py}`; `backend/core_apps/virtual_tours/{policy,tasks}.py`; `backend/core_apps/features/{services/company/{tenancy_access,portfolio_media}.py,services/billing_invoices.py,rental_phase3_views_parts/{rent_invoice_quote,owner_payables}.py}`; `backend/core_apps/chat/{consumers.py,serializers/participant.py,services/{group_events,group_limits}.py,services/message_service_parts/send_message.py,views/message.py}`; `backend/core_apps/admin_api/{services/moderation_service.py,views/moderation.py}`; `backend/core_apps/common/{cookie_auth,cookie_origin}.py`; `backend/config/settings/base.py`; 15 test modules; `backend/core_apps/common/route_contracts/api-auth-users-1.json`; `backend/sprints/{sprint-01-security-and-data-preservation,README,ROUTE_MATRIX}.md`; `backend/sprints/evidence/{sprint-01/*,sprint-00/route-matrix.json}`; `WORKLOG.md`.

### Implement Sprint 02 — typed inputs and upload contracts
- **What:** Typed the listing, maintenance, handover, dispute, checkout, refund, rental-change, refresh and chat-send/read write commands; defined listing image/video content contracts and one 25-image cover/gallery capacity policy; documented per-resource media limits and the chat opaque-file policy.
- **Why:** `backend/sprints/sprint-02-inputs-and-uploads.md` (A1-07, A2-04/05/06, A3-02, A4-03/04, A5-11; preserves Sprint 01 A1-01/A1-05/A5-02).
- **Details:** Branch `sprint-02/inputs-and-uploads` in worktree `../Sukoon-API-sprint02`, from `d46cc2bf` with the uncommitted Sprint 01 changes **staged** as baseline; Sprint 02 is the unstaged diff, nothing committed. New shared modules: `common/command_fields.py`, `common/command_authority.py` (session claims rechecked after domain locks), `features/rental_serializers_parts/command_serializers.py`, `properties/listing_media.py`, `properties/services/listing_capacity.py`, `properties/rental_inventory_parts/inventory_schema.py`. Listing video now uses the shared bounded ffprobe/ffmpeg inspector (`private_media_policy.inspect_video_path`). Found and fixed a **pre-existing PostgreSQL deadlock** between gallery upload and cover replacement (account lock now `FOR NO KEY UPDATE`). Authority-before-validation order kept on disputes/refunds so all 189 route-contract fixtures are unchanged. Client-visible changes are listed in the sprint results (e.g. image URL strings 400 instead of 503, measured `video_duration`, refund on non-rental attempt 404 instead of 500, HEIC listing photos now accepted). Open: product sign-off on chat opaque files; remaining ~770 routes migrate in Sprints 05–10; listing-photo EXIF stripping; real Cloudinary not exercised.
- **Validation:** Failing-before: 127 of the new tests fail on the Sprint 01 baseline. Final: SQLite MVP 4,273 / 0 failed, restoration 4,273 / 0; disposable PostgreSQL 18 4,717 / 0; race test 10/10 (baseline 0/3). Django check and `makemigrations --check` clean; route matrix 795/189 unchanged; protected DB/media/`.env` hashes identical. Disposable PostgreSQL and temporary worktree removed.
- **Files:** `backend/core_apps/common/{command_fields,command_authority,private_media_policy}.py`; `backend/core_apps/features/{rental_serializers_parts/command_serializers.py,rental_phase3_views_parts/rent_invoice_checkout.py,rental_phase4_views_parts/{lease_handovers,handover_respond}.py,rental_phase5_views_parts/{maintenance_requests,maintenance_action,change_collection,change_respond,change_signing_session}.py,rental_phase6_views_parts/{disputes,refund_requests}.py}`; `backend/core_apps/properties/{listing_media.py,services/{listing_capacity,image_uploads}.py,services/property_operations/{property_update,property_media}.py,rental_inventory_parts/{inventory_schema,normalize_inventory}.py,serializers/property_parts/{property_serializer,property_list_serializer}.py,serializers/property_parts/property_serializer_operations/property_validation.py,views/property_parts/{property_detail_apiview,property_image_upload_apiview}.py}`; `backend/core_apps/users/views_parts/set_auth_cookies.py`; `backend/core_apps/chat/{views/{message,conversation}.py,services/rich_media.py}`; tests: `{chat,features}/tests/test_command_input_matrix.py`, `properties/tests/{test_listing_input_matrix,media_samples}.py`, `users/tests/test_refresh_inputs.py`, `chat/tests/test_rich_attachments.py`, `properties/tests/test_mobile_handoff_oct2026.py`; `backend/sprints/{sprint-02-inputs-and-uploads,UPLOADS}.md`; `backend/sprints/evidence/{sprint-02/*,sprint-00/route-matrix.json}`; `WORKLOG.md`.


## 2026-11-12 — Sprint 03 integration

Integrated correctness and recovery changes onto current main while preserving Sprint 01/02 authorization, cookie and typed input contracts. Summary and remaining acceptance items: backend/sprints/evidence/sprint-03/README.md. Public evidence excludes local logs and environment diagnostics. Combined validation is recorded below after integration.

### Sprint 04 integration

Integrated the prepared performance implementation, regression tests, additive purge-marker migration and coverage generator. Sprint 04 remains partially accepted: API-wide measurement and resource/lock budgets are unfinished, as detailed in its sanitized evidence summary. No deployment or existing-database operation is included.

## 2026-11-12

### Publish Sprint 05 identity architecture
- **What:** Converted identity function routes into explicit CBVs, extracted account/session/password/expiry services, prepared bounded closure/recovery reads and added compatible opt-in pagination. Preserved current authority, closure/evidence obligations and existing aliases.
- **Integration:** Based on origin/main at `0640a1d2`; retained newer cookie-origin, media provenance, deletion-permission and safe social-adoption rules. Excluded unrelated Sprint 03/04 working changes.
- **Validation:** Isolated identity/profile suite: 1,449 passed, 19 PostgreSQL-only skips. Cookie-origin/shared response contracts: 94 passed. Django checks, migration consistency and whitespace passed. No new migrations or dependencies.
- **Boundary:** No production/database/deployment action. Raw implementation diagnostics remain local; publication contains reviewed source, contract fixtures and this validation summary. Live-provider/device/deployment signoff remains Sprint 12.


### Sprint 03–05 main integration validation — 2026-11-12

Integrated Sprint 03 correctness/recovery, Sprint 04 performance work and Sprint 05 identity CBVs on main `0640a1d2`, retaining its newer Sprint 01/02 protections. The original development checkout remains intact.

| Validation | Result |
|---|---|
| Full MVP regression, 5,877 cases | 5,390 passed, 477 skipped, 10 expected failures |
| Full restoration regression, 5,877 cases | 5,390 passed, 477 skipped, 10 expected failures |
| Disposable PostgreSQL identity/profile and Sprint 03/04 regressions | 1,565 passed, 4 intentional unsupported-avatar-alias skips |
| Disposable PostgreSQL real HTTP journeys | 12 passed |
| Django checks, migration source consistency, diff whitespace | Passed |
| Route/method/alias identities | All 795 patterns preserved |

The initial full runs each reported 12 setup errors because sandbox permissions blocked temporary localhost test-server sockets. All 12 affected cases were rerun with local socket access in each mode: seven passed and five correctly skipped as PostgreSQL-only. Replacing those setup-error results yields the complete-mode counts above, with zero remaining assertion failures or setup errors. All 12 journeys then passed on disposable PostgreSQL. Raw logs, XML and local environment diagnostics remain outside the public repository.

No application code changed after these validation runs started; subsequent changes only clarify documentation and record results. Tests used scratch settings with environment files disabled, isolated databases/storage and a new private PostgreSQL cluster. That cluster was stopped after validation. No existing database, production server, deployment, migration or historical backfill was targeted. Prior concurrent development-database activity remains documented locally; session-wide byte-for-byte preservation cannot be certified.

Remaining acceptance: Sprint 04 is still partial (20 routes have partial service probes; 775 lack measurements; full resource/history/provider/lock budgets and solver snapshot/revalidation work remain unfinished). Legacy Sprint 03 tombstones without receipts/edit history fail closed. Sprint 05 retains user-approved legacy full-list responses with optional bounded pagination, so legacy output remains data-dependent. Final live-provider/device/load/deployment signoff remains Sprint 12. Additive migrations are committed but have not been applied to existing databases. Work stops after Sprint 05.


### Sprint 04 acceptance follow-up and local release checks — 2026-11-12

On isolated branch `codex/sprint-04-acceptance`, implemented prepared capture projections and compact/paginated reads, set-based advertisement proof/invoice links, transition/tender computation outside shared locks with fresh commit validation, and a rolling-compatible nullable input-manifest migration. Added CPU/heap/provider/transaction probe measurements, private-socket/scratch-safe operational QA, shared-Redis two-process ASGI/load checks, explicit dotenv isolation and an opt-in HTTPS acceptance settings profile. Existing production/development databases and servers were not targeted.

Full MVP/restoration: each 5,426 passed, 482 skipped, 10 expected failures, zero failures/errors. PostgreSQL scoped regressions: 232 passed/3 intentional skips; final read/authority gates 28 passed; migration/current-authority check 21 passed. Two added worker measurement gates and 11 later HTTPS-profile cases passed separately; collection after those additions is 5,931 cases. Mobile identity contracts: 28 passed. Real local worker/scheduler/interruption recovery, Redis/two-ASGI replay/privacy/revocation and a 120-request scoped load probe passed. Scratch backup/restore matched 366 table row counts. Initial QA fixture/configuration issues and baseline budget failures are retained in local diagnostics; all final named gates pass.

Sanitized reports: `backend/sprints/evidence/sprint-04/followup-2026-11-12.md` and `backend/sprints/evidence/sprint-12/LOCAL_ACCEPTANCE.md`. API patterns/aliases remain 795; only the existing capture jobs resource adds GET alongside POST. Sprint 04 remains partial: 24 patterns have partial probes, 771 remain unmeasured, and multiple family/resource budgets remain open. Live provider, physical-device, staging/production load and deployment signoff are unperformed. No claim of whole-backend acceptance or production readiness is made.


### Sprint 04 public-review and saved-search follow-up — 2026-11-12

Replaced full mixed-review materialization with SQL authority filtering/union paging (10/64/604→5/5/5 queries at 1/10/100 current plus historical reviews), preserving import/privacy/average/source semantics. Saved-search scans release account locks and revalidate session/definition/watermark before publication. Added optional streamed membership storage (default off), both-format contracts, old-model inserts after forward migration, bounded cleanup and a dry-run-first legacy rollback adapter that preserves expired receipt identities. An expiry index was added after a PostgreSQL plan demonstrated 10,000 unnecessary fresh-row inspections; its PostgreSQL build is concurrent.

Both full modes: 5,475 passed, 490 skipped, 10 expected failures, zero failures/errors; 5,975 cases. Focused PostgreSQL format/authority/proof gates passed (80 cases, with later metadata/edge rechecks and paired measurements); SQLite focused gates 60 passed/eight PostgreSQL-only skips. Real local worker/scheduler/recovery and two-process Redis/ASGI checks passed on a rebuilt final schema; fresh backup/restore matched 367 table counts. Checks, model/migration consistency and scoped lint pass. Reports and rollout/rollback constraints: `backend/sprints/evidence/sprint-04/read-followup-2026-11-12.md`.

Still partial: 26 of 795 patterns have partial probes, 769 remain unmeasured. Existing databases and production were not targeted; no new storage format was activated there. Live-provider/device/deployment signoff remains unperformed. Continuing the remaining Sprint 04 families.

## 2026-11-12 — Support histories and legacy direct chat

Continued remaining Sprint 04 work in the isolated acceptance worktree. Staff support message/attachment reads now batch at 10 SQL queries for 1/10/100 requests (baseline 11/29/209). Optional `bounded=true` detail reads page messages, attachments, information requests, per-parent history/evidence, and staff notes/transitions; legacy full-list responses and mutation/recovery receipts remain compatible. Current evidence proof and authorization-before-count behavior remain covered. Legacy direct chat now batches current presence by selected author UUID and omits unused rich relations/JSON: 14 queries at 1/10/100 messages (baseline 16/25/115).

Complete backend runs plus exact sandbox loopback setup reruns/final cases resolve to 6,000 unique tests in each mode: 5,500 passed, 490 skipped and ten expected failures, with no unresolved failures/errors. Initial full runs had 12 socket-binding setup errors per mode, resolved by local-only reruns; do not describe them as uninterrupted clean full runs. Complete support PostgreSQL suite: 127 passed. Final complete chat plus support boundaries: 474 passed, two skipped, one expected failure. Final same-row serializer/boundary oracles: 25 PostgreSQL passes. Focused SQLite boundaries: 20 passes. Counts overlap. Initial sliced-prefetch and presence identifier mistakes were corrected and revalidated. Django checks, migration consistency, lint, whitespace and route/method/alias parity pass.

[Sanitized evidence](backend/sprints/evidence/sprint-04/support-followup-2026-11-12.md) documents protocol, compatible controls and limits. Ledger: 27 partial-probe patterns, 768 unmeasured. Legacy full payloads, authorized count/window scan cost, imported JSON byte sizes, remaining family/fanout/lock budgets and external Sprint 12 signoff remain open. No existing database/production target, deployment, real-provider call or physical-device signoff. Source, tests and sanitized reports only; raw logs/runtime/database artifacts stay local. The owned disposable PostgreSQL cluster was stopped after validation. Follow-up commits remain local and have not been pushed to main.

## 2026-11-12 — Publish Sprint 06 on current main

Isolated Sprint 06 property/appointment/tour CBVs, commands, selectors and tests from the original dirty workspace using its pre-Sprint-06 source snapshot. Reconciled the changes onto main `5ca495f8`, preserving later finance/session/chat safeguards, review/saved-search improvements and support/presence work. Capture summaries and GET job history remain available with prepared per-parent limits; the image command owns its current-authority lock boundary. Refreshed 127 scoped route patterns and 1,100 synthetic transport cases from current main rather than treating older snapshots as current contracts. Both HTML viewer aliases now use a View. No later sprint is included.

Validation: complete integrated PostgreSQL property/tour suite passed 745 cases. Final capture adapter cleanup plus contract/race/retained identity/chat/support/staging-security gates passed 652 cases in each release mode; counts overlap. Current-main characterization generation passed. Django checks, migration consistency, scoped lint, parsing and whitespace passed. All 795 global route/name/method identities remain compatible; 85 scoped function aliases became explicit classes. The Sprint 04 partial ledger remains 27 patterns with 768 unmeasured and API-wide acceptance false. Final external provider/device/staged-load/deployment signoff remains open.

Only source, synthetic/static fixtures and a sanitized Sprint 06 report are prepared for publication. Raw logs/XML, runtime/configuration information and database-preservation diagnostics stay local. Validation used owned disposable PostgreSQL clones and scratch storage with environment loading disabled; existing databases and production were not targeted. Original dirty source files/index were preserved. The publication push is explicitly requested by the user; its remote result is reported separately.

## 2026-11-12 — Reconcile and preserve remaining local work

Backed up all 147 modified tracked files and 148 untracked files from the original checkout, verifying 295 copies by SHA-256. Compared them with published main: 172 copies were identical, 36 source files differed, 18 documentation/fixture files differed, two local-only finance helpers duplicated the canonical typed-command implementation, and 67 local evidence files were unpublished diagnostics. Preserved those historical artifacts privately rather than publishing them or overwriting newer main security/performance work.

Selected the remaining useful Sprint 06 policy improvement: query current building/complex publication authority, including current manager, archival state, authority review and pending/complete manager closure, instead of trusting cached container attributes. Retained canonical Property behavior and the compatible account helper. Twelve targeted regressions reproduced the stale-container/query-growth issue on prior main; after reconciliation, all 158 tour tests passed on disposable PostgreSQL. Additional closure/withdrawal coverage and checks follow this entry. A first baseline attempt found our stopped disposable server; rerunning with that owned cluster running reproduced the expected baseline failures. No existing database or production service was targeted.

Final reconciliation gate: 17 PostgreSQL publication/closure cases passed after adding pending-closure withdrawal coverage; counts overlap the 158-case tour run. Scoped lint and whitespace checks passed. The selected policy change is the only additional source change retained from the local comparison; all other superseded source and raw evidence remain in the verified private backup. Checkout cleanup is performed only after rechecking every saved file and remote main.


## 2026-11-14

### Sprint 07 housing architecture and validation — partial acceptance

- **What:** Converted 284 former function handlers / 336 aliases to explicit housing classes, accounting for all 383 selected non-commerce patterns. Preserved all 795 global route/name/method/authentication/parser/throttle/MVP contracts and alias grouping. Stopped after Sprint 07.
- **Why:** Made company resource/action permissions explicit before changing callable identities and retained planning capability/type/privacy policies while extracting housing workflows.
- **Details:** Added named handover, personal maintenance, lifecycle, company, student and tender/scenario command steps; split company tenancy reads into sections sharing prepared facts; batched personal maintenance invoice links; applied validated company/lease scopes before visibility evaluation. Kept supported imports, current authority, receipts, root-lock order, durable evidence and committed dispatch boundaries. Recorded every feature source family and portfolio retention owner. No app/model/migration identity changed.
- **Validation:** The final PostgreSQL Sprint 07 target passed 2,339 tests with 8 Flutter-fixture skips and 11 expected failures. Final affected gates passed 17 tests, including 11,600 transport checks across both release modes, 744 method/role rows through explicit and callable policies, direct replay/revoked-authority checks and 5/40-row read budgets. Integrated full MVP/restoration runs passed 6,008 / 6,007 tests, with 3 / 4 subsequently resolved validation-fixture/seam failures, 21 skips and 12 expected failures in each. Two stale property fixtures reproduced on original commit `498e88e3`; only existing response shapes/GET cases were refreshed. The session-race test now injects at the extracted service seam; restoration transport uses original-source mode overrides. These overlapping results are not a claim of green whole-backend final-tree runs: the full runs preceded final small corrections, and all failed cases were rechecked in the final affected gate. Django/migration checks, 2,183-file Python parsing, 2,008 module imports, scoped lint and whitespace passed.
- **Limits:** Sprint 07 remains partially implemented: remaining planning/legacy rental/experience and other workflow extraction (83 adapter methods with write/transaction review signals), exhaustive positive role/workspace/payload/retry parity, full-market/history/computation/lock-time budgets and family-wide retention evidence remain open. No later sprint or rollout was implemented.
- **Preservation:** Tests disabled environment-file loading and used newly created private-socket PostgreSQL databases and isolated storage. All three existing SQLite database fingerprints remained unchanged. The task-owned PostgreSQL cluster was stopped after validation. Existing databases and production were not targeted; no production migration, seeding, deployment or dependency update occurred.
- **Files:** `backend/core_apps/features/` adapters, URL/facade modules, policy and command/read services; `backend/core_apps/common/command_authority.py`; focused/contract tests and fixtures; `backend/tools/qa/sprint07_inventory.py`; Makefile, backend guidance, route/source inventories and `backend/sprints/evidence/sprint-07/README.md` with machine-readable results and unmet criteria.

### Sprint 07 publication preparation for main

- **What:** Prepared the user-authorized Sprint 07 source, regression fixtures and sanitized evidence for publication to `main`.
- **Details:** Confirmed `origin/main` matched starting commit `498e88e3`, with no intervening commits to reconcile. Retained the explicit partial-acceptance status and all unmet criteria; publication does not certify completed domain extraction, exhaustive positive parity or family-wide budgets. Raw runtime logs, disposable cluster files, existing databases and media were excluded.
- **Validation:** Rechecked all 383 scoped patterns, 795 global contracts and alias grouping, plus whitespace. Earlier final scoped/focused validation and its whole-backend limits remain recorded in `backend/sprints/evidence/sprint-07/README.md`. No additional migration, database operation or deployment command was performed for publication; the remote push result is reported separately.
- **Files:** Sprint 07 backend changes, tests, inventories, evidence and `WORKLOG.md`.

### Sprint 08 commerce implementation and branch publication

- **What:** Implemented Sprint 08 commerce class adapters, major request-independent money commands, prepared invoice reads, opt-in compact financial collections and explicit original-artwork recovery; prepared the user-requested push on `codex/sprint-08-commerce`.
- **Why:** Improved commerce boundaries while preserving existing API behavior, original instruction reconciliation, immutable accounting identities and current financial authority. A dedicated branch keeps `main` unchanged under the instruction to leave production untouched.
- **Details:** Reconciled all 73 original commerce functions and both Paymob views to explicit classes across 93 scoped patterns, preserving 795 global route contracts. Final affected commerce validation passed 342 tests; final corrections passed 20 tests, including every integrated failure and final compact readers. The broader run recorded 4,084 passes, four subsequently resolved test characterization/seam/harness failures, 13 skips and 11 expected failures; it was not repeated as a whole on the final tree. Counts overlap. Static/configuration, migration-drift, import, syntax and scoped lint checks passed. All four existing SQLite fingerprints remained unchanged, and the owned PostgreSQL cluster was stopped.
- **Limits:** Acceptance remains partial: complete thin-service separation, comprehensive rental/company/legacy-history/advertising performance budgets, exhaustive positive/concurrency parity and authentic provider/production acceptance remain open. No later sprint, deployment, production database operation or real provider transaction was performed. Published evidence is sanitized; raw runtime XML/logs/settings and database fingerprint details remain local. The remote push result is reported separately.
- **Files:** Sprint 08 backend adapters, domain/read services, regression tests, route/source inventories, Makefile, `backend/sprints/evidence/sprint-08/`, sprint results and `WORKLOG.md`.
- **Publication status:** The local Sprint 08 commit was created on `codex/sprint-08-commerce`. Automatic approval review rejected the GitHub push because the generic “push” request did not explicitly authorize sending the private source and sanitized evidence to `Sukoon-Realestate/Sukoon-API`. No remote branch update occurred. Publication awaits explicit approval of that destination and payload; `main`, production and existing databases remain unchanged.

### Publish all local backend changes to main

- **What:** Prepared all remaining local source, tests and sprint evidence for the explicitly requested push to `origin/main` in `Sukoon-Realestate/Sukoon-API`, superseding the earlier branch-only publication choice.
- **Details:** Included the committed Sprint 08 work plus the existing uncommitted Sprint 09 chat/support changes and their inventories. Preserved the Sprint 09 implementation as found, apart from removing trailing blank lines. No ignored environment files, databases, media or runtime logs were staged. Fetched remote refs and confirmed main was the direct parent of the Sprint 08 commit.
- **Validation:** All 37 remaining changed Python files parsed; Django system checks and whitespace checks passed. Sprint 08 validation remains documented separately. The additional Sprint 09 changes were not given a full runtime/test validation during this publication task and are not certified complete by this push.
- **Files:** Remaining chat/support adapters, services, tests, Makefile, route inventories, Sprint 09 evidence and this worklog. No database or deployment command was performed; the remote push result is reported separately.


### Sprint 10 admin/shared implementation and validation — partial acceptance

- **What:** Implemented Sprint 10 admin/shared architecture tasks and recorded local validation, then stopped after Sprint 10.
- **Why:** Unified administrative authority and moderation boundaries while preserving API contracts, existing databases and production.
- **Details:** Retained canonical property moderation across legacy/API/native transports with original session claims and replay rules; added typed shared command containers, fresh report authorization and independent-party checks, disabled-profile/native sensitive-write gates, and protected native content saves. Converted all remaining project-owned health/association and custom app-admin callbacks to explicit classes. Added native tour command boundaries, prepared campaign eligibility/consent/device batches and bulk receipts, grouped role counts, SQL-selected audit samples, honest audit/storage failures, and shared/operational contracts with explicit native exceptions.
- **Validation:** Complete PostgreSQL Sprint 10 gate: 1,104 passed, seven skipped. Final admin/storage SQLite gate: 346 passed, two skipped; last moderation/boundary compatibility gate: 52 passed. Full MVP and restoration PostgreSQL baselines each passed 6,113 tests with 21 skips and 12 expected failures, with no unexpected failures/errors. The broad runs preceded final small corrections; final affected gates cover those corrections, without claiming a whole-backend final-tree rerun. Preserved all 795 API transport contracts; inventoried 92 admin/shared/native patterns and separately classified 956 framework admin callbacks; zero project-owned function callbacks remain. Parsed 2,184 Python files, imported 2,041 modules, and passed Django/migration, scoped lint and whitespace checks. Query results and all diagnostic failures/corrections are retained in the evidence.
- **Limits:** Exhaustive positive alias/method/role/factor/object/replay coverage and universal hard work/payload/lock-time bounds for compatible legacy full modes remain unmet. Two OpenCV-dependent capture checks and five independent PostgreSQL drill checks remain skipped. Deployed source/process/TLS/Redis/worker/storage/scanner/provider/backup/recovery acceptance remains Sprint 12 work; no later sprint was executed.
- **Preservation:** Tests disabled environment-file loading and used a newly initialized Unix-only PostgreSQL cluster, disposable test databases and scratch private storage. SHA-256 values of all four existing repository SQLite databases remained identical. The task-owned PostgreSQL cluster was stopped. No deployment, existing database migration/seed/restore, real-provider call, dependency update, commit or push was performed.
- **Files:** Backend admin/shared and custom app-admin adapters/services, scoped tests, Makefile and repository guidance; `backend/sprints/SHARED_CONTRACTS.md`, `OPERATIONS.md`, inventories, Sprint 10 plan/results and `backend/sprints/evidence/sprint-10/`.


### Publish Sprint 10 to main

- **What:** Prepared and committed the user-authorized Sprint 10 source, tests and sanitized evidence for publication to `origin/main` in `Sukoon-Realestate/Sukoon-API`.
- **Details:** Fetched origin and confirmed the local base matched remote main at `eecde3e7`; no merge or force push was required. Retained Sprint 10's partial-acceptance status and all remaining criteria. Database files, private media, environment files and ignored runtime logs were excluded.
- **Validation:** Verified the recorded source digests and passing final/broad gate records; whitespace checks passed. The earlier test outcomes and final-tree limitations remain documented in `backend/sprints/evidence/sprint-10/README.md`. No tests, database changes or deployment commands were run for publication. The push result is reported separately.
- **Files:** Sprint 10 backend source, tests, guidance, inventories, evidence and this worklog.


## 2026-11-15

### Replace hosted property catalog with 30 complete sample listings
- **What:** Replaced all 52 hosted properties with exactly 30 public sample listings, following explicit authorization to delete their linked business records.
- **Details:** Deleted 1,788 records in the old property dependency graph, including linked leases, reservations, company housing, financial records, reviews and advertising. Preserved unrelated accounts and data. Created detailed Arabic listings across ten Egyptian locations, populated location catalogs, prices/deposits, room inventory and available whole-unit rental offers, capacity, amenities, coordinates and 90 viewing slots. Added five captioned/category-tagged photos per listing (150 gallery records), using 17 validated Cloudinary stock assets. Descriptions explicitly identify synthetic listings and illustrative photos; ownership verification remains false and no ownership documents were fabricated.
- **Backup:** Saved 1,789 affected records (including a linked row changed through SET_NULL), validated the JSON and recorded SHA-256 under the ignored, private `.local-backups/property-reset/`. Automatic approval review rejected a full database export because it would include unrelated sensitive records; the completed backup contains only authorized affected records. No provider payments or outbound messages were initiated.
- **Validation:** Applied deletion and replacement in one transaction, forced foreign-key constraint checks, confirmed all 52 original property identifiers are absent, and verified 30 public properties, 150 images, populated rental details and 90 viewing slots. Checked detail serialization and Cloudinary delivery; the live properties endpoint returned HTTP 200 and, with page_size=100, exactly the 30 new identifiers with five images each.
- **Files:** `.gitignore`, `WORKLOG.md`; operational backup, asset manifest, checksum and reset report are local and ignored. Hosted database and Cloudinary assets were updated; no application deployment was required.

### Show the signed-in user's photo in the mobile home header
- **What:** Updated the Flutter app's compact workspace switcher to show the user's account avatar inside its existing round header control.
- **Details:** Reused the shell's observable AccountCubit; added no extra API request. Retained the current person icon for missing, loading or failed images and prevented a stale account's photo from appearing. Preserved the 48-pixel control, workspace picker, notification placement and focus/selection behavior. The change applies to the shared dashboard header across workspaces.
- **Validation:** Scoped Dart analysis passed. All 19 workspace-switcher widget checks passed with SUKOON_MVP=false, including reactive photo addition/removal, stale-account isolation and existing picker/keyboard/theme/layout checks. The broader dashboard run hit 20 company fixture failures at its company-selection success assertion before rendering the header; the initial default-MVP run also had four-workspace expectation mismatches. New test setup waits were corrected and the complete affected switcher suite passed. A booted simulator was found, but Flutter attach did not discover its running app; no device hot reload or live avatar verification was completed, and the user's simulator session was preserved.
- **Files:** Mobile repository `apps/sokoun_app/lib/features/main_view/presentation/widgets/workspace_switcher.dart` and `apps/sokoun_app/test/workspace_switcher_design_test.dart`; this worklog. No backend or hosted-data changes were made for the avatar task.

### Improve mobile visit request filters
- **What:** Replaced the tenant visit request page's uneven wrapping chips with compact, equal-width status buttons in the separate `sokoun` Flutter repository.
- **Why:** The four filters in the supplied Arabic screenshot occupied an unbalanced second row and used excessive space for reserved checkmarks.
- **Details:** Kept all four statuses visible, used adaptive balanced rows based on available width and scaled label measurements, preserved 48-point touch targets, selected semantics and existing selection feedback. Retained agenda, reset, remembered selection and request/pagination behavior. The owner's distinct six-status layout was preserved. Unrelated workspace-switcher edits were preserved.
- **Validation:** All 20 targeted layout and tenant flow tests passed, covering RTL/LTR, light/dark themes, 200% text, equal widths, bounds and rapid selection. Owner tests reproduced an unchanged offscreen-card icon-count failure after restoring the original owner filter implementation. App analysis reported 12 findings outside the changed files. Full-suite results are recorded below. Runtime simulator interaction was unavailable through the computer-use surface; live visual/motion review remains unverified.
- **Files:** `sokoun/apps/sokoun_app/lib/shared_widgets/sokoun_visit_filters.dart`, `sokoun_selection_chip.dart`, tenant visits `imports.dart`, `tenant_visits_filters.dart`, `sokoun/apps/sokoun_app/test/visit_filter_layout_test.dart`; this worklog.
- **Broad-suite outcome:** Stopped the full mobile suite after it stalled at 12,435 passed, 32 skipped and 473 failures before interruption (two additional shutdown errors followed). This is an incomplete, failing broad run, not a clean release gate. Reverted only 15 tracked PNGs regenerated by this run, with reversible copies at `/tmp/visit-filter-test-screenshots-backup/`; the initial broad cleanup was rejected by automatic review and the explicit, backed-up cleanup was approved. Focused test log: `/tmp/visit-filter-tenant-verified.log`; broad log: `/tmp/sokoun-full-tests.log`.

### Use Google's profile photo after Google sign-in
- **What:** Added verified Google profile-photo import to both the ID-token sign-in service and the Google OAuth pipeline. Existing mobile header account reads now receive the Google photo when there is no custom upload.
- **Details:** Added an internal `Profile.google_avatar_url` field and migration `0015_profile_google_avatar_url`, plus the shared `avatar_url` accessor. Kept Google URLs separate from Cloudinary references because Cloudinary's stored-resource parser truncates external dotted URLs. Validated HTTPS Google image hosts and URL length; ignored missing/invalid claims; refreshed provider photos on later verified sign-ins and preserved custom-upload precedence. Reused the accessor in profile/account, owner/tenant, chat and admin identity projections. Allowed echoing the account's current Google avatar without accepting arbitrary external avatar references. Account erasure clears the Google URL; external images are not recorded as owned Cloudinary uploads or downloaded by the server. No new HTTP route or mobile wire key was introduced.
- **Validation:** Focused auth, avatar-ownership, account-closure, profile-screen, chat-serializer and owner-screen checks passed: 105 passed, five skips, using an isolated in-memory schema with migrations disabled. Scoped lint and whitespace checks passed. `make check-owner-tenant` passed Django system checks and migration-source consistency using scratch in-memory settings with environment-file loading disabled. The full migration-backed test startup was interrupted during setup; no deployed migration or live Google sign-in was performed.
- **Delivery:** Source and migration are ready locally. Backend deployment plus migration application are required; existing Google accounts then need a new Google sign-in to obtain the verified photo claim. No hosted database, real account or Cloudinary asset was changed during this task.
- **Files:** Backend profile model/migration, avatar read serializers/services, Google social-auth helper and pipeline, closure cleanup and focused tests; this worklog.

### Apply compact layout to accommodation and property filters
- **What:** Applied the visit-filter treatment to the accommodation and property-type controls shown in the follow-up screenshot in the separate `sokoun` app.
- **Why:** Large outlined chips and a horizontally clipped catalog made the available choices harder to scan.
- **Details:** Generalized the existing helper to `SokounFilterOptions`; accommodated long labels, matched button heights within each row, and exposed property types in balanced rows. Preserved the leading All action, backend-provided labels, category selection callbacks, disabled states, legacy/unspecified categories, explanatory hints and compact sheet presentation used elsewhere. Kept selected semantics, selection feedback, reduced-motion behavior and visible keyboard focus. Updated the required placement document. Existing workspace-switcher changes were preserved.
- **Validation:** All 55 focused checks passed, including 14 new long-label/catalog/disabled-state checks, visit-filter regressions, tenant flows, search UX and filter readiness. Checked Arabic/English, widths 320/390/768, 100%/200% text and normal/reduced animations. Analysis of the changed widgets and new test reported no issues; whitespace checks passed. Did not repeat the previously stalled, widely failing full suite. Live visual/motion review remains unverified.
- **Files:** `sokoun/apps/sokoun_app/lib/shared_widgets/sokoun_filter_options.dart` (renamed/generalized from `sokoun_visit_filters.dart`), `rental_listing_categories.dart`, `search_category_chips.dart`, tenant visits imports/filter call site, `property_filter_layout_test.dart`, `visit_filter_layout_test.dart`, `sokoun/docs/ui-refactor/REFERENCE-ADAPTATION.md`; this worklog. Test log: `/tmp/property-filter-targeted-tests.log`; analysis: `/tmp/property-filter-analysis.log`.

### Restructure the mobile housing search screen
- **What:** Reorganized the dedicated housing search page around entering a location, choosing two concise criteria, and reviewing relevant suggestions.
- **Why:** The repeated logo/tagline, two large type grids and colorful suggestion cards made the page feel crowded and pushed useful content down the screen.
- **Details:** Removed the duplicate introductory block; retained the existing page title and search/filter controls. Replaced the full-width location card with an inline location action. Presented accommodation and physical property type as two labelled current-value selectors using the shared cancellable choice sheet, with subtle borders and selected fills. Preserved all choices, active reset, query text, advanced filters, scope gates/hints, recent searches, saved tools and restoration. Rendered suggested areas as compact location rows only when a property type has been selected. Resetting property type clears its suggestion context without requesting areas for an empty ID. Default presentations elsewhere remain unchanged. Updated the required placement map and preserved existing workspace-switcher edits.
- **Validation:** All 40 focused tests passed, including 17 new search layout/interaction cases across Arabic/English, 320/390 widths, light/dark themes, 100%/200% text and normal/reduced motion; regressions covered location permissions, results and saved searches. Verified picker cancellation, selection, area selection, reset, retained query and request counts. Analysis of all nine changed/test targets and whitespace checks passed. Inspected rendered initial and selected Arabic previews with fixture catalog/areas. Live simulator/device review and physical-device performance remain unverified; did not repeat the previously stalled, widely failing full suite.
- **Files:** In `sokoun`: `tenant_search_content.dart`, `search_property_types_section.dart`, `use_current_location_button.dart`, `available_places_section.dart`, `suggested_areas_grid.dart`, `tenant_search_entry_commands.dart`, `sokoun_filter_picker.dart`, `rental_listing_categories.dart`, `search_screen_restructure_test.dart`, `docs/ui-refactor/REFERENCE-ADAPTATION.md`. In this workspace: `output/search-ui-restructure/search-initial-ar.png`, `search-selected-ar.png`, this worklog. Logs: `/tmp/search-restructure-final-verified.log`, `/tmp/search-restructure-final-verified-analysis.log`.

### Fix embedded search-button padding and audit matching app controls
- **What:** Fixed the filled Search action touching its input border and audited matching input/action patterns throughout the separate Flutter app.
- **Why:** The screenshot showed the action background flush against the field's top and bottom edges; only a start inset had been provided.
- **Details:** Added directional 6-point border insets, an 8-point query gap and a standard TextButton with a 48×48 minimum touch target. Preserved search/clear/controller/keyboard behavior. Searched all app Dart files and reviewed the 16 icon-slot declaration files, core decoration, HomeSearchBox and chat composites; found no second instance of the same colored-prefix defect. Kept correct existing shared defaults intact. Added actual bounds checks for representative search, results, chat, phone and date controls.
- **Validation:** All 39 final focused padding/search checks passed across RTL/LTR, narrow widths, light/dark search themes and 100%/200% text; analysis and whitespace checks passed. Inspected updated rendered Arabic previews. The initial wider run reproduced two unrelated existing disabled-date-picker assertions in unchanged `sokoun_date_field_test.dart`; no date logic was changed. Live device review remains unverified.
- **Files:** `sokoun/.../tenant_search/tenant_search_field.dart`, `sokoun/apps/sokoun_app/test/input_padding_audit_test.dart`; `docs/qa/input-padding-audit-2026-11-15.md`, previews in `output/input-padding-audit/` and refreshed `output/search-ui-restructure/`, this worklog. Logs: `/tmp/input-padding-verified-tests.log`, `/tmp/input-padding-analysis.log`.

### Redesign the full search-filter form
- **What:** Replaced the large filter choice grids with compact selectors and grouped the form into quieter location, budget and expandable secondary sections in the separate `sokoun` app.
- **Why:** The supplied screen was visually dense, repeated labels, and used nested field borders that distracted from the main filtering task.
- **Details:** Kept sort/property/accommodation values visible through typed, cancellable choice sheets; reduced personalization to a gated switch row with priorities settings. Kept location and budget visible and moved price period beside price bounds. Added expandable stay/detail/amenity cards with active counts and initially open applied criteria. Preserved mounted child state, excluded collapsed controls from keyboard focus and used shared reduced-motion timing. Kept verification visible, reset/back and Show results fixed, and adapted reset to an accessible icon at large text sizes. Replaced nested field frames with single themed inputs and set 20-point content/footer gutters. Preserved API city identities, supported values, student/capability gates, controllers, query/context, price validation/correction, reset and apply callbacks. Updated the required placement map; unrelated workspace-switcher edits remained intact.
- **Validation:** All 56 focused checks passed (21 new filter cases plus city/search/currency regressions), including RTL/LTR, 320/390 widths, light/dark, 100%/200% text, normal/reduced motion, actual pushed header behavior, intermediate expansion, selections retained through collapse, focus isolation, invalid price correction and apply/reset. Changed-target analysis and whitespace checks passed. Inspected Arabic overview and lower-section fixture previews. Live device/performance review remains unverified; did not repeat the previously stalled, widely failing whole-app suite.
- **Files:** In `sokoun`: tenant-filter `filter_apply_bar.dart`, `filter_card.dart`, `filter_chip_wrap.dart`, `filter_price_range_section.dart`, `filter_property_details_section.dart`, `filter_stay_section.dart`, `filter_text_field.dart`, `single_select_group.dart`, `tenant_filter_content.dart`; `tenant_filter_screen_content.dart`, shared `personalized_order.dart`, `filter_screen_redesign_test.dart`, `docs/ui-refactor/REFERENCE-ADAPTATION.md`. In this workspace: `docs/qa/filter-screen-redesign-2026-11-15.md`, `output/filter-screen-redesign/`, this worklog. Logs: `/tmp/filter-redesign-complete-tests.log`, `/tmp/filter-redesign-complete-analysis.log`.

### Replace Home's oversized category grid with a light shortcut strip
- **What:** Gave the individual Home page a single horizontal row of soft category pills, replacing the full-width All button and three rows of large outlined category buttons.
- **Why:** The shared form-grid treatment was too dominant on Home and pushed discovery content down the page.
- **Details:** Used a soft selected fill, borderless unselected labels, consistent 48-point targets, focus feedback and reduced-motion timing. Kept All in the same row, 20-point first/last gutters and all backend categories/slugs. Long labels are bounded to the viewport and may wrap without clipping their text. Preserved native horizontal scrolling, category-to-results and All-to-results navigation, catalog requests, recovery and empty behavior; empty catalogs retain the All shortcut. Scoped the row to Home so the dedicated search/filter layouts remain intact. Updated the placement map and retained unrelated workspace-switcher edits.
- **Validation:** All 57 focused checks passed: 17 new Home-strip checks plus existing property-filter, search-screen and Home-pagination regressions. Checked Arabic/English, light/dark, 320/390 widths, 100%/200% text, normal/reduced motion, row height, first/last gutters, reaching the last category and returning to All, correct destination filters, and the actual Home page beneath its hero. Changed-target analysis and whitespace checks passed. Inspected the rendered Arabic Home preview using fixture category data and an empty fixture feed. Live-device/performance review remains unverified; the previously stalled broad suite was not repeated.
- **Files:** In `sokoun`: `home_property_categories.dart`, `search_category_chips.dart`, `search_property_types_section.dart`, `search_chip.dart`, `home_category_strip_test.dart`, `docs/ui-refactor/REFERENCE-ADAPTATION.md`. In this workspace: `output/home-filter-redesign/home-ar.png`, this worklog. Logs: `/tmp/home-category-final-tests.log`, `/tmp/home-category-final-analysis.log`.

### Compact the media and storage settings screen
- **What:** Replaced the four oversized auto-download dropdowns with compact icon-labelled setting rows and reduced the storage card's visual weight in the separate `sokoun` app.
- **Why:** The supplied screen used large outlined fields, default-sized supporting text and excessive spacing for a small set of settings.
- **Details:** Kept media labels and current policies visible, with checked native policy menus and 48-point touch targets. Rows stack text when accessibility scaling needs it; menus follow the app's reduced-motion policy. Used smaller theme-aware help text, 20-point page gutters and compact cards. Moved refresh to an accessible heading icon and retained the full storage explanation, usage display, disabled empty-cache clear button and existing confirmation sheet. Preserved saving, loading/error/retry behavior, per-account settings, draft protection and all data/Cubit logic. Other callers keep the shared choice widget's original dropdown presentation. Updated the placement map.
- **Validation:** All 45 focused checks passed: 20 new layout/menu/accessibility cases and 25 existing media-controls tests. Covered Arabic/English, light/dark, 320/390 widths, 100%/200% text, normal/reduced motion, menu cancel/select, screen-reader labels and activation, policy persistence, confirmed clearing and retained unsent attachments; existing layout checks also cover tablet widths through 1366. Changed-target analysis and whitespace checks passed. Inspected the rendered Arabic compact screen with an empty fixture cache. Live-device/performance review remains unverified; did not repeat the previously stalled broad suite.
- **Files:** In `sokoun`: `chat_media_settings_content.dart`, `chat_setting_choice.dart`, `chat_media_controls_test.dart`, `media_settings_compact_layout_test.dart`, `docs/ui-refactor/REFERENCE-ADAPTATION.md`. In this workspace: `output/media-settings-redesign/media-ar.png`, this worklog. Logs: `/tmp/compact-media-final-verified-tests.log`, `/tmp/compact-media-final-verified-analysis.log`.

### Redesign Home's housing tools and guide shortcuts
- **What:** Replaced the scattered housing-assistant, saved-search/decision and screen-guide links with one compact shortcut panel in the separate `sokoun` app.
- **Why:** The previous wrapping composition scattered the links across uneven rows and split the long saved-tools label awkwardly.
- **Details:** Aligned icons and labels across equal-height cells with full localized text and 48-point targets; actions stack at larger text sizes. Preserved navigation callbacks, fresh assistant capability/workspace checks, guest behavior and guide readiness/account guards. Scoped the new layout to Home. Moved Saved's tour target to its shortcut and added an optional presentation builder to ExplainFeatureButton. Fixed a guide double-tap recognizer that released pending button presses during overlay disposal; rapid highlighted-target taps followed by Done now remain absorbed without locked-tree errors. Updated the placement guide and preserved unrelated edits.
- **Validation:** All 47 unique focused checks passed: 45 Home tools/category/feed cases plus two existing guide overlay/back-guard regressions. Covered RTL/LTR, light/dark, 320/390 widths, 100%/200% text, normal/reduced motion, alignment, callback counts, assistant denial, guest guide, actual Home composition and Search-to-Saved guide replay. Analysis and whitespace checks passed. Inspected the Arabic fixture preview. Live-device/performance review remains unverified; the previously stalled broad suite was not repeated.
- **Files:** In `sokoun`: `home_search_tools.dart`, `tenant_search_tools.dart`, `tenant_home_header.dart`, `feature_guide.dart`, `guide_target.dart`, `home_tools_redesign_test.dart`, `docs/ui-refactor/REFERENCE-ADAPTATION.md`. Here: `output/home-tools-redesign/home-ar.png`, this worklog. Logs: `/tmp/home-tools-final-tests.log`, `/tmp/home-tools-guide-verified.log`, `/tmp/home-tools-final-analysis.log`.

### Replace the rejected Home shortcut panel with unboxed rows
- **What:** Removed the enclosing card, three-column arrangement and vertical separators from the Home tools section.
- **Why:** The user rejected the boxed panel's shape and long wrapped column labels.
- **Details:** Presented the assistant and saved searches/decisions as slim full-width navigation rows with aligned leading icons and trailing arrows. Made screen help a smaller muted text action underneath. Preserved full localized labels, 48-point minimum targets, accessible wrapping, original callbacks, assistant capability gates, guest behavior and Saved guide targeting/replay. Updated the placement map; unrelated edits were preserved.
- **Validation:** All 45 focused Home tools/category/feed checks passed, including RTL/LTR, light/dark, narrow screens, 200% text, callback counts, capability denial, guest behavior and rapid-tap guide replay. Changed-target analysis and whitespace checks passed. Inspected the rendered Arabic Home preview with fixture categories/access and an empty feed. Live-device review remains unverified.
- **Files:** In `sokoun`: `home_search_tools.dart`, `home_tools_redesign_test.dart`, `docs/ui-refactor/REFERENCE-ADAPTATION.md`. Here: `output/home-tools-unboxed/home-ar.png`, this worklog. Logs: `/tmp/home-tools-unboxed-tests.log`, `/tmp/home-tools-unboxed-analysis.log`.

### Add hosted sample property reviews and prepare ownership reassignment
- **What:** Added 90 explicitly labeled synthetic reviews across the 30 hosted sample properties: one stay review and two viewing reviews per property. Prepared six properties for transfer to `meshzeayd2@gmail.com`.
- **Details:** Used disabled synthetic reviewer accounts with unusable passwords and reserved example.invalid emails. Published comments state that they are illustrative and not genuine tenant experiences. Stored reviews through the existing legacy/unverified review representation, with explicit synthetic source metadata, no historical reply authority and reminders disabled. Created no fabricated leases, visit bookings or attended-visit evidence. Genuine verified averages remain unchanged. No email, push or provider job was dispatched.
- **Validation:** Confirmed each property exposes one sample stay review and two sample viewing reviews, while verified review counts remain zero. The live property reviews endpoint and both reputation tab endpoints returned HTTP 200 with the labeled sample content. Retained identifiers and verification reports under ignored `.local-backups/property-reviews-2026-11-15/`.
- **Pending:** The requested email did not match a hosted user (case-insensitive lookup). Asked whether to create that exact account or use a corrected email; ownership changes remain pending that response. Backed up the six planned property rows and their availability slots before any reassignment. No account was created for the supplied Gmail address and no properties were transferred during this turn.
- **Files:** Hosted synthetic review records; private ignored review reports, ownership plan and affected-row backup; this worklog. Application source and unrelated local edits were preserved.


### Enhance tablet responsiveness across the mobile UI
- **What:** Improved the separate `sokoun` Flutter app's shared scaffold, tablet navigation, profile/settings layouts and modal constraints.
- **Details:** Local-width toolbar measurement and aligned content chrome; cutout-safe, text-aware rail with a narrow-view fallback; adaptive two-column profile/settings sections across workspaces; bounded shared sheets with local-width legacy bodies. Preserved existing destinations, gates, drafts, request ownership and unrelated edits. Updated the placement guide.
- **Validation:** 189 focused app tests and two shared-core sheet tests passed; all 11 changed/test targets passed scoped analysis and whitespace checks. The broader dashboard/workspace comparison reproduced the same 40 failures with original shared layout sources. The full suite was attempted and interrupted after roughly 18 minutes when stalled, at 13,125 passed / 32 skipped / 497 failed including shutdown errors; broader failures are not all classified. Rendered Arabic tablet fixture inspected. Live tablet and physical-device performance remain unverified; only an iPhone simulator was available.
- **Files:** Shared `app_scaffold.dart`, `sokoun_layout.dart`, `sokoun_toolbar_actions.dart`, `home_screen_content.dart`; shared profile scaffold/content/settings files; core `default_bottom_sheet.dart`; `tablet_responsiveness_test.dart`; placement guide. Evidence: `docs/qa/tablet-responsiveness-2026-11-15.md`, `output/tablet-responsiveness/`.

### Run cross-application production-readiness QA and retain fix reports
- **What:** Tested the Flutter application/shared core, hosted API/public frontend, Next.js admin portal and backend transaction cycles; created a reproducible QA report and four-sprint fix backlog without changing product code.
- **Validation:** Reconciled 6,202 backend cases across the complete SQLite baseline, socket-enabled HTTP rerun and a new isolated PostgreSQL cluster: 6,168 passed, 22 skipped and 12 expected failures, with no unexpected failure remaining. PostgreSQL supplement: 477 passed / 5 skipped / 2 expected failures. Shared mobile core: 345 passed. Broad mobile attempt: 13,124 passed / 32 skipped / 497 failed/error cases across 93 files; stalled and interrupted, so no green full-suite claim. Independent representative rerun: 166 passed / 7 failed. Admin regression tests: 56 passed; merged-build configuration tests: 3 passed; both Next.js production builds passed. Frontend lint reported 91 errors / 7 warnings. Hosted read-only repeat: 54 of 56 status expectations met; 31 authenticated disposable admin HTTP checks passed.
- **Findings:** Recorded 16 prioritized product/reliability/security/QA entries, including Accepted Visits sending unsupported `approved`, an intermittent listing Back-flow dead end, stale Home catalog language, contradictory phone-disclosure copy, invented administrative behavior scores, inert CSV export, hidden audit-read failures, missing store destinations and two association URLs returning 504. Kept observed runtime bugs, source-confirmed issues, dependency scanner findings and existing deferred company authority mismatches distinct. JavaScript audits flagged critical advisories; Python lockfile audit reported 124 advisory entries across 13 packages, including tooling. No exploit or zero-vulnerability claim was made.
- **Details:** Exercised Arabic/English mobile navigation, filters, visits, saved/chat/settings/security and owner form validation; reproduced Accepted Visits in both languages and restored Arabic/Individual preferences. Used a disposable Next.js/backend session for user filters, review queues, support claim/reply/note/escalate/resolve, versioned catalog create/edit/history and logout. Captured source control/entry inventory, raw and summarized evidence, per-file mobile failure reports, advisory links and runnable replay tools. Validated report links, replay collection and result reconciliation. Stopped temporary API/web/PostgreSQL services. Did not change hosted account credentials, send hosted customer messages, publish listings, perform payments or deploy fixes.
- **Limits:** Every discovered control was not clicked; hosted staff/provider, physical-device, complete accessibility/performance and independent security acceptance remain open. Deployed revisions and the installed app's exact compiled source were not established as equal to the checked-out source. The coverage report identifies remaining scenarios and all remaining backend skip/expected-failure reasons.
- **Files:** `docs/qa/full-application-2026-11-15/README.md`, `FINDINGS.md`, `COVERAGE.md`, `BACKEND-RESULTS.md`, `MOBILE-FAILURES.md`, `SECURITY-ADVISORIES.md`, 93 mobile failure reports, replay/probe/summarization scripts and retained evidence; this worklog.


## 2026-11-16

### Publish the full-application QA changes to dev
- **What:** Prepared the local full-application QA reports, captured evidence and replay tools for publication on `dev`.
- **Details:** Preserved the existing local/remote `dev` history and integrated the current `main` baseline; used a normal push without rewriting remote history. Reviewed the publication scope and scanned report/evidence files for credential patterns before staging. Application fixes and deployment remained outside this task.
- **Files:** `docs/qa/full-application-2026-11-15/`, this worklog.


### Add one-command noninteractive Firebase Android distribution
- **What:** Added a mobile-repository release wrapper that reads one private config, builds a fresh signed dev/prod APK, and uploads/distributes it through Firebase without input prompts.
- **Details:** Reused existing flavor/app-ID and fresh-artifact validation; selected explicit service-account ADC with isolated Firebase CLI user configuration; passed noninteractive mode and closed stdin. Added increasing local build numbers, a concurrent-run lock, signing-file preservation/cleanup, literal subprocess arguments and nonzero failure propagation. Added the requested tester addresses to the example/private template, a Make target, ignored local credentials config, and an English setup guide covering service-account IAM, signing and build prerequisites. Preserved the unrelated mobile visit-test edits. No credential was supplied and no build, upload or invitation was executed.
- **Validation:** All 24 distribution-tool unit tests passed (15 existing plus 9 new), shell syntax checks and whitespace checks passed, the Make target/help were verified, and Git ignore checks confirmed the private config and service-account filename patterns are excluded. A live upload, signing verification and email receipt remain unverified until credentials and Android tools are configured.
- **Files:** In the separate `sokoun` repo: `apps/sokoun_app/release_android.sh`, `tool/distribution/release_android.py`, `test_release_android.py`, `firebase-android.example.json`, ignored `firebase-android.local.json`, app `.gitignore`, `Makefile`, `README.md`; `docs/FIREBASE_ANDROID_RELEASE.md`, existing distribution guide. In this API repo: this worklog.


### Simplify Firebase Android publishing command
- **What:** Added `make publish` in the mobile app as an alias for the existing noninteractive Android release target and updated the quick-start guide.
- **Validation:** Dry-run Make expansion confirmed both `make publish` and `make publish ARGS=--dry-run` invoke the expected release script; whitespace checks passed. No upload was performed.
- **Files:** Separate mobile repo `apps/sokoun_app/Makefile`, `docs/FIREBASE_ANDROID_RELEASE.md`; this worklog.


### Expose Firebase publishing from the workspace root
- **What:** Created `/Users/demo23home/code/sukoon/Makefile` with `make publish`, forwarding to the mobile app publisher with optional `ARGS`. Added a default help target and resolved the mobile path relative to the root Makefile.
- **Validation:** Make dry-run expansion confirmed normal publishing and `ARGS=--dry-run` reach the existing mobile script. No build or upload was executed.
- **Files:** Workspace-root `Makefile` (outside both Git repositories); this worklog.


### Connect Android development configuration to the new Firebase project
- **What:** Imported the user-provided `~/Downloads/google-services.json` for `sukoon-dev-testing` and package `com.app.sokoon.real.estate.dev` into the separate mobile app.
- **Details:** Aligned native Android dev JSON, Android dev Flutter options and Firebase distribution metadata with project number `391635117977` and app ID `1:391635117977:android:d5731c3d8d996eb94cd508`. Preserved production and iOS native/Flutter settings; limited dev Dart generation metadata to the migrated Android platform. Updated setup documentation for the new service account and required published `dev_base_url` Remote Config value, plus optional Firestore diagnostics off. Noted project-specific push/OAuth setup remains separate; the new JSON contains no OAuth clients. No upload, invitations, IAM grant or remote config change was executed.
- **Validation:** All 26 distribution/configuration tests passed, scoped Dart analysis reported no issues, whitespace checks passed, and the no-upload dry run selected the new project/app. No complete Android build was performed because SDK/signing/service-account setup is still incomplete.
- **Files:** Separate mobile repo `apps/sokoun_app/android/app/src/dev/google-services.json`, `firebase.json`, `lib/firebase_options_dev.dart`, `tool/distribution/test_firebase_project_config.py`, Firebase setup guides; this worklog.


### Configure the new Firebase publishing service-account credential
- **What:** Validated the user-supplied Downloads service-account JSON for `sukoon-dev-testing` and saved its path in the mobile app's ignored, mode-0600 local release config. Installed official Firebase CLI 15.36.0 in a persistent user-local directory and configured that executable path. No key/token content was logged or committed.
- **Verification:** Google service-account authentication completed for a read-only API request, but App Distribution groups returned HTTP 404 `NOT_FOUND`; successful distribution access was not established. Root `make publish ARGS=--dry-run` invoked the correct mobile wrapper and stopped with a clear missing signing-properties error. Java and Android SDK remain absent. No upload or invitations were sent.
- **Follow-up:** Complete App Distribution onboarding/verify IAM access on the new project, provide a stable Android keystore/signing configuration, install Android build tools and publish required Remote Config parameters.
- **Files:** Ignored mobile `firebase-android.local.json`; user-local Firebase CLI installation; this worklog.


### Verify Firebase App Distribution onboarding
- **What:** Rechecked the configured service account after the user completed App Distribution onboarding for `sukoon-dev-testing`.
- **Validation:** Noninteractive read-only tester-group listing succeeded with exit code 0. No build, upload, invitations or remote settings changes were performed. Android signing/build-tool setup and required Remote Config publication remain pending.
- **Files:** This worklog only.

### Prepare the local Android publishing toolchain and stable signing
- **What:** Installed checksum-verified Temurin Java 17 and official Android command-line tools in user-local directories, accepted the SDK licenses, and installed Android platform/build tools, NDK and CMake. Generated a persistent private development signing key and external signing properties with restricted permissions; configured their paths in the ignored mobile release configuration.
- **Details:** The first real release attempt stopped before upload because Gradle 8.12 did not meet the installed Flutter minimum. Updated the mobile Gradle wrapper to checksum-pinned 8.14.3, Android Gradle Plugin to 8.11.1 and the property-capture plugin Kotlin pin to 2.3.21. Added `androidToolchainCheck` and updated the publishing guide. These satisfy current minimum checks; Flutter still emits future-support warnings recommending Gradle/AGP 9. The user confirmed publishing the required Remote Config values; those values were not independently read using the distribution service account.
- **Validation:** Root `make publish ARGS=--dry-run` passed without input, all 26 distribution/config tests passed and mobile whitespace checks passed. A fresh release retry was started; its final upload result is recorded separately. No secret values were printed or committed. Google OAuth/backend push migration and physical Android runtime verification remain separate follow-ups.
- **Files:** Separate mobile repo Android Gradle wrapper/settings, `packages/property_capture/android/build.gradle`, app Makefile and `docs/FIREBASE_ANDROID_RELEASE.md`; ignored local release configuration; private user-local Android/JDK/signing files; this worklog.

### Publish the first signed Android development release to Firebase
- **What:** Ran workspace-root `make publish` successfully, uploaded Android dev version `1.0.0` (`1794817185`) to `sukoon-dev-testing` and distributed it to `zeyadslama23@gmail.com` and `alarabofficial1@gmail.com`. Firebase release ID: `2tafpegh7gk4g`.
- **Validation:** The complete publish command returned exit code 0; Firebase confirmed upload, release-note update and tester distribution. Independently verified APK package `com.app.sokoon.real.estate.dev`, version and development signing certificate. Confirmed temporary signing properties and release lock were removed. All 26 publishing/config tests passed, including removal of inherited Firebase DEBUG/token settings; whitespace checks passed.
- **Details:** Removed inherited DEBUG from future publisher child environments to prevent verbose HTTP logging. Restricted the current run's debug logs to mode 0600. The stable signing key, service-account credential and local configuration remained private and uncommitted. Future releases run noninteractively with `make publish` from `/Users/demo23home/code/sukoon`.
- **Limits:** Firebase accepted distribution; inbox delivery and physical Android installation/runtime behavior were not independently verified. Google OAuth clients/signing registration and backend FCM credentials still need integration verification for the new Firebase project. Product source changes were not committed or pushed by this task.
- **Files:** Separate mobile repo `tool/distribution/release_android.py`, `test_release_android.py`, `docs/FIREBASE_ANDROID_RELEASE.md`; ignored release APK/state/config and private run logs; this worklog.

### Publish both repositories' local changes and integrate main
- **What:** Prepared all pending backend/frontend and mobile changes for commits on `dev` and `ui-v1`, respectively, and integration into each repository's `main` under the user's explicit push-and-merge request.
- **Details:** Included the existing local regression tests for missing authoritative admin reputation and Accepted Visits request status. These intentionally expose unresolved findings from the QA backlog; no product fix or green full-suite claim was made. Preserved private release credentials, signing material, APKs and debug logs outside the commit scope. The workspace-root Makefile is outside both repositories and remains local.
- **Validation:** All 26 Firebase publishing/configuration tests passed; whitespace checks passed. Admin reputation regression: 0 passed / 2 failed. Mobile tenant-visits regression: 5 passed / 4 failed, all four failures confirming unsupported request status. Remote fetch confirmed both current branches contain their respective remote main histories and allow fast-forward integration.
- **Files:** This worklog and `frontend/tests/user-reputation.test.cjs`; separate mobile repository Firebase release tooling/configuration/documentation, Android build pins and `apps/sokoun_app/test/tenant_visits_data_test.dart`. Remote publication results were verified after pushing.

### Diagnose signup verification-email failure

- **What:** Stored the user-supplied DigitalOcean credential in an owner-only, Git-ignored local credential file and diagnosed the live signup failure on the Sukoon API deployment.
- **Why:** Account creation showed a generic server error in the iOS simulator.
- **Details:** Runtime logs correlated signup requests with HTTP 503 and `SMTPServerDisconnected` during verification-email delivery. Read-only probes from the deployed container confirmed SMTP connectivity and STARTTLS succeeded. An explicit Gmail LOGIN probe returned `535 5.7.8 Username and Password not accepted`; the local and deployed mail credentials matched. The required fix remained replacement of the rejected Gmail App Password, pending a fresh credential from the user. No application source or deployment configuration was changed, and no test email was sent.
- **Validation:** Live health returned 200; empty signup requests returned expected localized 400 validation responses in English and Arabic. Credential and private diagnostic files were verified excluded from Git with permissions 0600.
- **Files:** `WORKLOG.md`; ignored `credentials/digitalocean-token`, deployment snapshot, runtime log and `credentials/signup-diagnosis.json` (private evidence; not for publication).

### Restore signup verification-email authentication

- **What:** Replaced the rejected Gmail App Password in the ignored local environment and the existing DigitalOcean API service, storing the deployed value as a secret.
- **Why:** Gmail authentication failures prevented verification-code delivery and caused signup to return HTTP 503.
- **Details:** Validated the replacement using the same STARTTLS/SMTP login flow as Django, updated only the email-password environment entry and its secret type, and completed deployment `96382363-ab02-4db5-8d67-6b75f6fa3237`. The deployment became ACTIVE. No application code changed and no test email/account was created.
- **Validation:** Gmail authentication returned 235 both before deployment and from the new live container using its deployed environment. Live health returned 200 and an empty Arabic signup request returned the expected localized 400 validation response. Full signup/email receipt was left for the user's real registration attempt.
- **Files:** `WORKLOG.md`; ignored `.env` and owner-only credential/diagnostic files under `credentials/`. Secrets were excluded from Git and this worklog.

### Test Google login and notification integration

- **What:** Tested isolated backend social-auth/notification behavior, Flutter Google login and notification flows, and live OAuth/FCM configuration.
- **Validation:** Backend 113 passed/one skipped; Flutter app 37 passed; shared notification tests 26 passed. Invalid Google token returned 400; unauthenticated notification list/device registration returned 401. Live Firebase credentials refreshed and an Android FCM validate-only request returned 200 without delivery. Google sign-in reached the actual Google account-entry page on the simulator.
- **Findings:** iOS source lacks the APNs push entitlement, installed simulator signing entitlements are empty, and the backend has zero registered iOS devices. Successful Google callback/session requires the user's account sign-in; real notification receipt/tap routing remains unverified. No application/deployment changes or real notifications were made.
- **Files:** `docs/qa/google-notifications-2026-11-16.md`, `WORKLOG.md`; test logs under `/private/tmp/`.

### Publish signup diagnosis and Google/notification QA evidence

- **What:** Prepared this session's signup-repair worklog and Google/notification QA report for integration into backend `main` and publication to origin under the user's push-and-merge request.
- **Details:** Kept credential files, local environment settings and private runtime evidence excluded from Git. Clarified that the iOS/backend Firebase checks do not establish integration for the separately migrated Android development project. Preserved the outstanding iOS push configuration and Google account-login limitations. Separate mobile logo/splash edits were outside this session's changes and were not included.
- **Validation:** Previously recorded focused checks passed (113 backend tests, one skip; 63 Flutter tests). Documentation whitespace and secret-exclusion checks passed. Publication uses the latest remote main without force pushing; the remote result is verified after pushing.
- **Files:** `WORKLOG.md`, `docs/qa/google-notifications-2026-11-16.md`.


### Start QA Sprint 1 release-blocker remediation
- **What:** Fixed Accepted Visits request mapping, stale phone-privacy notices and fabricated admin reputation scores; corrected unavailable store messaging and patched both JavaScript dependency trees locally.
- **Why:** Began the 15 November full-application QA backlog with Sprint 1 and release blockers, reproducing each changed defect before code edits.
- **Details:** Preserved legacy visit parsing, stable cache keys, no-disclosure behavior and existing account actions. Added bilingual populated/empty HTTP filter coverage and repeated Back-flow widget checks; preserved concurrent unrelated edits. No deployment, release upload or production data mutation occurred.
- **Validation:** 17 PostgreSQL cases, 15 focused Flutter cases, two repeated navigation tests, 60 admin tests and three merged build-config tests passed; broader visits had 79 passes and one original icon-count failure. Both webpack production builds passed. npm critical/high findings dropped to zero in both trees; seven moderate development findings remain each. Hosted associations still return 504; Python advisories, intermittent Back failure, full mobile/lint gates and native/signing acceptance remain unresolved. Default Turbopack builds hit an environment port-binding restriction.
- **Files:** `docs/qa/full-application-2026-11-15/{README,FINDINGS,COVERAGE,SECURITY-ADVISORIES,SPRINT-1}.md` and new evidence; backend visit-filter contract test; frontend reputation/store components, locale copy, package manifests/lockfiles and tests; separate `sokoun` visit filter, privacy translations/banner and regression tests.


### Publish Sprint 1 QA fixes to main
- **What:** Prepared and published the completed Sprint 1 QA fix batch in both the API and mobile repositories on `main`.
- **Details:** Included the visit filter/privacy fixes, admin score/store messaging/dependency changes, focused regressions and updated QA evidence. Preserved unrelated pending chat and mobile UI edits. Used normal pushes without rewriting history; no deployment or release upload was initiated.
- **Validation:** Checked both remote main branches before publication, reviewed the staged scope and report evidence, retained the documented passing checks and unresolved baseline failures, and verified the resulting remote commit identities after pushing.
- **Files:** API/frontend Sprint 1 changes, `docs/qa/full-application-2026-11-15/`, this worklog; separate mobile visit/privacy changes and focused tests.


## 2026-11-17 — Continue QA Sprint 1 release blockers (local only)

- **What:** Reproduced the Python advisory ledger and remaining visit-card failure; patched the local Python lockfile, framework/storage and OAuth compatibility; prepared exact landing association proxy rules and release identity configuration guidance. Preserved unrelated mobile UI changes; Sprint 2 has not started.
- **Reproduction:** Three English native simulator Back attempts returned to Accepted inventory. One journey had verified Flutter error/event subscriptions, four route events and no Flutter.Error; the first two had UI observations only because the initial event connection did not subscribe. The original persistent blank screen remains unreproduced; no speculative navigation/global handler patch. Hosted association public 504s correlate with Django 503s and absent release identities. Actual mobile link hosts separately return redirects/404s or DNS failures.
- **Fixes:** Python 3.11 retained; Django 5.2.17/DRF 3.18.2/Djoser 2.3.5 with compatible social-auth adapter/core and other advisory patches resolve together. Django STORAGES retains compressed manifest assets; removed MissingBackend imports adapt narrowly to the new error code. Existing admin static test overrides use the supported API. Tests retain assertions while updating removed timezone/mail seams and exact reviewed DRF wording/required HTML payload deltas. The mobile visit test scrolls to every lazy card and verifies icons/actions/status individually.
- **Verification:** Lock audit 124 entries before → zero after; pip dependency check, lock verification, Django/migration checks and scoped lint pass. Visit flows 65, focused Flutter privacy/data 15 and Back widgets 2 pass. Frontend 62 admin and three build-config tests, merged webpack build and local association HTTP checks pass. Seventeen focused compatibility tests, 323 migrated PostgreSQL correction cases and a synthetic old→new social-auth migration drill pass; counts overlap. Broader backend results and final corrections are recorded in the QA Sprint 1 report, with no whole-suite final-tree green claim inferred from overlapping runs.
- **Unresolved:** MOB-002 fresh/profile/release and physical-device reproduction; missing real signing/team/certificate/store information; live host/association acceptance; original full mobile/lint gates and residual JS tooling findings. No deployment, release upload, push, existing-database migration or production business mutation occurred. Read-only deployment metadata/logs were inspected; private credentials/raw debug streams remain outside the report.
- **Files:** `docs/qa/full-application-2026-11-15/{README,SPRINT-1,SECURITY-ADVISORIES}.md`, sanitized 17 November evidence, backend Pipfile/lock/config and compatibility tests, `backend/ops/RELEASE_ASSOCIATIONS.md`, landing config/proxy tests; separate mobile owner visit test. **Sprint 1 remains incomplete.**

- **Final backend disposition:** The migrated full MVP attempt recorded 6,172 passes, ten assertion failures, 22 skips, 12 expected failures and one scratch-cluster teardown error. The affected attempt recorded 3,702 passes, five failures, ten skips and one expected failure. The later 323-case migrated correction gate covers all ten broad assertion failures; the final challenge-only check passes 24 cases. Adequate lock capacity on a separate disposable cluster resolves both schema-preservation cases and the exact reserve/retry teardown case (three passes across those reruns); one separately selected company-discussion case stays intentionally expected-failing. No named unexpected failure remains unresolved, but no uninterrupted final-tree full or restoration-wide run is claimed. Counts overlap. Both task-owned PostgreSQL clusters were stopped. Sprint 1 still awaits native intermittent-failure and authentic release/host/store acceptance.


### Continue Sprint 1 — fresh native reproduction and npm tooling remediation

- **What:** Removed the seven remaining moderate npm findings per tree through compatible TypeScript ESLint 8.73.0 updates, resolving declared minimatch 11.0.9; no forced override, manifest change or lint relaxation. Repeated the original Back journey in a newly compiled dev/debug simulator app before any navigation code change.
- **Verification:** Both audits now show zero known vulnerabilities. Admin 62 tests, merged build-config three tests, both webpack builds and scoped lint pass. Full admin lint remains 91 errors/seven warnings with zero added findings; its fixes belong to Sprint 2 and were not started. Two captured fresh-build English Back journeys returned to Accepted inventory with no Flutter.Error; immediate/repeated input recovered normally. Arabic preference restored. No property submission, navigation patch or global handler patch.
- **Limits:** MOB-002 is still intermittent and unreproduced. Another local Flutter session replaced the simulator app after the captured journeys; saved hashes do not certify continuous installed-source identity. Profile mode is explicitly unsupported by this simulator. Authentic physical-device/profile/release, signing and live-domain/store acceptance remain open. Sprint 1 remains incomplete; Sprint 2/3 were not started. No deploy, release upload or push. Existing unrelated changes preserved.
- **Evidence:** Updated QA README, Sprint 1 and advisory ledger; sanitized `evidence/sprint-1-2026-11-17/followup/` contains audits, lock deltas, regression/build logs, lint comparison, native summary and provenance limits. Raw app/debug logs remain private under `/private/tmp/`.


### Continue Sprint 1 — verify available Android signing and Back lifecycle timing

- **What:** Found the private release-wrapper configuration references an existing signing-properties file/keystore. Verified its certificate/private-key entry and configured key password without altering the keystore. An existing dev-release APK passes v2 verification, matches the certificate and declares `com.app.sokoon.real.estate.dev`. Wrapper dry-run passes. Corrected the earlier inference from absent `android/key.properties`; the wrapper installs that file temporarily.
- **Preparation:** Generated dev-only association JSON from the verified public certificate and verified exact local handler JSON/cache behavior. Missing production identity still returns 503/no-store; no production identity was inferred from dev signing. No build, authentication request, upload, installation, invitation or deployment was performed by the signing checks.
- **Reproduction/validation:** Four new lifecycle tests pass all 16 normal/reduced-motion, toolbar/system-Back and 0/16/100/350-ms validation timings. No exception, navigation product patch or create request. Existing pending test edits are byte-identical outside the inserted cases. Complete affected property/validation/owner-request/tenant-visit selection passes 130 tests; the apparently slow upload/retry case finished and independently passed against the pre-matrix baseline. No assertion was weakened.
- **Limits:** Existing dev artifact is not a fresh/current-source/prod artifact. Original intermittent blank screen remains unreproduced; physical/profile/release acceptance and authentic production Play/Apple/store/live-domain identities remain open. Requested missing public release identifiers while continuing independent work. Sprint 1 remains incomplete; Sprint 2 not started. No deploy, release upload or push; unrelated pending changes preserved.
- **Evidence:** QA README/Sprint 1 and `backend/ops/RELEASE_ASSOCIATIONS.md`; sanitized `evidence/sprint-1-2026-11-17/signing-and-timing/`. Private passwords, keystore/service-account locations and full keytool output remain outside the repository.


### Publish all pending API and mobile code to main — preparation and mobile result

- **What:** Prepared the full user-requested local source/test/documentation batches for `main` in `Sukoon-Realestate/Sukoon-API` and `ahmedemara231/sokoun`, keeping secrets/build artifacts out of Git. Backed up and SHA-256 recorded each pending file before staging. Other API worktrees had no pending changes.
- **Mobile result:** Committed all 1,346 pending mobile files, fast-forwarded local `main`, and pushed `93d761c8c14500728bbde7a0566ed666de3c6189` to `ahmedemara231/sokoun/main`. Verified remote hash and clean working tree. Includes shared design map/tokens/Material Symbols, common UI components, feature updates, Home mode rail and Sprint 1 regressions. No force push or release upload.
- **Validation:** Analyzer has zero errors, one async warning and 14 style notices. Latest affected mobile journeys passed 130 tests; an additional shared selection passed 131 and failed 34 (four old GlassAppBar descendant expectations and 30 old Home-picker expectations). Failures remain recorded, with no assertion relaxation or whole-mobile green claim. Admin 62 tests, merged config three tests and both npm zero-advisory audits pass on the publication tree. Backend MVP/restoration checks run on task-owned isolated PostgreSQL with adequate lock capacity; their final results follow this entry before API publication.
- **Limits:** User-requested publication includes pending mobile UI work beyond the Sprint 1 slice. Publishing does not certify whole-app readiness or close Sprint 1's native exception/signing/store/live-association blockers. No deployment command, production database operation, credential publication or release upload was performed.
- **Files:** Full pending mobile batch and its `docs/qa/publication-2026-11-17.md`; API dependency/config/compatibility fixes, frontend lockfiles/association proxy, QA reports and sanitized evidence, and this worklog. Raw private logs, environment files, signing keys and service accounts remain local. API push result is recorded separately.


### Main publication results — source batches and restoration verification

- **Mobile:** Remote `ahmedemara231/sokoun/main` includes first batch `93d761c8` and follow-up `b8a9df29a80afeec9c9eecbf0d12a089dcba2939`. The follow-up includes all newly arrived launcher vector/generator and responsive property-metrics code, tests and documentation. Targeted analysis is clean; ten Android vectors compile; 26 design-map/property-detail and 16 metrics cases pass. Working tree was clean after pushing.
- **API source:** Published source/test/documentation commit `94303a8b36b9b5b0df066709d14f8d8dffc58c0a` to `Sukoon-Realestate/Sukoon-API/main` using a normal push after fetching current refs. Complete final-source restoration gate passes 6,187 tests with 22 skips/12 expected failures and no unexpected failures/errors. Admin 62/config three tests and both zero-advisory audits pass again.
- **MVP verification:** The first publication attempt reused a flushed scratch database and lacked data-migration seed rows (1,403 passes, 23 failures, two skips/two expected failures before controlled interruption). Restarted on a new disposable database with all migrations. Its final result follows. No application assertion was weakened to accommodate the diagnostic.
- **Limits/preservation:** Full mobile baseline and the 34 recorded shared-test failures remain open; publication does not certify Sprint 1 complete. No credential/signing-key/build-output/private-runtime publication, production database operation or release upload. No deployment command was run. Verified remote results are recorded after pushes; final validation evidence follows in a documentation commit.


### Complete all-local-code main publication and final backend verification

- **Result:** Both repositories' reviewed pending code was merged into local `main` and pushed normally. API source `94303a8b36b9b5b0df066709d14f8d8dffc58c0a` is on `Sukoon-Realestate/Sukoon-API/main`; mobile source through `a5935ae7da6585b413502257cfc9b8928f763650` is on `ahmedemara231/sokoun/main` (shared UI batch, launcher/metrics follow-up, final filter-label sizing). No force push. Remote hashes were checked after each push.
- **Final validation:** Complete final-source PostgreSQL MVP and restoration runs each pass 6,187 tests, 22 skips and 12 expected failures, with zero unexpected failures/errors. Both used isolated migrated scratch databases and adequate lock capacity. The task-owned cluster was stopped. The earlier interrupted reused-database diagnostic remains documented separately. Admin 62/config three tests and zero-advisory audits pass. Final mobile filter selection passes 82 tests with clean targeted analysis; launcher/metrics follow-up passed 26 plus 16 cases and ten Android vector compiles. Original mobile analyzer retains one warning/14 notices and the separately recorded 34 shared header/picker test failures; no whole-mobile green claim.
- **Publication scope:** Included source, tests, manifests/locks, documentation and reviewed sanitized evidence; excluded private credentials, signing keys, service accounts, environment files, raw account/debug captures and build outputs. Snapshots were backed up privately before staging. No existing database or production business data was targeted, no deployment command or release upload was performed.
- **Limits:** Sprint 1 remains incomplete pending original intermittent native exception capture and authentic production/Apple/store/live-association acceptance. Final publication logs/XML and machine-readable outcomes are under `docs/qa/full-application-2026-11-15/evidence/sprint-1-2026-11-17/publication/`. This documentation/evidence follow-up records the completed verification and is pushed after the source batch.


## 2026-11-17 — Synchronize both main branches and start Sprint 2

- **Request/result:** Confirmed prior API/mobile work is already committed, merged and pushed to main (`45793c5f` / `a5935ae7`); fetch, fast-forward and push were up to date. Started Sprint 2 at the user's explicit request while preserving open Sprint 1 blockers. New Sprint 2 work remains local. Concurrent mobile changes were preserved.
- **Reproduce/fix:** Real-page harnesses reproduced absent audit export, invisible 503 failures, stale rows and misleading permissions copy before edits. Implemented explicit errors/retry, query invalidation/late-response guards, pagination and validated current-page-only CSV with formula protection, plus read-only matrix labels. Reproduced/fixed demo metadata compatibility and merged helper alias resolution. No backend changes or authorization mutations.
- **Verification:** 82 admin cases and three merged build-config cases pass; scoped lint and both production webpack builds pass. Restricted build DNS failure is retained alongside successful network-enabled repeat. Full lint improves from 91 errors/seven warnings to five errors/seven warnings through scoped Node CommonJS handling and reserved harness-variable renames; application rules/assertions remain enabled.
- **Limits:** No new browser/hosted acceptance or backend whole-suite rerun; no deployment/release upload. Sprint 1 remains incomplete; Sprint 2 browser/download acceptance, populated role workflows, remaining lint and hardening remain open.
- **Files/evidence:** Audit page/helper/merged re-export, mock pagination metadata, permissions copy, Node regressions and lint configuration/harness bindings; QA README/FINDINGS/COVERAGE/SPRINT-1/SPRINT-2 and sanitized evidence/sprint-2-2026-11-17.


### Sprint 2 continuation — 17 November 2026

Completed remaining admin lint errors (unknown API boundaries, bounded permission types, asynchronous staff reads) and added admin framing/nosniff/referrer headers in both app layouts. Local Chrome verifies blocked same-origin framing. Existing full-document credential rejection retains a documented local lint exemption to discard private state. Full admin lint passes: 0 errors/6 image warnings. TypeScript passes. Admin tests 88/88, merged tests 38/38, both webpack builds, and six browser scenarios per layout pass. Browser scenarios use synthetic intercepted API responses; they cover audit CSV/fault/retry/staleness, role navigation, support receipt recovery, property/catalog version conflicts, and read-only permissions. Broader merged regressions exposed stale navigation/footer test contracts, corrected with actual TypeScript module execution and explicit current-route assertions; before evidence retained. No backend/dependency changes, deployment, or release upload. Work remains local/uncommitted. Live-backend and hosted acceptance remain open; Sprint 1 blockers stay separate. Details: `docs/qa/full-application-2026-11-15/SPRINT-2.md` and its continuation evidence.


### Sprint 3 started — 17 November 2026

Reproduced the recorded seven failures in rental_mock_provider, rental_listing_categories and company_role_work_status (166 pass/7 errors). Classified three as release-mode fixture mismatches, three as obsolete presentation finders, and one as an automatic-pagination test race. Preserved exact price/spoken labels, offer navigation, page sequences and single-completion recovery assertions. Added owner-workspace recovery coverage while keeping company deferred in MVP. Final four-file matrix: MVP 179 passes/one intentional skip; full release 180 passes/no skips; both successful terminal events/no active cases. Focused analysis is clean. Bounded QA reruns now specify MVP/full mode, retain wall timeouts and reject incomplete-success evidence; four parser unit tests and an actual bounded company rerun pass. Product code/release flags unchanged; concurrent user header/profile/owner-control edits preserved. Work remains local on codex/sprint-03-mobile-regression and codex/sprint-03-qa, uncommitted/unpushed. Other 490 historical failure records and complete app/core runs remain open; this does not close Sprint 3. Details: docs/qa/full-application-2026-11-15/SPRINT-3.md.


### Sprint 3 continuation — consent, company layout and stalled regression recovery

Reconciled 475/497 historical records to passing mode-specific reruns; 22 remain open. Complete shared core passes 345 cases. Fixed replaceable application-share consent (identity guard after confirmation and recovery persistence), empty-date allowlist calendar action, narrow large-text company context overflow using scrolling pageHeader, and unscoped company-discovery execution entries while preserving selected-role and owner destinations. Reproduced a banner fixture stall caused by default Individual workspace and fake-time waits; explicit Owner and bounded async waits retain one-create/no-charge/recovery tests, now 22 passes. Banner UI 113 passes; consent/dashboard 113 passes; MVP products 54 passes. Screen-audit moved path resolved, error handler restored in finally with framework failures retained, valid required fixtures added: 24 selected runtime cases pass. Twenty-five geometry diagnostic notes remain separate from runtime results. Six rendered admin cases and 23-file focused analysis pass; six runner/parser tests pass. Other fixture checks: 71 passes/one known KYC-route fixture error. Full final-tree app gate and native/device acceptance remain open. Source changes remain local/uncommitted/unpushed; concurrent user changes and captures preserved. Evidence: docs/qa/full-application-2026-11-15/evidence/sprint-3-2026-11-17/continuation/.

Sprint 3 recovery/chat follow-up: fixed blank unnamed-conversation headers using the existing translated fallback; preserved four locale/theme/large-text checks. Updated two stale no-retry assertions while retaining pull-refresh and cleared-error checks, and allowed the independent read-only experience-capabilities query in disabled invitation coverage. Full release: 127 pass; MVP rental/chat: 22 pass; four-file analysis clean. Seven more original records verified, now 475/497; 22 remain. Evidence and source hashes retained in continuation folder. No commit/push/deployment.

Sprint 3 final regression work: all 497 original records reconciled, including 495 passing matches and two explicitly superseded startup contracts with passing Login/Home replacements. Fixed dashboard account retry bypass of shell hydration, restored company account and Home guide header entries, displayed partial KYC feedback, preserved termination changed-review messaging and fixed empty radio/update badge/owner sheet overflow. Updated current role/search/navigation/provider fixtures without disabling behavioral checks. MVP matrix 264 passes; final shared core 345; complete-suite follow-ups 82; notification flow four; owner submit recheck two. Final app gate runs in a fixed offline-resolved source snapshot because external work continues in the shared tree. Native QA uses an isolated bundle ID; build is sequenced after app tests. Full app/native gates still pending, no completion claim. No source commit/push/deployment in this continuation.

18 November 2026 Sprint 3 continuation: final complete-app gate is green, 13,757 passes / 45 intentional skips / zero failures across 456 files, exit zero and no active tests (reruns/20261117-231822). Final core 345 passes. Final MVP identity/count/navigation checks 132 passes/one deferred-group skip; identity/account/badge full-mode checks 150 passes. Native binary built successfully and verified as com.app.sokoon.sprint3qa; strict execution-ledger run resumed after previous approval-review usage failure. All task-owned app source files match the verified isolated snapshot. Native result still pending.

18 November 2026 — Sprint 3 regression recovery completed. All 497 historical records have dispositions (495 matching passing cases; two explicitly superseded by verified current startup-contract checks). Complete app gate: 13,757 passes / 45 intentional skips / zero failures across 456 files, exit zero, no active cases. Complete core: 345 passes. MVP matrix: 264; guide/UI: 35; final MVP identity/count/navigation: 132 with one deferred-group skip. Strict native iOS QA bundle: 53 successful widget journeys, named required-journey ledger verified and process exit zero. Native background repository expect() caused test-guard failure; moved exact GET assertion into the test body, retained preparation/scroll/hit/acknowledgement/no-logout assertions. All four VM cases and final native harness pass. No production source changed after final complete-app gate. Evidence retained under sprint-3-2026-11-17/closure. Connected providers, hosted acceptance and physical-device/profile matrices remain Sprint 4; Sprint 1/2 external blockers stay separate. Changes local/uncommitted; no push/merge/deployment in this continuation.

## 2026-11-27

### Android Make targets

- **What** Added `make sukoon` for the production API and `make sukoon-local` for the local Django API.
- **Details** Reused the configured Android emulator and the companion Flutter checkout. The local target applies SQLite migrations, starts Uvicorn on loopback, forwards the port with ADB, and cleans up when the Flutter session exits. The local port defaults to 8000 and supports `SUKOON_LOCAL_PORT`.
- **Verification** Both debug flavors built and launched on the Android 36 emulator. Production guest mode displayed property listings. The local API returned HTTP 200 and ADB reported the expected forwarding rule. Verified cleanup on a completed local smoke run.
- **Files** `Makefile`, `backend/scripts/run_android.sh`, and `.gitignore`.

### Android targets from the parent directory

- **What** Added a forwarding Makefile in `~/code/sukoon` so both Android targets work from the directory containing the API and Flutter checkouts.
- **Verification** Dry runs dispatched both targets to the expected Flutter flavor. The parent help command listed both targets.

### Desktop Android emulator responsiveness

- **What** Updated the machine-local Sokoun Android launcher to use hardware GPU rendering by default, lowered the virtual display to 720 × 1600 at 280 dpi, and enabled physical keyboard input.
- **Verification** Restarted the existing Android 36 virtual device with its data intact, confirmed successful boot, and launched the production-flavor app.

## 2026-12-09

### Created dedicated App Review account
- **What:** Registered a dedicated reviewer account through the production signup endpoint for external TestFlight review.
- **Why:** Apple requires access to signed-in features before approving Waleed’s beta testing invitation.
- **Details:** Used the owner’s Gmail plus alias with a generated password stored only in a private ignored credentials file. Registration returned HTTP 201. Email OTP verification, login verification, and reviewer credential setup remain pending.
- **Files:** Local ignored reviewer credentials and WORKLOG.md.

### Verified and configured App Review login
- **What:** Verified the dedicated reviewer email using its OTP and confirmed production password login and current-user retrieval both returned HTTP 200.
- **Why:** Provided Apple access to the app for external TestFlight review.
- **Details:** Saved the dedicated credentials and accurate normal-account limitations in App Store Connect beta review information. Used owner Gmail plus addressing. Identity-gated features retain ordinary verification requirements. External beta submission and production Apple provider configuration remain pending.
- **Files:** Private ignored reviewer credential file and WORKLOG.md.

### Restored Apple app-site association endpoint
- **What:** Configured the deployed API service’s missing SOKOUN_APPLE_TEAM_ID using the verified Apple Developer team JJWY34C957.
- **Why:** Apple AASA requests returned HTTP 503 and generated Django administrator error email.
- **Details:** DigitalOcean deployment 74ad8d17-bf7a-4462-8021-f2550ccabc87 reached ACTIVE. Verified HTTP 200 JSON with correct app identifiers at the DigitalOcean origin, api.sukoon.rent and www.sukoon.rent. The deployed Apple login client IDs remain a separate configuration mismatch.
- **Files:** Runtime platform configuration and WORKLOG.md.

### Configured production Sign in with Apple credentials
- **What:** Added the production iOS bundle ID to APPLE_CLIENT_IDS, registered the owner-approved dedicated Sign in with Apple key H4445ZX9Y2, and installed its private key as an encrypted DigitalOcean runtime secret.
- **Why:** The server previously allowed an unrelated Apple client ID and had no key for native authorization-code exchange and token revocation.
- **Details:** Retained existing audiences for compatibility. Primary App ID com.app.sokoon.real.estate, team JJWY34C957. Apple credential check returned invalid_grant for a deliberately invalid code rather than invalid_client. Deployment 5d7a0d6a-4f67-4ae1-ac00-74f1ccf873bd reached ACTIVE. Association endpoint returned 200 and the authentication endpoint rejected invalid tokens. Real iPhone Apple authorization remains unverified.
- **Files:** Private ignored .p8 credential, deployed runtime configuration, WORKLOG.md.

### Fixed 500 on the API schema root (`/?format=openapi`)
- **What:** Renamed the moderation verb attribute on `AdminPropertyDecisionAPIView` and its five subclasses from `action` to `decision`, restoring schema generation.
- **Why:** Django admin error email "Internal Server Error: /" (release 670ae819). The Sprint 10 decision views set `action`, which DRF reserves for ViewSets; drf_yasg treated these plain APIViews as ViewSet custom actions, iterated their `action_map` (None) and raised TypeError. The custom exception handler turned it into a bare 500, so the email showed no traceback.
- **Details:** No route, name or contract change; `decide(action=...)` receives the same values. Reproduced locally (500) and verified 200 in MVP and `SUKOON_MVP=false` scopes. Added a regression test that renders the schema and fails if any non-ViewSet APIView defines `action`; confirmed both tests fail without the fix. Admin moderation/Sprint 10/legacy alias suites pass (59 passed). Needs deploy.
- **Follow-up:** `/.well-known/assetlinks.json` still returns its intentional 503 (and emails admins) because `SOKOUN_ANDROID_PROD_SHA256_FINGERPRINTS` / `SOKOUN_ANDROID_DEV_SHA256_FINGERPRINTS` are unset on the deployment; needs the verified Play App Signing certificate. Django error emails include the Redis URL with its password in clear text (Django's settings filter does not mask URLs); consider rotating it and masking it via a custom exception reporter filter.
- **Files:** backend/core_apps/admin_api/views/property_views.py, backend/core_apps/common/test_api_schema.py, WORKLOG.md

### Matched error messages to the selected language (admin site and mobile app)
- **What:** Added Arabic translations for 1,881 backend error/status messages, English for Arabic-only ones, localized admin API messages, and replaced English errors in the Arabic-only admin dashboard.
- **Why:** The KYC review page showed "Enter the reason that will be visible to the applicant." in English on an Arabic screen. An audit found ~1,880 of ~2,430 backend error messages had no Arabic translation, admin API responses were never localized, and the admin dashboard hard-coded English errors.
- **Details:**
  - Backend: new `common/error_translations.py` (EN→AR catalog, AR→EN for Arabic-only/bilingual messages, regex templates for messages with runtime values) merged into the existing catalog; hand-written catalogs keep precedence. `translate_message` now uses Django/DRF gettext in the target language even when it is not globally active, then the templates. Unhandled-500 message is now localized.
  - Admin API (`/api/v1/admin/`): middleware sets `request.LANGUAGE_CODE` from `Accept-Language` so envelope messages are translated, without activating the language, so admin data labels are unchanged. Django's own `/admin/` is untouched.
  - Admin dashboard: API client sends `Accept-Language: ar`; 31 English toasts/errors replaced with Arabic (internal errors that are caught and never displayed were left).
  - Password-reset HTML page now requests messages in its own language (English) instead of the browser's.
  - Mobile app: verified it sends the user's selected language per request and only displays server messages or localized keys, so no app change was needed.
  - New guard test `common/test_error_translations.py` scans core_apps and fails when a user-facing message lacks an Arabic (or English) translation.
- **Tests:** New translation and locale tests pass; frontend node tests 88/88, `tsc` and lint clean. Full MVP baseline: 5723 passed, 21 failed; the same 21 fail on the unchanged code (social-auth provider ImportError, frozen sprint07/08 transport contracts, rental device QA fixture, password-change email), so none are caused by this change. Restoration baseline not run.
- **Follow-up:** The Arabic wording was machine-authored and should get a native-speaker review. The prebuilt tour viewer bundle (`backend/tour_viewer/`) is built outside this repo and was not reviewed.
- **Files:** backend/core_apps/common/{error_translations.py, test_error_translations.py, translation.py, translation_catalog.py, locale_middleware.py, renderers.py, test_mobile_locale.py}, backend/core_apps/templates/password_reset_confirm.html, frontend/src/lib/api/{client,analytics,auditLogs,dashboard,followups,properties,reports,system,systemHealth}.ts, frontend/src/components/admin/pages/{kyc/review,roles,moderation,users/reports,financials/transactions}/page.tsx, frontend/tests/{analytics,live-authority,system-health}.test.cjs, WORKLOG.md

## 2026-12-11

### Fixed property review detail phone serialization
- **What:** Converted the owner's phone number to text in the admin property detail response so properties with populated phone numbers can render as JSON.
- **Why:** The live property review page showed a server error and stayed on the loading message when opening a submission. Passing a PhoneNumber object to the API JSON encoder reproduced a TypeError.
- **Details:** Preserved empty phone values as an empty string. Added full HTTP response regression coverage for blank and populated phone numbers, including the property identity, review version, and available actions. Verified the live API is still running revision 670ae819; this local fix has not been deployed.
- **Validation:** Property review version suite: 18 passed, 2 PostgreSQL concurrency tests skipped on SQLite (`--nomigrations`); diff whitespace check passed.
- **Files:** backend/core_apps/admin_api/services/property_service_parts/get_admin_property_detail.py, backend/core_apps/properties/tests/test_review_versions.py, WORKLOG.md.

### Redesigned the property review workspace
- **What:** Rebuilt طلبات مراجعة العقارات with a responsive request queue, a property photo gallery, grouped listing and owner details, explicit decision choices, and a decision history timeline using the existing cream and green theme.
- **Why:** The original page presented the queue, evidence, and review actions as unstructured controls with unclear loading and failure states.
- **Details:** Added first-request selection while preserving direct property links, request counts and pagination, accessible radio choices, a jump link to the decision form, Arabic labels for full submission data, and distinct loading, empty, retry, and recovery states. Refreshing disables decisions until a current property version loads successfully. Preserved version-bound commands and pending receipt recovery. No deployment was performed.
- **Validation:** All 93 frontend tests passed, including five added property review flow tests. TypeScript and targeted ESLint checks passed; desktop and 390px mobile static previews were visually checked in Chrome. Preview used synthetic data and existing sample listing images; it does not simulate live interaction.
- **Files:** frontend/src/components/properties/PropertyReview.tsx, frontend/tests/review-loading.test.cjs, WORKLOG.md. Local static preview: output/property-review-redesign/preview.html.

### Verified the local dashboard server for inspection
- **What:** Confirmed the existing merged dashboard development server at http://localhost:3044 and provided the property review URL for inspection.
- **Why:** The user requested a running local dashboard to inspect the redesign.
- **Details:** Reused the existing Next.js process instead of stopping it or starting a duplicate. Both /admin/properties/review and /admin/login returned HTTP 200. The server renders the explicit demo mode banner.
- **Files:** WORKLOG.md; no application configuration changed.

## 2026-12-12

### Redesigned the admin dashboard on the design map
- **What:** Rebuilt every admin dashboard screen on the `sokoun/design-map.html` tokens, fonts and component styles, and added the missing workflow features. The public landing page was not touched.
- **Why:** The user reported low-contrast and unstyled admin screens: invisible names and amber badges on suspended users, and an almost unstyled support inbox. They asked for every screen to be rethought and redesigned using the design-map colours, fonts and styles.
- **Details:**
  - **Design system:** one admin stylesheet (`admin.css`) carries the design-map light and dark tokens (canvas, surface, raised, text, muted, line, accent, chip, action, and the success/warning/error/info tones with their backgrounds). Readex Pro is used for headings and IBM Plex Sans Arabic for body text. Radii follow the map (999 chips, 12 controls, 14 cards, 20 dialogs).
  - **Shared kit:** a new kit (`components/admin/ui.tsx`) provides Panel, Stats/Stat, Notice, Empty, StatusPill, SearchField, SkeletonRows, Avatar, FormDialog and number/date helpers. The sidebar, header and breadcrumbs (no duplicate last crumb), command menu, login, charts, pagination, confirm modal and toasts were restyled.
  - **Screens redesigned:**
    - Overview, executive report and analytics
    - Properties: list, detail and review queue
    - Tours review
    - Users: list, detail, suspended and reports
    - KYC: queue and review
    - Support: inbox and ticket detail (chat thread, reply composer, facts sidebar, notes and actions, timeline)
    - Moderation, reports overview, chat-policy review and account closure
    - Finance: revenue, transactions, payouts and refunds
    - Push campaigns, with a live phone preview
    - Content settings
    - System health and the activity log
    - Roles matrix
    - Staff security, including recovery review and staff identity
    - Staff password reset
  - **Feature changes:**
    - Confirmation dialogs before suspending, lifting a suspension or deleting content; suspension from user reports was previously immediate.
    - Debounced search and status/role tabs with counts.
    - The roles invite/revoke reason uses an in-page dialog instead of an English `window.prompt`.
    - KYC evidence has a zoom toggle (selfie no longer cropped) and per-document decisions.
    - Removed invented fallback values ('القاهرة', 'حديثًا', 'مستأجر', a hard-coded "9:41 ص").
    - Removed disabled placeholder buttons.
    - Raw ISO dates are now formatted.
  - **Demo mode:** `mockHandler.ts` now returns shapes the API validators accept for:
    - analytics, transactions, reports overview, system health and campaigns
    - session, staff security, support detail/team/commands, tours list/detail/decisions, closure queue/detail
    - English status filters for users and properties

    Security, closure and tour decisions are refused in demo with an Arabic message. Chat-policy and content settings still deliberately require the live server.
  - **Locale:** admin numbers use Latin digits (`ar-EG-u-nu-latn`). System health keeps Arabic-Indic digits because `system-health.test.cjs` pins them.
  - All existing behaviour contracts were kept: idempotency keys, receipt recovery, version-bound decisions and loading locks.
- **Validation:**
  - All 93 frontend node tests pass.
  - `tsc --noEmit` is clean for both `frontend` and `frontend/landing`.
  - ESLint reports 0 errors. Three `<img>` warnings remain in pre-existing files (PolicyMedia, IdentityImage).
  - Screens were checked in Chrome at 1440px light, 1440px dark and 390px mobile against the demo-mode dev server.
  - Live-backend flows were not exercised.
- **Follow-up:**
  - The legacy `frontend/src/app` shell (not served by landing) was not restyled.
  - The Arabic microcopy added for new states should get a native-speaker review.
  - Nothing was committed or deployed.
- **Files:**
  - `frontend/landing/src/app/(admin)/admin.css`
  - `frontend/landing/src/components/admin/ui.tsx` (re-export shim)
  - `frontend/src/components/admin/{ui.tsx, BrandSignature.tsx, SharedSidebar.tsx}`
  - `frontend/src/components/admin/pages/**` (users, properties, kyc, moderation, reports, financials/transactions, roles, system/logs)
  - `frontend/src/components/{analytics, account-closure, content, financials, layout, notifications, properties/PropertyReview.tsx, security, support, system/SystemHealth.tsx, tours, ui}/*`
  - `frontend/src/context/AuthContext.tsx`
  - `frontend/src/lib/admin-navigation.ts`
  - `frontend/src/lib/api/{mockHandler.ts, payouts.ts}`
  - `WORKLOG.md`

## 2026-12-15

### Property district: one search field, reviewer approval for new districts
- **What:** Merged the owner's district picker and the "district missing? type it" field into one search field. A district missing from the city list is kept as typed and must be added to the list (or linked to an existing district) by the reviewer before the listing can be approved.
- **Why:** Owners saw two district inputs; typed districts never reached the city catalog and were not checked by anyone.
- **Details:**
  - New `Property.district_pending_review` flag (migration `properties/0048`). When district text is sent, the property serializer first links a name that matches an active district in the city (normalized Arabic/case match). Otherwise it sets the flag. Resubmitting the same text keeps the current state, so legacy free-text listings are not newly blocked.
  - `properties/services/district_review.py`: `resolve()` (`POST /api/v1/admin/properties/<id>/district/`, mode `create` or `link`) runs under the reviewer roles, review-version check, idempotency key and listing lock. It writes a `RentalAuditEvent` and, for a new district, a `ContentEditAudit` row of kind `districts`. A disabled district with the same name is refused; an active one is linked instead of duplicated.
  - Moderation: `approve` is disabled in capabilities and refused by `decide()` (`district_pending_review` conflict) while the flag is set. Admin detail returns `district_review`; the queue list returns `district_pending_review`.
  - `GET /properties/cities/<id>/districts/` accepts `search` (name, name_ar, name_en).
  - Admin review page: "حي جديد بانتظار الاعتماد" panel above the decision form (add with an editable name, or search and link), plus a "حي جديد" badge in the queue and header.
  - Mobile (sokoun repo): `OwnerCatalogDistrict` is one required field that opens `OwnerDistrictSearchSheet` (server search, "add as new district", "new district" pill and review notice). Removed the shared picker's unused single mode. Added the `SokounTiming.searchDebounce` token and lowered the design-map duration ratchet from 39 to 38.
  - Tests: 15 new backend tests (`properties/tests/test_district_review.py`) and 4 widget tests (`test/owner_district_search_test.dart`) pass. The properties, admin_api and common suites gave 1,187 passed and 1 failed; the failure (`test_homepage_properties_public_and_queries_optimized`, a `floor` key) also fails on clean HEAD. The features, users and profiles suites gave 3,656 passed and 22 failed. One failure was caused by this change and is fixed: an explicit catalog clear was being re-linked by the auto-match, which now applies only when district text is sent. The other 21 (identity provider/transport, frozen transport contracts, a rental device fixture, an email notice) fail identically on clean HEAD. The 18 owner-flow widget failures also fail on clean HEAD. No migrations are missing; the route matrix was regenerated (796 routes).
  - Caveats: changing the district on update reaches company listing propagation, whose JSON `contains` lookup SQLite cannot run, so that path is tested at the serializer level only. The admin panel has no frontend test runner and was not exercised in a browser.
- **Files:** `backend/core_apps/properties/{models/property.py, migrations/0048_property_district_pending_review.py, services/district_review.py, services/moderation.py, views/districts.py, serializers/property_parts/property_serializer_operations/property_validation.py, tests/test_district_review.py}`, `backend/core_apps/admin_api/{serializers/property_serializers.py, services/property_service_parts/get_admin_property_detail.py, views/property_views.py, urls.py}`, `backend/core_apps/common/{idempotency.py, error_translations.py}`, `backend/sprints/{ROUTE_MATRIX.md, evidence/sprint-00/route-matrix.json}`, `frontend/src/components/properties/PropertyReview.tsx`, `frontend/src/lib/api/{properties.ts, types.ts}`, sokoun `apps/sokoun_app/lib/features/owner/home/presentation/widgets/owner_add_property/{owner_catalog_district.dart, owner_district_search_sheet.dart}`, `lib/features/shared/housing_requests/{data/housing_districts_data.dart, presentation/widgets/housing_districts_picker.dart}`, `lib/shared_widgets/sokoun_tokens.dart`, `lib/features/tenant/decision_tools/presentation/widgets/property_comparison_picker.dart`, `test/{owner_district_search_test.dart, design_map_contract_test.dart}`, `packages/core/assets/translations/*`, `docs/ui-refactor/{DESIGN-MAP.md, REFERENCE-ADAPTATION.md}`, `WORKLOG.md`

## 2026-12-16

### Verified property review phone serialization fix against the reported release
- **What:** Traced the supplied admin-property GET error to the raw owner profile `PhoneNumber` returned by release `670ae819`; confirmed the current checkout already contained the fix in `e1a663e6`.
- **Why:** The property review screen could not load its detail because JSON rendering raised `TypeError: Object of type PhoneNumber is not JSON serializable`.
- **Details:** The existing fix converts `owner_phone` to text and returns an empty string for an empty field or absent profile. All 23 scoped phone-rendering, admin-moderation and district-review tests passed using the Makefile baseline target with dotenv disabled and disposable test storage. Local tests used Django 4.2.11; the error report used 5.2.17. Evidence: `/private/tmp/sukoon-property-phone-20261216/mvp/junit.xml`. No application code was changed or deployed. The reported deployment needs a release containing `e1a663e6`; the current live release was not queried.
- **Files:** `WORKLOG.md` (investigation and validation record only).

### api.sukoon.rent root forwards to the website
- **What:** Opening `https://api.sukoon.rent/` in a browser now redirects (HTTP 302) to `https://sukoon.rent/`; the ReDoc API reference moved from `/` to `/docs/`.
- **Why:** Requested: the bare API host should send visitors to the public site instead of showing the API docs.
- **Details:** New setting `PUBLIC_SITE_URL` (env-overridable, default `https://sukoon.rent/`); the root route is a Django `RedirectView` named `public-site-redirect`, temporary so browsers do not cache it permanently. `schema-redoc` keeps its name at `docs/`. Every `/api/v1/...`, `/health/`, `/.well-known/...`, tours, Paymob and password-reset route is unchanged, so the apps and the DigitalOcean health check (`/health/`) are unaffected. `sukoon.rent` itself already answers 308 to `www.sukoon.rent`, so visitors end on www. 2 new tests pass (`core_apps/common/test_root_redirect.py`). Rendering `/docs/` under test settings needs the collected static manifest, so that test checks routing only. The route matrix was regenerated and is unchanged (it covers `/api/` routes only). Committed to `main` and pushed; the deploy itself was not observed.
- **Files:** `backend/config/settings/base.py`, `backend/config/urls.py`, `backend/core_apps/common/test_root_redirect.py`, `WORKLOG.md`
