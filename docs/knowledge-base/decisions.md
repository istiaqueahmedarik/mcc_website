# Decisions

## 2026-12-02 - Preserve verified identities through replacement review

The administrator's profile owns the shared recipient. Submission transactions record alerts even while delivery is paused. The worker removes an alert after SMTP acceptance, with capped backoff for failures. Name-review rejection restores the recorded prior name. Provider replacement approval is the point at which the new handle becomes canonical. Older account requests without signup provenance can be approved and keep their accounts. Before deleting a rejected signup, check both active classroom enrollments and pending links for that applicant.

## 2026-12-02 - Keep submitted signup handles private until review

New applications hold submitted handles in `signup_handle_reviews`. Approval locks the pending account and checks the identity and handle values shown to the reviewer. It then grants access and writes both verified handles in one transaction. Earlier applications remain eligible for account-only approval. Provider decisions serialize by normalized handle to catch concurrent approvals across the two review routes while preserving existing data.

New queue entries and their notification records commit together. A single admin-configured recipient receives messages with a queue link. The outbox holds review categories and retry metadata. Email delivery runs outside the request and applicant data stays in the admin queue.

## 2026-11-16 - Remove the live status card

User requested removal of the connection-status card. Show only Submitted, Currently completing, and Needs verification in a responsive three-column row; retain background updates and fallback behavior. This supersedes the visible connection-mode labels below.

## 2026-11-16 - Forms retain SSE with automatic fallback

Keep the existing SSE transport and authorization. After fifteen seconds without valid stats, use serialized five-second dashboard polling with ten-second request bounds. Label the working mode honestly and terminate on explicit authorization loss. No transport replacement, package, database change, or claimed proxy diagnosis is needed.

## 2026-11-15 - Forms use one ordinary submit action

The user superseded the hold interaction: student registration has a single normal submit button. Editable templates can be deleted with confirmation while frozen campaigns/responses survive. Forms dialogs get explicit responsive widths rather than relying on maximum widths. The report/profile review fixes require the additive follow-up migration; hosted rollout remains separate.

## 2026-11-15 - Forms use neutral surfaces and plain filter labels

User approved replacing decorative form gradients with restrained Apple-style neutral surfaces. Translucency is limited to navigation chrome. “Cohort” remains an internal implementation concept; visible report controls say Form response filter and Registered students. Final registration uses a one-second hold adapted from Motion, with a standard-button alternative. No dependency upgrade or hosted rollout is included.

## 2026-11-15 - Global forms campaign boundaries

The approved global-forms scope separates reusable templates from immutable campaign definitions and submitted responses. Students authenticate with MCC; registration may complete while an OJ handle remains pending admin verification. Responses use immutable account IDs rather than typed student identifiers. Approximate active-filling counts use visible-page TTL heartbeats; dashboard SSE reconciles authoritative database counts. Contest campaign eligibility is applied before scoring, with raw provider source snapshots retained for cohort regeneration and explicit stale/publication checks. Profile-change rejection must preserve existing accounts. See `docs/adr/20261115-global-admin-forms.md`.

## 2026-09-19 - Jev selects subagent execution tiers, not authority

For substantive repository tasks, the primary Codex task remains responsible for scope, user interaction, verification, integration, and the final response. TypeSafe Jev supplies two bounded Choice judgments: the execution tier and the subagent role. The fixed tier mapping is `best` = `gpt-5.6-sol` medium, `medium` = `gpt-5.5` xhigh, `normal` = `gpt-5.5` medium, and `low` = `gpt-5.5` low. Explicit-model spawns use `fork_turns: "none"` and receive the required context in a bounded task prompt. Jev may also recommend one finalized multiple-choice option, but it never selects for the user or authorizes an action. Authorization, safety, repository rules, and explicit user choices remain deterministic constraints. When Jev is unavailable or insufficiently confident, routing escalates or falls back conservatively rather than blocking work.

## 2026-09-19 - Global contest report access is provider-specific and just in time

Global contest rooms remain available before any provider session is connected. Each item stores `vjudge` or `codeforces`; existing rows default to VJudge. Rooms request VJudge JSESSIONID only when a VJudge item exists and expose Codeforces signed credentials/JSESSIONID only when a Codeforces item exists. Public numeric Codeforces standings still try the anonymous API first. Report contest keys are provider-prefixed, and single-contest generation uses the stored item UUID so equal external IDs across providers cannot collide. The scoring engine and formula configuration are unchanged. Codeforces-specific global demerit authoring and automatic cross-provider identity mapping remain out of scope.

## 2026-09-12 - Trainer moving dock lens and animated icons

The user approved a separate WebGL prototype after reviewing feasibility, then approved integration into the production trainer classroom dock. The integrated lens uses WebGL for material lighting and dispersion, a moving CSS backdrop layer for live refraction, and crisp DOM artwork above both layers. Requested Heroicons Animated icons map to Inbox, Academic Cap, Rectangle Stack, Users, Trophy, and Squares Plus. Navigation state, Radix controls, permissions, URLs, and student surfaces retain their existing behavior.

The user-approved legibility refinement fades the covered label and moves its icon into the calm vertical center with a small scale increase. Pointer hover uses the spring, starts the icon study, and expands the lens beyond the dock; pointer exit contracts it inside the dock around the selected control. The full dock and lens share a padded shader pass with separate backdrop-refraction strengths. Use cool low-contrast edges and soft dark depth instead of a permanent white glow. While the pointer is over the dock, it acts as a localized white shader light with distance falloff and directional dispersion; fade it completely on exit and stop rendering at rest. Keyboard focus moves the fitted lens immediately and retains visible focus without decorative motion. Reduced transparency and increased contrast remove the optical layers and restore every visible label.

## 2026-09-10 - Trainer classroom glass dock

The direct user request authorizes replacing the screenshot's trainer classroom tab bar with a bottom glass dock: Updates, Live, Topics, People, Contests, More. Preserve tab values, URL sync, permissions, and student navigation. The user subsequently specified clear glass rather than frost: use a 12% surface tint, minimal blur, and static SVG edge refraction in Chromium with clear CSS glass elsewhere. The follow-up Apple Music reference calls for soft directional reflections rather than a noticeable white outline; the dock uses a 7% theme-aware border and stronger edge refraction. Later refinements make the dock roughly 60px tall and give every destination the same 1.25rem interaction radius. Active state uses primary icon/label color and slightly stronger label weight, without a selected background, icon circle, or position dot. Scope: `docs/rsd/trainer-liquid-glass-dock-20260910-rsd.md`.

## 2026-09-06 - Contest report focus mode and wider trainer shell

The contest room rail defaults to visible and stores its visibility in browser local storage. Sort, add, edit, delete, and hide are icon actions beside the Rooms heading, with accessible names and hover tooltips. When hidden, Show rooms remains beside the selected report title. The trainer classroom shell expands from 1600px to 1800px; the student shell keeps its previous width.

## 2026-09-06 - Contest room rail and lexicographic sorting approved

The user approved page `05 · Contests v2 - review` in `/home/arik/Documents/Classroom Interior Design.tldraw`. Trainer Contests retains the established left room rail on desktop and stacks it above the selected-room workspace on mobile. The room list offers Name A-Z, Name Z-A, Most contests, and Fewest contests; Name A-Z is the default. Sorting is client-only, non-mutating, and keeps URL/current selection tied to room ID. Add room remains in the rail; report generation, sharing, source recovery, scoring, mappings, and provider access retain their existing handlers and authorization.

## 2026-09-05 - Classroom interior implementation approved and delivered locally

The user requested a GPT-5.6 Sol subagent at medium reasoning to implement the classroom interior design in `docs/rsd/classroom-interior-design-20260905-rsd.md`. The delivered local scope updates trainer shell/Updates/Live/Contests/Topics/People presentation while preserving student UI, existing handlers, permissions, scoring/provider behavior, and the latest dashboard navigation. No backend or database change was needed. Verification and limits are recorded in `docs/reviews/classroom-interior-design-20260905-implementation-review.md`.

## 2026-09-05 - Approved dashboard hierarchy and truthful summaries

The user approved `Trainer Dashboard Update.tldraw` for implementation, then revised the hierarchy after reviewing the rendered page. New classroom and Forms stay visibly labeled; the separate Next Session hero and top-right overflow rail are omitted; account-link/stale-report attention sits to the right of searchable classrooms on wide screens. The desktop content shell is capped at 1440px. Only a persisted started class means Live; `live_url` alone means a meeting link exists. Label the most recently updated topic Latest topic. Pins/recents are user-scoped browser preferences; URL controls cover search/filter/view/sort. Trainer classroom back navigation returns to `/trainer/dashboard`; student back navigation retains `/classroom/list`. No database migration was needed. The classroom interior was subsequently approved and implemented under the decision above.

## 2026-09-04 - Codeforces EDU Challenge Recovery Uses Browser-Saved HTML

Decision:
Keep the authenticated server crawler as the primary EDU standings path. If Codeforces challenges the server request, a classroom manager may save the exact friends/read-list standings page as HTML in their own browser and import it through the existing fetch endpoint. The server accepts this only for an EDU item, validates the file and course/lesson identity, filters to classroom handles, and persists only the normalized snapshot. It will not accept Cloudflare clearance cookies, browser profiles, third-party scraper output, or arbitrary Codeforces pages.

Applies when:
Changing EDU fetch recovery, provider-session guidance, saved-page parsing, or classroom snapshot persistence.

Do not overgeneralize:
Numeric Codeforces sources retain their API/signed-API/crawl order, VJudge is unchanged, and browser import does not prove that production proxy limits or authenticated UI behavior have been verified.

## 2026-09-04 - classroom-codeforces-unmapped-api-snapshots - Retain Official Rows for Mapping

Source:
- `docs/rsd/classroom-codeforces-unmapped-api-snapshots-20260904-rsd.md`
- `docs/reviews/classroom-codeforces-unmapped-api-snapshots-20260904-implementation-review.md`
- `server/src/services/codeforcesContestService.ts`
- `server/src/controllers/classroomContestController.ts`

Decision:
Successful numeric Codeforces API standings retain every official contestant row in the classroom snapshot even when no verified/overridden classroom handle matches. Provider metadata records requested and matching handle counts. Classroom mappings remain the authority for report membership, so unmapped and ignored rows are reviewable but cannot affect generated classroom results. EDU and HTML crawls remain target-filtered.

Applies when:
Changing numeric Codeforces normalization, snapshots, unmatched-handle review, or classroom report membership.

Do not overgeneralize:
Do not persist practice/unofficial rows, guess student ownership, automatically rewrite verified handles, or admit unmapped rows into reports.

## 2026-09-04 - classroom-codeforces-signed-failure-diagnostics - Prefer Signed Failure

Source:
- `docs/rsd/classroom-codeforces-signed-failure-diagnostics-20260904-rsd.md`
- `docs/reviews/classroom-codeforces-signed-failure-diagnostics-20260904-implementation-review.md`
- `server/src/services/codeforcesContestService.ts`

Decision:
When saved credentials were available and signed Codeforces standings fail, a subsequent HTML fallback failure must not mask the signed provider error. Return the bounded signed API code/message with literal API-key/signature redaction and attach only the non-sensitive fallback code. If credentials were missing, retain the HTML fallback result.

Applies when:
Changing Codeforces access ordering, signed API failure handling, or provider error presentation.

Do not overgeneralize:
Do not expose provider sessions, secrets, signatures, signed URLs, or full upstream bodies, and do not remove the web fallback itself.

## 2026-09-04 - classroom-codeforces-api-upsolves - API Transport Continuity

Source:
- `docs/rsd/classroom-codeforces-api-upsolves-20260904-rsd.md`
- `docs/reviews/classroom-codeforces-api-upsolves-20260904-implementation-review.md`
- `server/src/services/codeforcesContestService.ts`

Decision:
For numeric contests with opt-in upsolves, standings loaded by the official API use bounded `contest.status` paging in the same anonymous or signed mode. Standings loaded by the authenticated HTML adapter keep the constrained per-handle HTML submission crawler. API status rows are filtered to classroom handles, stop at the contest-end boundary, and never require JSESSIONID transport.

Applies when:
Changing classroom Codeforces upsolve fetching, signed private Gym access, status pagination, or fallback behavior.

Do not overgeneralize:
Do not change EDU/VJudge behavior, create practice-only participants absent from the filtered standings, remove existing request bounds, or use status paging when the source standings came from HTML.

## 2026-09-04 - classroom-codeforces-signed-api-before-crawl - Saved Signed API Retry

Source:
- `docs/rsd/classroom-codeforces-signed-api-before-crawl-20260904-rsd.md`
- `server/src/services/codeforcesContestService.ts`
- `server/src/controllers/classroomContestController.ts`
- `client/src/components/ClassroomContestPanel.jsx`

Decision:
Numeric classroom Codeforces sources use three ordered access stages: anonymous `contest.standings` with exactly `contestId`, signed `contest.standings` with the trainer's saved API key/secret when anonymous access is insufficient, and the constrained authenticated friends-standings HTML crawler as the final fallback. API credentials are per trainer, encrypted with AES-256-GCM under `CODEFORCES_CREDENTIAL_ENCRYPTION_KEY`, returned to clients only as status and a short key hint, and loaded lazily only for a signed retry. EDU has no API path: its automatic path remains the crawler, with the browser-saved import above only for a server challenge. JSESSIONID remains an ephemeral HTTP-only cookie. Codeforces OAuth is not part of this integration because the provider API uses key/secret request signatures.

Applies when:
Changing classroom Codeforces access setup, numeric standings fetch ordering, signed API requests, provider credential storage, crawl fallback, or EDU fetching.

Do not overgeneralize:
Do not send signed parameters on the first anonymous request, expose or log API secrets/JSESSIONID, allow arbitrary crawl URLs, use stored API credentials for unrelated Codeforces features, or route EDU through a nonexistent API endpoint.

## 2026-09-02 - classroom-codeforces-api-first-fallback - Public API Before Web Crawl

Source:
- `docs/rsd/classroom-codeforces-api-first-fallback-20260902-rsd.md`
- `server/src/services/codeforcesContestService.ts`
- `server/src/services/codeforcesContestService.test.ts`

Decision:
For every numeric classroom Codeforces source, request the anonymous official `contest.standings` API first with exactly the `contestId` query parameter. The 2026-09-04 signed-API decision supersedes this entry's direct jump from anonymous failure to web crawling, and the unmapped-snapshot decision supersedes pre-persistence API filtering. Anonymous-first ordering, normalization, EDU/web target filtering, upsolve bounds, and rate limits remain current.

Applies when:
Changing numeric classroom Codeforces standings, API throttling/normalization, web fallback, provider sessions, or EDU fetching.

Do not overgeneralize:
Do not add extra query parameters to the first anonymous public `contest.standings` request, persist unofficial/practice rows, admit unmapped rows into reports, introduce OAuth, or route EDU lessons through a nonexistent API method.

## 2026-09-02 - classroom-codeforces-web-only-standings - Session-Only Codeforces Fetching

Source:
- `server/src/services/codeforcesContestService.ts`
- `server/src/controllers/classroomContestController.ts`
- `client/src/components/ClassroomContestPanel.jsx`

Decision:
EDU sources use constrained friends/read-list views, while numeric web fallback uses `/contest/{id}/standings/friends/true` or `/gym/{id}/standings/friends/true` with the trainer's transient HTTP-only JSESSIONID. When `include_upsolves` is enabled for a numeric source, the adapter additionally crawls bounded per-handle contest-submission histories and upgrades only problems still unsolved in the official row. The 2026-09-04 signed-API decision supersedes this entry's removal of trainer API credentials; its constrained crawler, transient session, and upsolve rules remain current.

Applies when:
Changing classroom Codeforces source parsing, standings fetching, session transport, snapshot filtering, provider settings, or upsolve behavior.

Do not overgeneralize:
Do not accept arbitrary crawl origins or paths, persist or expose JSESSIONID, claim support for group/mashup crawl paths, or create participants absent from filtered provider standings.

## 2026-09-02 - contest-score-adjustment-rules - Ordered Pre-Formula Corrections

Source:
- `docs/rsd/contest-score-adjustment-rules-20260902-rsd.md`
- `docs/reviews/contest-score-adjustment-rules-20260902-implementation-review.md`

Decision:
Global/admin and classroom/trainer scoring configs may contain up to 32 ordered, structured adjustment rules. Each rule targets all result units or one contest/composite unit, changes solved, penalty, raw score, or demerits through add/subtract/multiply/set, and defaults to attended rows only. The server applies rules after result-unit construction and before drop-worst and final formulas. Global/admin keeps an empty no-op default; classroom/trainer defaults to `penalty × 0`. Solved, penalty, and demerits floor at zero while raw score retains finite negative values.

Applies when:
Changing contest score corrections, result-unit metrics, drop-worst ordering, scoring previews/traces, or scoring-config persistence.

Do not overgeneralize:
These rules are not participant-specific, do not mutate provider snapshots/manual overrides/demerit records, and must not become arbitrary executable expressions or client-owned ranking logic.

## 2026-09-02 - trainer-contest-report-compact-mode - Trainer-Scoped Report Density

Source:
- `docs/rsd/trainer-contest-report-compact-mode-20260902-rsd.md`
- `docs/reviews/trainer-contest-report-compact-mode-20260902-implementation-review.md`

Decision:
Trainer contest reports opt into a local Compact/Extended presentation switch with Compact as the default. Compact shows rank, aligned Name/ID plus available VJudge/Codeforces profile links, aggregate solved/penalty, and per-contest solved/penalty values without avatars or auxiliary scoring columns. Generated classroom report inputs include only mapped classroom students/groups; provider snapshots retain the bounded rows returned by their adapter for mapping and audit. Existing stored classroom reports with explicit membership markers receive the same classroom-only client projection. Public live reports, scoring formulas, publishing, and export schemas retain their current behavior. This supersedes only the unmatched `vjudge:<handle>` report-identity portion of the 2026-08-10 mixed-provider decision.

Applies when:
Changing trainer contest report density, report identity presentation, or the shared report table's view-mode controls.

Do not overgeneralize:
Do not persist view mode, remove full data from Extended mode, apply the trainer default to student/public reports, discard unmatched rows from raw snapshots, or make presentation state affect authoritative scoring or exported/shared payloads.

## 2026-09-02 - classroom-contest-report-scroll-edu-friends - Narrow EDU Fetches

Source:
- `docs/rsd/classroom-contest-report-scroll-edu-friends-20260902-rsd.md`
- `docs/reviews/classroom-contest-report-scroll-edu-friends-20260902-implementation-review.md`

Decision:
Plain Codeforces EDU lesson URLs and legacy unfiltered EDU identifiers resolve to the authenticated friends-only standings view. Explicit Codeforces read-list sources remain valid. A friends-only response with no verified or overridden classroom handle fails before snapshot persistence with trainer-facing guidance. Contest reports keep intrinsic table width and expose horizontal overflow through a labelled, keyboard-focusable Radix viewport.

Applies when:
Changing classroom EDU source normalization/crawling, no-match provider errors, or contest-report overflow behavior.

Do not overgeneralize:
Do not apply friends filtering to numeric Codeforces contests, remove explicit read-list support, mutate the trainer's Codeforces friends, or change global report routes.

## 2026-09-01 - classroom-codeforces-edu-lesson-standings - Ephemeral EDU Crawl Adapter

Source:
- `docs/decisions/classroom-codeforces-edu-lesson-standings-20260901-technical-decisions.md`
- `docs/reviews/classroom-codeforces-edu-lesson-standings-20260901-implementation-review.md`

Decision:
Represent Codeforces EDU lessons as explicit nonnumeric Codeforces source keys and crawl their authenticated standings HTML with a trainer-provided JSESSIONID stored only in a 12-hour HTTP-only browser cookie. Parse solve count and rejected-attempt penalty into the existing snapshot/scoring contract, retaining only verified or explicitly overridden classroom handles. The 2026-09-02 session-only decision supersedes this entry's former API-first rule for numeric contests.

Applies when:
Changing classroom Codeforces sources, session transport, EDU parsing, snapshot filtering, report keys, or scoring.

Do not overgeneralize:
Do not interpret course/lesson numbers as contest IDs, store web sessions in Postgres, crawl arbitrary origins, or route this behavior into global reports.

## 2026-08-17 - trainer-student-context-menu-simplification-20260817 - Progressive Classroom Navigation

Source:
- `docs/decisions/trainer-student-context-menu-simplification-20260817-technical-decisions.md`

Decision:
Keep four role-prioritized classroom tabs visible and move every secondary destination into a sibling More control plus a scoped navigation context menu. Repeated student/group/classmate/resource commands share definitions between visible overflow and context menus; static secondary facts use a bounded details dialog. Preserve the default tab, tab values, handlers, authorization, and server behavior.

Applies when:
Changing live classroom role navigation or the contextual action surfaces approved by this task.

Do not overgeneralize:
Do not hide urgent review controls, put static data directly in action menus, or suppress the native browser context menu outside explicit triggers.

## 2026-08-10 - trainer-classroom-codeforces-contests-20260810 - Classroom Mixed Contest Providers

Source:
- `docs/decisions/trainer-classroom-codeforces-contests-20260810-technical-decisions.md`
- `docs/reviews/trainer-classroom-codeforces-contests-20260810-implementation-review.md`

Decision:
Classroom contest rooms support VJudge and Codeforces through a classroom-only provider adapter. Reports merge mixed providers through canonical `student:<uuid>`, `group:<uuid>`, or unmatched `vjudge:<handle>` identities and use provider-prefixed contest keys such as `codeforces:2255`. The 2026-09-04 signed-API decision restores per-trainer encrypted Codeforces API credentials while retaining classroom-only filtering.

Applies when:
Changing classroom contest fetch logic, mixed-provider reports, handle overrides, demerits, provider-prefixed report keys, or report-table profile lookup.

Do not overgeneralize:
Do not count unmapped/ignored Codeforces rows in classroom reports, expose saved Codeforces credentials, or route classroom reports through global public report tables.

## 2026-08-10 - classroom-discord-channel-change-20260810 - Channel Destination Changes

Source:
- `server/src/controllers/discordController.ts`
- `client/src/components/ClassroomDiscordSettingsCard.jsx`

Decision:
Changing classroom Discord channels is implemented as a trainer-only binding reprovision action, not as arbitrary channel-name editing. The server reuses the existing eligible-guild permission model, archives old active channel mappings, removes stale category mappings, optionally moves the binding to another guild installation, and queues `provision_classroom`. Discord-side old channels are left for manual cleanup rather than deleted by this mutation.

Applies when:
Changing Discord channel destination, server binding moves, channel reprovisioning, or cleanup behavior for old mapped channels.

Do not overgeneralize:
Do not treat Discord names as identity, do not delete old Discord channels from HTTP handlers, and do not hold database locks while calling Discord APIs.

## 2026-08-10 - admin-full-user-csv-20260810 - Admin Full User Creation

Source:
- `server/src/controllers/classroomController.ts`
- `server/src/routes/classroomRoute.ts`
- `client/src/app/admin/trainers/TrainersManagementClient.js`

Decision:
Full user creation belongs in the existing `/admin/trainers` role-management page instead of a new admin route. New endpoints are `POST /classroom/admin/create-user` and `POST /classroom/admin/create-users-bulk`; existing `create-trainer`, `create-admin`, role toggles, password reset, and trainer list endpoints stay for compatibility. The feature uses current `users` columns, normalizes emails to lowercase for new admin-created accounts, sets `is_pre_enrolled=false`, defaults `granted=true`, validates verified handles only when handles exist, and limits CSV bulk creation to 250 rows per request.

Applies when:
Changing admin user creation, bulk account import, role setup, password reset, or `/admin/trainers` display fields.

Do not overgeneralize:
This decision does not change public signup approval, login behavior, self-service profile editing, admin deletion, invitation emails, Supabase Auth shadow users, classroom pre-enrollment, or trainer profile media upload flows.

## 2026-08-09 - trainer-classroom-contests-20260809 - Classroom-Private Contest Reports

Source:
- `docs/reviews/trainer-classroom-contests-20260809-implementation-review.md`

Decision:
Classroom contest reporting is a separate classroom-scoped workflow, not a reuse of global contest-report persistence. It stores rooms, VJudge contest items, snapshots, local handle overrides, demerits, and generated reports in lowercase `classroom_contest_*` tables. Trainer mutations and VJudge fetches require classroom manager access; report reads require classroom access, and students can read only reports marked `visible_to_students`. Classroom private sharing updates `classroom_contest_reports` only and never writes `Public_contest_report`.

Applies when:
Changing classroom contest/report APIs, trainer classroom contest UI, VJudge rank fetch reuse, classroom report sharing, or report-table integration.

Do not overgeneralize:
Do not route classroom reports through global `/contest-room`, `/contest-room-contests`, `/demerit`, `/public-contest-report`, `/saved-standings`, or `/contests_report/live`. Do not store VJudge passwords for this workflow.

## 2026-08-09 - trainer-existing-classroom-discord-binding-20260809 - Existing Classroom Discord Binding

Source:
- `docs/decisions/trainer-existing-classroom-discord-binding-20260809-technical-decisions.md`
- `docs/reviews/trainer-existing-classroom-discord-binding-20260809-implementation-review.md`

Decision:
Existing unbound classrooms bind to Discord through the authenticated classroom Settings Discord card, not through a new public route. The POST mutation reuses the existing classroom Discord binding helper, checks classroom manager authorization, revalidates current Discord Manage Server permission for the exact selected guild, stores provider-returned guild metadata, and queues the normal `provision_classroom` job.

Applies when:
Changing existing-classroom Discord binding, unbound Settings card behavior, trainer guild selection, or post-create Discord provisioning.

Do not overgeneralize:
This does not approve multiple guilds per classroom, public onboarding pages, bypassing Discord OAuth permission checks, direct Discord REST calls during HTTP transactions, or schema changes.

## 2026-08-09 - trainer-shared-discord-guild-classrooms-20260809 - Shared Discord Guild Bindings

Source:
- `docs/decisions/trainer-shared-discord-guild-classrooms-20260809-technical-decisions.md`
- `docs/adr/0013-shared-discord-guild-classroom-bindings.md`
- `docs/reviews/trainer-shared-discord-guild-classrooms-20260809-implementation-review.md`

Decision:
One Discord guild installation may serve multiple MCC classroom bindings. Each classroom still has at most one binding and retains separate channel mappings, rules, jobs, permissions, and provisioning state. Commands/messages resolve through exact guild/channel IDs; creation revalidates current Manage Server permission; shared-guild staff/category names use clean classroom slugs unless another bound classroom in the same guild has the same normalized slug, in which case they include a short classroom-ID suffix; and exhausted provisioning jobs mark only their binding action-required.

Applies when:
Changing Discord guild/classroom topology, classroom creation authorization, channel naming/reconciliation, message/command routing, or provisioning failure handling.

Do not overgeneralize:
This supersedes the dedicated-guild portion of the 2026-08-02 Discord decision only. MCC remains authoritative, the worker remains separate, OAuth/token/privacy rules remain unchanged, and one classroom is not approved to bind to multiple guilds.

## 2026-08-09 - trainer-student-roster-apple-redesign-20260809 - People Roster UI-Only Redesign

Source:
- `docs/decisions/trainer-student-roster-apple-redesign-20260809-technical-decisions.md`
- `docs/reviews/trainer-student-roster-apple-redesign-20260809-implementation-review.md`

Decision:
Classroom People redesign is UI-only and stays in `ClassroomLiveClient.js`. Use local Students/Groups and Groups/Classmates switchers, soft list surfaces, focused dialogs for add/import/create/edit flows, overflow plus confirmation for removal, separate list batching, existing shadcn/Radix/Tailwind/lucide primitives, and installed `framer-motion` with `MotionConfig reducedMotion="user"` only for pointer-initiated inner panel transitions.

Applies when:
Changing classroom People presentation, roster row hierarchy, group member selection, pre-enrollment UI, or People view motion.

Do not overgeneralize:
Do not add a new motion dependency, change enrollment semantics, widen student data visibility, alter endpoint strings/routes/auth/schema, or apply Liquid Glass/content glass effects globally from this decision.

## 2026-08-02 - trainer-classroom-discord-integration-20260802 - Classroom Discord Bridge

Source:
- `docs/decisions/trainer-classroom-discord-integration-20260802-technical-decisions.md`
- `docs/adr/0012-classroom-discord-bridge.md`
- `docs/reviews/trainer-classroom-discord-integration-20260802-implementation-review.md`

Decision:
Use one MCC Discord application and a separate Discord worker process to bridge one dedicated guild per classroom in v1. Store Discord data in `mcc_private`, keep Postgres/MCC as source of truth, require unique linked Discord accounts through OAuth, use private student channels as Discord-side mirrors of student threads, sync Discord-origin create/edit/delete into website threads by durable Discord message IDs, and send outbound Discord updates only as bot-authored notifications after commit through a delivery queue.

Applies when:
Changing Discord OAuth, classroom guild binding, provisioning topology, delivery jobs, bot worker behavior, Discord-origin thread sync, notification rules, check-ins, or classroom creation enforcement.

Do not overgeneralize:
Do not request Discord Administrator permission, run Gateway inside the HTTP server, hard-code rate limits, log message bodies or OAuth tokens, post website-authored human message bodies to Discord, or use Discord as source of truth for classroom state.

## 2026-08-09 - Trusted Manual Discord Links

Source:
- `docs/reviews/trainer-classroom-discord-integration-20260802-implementation-review.md`
- `docs/sql/trainer-classroom-discord-manual-links-20260809.sql`

Decision:
Classroom managers/admins may manually trust a student's Discord account only by Discord snowflake ID or @mention after out-of-band verification. The connection is stored as `connection_source = 'trusted_manual'` with verifier metadata and no OAuth tokens. OAuth remains the only source for Discord access/refresh tokens, trainer guild listing, and Add Guild Member auto-join.

Applies when:
Changing Discord account linking, roster overrides, classroom access gating, provisioning, or migration tools that need to seed Discord identities.

Do not overgeneralize:
Do not allow username-only identity, do not create fake token material, and do not bypass the unique active Discord-account constraint.

## 2026-08-09 - Discord Assign V1 Is Live-Class Only

Source:
- `docs/reviews/trainer-classroom-discord-integration-20260802-implementation-review.md`
- `server/src/utils/discordCommandHandlers.ts`
- `server/src/workers/discordWorker.ts`

Decision:
Discord `/mcc assign` v1 assigns live class problems into `class_problems` only. Trainers select the class and student/team through autocomplete refs, then provide problem details through a modal. Topic assignment remains a separate future workflow because it needs different target, topic, resource, and progress semantics and does not fit cleanly into the same five-field Discord modal.

Applies when:
Changing `/mcc assign`, adding Discord trainer mutations, or planning topic assignment from Discord.

Do not overgeneralize:
Do not overload `/mcc assign` with topic assignment without a new command shape/decision, and do not trust Discord labels, usernames, or channel names as assignment authority.

## 2026-08-02 - design-skill-stack-for-new-interfaces - Required UI Design Skills

Source:
- User instruction on 2026-08-02
- `AGENTS.md`
- `/home/arik/.agents/skills/interface-design/SKILL.md`
- `/home/arik/mcc_website/.agents/skills/apple-design/SKILL.md`
- `/home/arik/mcc_website/.agents/skills/emil-design-eng/SKILL.md`

Decision:
When designing any new repository interface, Codex should load and apply `interface-design`, `apple-design`, and `emil-design-eng` before choosing layout, component structure, motion, or polish details. Use `interface-design` for intent, hierarchy, tokens, density, states, and design-system fit; `apple-design` for fluid direct manipulation, spatial consistency, material behavior, typography, and reduced motion; and `emil-design-eng` for animation purpose, timing/easing, press feedback, transform-origin polish, and UI review format.

Applies when:
Creating a new page, new product surface, new dashboard/tool/admin/classroom/trainer interface, or a new reusable UI component whose layout/motion/polish is being designed.

Do not overgeneralize:
This does not authorize retroactive UI cleanup, dependency additions, global design-system rewrites, server/API/schema/auth changes, or overriding approved MCC trainer/classroom decisions, Vercel Web Interface Guidelines, local shadcn/Radix/Tailwind/lucide patterns, or accessibility requirements.

## 2026-08-02 - trainer-student-thread-instant-realtime-20260802 - Private Canonical Realtime

Source:
- `docs/decisions/trainer-student-thread-instant-realtime-20260802-technical-decisions.md`
- `docs/adr/0011-private-gap-free-classroom-thread-realtime.md`

Decision:
Student threads use server-managed Supabase Auth shadow identities with the same UUID as the MCC user and the least-expanding `anon` database role. Private receive-only Realtime policies bind `auth.uid()` to one unexpired server-issued registry topic. After a short idempotent transaction commits, the server awaits a private Broadcast carrying the canonical safe message and updated summary. Per-thread revisions plus catch-up after every subscribe/reconnect provide correctness; reads never provision threads, and stale browser responses are rejected by thread generation.

Applies when:
Changing student-thread Realtime auth, registry policies, canonical payloads, broadcast publication, thread revisions/catch-up, send transactions, idempotency, membership provisioning, or browser thread switching.

Do not overgeneralize:
Shadow access tokens are for Realtime only, never service-role or normal authenticated browser data access. Do not add a client Broadcast INSERT policy, public fallback, direct application-table writes, content logging, or reliance on Broadcast as durable storage.

## 2026-08-02 - trainer-student-thread-realtime-hardening-performance-20260802 - Realtime Hardening and Performance

Source:
- `docs/decisions/trainer-student-thread-realtime-hardening-performance-20260802-technical-decisions.md`
- `docs/adr/0010-classroom-student-thread-realtime-hardening.md`

Decision:
Student-thread hardening must preserve ADR-0008's server-authorized, opaque-Realtime model while closing immediate exposure and latency gaps. Direct browser privileges on `classroom_student_threads`, `classroom_student_thread_messages`, and `classroom_student_thread_attachments` should be revoked and RLS enabled. Stable public per-thread topics should be replaced with server-issued scoped opaque topics for active thread panels and manager list views. Runtime DDL should move out of hot request paths into approved SQL. Realtime signals should fetch one changed message or summary where possible, not a full page.

Applies when:
Changing student-thread schema, RLS/grants, Supabase Realtime channels, thread broadcast fan-out, trainer thread list updates, thread message fetch APIs, attachment send ordering, or live thread fetch helpers.

Do not overgeneralize:
This is not approval for a full Supabase private-channel JWT bridge, direct browser writes to private thread tables, full message payloads in Realtime, global authenticated action rewrites, hidden polling, or broad unrelated database advisor cleanup.

## 2026-08-02 - vercel-web-interface-guidelines-20260802 - Approved Agent Policy Scope

Source:
- `docs/rsd/vercel-web-interface-guidelines-20260802-rsd.md`
- `docs/decisions/vercel-web-interface-guidelines-20260802-technical-decisions.md`
- `docs/tasks/vercel-web-interface-guidelines-20260802-task-plan.md`
- `docs/reviews/vercel-web-interface-guidelines-20260802-implementation-review.md`

Decision:
Future new pages and major page redesigns need durable Codex guidance to follow Vercel's Web Interface Guidelines as a quality baseline, while preserving approved project-specific trainer/classroom UI decisions and existing shadcn/Radix/Tailwind/lucide patterns. Link to the canonical Vercel guideline instead of copying the full checklist, require generated-interface review before handoff, update `AGENTS.md` and quality memory serially, and do not install external guideline tooling for this policy update. Implementation review approved this documentation-only policy change with no application code, server/API/schema/auth, dependency, or retroactive UI cleanup changes.

Applies when:
Creating or redesigning repository web pages, adding agent instructions for UI generation, or reviewing generated interface work.

Do not overgeneralize:
This approved RSD does not authorize retroactive cleanup of existing pages, external command installation, new dependencies, server/API/schema/auth changes, or replacing the repository's RSD approval workflow.

## 2026-08-02 - trainer-compact-ui-cleanup-20260802 - Compact Trainer UI Scope

Source:
- `docs/decisions/trainer-compact-ui-cleanup-20260802-technical-decisions.md`

Decision:
Trainer compact UI cleanup must stay UI-only in `TrainerDashboardClient.js`, `TrainerFormsClient.js`, and `TrainerFormDetailClient.js`; preserve route paths, endpoint strings, state/handler semantics, authorization behavior, and existing workflows. Use a compact operations-index dashboard, two-zone form-builder workbench, response-first form detail, existing Tailwind/shadcn/lucide tools, and mini-laptop/mobile visual verification.

Applies when:
Changing trainer dashboard, trainer forms builder, trainer form detail, compact trainer UI patterns, tour launcher presentation, or trainer route presentation.

Do not overgeneralize:
Does not approve server/API/schema/auth changes, classroom live internals, new dependencies, route changes, or global design-system extraction.

## 2026-08-01 - trainer-submission-thread-bubbles-20260801 - Student Thread Submission References

Source:
- `docs/decisions/trainer-submission-thread-bubbles-20260801-technical-decisions.md`
- `docs/adr/0009-student-thread-submission-reference-metadata.md`

Decision:
Pending-submission discussion bubbles must use the active student-scoped classroom thread model, not legacy `ProblemThread`. Referenced messages and attachments store a server-generated `metadata.submission_reference` object in `classroom_student_thread_messages.metadata`, after validating the live `class_problems` row or topic `classroom_topic_problem_progress` row belongs to the route classroom, selected thread student, and still has `pending_approval` status. Normal thread bubbles send ordinary messages without requiring a submission reference.

Applies when:
Changing student-thread message/attachment endpoints, pending-submission review actions, `ClassroomThreadsTab.js`, floating thread bubbles, or submission-reference rendering.

Do not overgeneralize:
Do not let chat messages approve/reject submissions, trust client-provided reference labels, revive problem-thread bubbles as active UI, store solution code or private file paths in reference metadata, or use bubble keys as authorization.

## 2026-07-31 - trainer-student-classroom-threads-realtime-20260731 - Student Thread Realtime Model

Source:
- `docs/decisions/trainer-student-classroom-threads-realtime-20260731-technical-decisions.md`
- `docs/adr/0008-classroom-student-thread-realtime-model.md`

Decision:
Classroom communication should use `Updates` as first/default notification UI, `Threads` as the only active conversation surface, and `Settings` for update priority/email preferences. `Threads` is one classroom-level trainer-student chat per active real student, with human messages, system event bubbles, private safe-file attachments, and Supabase Realtime used only as opaque invalidation before JWT-authorized refetch. Old problem-thread UI/data is legacy and should not be destructively deleted in this release.

Applies when:
Changing classroom tabs, student/trainer thread UI, thread APIs, thread schema, classroom event mirroring, Supabase Realtime channels, attachment storage/access, Updates priority settings placement, or old problem-thread entry points.

Do not overgeneralize:
Do not add student-to-student chat, direct browser writes to private classroom tables, public attachment URLs, full message payloads in realtime broadcasts, hidden polling, student-owned final verdicts, or migrations that delete/copy old problem-thread data without a separate approved plan.

## 2026-07-27 - trainer-feature-futureproof-crud-schedule-submission-20260727 - Group, Topic, Schedule, and Submission Decisions

Source:
- `docs/decisions/trainer-feature-futureproof-crud-schedule-submission-20260727-decisions.md`

Decision:
Use bounded member previews instead of virtualization for People/Groups cards; derive session edit end time client-side and persist only existing `durationMinutes`; complete Topics CRUD with existing topic update plus focused resource/problem/unassign endpoints while using archive for topic removal; store submission code language in existing `solution_code` as fenced Markdown; accept code-or-link proof while keeping trainer-owned final verdicts.

Applies when:
Changing `ClassroomLiveClient.js` group member display, session edit dialog, Topics CRUD, `classroomController.ts` topic/progress APIs, `classroomRoute.ts` topic routes, or live challenge proof submission/review.

Do not overgeneralize:
Do not add DB columns, code execution, external judge verification, public/private URL checks, new dependencies, or destructive topic deletion beyond focused safe endpoints without a new RSD.

## 2026-07-27 - trainer-student-tabs-schedule-time-20260727 - Student Tabs And Schedule Time

Source:
- `docs/decisions/trainer-student-tabs-schedule-time-20260727-decisions.md`
- `docs/reviews/trainer-student-tabs-schedule-time-20260727-implementation-review.md`

Decision:
Keep student tab values stable while reordering visible navigation to `Topics`, `Challenges`, `Live Sessions & IDE`, `Group & Roster`, and `Attendance`. For class schedule create/edit, treat browser `datetime-local` values as local wall time and convert them to ISO before POST; server endpoints validate and normalize scheduled time to ISO before writing.

Applies when:
Changing `ClassroomLiveClient.js` student tabs/tour or `classroomController.ts` schedule create/edit paths.

Do not overgeneralize:
Do not infer a global timezone settings system or old-row migration from this fix.

## 2026-07-27 - trainer-pre-enrolled-students-20260727 - Pre-Enrolled Identity Model

Source:
- `docs/decisions/trainer-pre-enrolled-students-20260727-technical-decisions.md`
- `docs/adr/0006-classroom-pre-enrolled-student-identities.md`

Decision:
Represent trainer-created pre-enrolled classroom students as disabled `users` placeholder identities plus explicit `classroom_students.enrollment_status` values (`active`, `pre_enrolled`, `link_pending`). Trainer-side roster workflows can include all three states, but student-facing classroom access requires active real membership. Signup/profile MIST ID matches create pending claims for trainer approval, not immediate access.

Applies when:
Changing classroom enrollment, roster reads, group/attendance/problem target validation, student classroom access checks, signup/profile MIST ID linking, or pre-enrollment approval flows.

Do not overgeneralize:
Do not use placeholders as login-capable accounts, do not auto-grant classroom access from unverified self-entered IDs, and do not remove role-clean student checks for trainer/admin accounts.

## 2026-07-27 - trainer-live-progress-design-refresh-20260727 - Live Progress UI-Only Refresh

Source:
- `docs/decisions/trainer-live-progress-design-refresh-20260727-decisions.md`
- `docs/tasks/trainer-live-progress-design-refresh-20260727-task-plan.md`

Decision:
Refresh trainer Live progress inside `ClassroomLiveClient.js` only, preserving endpoint strings, handlers, status behavior, class completion, notes/hints dialog logic, authorization-bearing checks, and polling behavior. Use local summary counts and a full-width table with a clearer pending submission CTA.

Applies when:
Editing trainer Live progress table layout or pending submission presentation.

Do not overgeneralize:
Do not extract global table components or change server/API behavior for this UI-only task.

## 2026-07-26 - student-challenge-submission-duration-20260726 - Student Challenge Verification and Duration

Source:
- `docs/decisions/student-challenge-submission-duration-20260726-decisions.md`
- `docs/tasks/student-challenge-submission-duration-20260726-task-plan.md`

Decision:
Student Challenge tab live-class submissions should reuse existing `class_problems` proof fields and submit a required link to `pending_approval`; server authorization must keep final live problem verdicts (`solved`, `tried`, `not_solved`) trainer-owned. New/edit session duration should be custom positive integer minutes, with only database-safe integer bounds rather than product caps such as 180 or 1440 minutes.

Applies when:
Changing `ClassroomLiveClient.js` student Challenge cards, `updateProblemStatus`, trainer live problem review, or `classes.duration_minutes` validation.

Do not overgeneralize:
This does not add external judge verification, new tables, topic workflow redesign, or hidden classroom polling.

## 2026-07-26 - classroom-live-stop-polling-20260726 - Stop Classroom Live Polling

Source:
- `docs/decisions/classroom-live-stop-polling-20260726-technical-decisions.md`

Decision:
Classroom live should not use interval polling or browser visibility-triggered refetches for chat, classroom details, topics, board state, or IDE activity. Use initial loads, explicit refresh/action-driven fetches, and event-driven WebSocket streams where present.

Applies when:
Changing `ClassroomLiveClient.js` or `ClassroomIdePanel.jsx` network behavior.

Do not overgeneralize:
This does not ban user-clicked refreshes, mutation follow-up fetches, or non-network countdown timers.

## 2026-07-26 - trainer-bulk-import-feedback-notifications-20260726 - Bulk Import and Notification Decisions

Source:
- `docs/decisions/trainer-bulk-import-feedback-notifications-20260726-technical-decisions.md`

Decision:
Trainer CSV imports should parse locally in the browser with a mapping/preview step, avoid new CSV dependencies, use explicit student lookup method (`email` or `mist_id`), call batch server endpoints for student enrollment and problem assignment, use existing Sonner plus button disabled/loading state for feedback, and remove the classroom in-app notification path including bell UI, client/server notification routes, DB inserts, broadcasts, and classroom notification email side effects.

Applies when:
Implementing or reviewing trainer classroom bulk import, classroom notifications, student lookup, or problem assignment changes.

Do not overgeneralize:
This does not remove email data or unrelated account/team-collection email workflows, and it does not add `.xlsx` support.

## 2026-07-26 - trainer-qa-fixes-20260726 - Auto-Mode Trainer QA Fix Decisions

Source:
- `docs/decisions/trainer-qa-fixes-20260726-technical-decisions.md`

Fact:
Trainer QA fixes should prevent future trainer/admin student pollution and filter polluted rosters without destructive cleanup; extend existing classroom resource reader lookup for topic resources; fix trainer form analytics client-side from existing response JSON; keep DB/API `team` names while user-facing copy says Group; use honest unavailable metadata fallbacks; and keep board fixes presentation-only.

Applies when:
Fixing or reviewing trainer classroom roster, topic resource, form analytics, group terminology, problem preview, or board UI behavior.

Do not overgeneralize:
Do not delete existing enrollment rows or rename API/database contracts without a separate explicit approval.

## 2026-07-26 - trainer-logout-option - Dedicated Trainer Logout Button and Mobile Nav Support

Source:
- `docs/decisions/trainer-logout-option-20260726-decisions.md`

Decision:
1. Pass the `logout` server action (`client/src/lib/action.js`) from `client/src/app/trainer/profile/page.js` to `TrainerProfileClient.jsx`.
2. Add a styled Logout form/button in `TrainerProfileClient.jsx` sidebar.
3. Render a Logout form button in `Navbar.js` mobile sheet for logged-in users.

Applies when:
Managing profile actions for trainers or mobile navigation menu items.

Do not overgeneralize:
Does not change cookie names or server auth endpoints.

## 2026-07-25 - admin-trainers-and-roles-management - Admin Roles Management & UI Standardization

Source:
- `docs/decisions/admin-trainers-and-roles-management-technical-decisions.md`

Decision:
1. Standardize `/admin/trainers` into a modern Trainers & Admin Roles Management Dashboard using standard Shadcn UI components (`Card`, `Table`, `Tabs`, `Badge`, `Button`, `Input`, `Dialog`) instead of ad-hoc custom CSS variables.
2. Add backend endpoints `POST /classroom/admin/toggle-admin` (with sole-admin safety check) and `POST /classroom/admin/create-admin`.
3. Update `client/src/components/Navbar.js` adminTools label to "Manage Trainers & Admins".

Applies when:
Managing user roles (trainers or admins) or updating admin dashboard UI components.

Do not overgeneralize:
Non-admin routes and database table structures remain untouched.


## 2026-07-25 - student-perceived-difficulty-dashboard-tabs-20260725 - Student Perceived Difficulty & Tabbed Dashboard

Source:
- `docs/decisions/student-perceived-difficulty-dashboard-tabs-20260725-technical-decisions.md`

Decision:
1. Store student perceived difficulty ratings in `classroom_topic_problem_progress.student_difficulty` and `class_problems.student_difficulty`. Allow students to rate/update perceived difficulty when solving/trying problems in the Student Dashboard.
2. In `TeamMatrixClient.js`, render each student's submitted perceived difficulty rating under their matrix column (falling back to trainer default problem difficulty if unrated), and calculate row `AVERAGE DIFFICULTY` directly from student perceived difficulty ratings.
3. Reorganize non-trainer Student Dashboard UI in `ClassroomLiveClient.js` using `<Tabs>` navigation (Topics, Live Session & IDE, Challenges, Class History, Team & Roster).

Applies when:
Managing student problem progress, classroom student dashboard navigation, or Team Matrix difficulty aggregations.

Do not overgeneralize:
This adds student-perceived difficulty ratings and reorganizes the student classroom view into tabs; core classroom live sockets, board sync, and trainer views remain intact.

## 2026-07-25 - hide-classrooms-tab-for-trainers - Local Navbar Condition

Source:
- `docs/decisions/hide-classrooms-tab-for-trainers-technical-decisions.md`

Decision:
Hide `Classrooms` for trainer/admin users by applying a local render condition in `client/src/components/Navbar.js`, not by adding a new shared navigation policy abstraction.

Applies when:
Only one existing nav item needs role-based visibility cleanup.

Do not overgeneralize:
Use a shared policy/helper only if the same role visibility rule is duplicated across multiple components or routes.

## 2026-07-25 - trainer-dashboard-ai-resource-writing-assistant - Browser-Side Gemma Helper

Source:
- `docs/decisions/trainer-dashboard-ai-resource-writing-assistant-technical-decisions.md`
- `docs/adr/0001-browser-side-gemma-webgpu-writing-assistant.md`

Decision:
Superseded for classroom/resource authoring by `classroom-resource-reader-problem-preview-20260725`: trainer writing assistance no longer uses a lazy client-only `@huggingface/transformers` integration.

Applies when:
Adding AI draft assistance to trainer classroom/resource authoring.

Do not overgeneralize:
This stale decision should not guide classroom/resource work. Reintroduce AI only under a future approved RSD.

## 2026-07-25 - trainer-dashboard-ai-resource-writing-assistant - Markdown Resource Storage

Source:
- `docs/decisions/trainer-dashboard-ai-resource-writing-assistant-technical-decisions.md`
- `docs/adr/0002-markdown-source-classroom-resources.md`

Decision:
Classroom resource markdown should be stored as nullable source text in `classroom_resources.content`, with `url` nullable and validation requiring title plus URL or content.

Applies when:
Changing classroom resource schema, API, rendering, or editor flows.

Do not overgeneralize:
This does not change courses, achievements, trainer forms, or other markdown-backed content models.

## 2026-07-25 - trainer-mode-ui-refresh-20260725 - Trainer UI Refresh Scope

Source:
- `docs/decisions/trainer-mode-ui-refresh-20260725-technical-decisions.md`

Decision:
Trainer mode UI refreshes should use existing Tailwind, shadcn/Radix components, and lucide icons inside trainer client components instead of adding UI dependencies or changing routes/process.

Applies when:
Improving trainer dashboard, trainer form builder, or trainer form detail presentation.

Do not overgeneralize:
This decision does not block future route, API, or design-system changes when a new RSD explicitly requires them.

## 2026-07-25 - swiss-minimal-learning-ui-refresh-20260725 - Swiss UI Refresh Scope

Source:
- `docs/decisions/swiss-minimal-learning-ui-refresh-20260725-technical-decisions.md`

Decision:
Implement the Swiss minimal learning UI refresh as client presentation-only changes in `TrainerDashboardClient.js`, `ClassroomListClient.js`, `ClassroomLiveClient.js`, and `MyDashboardClient.js`, using existing Tailwind, shadcn/Radix UI, and lucide icons.

Applies when:
Refreshing trainer dashboard, classroom list/live classroom, or student dashboard UI under this task.

Do not overgeneralize:
This does not approve server/API/schema/auth/path changes, dependency changes, trainer form redesigns, or behavior refactors.

## 2026-07-25 - swiss-minimal-learning-ui-refresh-20260725 - Serial Main Workspace Implementation

Source:
- `docs/decisions/swiss-minimal-learning-ui-refresh-20260725-technical-decisions.md`

Decision:
Run implementation serially in the main workspace because `ClassroomLiveClient.js` owns overlapping trainer/student/resource/chat surfaces and existing dirty changes overlap approved files.

Applies when:
Planning this Swiss minimal refresh implementation.

Do not overgeneralize:
Future tasks may still use parallel worktrees when write scopes are clean and disjoint.

## 2026-07-25 - past-class-detail-visualization-20260725 - In-Page History Detail

Source:
- `docs/decisions/past-class-detail-visualization-20260725-technical-decisions.md`

Decision:
Completed class detail should be added in-page to `/classroom/live/[id]`, using the existing class-problem API on selection and an additive all-resources classroom detail payload filtered by `class_id` in the client.

Applies when:
Extending completed class history, class resources, or classroom live detail visualization.

Do not overgeneralize:
This does not approve a new history route, report export system, schema migration, or chat-per-class archival model.

## 2026-07-25 - trainer-class-tags-chat-shadcn-refresh-20260725 - Class-Scoped Chat Storage

Source:
- `docs/decisions/trainer-class-tags-chat-shadcn-refresh-20260725-technical-decisions.md`

Decision:
New classroom chat messages should require a `class_id`, and history queries should filter by both `classroom_id` and `class_id`; old null-`class_id` common messages remain stored but hidden from class-specific chat.

Applies when:
Changing live class chat, completed class chat history, chat reactions, or classroom message migrations.

Do not overgeneralize:
Do not backfill old common messages into all classes without a user-approved migration rule.

## 2026-07-25 - classroom-resource-reader-problem-preview-20260725 - Remove Trainer Writing AI

Source:
- `docs/decisions/classroom-resource-reader-problem-preview-20260725-technical-decisions.md`

Decision:
Remove `TrainerWritingAssistant`, its browser-side Gemma helper, and the `@huggingface/transformers` dependency from classroom/resource authoring.

Applies when:
Reviewing trainer dashboard classroom creation or classroom resource authoring after this task.

Do not overgeneralize:
This supersedes ADR-0001 only for the trainer/classroom writing assistant; unrelated AI APIs are out of scope.

## 2026-07-25 - classroom-resource-reader-problem-preview-20260725 - Resource Reader Route

Source:
- `docs/decisions/classroom-resource-reader-problem-preview-20260725-technical-decisions.md`

Decision:
Classroom resources should open in a dedicated reader route under `/classroom/live/[classroomId]/resources/[resourceId]`, with server-side access validation.

Applies when:
Adding links, notifications, or display changes for classroom resources.

Do not overgeneralize:
Inline resource excerpts can still exist on dashboards; the reader page is for focused reading.

## 2026-07-25 - classroom-team-topic-board-chat-20260725 - Classroom-Scoped Topic Model

Source:
- `docs/decisions/classroom-team-topic-board-chat-20260725-technical-decisions.md`
- `docs/adr/0003-classroom-topic-team-assignment-model.md`

Decision:
Classroom topic units should be classroom-scoped, with topic resources/problems stored separately from `classroom_resources` and `class_problems`.

Applies when:
Adding, listing, assigning, or authorizing reusable classroom topics and topic resources/problems.

Do not overgeneralize:
This does not create a global topic catalog, trainer-wide reusable catalog, or external YouKn0wWho import.

## 2026-07-25 - classroom-team-topic-board-chat-20260725 - Team Topic Assignment Separate From Class Problems

Source:
- `docs/decisions/classroom-team-topic-board-chat-20260725-technical-decisions.md`
- `docs/adr/0003-classroom-topic-team-assignment-model.md`

Decision:
Team-topic assignments should use assignment/progress tables instead of making `class_problems.class_id` nullable or materializing all per-student rows up front.

Applies when:
Implementing team-topic problem work, solve-status updates, and team/member analytics.

Do not overgeneralize:
Existing live-class `class_problems` behavior remains class-bound and student-bound.

## 2026-07-25 - classroom-team-topic-board-chat-20260725 - Ephemeral tldraw Sync

Source:
- `docs/decisions/classroom-team-topic-board-chat-20260725-technical-decisions.md`
- `docs/adr/0004-ephemeral-tldraw-board-sync.md`

Decision:
Live classroom board should use app-controlled tldraw sync over Bun/Hono WebSocket with in-memory room state, short-lived join tokens, and PostgreSQL metadata only.

Applies when:
Changing classroom board broadcast, tldraw integration, WebSocket authorization, or board session lifecycle.

Do not overgeneralize:
This does not approve public tldraw demo rooms, Cloudflare Durable Objects/R2 deployment, permanent drawing storage, or asset uploads.

## 2026-07-25 - trainer-team-dashboard-ide-monitor-20260725 - Classroom IDE Monitor Storage

Source:
- `docs/adr/0005-classroom-ide-monitoring.md`

Fact:
Classroom IDE monitoring stores one latest session snapshot per classroom/student plus append-only event rows for focus, visibility, paste, large insert, language change, code update, and heartbeat activity.

Applies when:
Adding, reviewing, or querying classroom IDE monitor features.

Do not overgeneralize:
This is not a code runner, cheating detector, or global IDE outside classroom live pages.

## 2026-07-25 - trainer-team-dashboard-ide-monitor-20260725 - Hide Topic-to-Team Mapping in Topic Cards

Source:
- `docs/decisions/trainer-team-dashboard-ide-monitor-20260725-technical-decisions.md`

Fact:
Topic library cards should show aggregate assignment state without rendering which team received which topic.

Applies when:
Changing topic library assignment badges or team dashboard presentation.

Do not overgeneralize:
Trainer-only analytics may show team progress and IDE snapshots, but topic cards should not expose the topic-to-team mapping.

## 2026-07-25 - trainer-ide-tracking-team-edit-20260725 - Selected Student IDE Reads

Source:
- `docs/decisions/trainer-ide-tracking-team-edit-20260725-technical-decisions.md`

Decision:
Trainer IDE monitoring should reuse `classroom_ide_sessions` latest snapshots and filter `listClassroomIdeActivity` by selected `studentId` instead of polling all classroom IDE sessions.

Applies when:
Changing trainer IDE monitoring, activity logs, polling, or classroom telemetry queries.

Do not overgeneralize:
Whole-class session reads remain available for compatibility, but live polling UI should prefer selected-student reads.

## 2026-07-25 - trainer-ide-tracking-team-edit-20260725 - Team Membership Replacement Endpoint

Source:
- `docs/decisions/trainer-ide-tracking-team-edit-20260725-technical-decisions.md`
- `docs/reviews/trainer-ide-tracking-team-edit-20260725-implementation-review.md`

Decision:
Trainer team editing replaces a team's member set through one server endpoint after validating trainer permission, team classroom ownership, UUID shape, and student enrollment.

Applies when:
Changing classroom team membership editing, assignment targeting, or team analytics membership assumptions.

Do not overgeneralize:
This is not a team rename/delete workflow and does not create trainer-wide team templates.

## 2026-07-25 - trainer-ide-realtime-solution-verification-20260725 - Realtime IDE WebSocket Stream & Solution Verification

Source:
- `docs/decisions/trainer-ide-realtime-solution-verification-20260725-technical-decisions.md`

Decision:
1. Real-time IDE Monitoring: Stream student code edits and activity live over Bun/Hono WebSocket endpoint `/classroom/:id/ide/ws`, eliminating 5-second HTTP polling.
2. CodeMirror Language Support: Add `@codemirror/lang-cpp` and `@codemirror/lang-python` with explicit high-contrast `.cm-cursor` CSS styling.
3. Full Screen Mode: Add toggleable overlay workspace in `ClassroomIdePanel.jsx`.
4. Solution Submissions: Require solution links and code snippets for student solve submissions; transition status to `pending_approval` until trainer review/approval (`verifyClassroomTopicProblemProgress`).

Applies when:
Developing or modifying classroom IDE streaming, problem solve workflows, solution link attachments, or trainer approval features.

Do not overgeneralize:
Trainer direct solve overrides are preserved, but student progress submissions require verification.

## 2026-07-25 - form-toggle-session-attendance-group-rename-20260725 - Form Toggle, Attendance, Session Type/Duration, Group Rename

Source:
- `docs/decisions/form-toggle-session-attendance-group-rename-20260725-technical-decisions.md`

Decision:
1. Form Submission Toggle: Added `accepting_responses` boolean (DEFAULT true) to `trainer_forms`. Server returns 403 on POST when `accepting_responses = false`. Trainer sees a live toggle switch; public form shows a "Submissions Closed" banner.
2. Session Attendance: Created `class_attendance` table with `status IN ('present', 'absent', 'late', 'very_late', 'excused')` and UNIQUE(class_id, student_id). Trainer opens a per-session Attendance Dialog; attendance is auto-recorded under the authenticated trainer's identity (`recorded_by`, `trainer_name`).
3. Session Type & Duration: Added `session_type` (DEFAULT 'onsite') and `duration_minutes` (DEFAULT 90) to `classes`. `overflow_minutes` is calculated and persisted at `completeClass`. Live overflow badge (`+Xm`) shown on session cards when elapsed > duration.
4. Group Terminology: Do NOT rename `classroom_teams` table or API routes. All user-facing labels (tab, headers, buttons, badges) use "Group" / "Groups" instead of "Team" / "Teams".
5. IDE Feature Beta Mode: Classroom IDE monitoring tab hidden with `/* TODO: Classroom IDE Feature (Beta Mode) */` comments in code; TabsTrigger and TabsContent are commented out.

Applies when:
Modifying trainer form response control, session creation forms, session attendance workflows, classroom session cards, or any user-facing team/group labels.

Do not overgeneralize:
Database table and API route names (`classroom_teams`, `create-team`, `teams/:teamId/members`) remain unchanged to preserve schema and endpoint stability.

## 2026-07-26 - admin-change-user-password-20260726 - Admin Password Reset for Any User

Source:
- `docs/decisions/admin-change-user-password-20260726-decisions.md`

Decision:
1. Endpoint: Added `POST /classroom/admin/change-password` endpoint in `server/src/routes/classroomRoute.ts` backed by `changeUserPassword` in `server/src/controllers/classroomController.ts`.
2. Authorization: Strictly requires JWT authentication and `admin === true` status.
3. Password Validation & Hashing: Password must be at least 8 characters long and is hashed using `Bun.password.hash(newPassword)`.
4. User Management Interface: Integrated password modification into `/admin/trainers` (`TrainersManagementClient.js`) via a "Password" button per user row and a dedicated `Dialog` modal with visibility toggles and validation feedback.

Applies when:
Modifying admin user management, user credentials, password overrides, or `/admin/trainers`.

Do not overgeneralize:
Does not alter public email OTP password reset flow (`resetPassword`) or logged-in user profile password changes.

## 2026-07-26 - user-change-own-password-20260726 - Self-Service Password Change for Authenticated Users

Source:
- `docs/decisions/user-change-own-password-20260726-decisions.md`

Decision:
1. Endpoint: `POST /auth/user/change-password` in `authRoute.ts` backed by `changeOwnPassword` in `authController.ts`, secured by existing `/user/*` JWT middleware.
2. Authorization: Requires valid JWT token; verifies current password via `Bun.password.verify` before applying hash update.
3. Client Action: `changeOwnPassword(currentPassword, newPassword)` exported from `client/src/lib/action.js`.
4. UI: Shared `ChangePasswordModal` component at `client/src/components/ChangePasswordModal.js` with eye-toggle inputs, client-side validation, and success/error alerts — mounted in both `ProfileSidebarEditor.jsx` (`/profile`) and `TrainerProfileClient.jsx` (`/trainer/profile`).

Applies when:
Modifying user profile pages, account security settings, or password management flows.

Do not overgeneralize:
Does not alter admin-initiated password override (`POST /classroom/admin/change-password`) or OTP-based public password reset (`POST /auth/reset-password`).

## 2026-07-27 - optional-problem-difficulty-trainer-feature-20260727 - Optional Problem Difficulty for Trainer Feature

Source:
- `docs/decisions/optional-problem-difficulty-trainer-feature-20260727-technical-decisions.md`

Decision:
1. Client UI Forms: Initial problem difficulty state defaults to empty string (`""`). Dropdown select menus include a `"None"` (value `""`) option for both live problem assignments and topic unit problem forms.
2. Server Controller Fallbacks: `assignProblem`, `addClassroomTopicProblem`, `updateClassroomTopicProblem`, and `bulkAssignProblems` in `server/src/controllers/classroomController.ts` accept empty string or null difficulty values without substituting `"Medium"` or `"Trainer selected"`.
3. Display & Badges: Problem cards and list items conditionally omit difficulty badges when difficulty is empty/unspecified instead of rendering forced default badges.
4. Schema: No database schema migration needed; existing TEXT column stores empty string or NULL directly.

Applies when:
Modifying problem creation, topic problem forms, problem list badges, or problem assignment controllers.

Do not overgeneralize:
Does not alter student perceived difficulty rating feedback scale (1-5).

## 2026-07-28 - trainer-updates-problem-threads-20260728 - Problem Threads, Updates, and Classroom Email Settings

Source:
- `docs/decisions/trainer-updates-problem-threads-20260728-technical-decisions.md`
- `docs/adr/0007-classroom-problem-thread-update-model.md`

Decision:
1. Updates load on first tab mount and explicit refresh/action only; no polling, visibility refetch, cron, or global notification broadcast.
2. Classroom update types use a fixed taxonomy with role filtering and user-managed priority ordering.
3. Classroom update settings are namespaced user settings, separate from auth/password/non-classroom email behavior.
4. Problem threads use explicit live-problem or topic-assignment/topic-problem references, not loose `problem_id text` polymorphism.
5. Existing live/topic submission and verification endpoints remain authoritative; thread entries mirror successful submission, feedback, and status events.
6. Classroom email sends only for event-backed updates in v1; `time_exceeded` is visual-only unless a future deduplicated email event model is approved.
7. Generic classroom messaging is removed from the active surface without destructive table drops in unrelated runtime helpers.
8. Update read state uses per-user classroom read receipts keyed by stable server-generated update keys; mark-all-read marks currently visible authorized updates only.
9. Threads are accessed from problem cards/lists and authenticated problem-surface deep links, with server authorization checked on every read/post/reaction. Updates is notification/read-state only and must not open thread dialogs.

Applies when:
Implementing or reviewing classroom Updates, problem threads, classroom email preferences, old chat removal, or problem submission visualization.

Do not overgeneralize:
This does not approve realtime notifications, polling, global notification bells, page-load email side effects, public thread links, or destructive cleanup of old chat tables.

## 2026-07-29 - trainer-updates-problem-threads-20260728 - Implemented Route and Data Model

Source:
- `docs/reviews/trainer-updates-problem-threads-20260728-implementation-review.md`

Decision:
The implemented route shape is classroom-scoped: `GET /classroom/:id/updates`, `POST /classroom/:id/updates/read`, `POST /classroom/:id/updates/read-all`, `GET /classroom/:id/problem-thread/:problemId`, `POST /classroom/:id/problem-thread/:problemId`, `POST /classroom/:id/problem-thread/reaction`, and `/user/classroom-settings` GET/POST. Topic problem thread access requires `assignmentId`.

Applies when:
Updating clients, tests, or docs for classroom Updates and problem threads.

Do not overgeneralize:
Do not reintroduce the old global `/classroom/problem-thread/:problemId` route shape; it lacks enough classroom and topic-assignment context.

## 2026-07-31 - trainer-student-classroom-threads-realtime-20260731 - Student Thread Communication Model

Source:
- `docs/decisions/trainer-student-classroom-threads-realtime-20260731-technical-decisions.md`
- `docs/adr/0008-classroom-student-thread-realtime-model.md`
- `docs/reviews/trainer-student-classroom-threads-realtime-20260731-implementation-review.md`

Decision:
1. `Updates` remains the first/default notification surface.
2. `Threads` is the only active classroom conversation surface and is one thread per `(classroom_id, student_id)`.
3. `Settings` owns classroom update priority ordering and classroom update email preferences.
4. Server APIs own thread reads, writes, attachment upload/access, and authorization.
5. Supabase Realtime carries only opaque invalidation payloads; clients refetch authorized content through MCC APIs.
6. Safe attachments use private Supabase Storage metadata plus short-lived signed URLs.
7. Legacy problem-thread UI is gated off without destructive table deletion.

Applies when:
Changing classroom chat, problem/thread UI, attachment behavior, classroom realtime, or notification settings.

Do not overgeneralize:
Do not let browser-side Supabase writes bypass MCC JWT/classroom authorization, and do not treat realtime payloads as the source of message content.

## 2026-08-02 - trainer-student-thread-instant-realtime-20260802 - Private Canonical Broadcast With Revision Catch-Up

Source:
- `docs/decisions/trainer-student-thread-instant-realtime-20260802-technical-decisions.md`
- `docs/adr/0011-private-gap-free-classroom-thread-realtime.md`
- `docs/reviews/trainer-student-thread-instant-realtime-20260802-implementation-review.md`

Decision:
1. Supabase Realtime channels are private, receive-only, and authorized by a short-lived `anon` shadow JWT subject plus an unexpired per-user topic registry row.
2. The server publishes the safe canonical committed message and trainer-list summary through the documented private REST batch Broadcast contract; receivers do not refetch each message.
3. PostgreSQL per-thread revisions and an authorized `afterRevision` endpoint repair initial-subscribe, reconnect, and detected sequence gaps.
4. Text and attachment sends are server-idempotent by client message ID and advance revision atomically.
5. Registry renewal preserves the scoped random topic so multiple tabs for one user remain valid.
6. Runtime classroom schema DDL is replaced by applied migration `20260802081644`.

Applies when:
Changing classroom thread Realtime, Supabase Auth integration, message persistence, channel renewal, or reconnect recovery.

Do not overgeneralize:
This supersedes ADR-0008's opaque-invalidation/refetch transport decision, but not its one-thread-per-active-student product model or server-owned attachment/access policy.

## 2026-08-29 - contest-report-scoring-merge-v1 - Server-Owned Contest Ranking

Source:
- `docs/sql/contest-report-scoring-v1-20260828.sql`
- `server/src/controllers/contestRoomController.ts`
- `server/src/controllers/classroomContestController.ts`

Decision:
1. Global/admin and classroom/trainer contest rooms use the same formula-safe scoring service for ranked snapshots.
2. Composite result units are configured as named merge groups with scoped formula keys; a contest item may belong to at most one merge group.
3. Scoring config mutations are complete replacements and use optimistic `expectedVersion` checks; stale saves return 409.
4. Generated reports store the scoring config version and are marked stale after config changes.
5. Public global contest report publication is server-owned through `POST /contest-room/:roomId/publish`; browser-supplied ranked JSON through the legacy public-report mutation routes is rejected.

Applies when:
Changing contest scoring, merge groups, global public report sharing, classroom report sharing, or downstream team collection score lookup.

Do not overgeneralize:
Public report read routes still serve published snapshots. Classroom reports remain private until the classroom manager shares them with students.

## 2026-08-29 - contest-report-composite-formulas-v1 - Per-Composite Formula Scope

Source:
- `docs/sql/contest-report-composite-formulas-v1-20260829.sql`
- `server/src/services/contestScoringService.ts`
- `client/src/components/ContestScoringDialog.jsx`

Decision:
1. Each composite merge group defines solved-score and penalty-score formulas over its member contest rows; this was extended by `contest-report-score-pair-v2`.
2. Solved-score formulas default to `sum(raw_score)` and penalty formulas default to `sum(penalty)`, preserving summed composite behavior under the sheet-style engine.
3. A composite's key is a result key for the merged output column; formulas use row metrics such as `sum(raw_score)`, `raw_score(0)`, and `sum(demerits where title contains "TFC")` instead of generated per-contest variable prefixes.
4. Saved merge groups are shown outside the scoring dialog on manager-facing room pages for quick scanning.

Applies when:
Changing composite formulas, result-key naming, merge-group displays, scoring previews, or report generation.

Do not overgeneralize:
This does not allow client-side authoritative score calculation. Managers still preview, save, and regenerate reports through server-owned scoring endpoints.

## 2026-08-29 - contest-report-sheet-formulas-v1 - Row-Based Formula Syntax

Source:
- `server/src/services/contestFormula.ts`
- `server/src/services/contestScoringService.ts`
- `docs/sql/contest-report-sheet-formulas-v1-20260829.sql`
- `client/src/components/ContestFormulaExplainer.jsx`

Decision:
1. Scoring formulas use sheet-style row metrics instead of generated contest-key variables.
2. Bare metric names such as `demerits` are invalid by themselves; use `demerits(0)` for an indexed row or `sum(demerits)` for an aggregate.
3. `where` filters are available in both composite formulas and final room formulas, with fields such as `index`, `title`, `provider`, `key`, `weight`, `solved`, `raw_score`, `demerits`, and `attended`.
4. Known saved defaults are migrated to `sum(raw_score)`, `sum(solved)`, or `sum(raw_score) - stddev(raw_score)`. TSC component variables remain available because they are cross-room scalar components, not contest-row metrics.

Applies when:
Changing formula parser syntax, scoring defaults, formula editor snippets, composite formulas, final room formulas, or scoring migrations.

Do not overgeneralize:
Do not reintroduce per-contest formula variables in the editor. Keep formula execution server-side through the restricted AST evaluator.

## 2026-08-29 - contest-report-score-pair-v2 - Solved Score Plus Penalty Score

Source:
- `docs/sql/contest-report-score-pair-v2-20260829.sql`
- `server/src/services/contestScoringService.ts`
- `client/src/components/ContestScoringDialog.jsx`

Decision:
1. A scored contest result has two independently configurable formula outputs: solved score and penalty score.
2. The default rank ladder compares solved score descending, then penalty score ascending, then attendance; exact equality across saved sort rules keeps competition ranks.
3. Composite result units also calculate solved score and penalty score separately from the same member-contest rows.
4. The legacy `formula`, `score`, and `effective_penalty` fields remain compatibility aliases while saved configs and new snapshots expose explicit score-pair fields.
5. Generated and public report tables group both outputs in one `Effective Score` column: solved score first and penalty score second, with the corresponding raw totals shown in parentheses when formulas change them.
6. The adjacent `Standard Deviation` column groups score and penalty deviations, while each contest column keeps the compact `Solved`, `Penalty`, and `Score` breakdown. CSV and PDF exports preserve the same four aggregate values as separate machine-readable columns.

Applies when:
Changing contest ranking formulas, tie-breakers, composite scoring, scored snapshots, report renderers, exports, or scoring persistence.

Do not overgeneralize:
Penalty score is formula-driven and need not be raw contest penalty. Ranking direction remains an explicit saved sort-rule choice.
# 2026-09-01 - admin-student-profile-readiness-20260901 - Protected Profile Readiness Tool

Source:
- `docs/rsd/admin-student-profile-readiness-20260901-rsd.md`
- `docs/decisions/admin-student-profile-readiness-20260901-technical-decisions.md`
- `docs/tasks/admin-student-profile-readiness-20260901-task-plan.md`

Decision:
Student profile readiness is an admin-only read tool at `/admin/student-profiles`, backed by one server-authoritative query over registered non-trainer/non-admin users. Complete means full name, student ID, Codeforces handle, and VJudge username are all present. Student ID is the batch authority: exactly 9 digits uses characters 3–4, 2–8 digits uses the first 2 characters, and `batch_name` is ignored even when it is department-specific, `N/A`, or blank. The browser proxy keeps the bearer token server-side, and CSV export reflects the current filtered view with spreadsheet-formula protection.

Applies when:
Changing admin student-profile analytics, batch completeness rules, or the batches 22–26 CSV export.

Do not overgeneralize:
This does not authorize profile edits, handle verification, public access, schema/RLS changes, Storage exports, or exposing email/phone/internal user IDs.

## 2026-09-11 - Recent solve semantics

Performance is source-reported accepted-problem activity in cumulative windows at report generation, computed from original contests before composite scoring. Keep existing upsolve opt-ins. Manual corrections and missing timing cannot manufacture activity; show partial data. Fetch and regenerate to refresh.

2026-09-11 refinement: trainer Performance displays only the first positive window in 24h, 48h, 72h order, with one +x value and its window label. The popover shows that window only; no recent activity uses an em dash.

2026-09-11: Performance hover card matches the trainer dock clear-glass lens through the existing TrainerGlassFilter and a scoped ContestPerformance.module.css. Dense details have an inner text backing; retain opaque unsupported-filter and reduced-transparency/high-contrast fallbacks.

## 2026-09-12 - Website SF Pro Display

The user supplied `sf-pro-display.zip` and requested applying it site-wide, superseding the earlier Inter default. Root `next/font/local`, Tailwind sans, and the trainer typography rule share `--font-sf-pro-display`. Bundle the nine supplied faces with their actual weights/styles; use swap and demand loading. Preserve Geist Mono and explicit code-editor monospace fonts. Source: `docs/rsd/website-sf-pro-display-20260912-rsd.md`.

## 2026-09-12 - Trainer dashboard reference corners

User-supplied button reference sets dashboard action and field corners to 16px, matching existing classroom panels. Summary chips use 12px, and the padded view-switch wrapper uses 20px. These are explicit dashboard utilities; shared buttons and other trainer routes keep their own styles. Scope and review: `docs/rsd/trainer-dashboard-radius-20260912-rsd.md`, `docs/reviews/trainer-dashboard-radius-20260912-review.md`.

The radius follow-up also covers the trainer classroom header's No live session/active-session status and Manage controls in `ClassroomLiveClient.js`, where the reference labels actually occur. Student header corners remain unchanged.

The user then expanded the reference radius to other trainer classroom surfaces. `TrainerClassroomRadius.module.css` scopes the shared radius token to the trainer root and its Radix portal surfaces: standard controls and panels resolve to 16px. Circular elements and custom dock radii retain their existing geometry; student rendering does not receive the scope.

## 2026-09-13 - Trainer grouped action lenses and animated icons

The user requested heroicons-animated throughout the trainer classroom and dock-style shader lenses for grouped action rows, explicitly including Refresh / Generate report / Share. Thirty action rows share `TrainerActionGroup`; the trainer context preserves original student presentation. Old grouped-button hover backgrounds, shadows and movement are suppressed so the lens is the sole hover surface. Source and verification: `docs/reviews/trainer-classroom-action-lenses-20260913-review.md`.

Follow-up: grouped action shells retain the persistent rounded rim but use no shadow layer. Trainer classroom disclosures, including Contest sources, share the requested shadcn-animated height/fade/vertical transition with reduced-motion handling.

## 2026-09-19 - Global Codeforces participant identity

Global Codeforces report configuration records an explicit Public, Gym, Group, or EDU source type. Public/Gym/EDU participants resolve through the Codeforces handle saved on an eligible MCC account. Group participants use either the numeric suffix after the last `=` or a replaceable `username,student_id` CSV. VJudge resolves through the saved VJudge ID. Any external alias must resolve to exactly one immutable `users.id` before shared scoring; missing, duplicate, ambiguous, or multi-student matches are omitted from the report. The uploaded CSV is never retained. Source: `docs/rsd/global-codeforces-identity-resolution-20260919-rsd.md`.

Global generated contest reports use private database snapshots as the normal read path. First generation and explicit Refresh may contact providers; every other report view loads the saved scope, and Publish copies the current non-stale full-room snapshot without provider traffic. Authoritative room/configuration mutations mark snapshots stale instead of deleting the last reviewable report. Source: `docs/rsd/global-contest-report-snapshot-cache-20260919-rsd.md`.


## 2026-11-16 - Repository merge governance and contribution points

User authorized repository protection and contribution tracking setup. Ruleset 7545747 now targets master/default and enforces one approval, stale dismissal, last-push approval, resolved threads, and up-to-date GitHub Actions client/server/docker checks, without bypass. Separate ruleset 27380497 restricts branch updates to administrators through PR-only bypass; it does not bypass core requirements. Sole administrator is istiaqueahmedarik; eight Write collaborators retain contribution/review access but cannot merge. No CODEOWNERS requirement until a valid ownership file exists. Story-point labels and initial estimates are configured; acceptance, cumulative credit, and promotion are manual. Points do not grant permissions. GitHub Projects setup remains blocked on missing project token scope and a signed-out browser. CONTRIBUTING.md records workflow, anti-double-counting, shared credit, candidate thresholds, and the authorization command.


## 2026-11-16 - Owner override and Projects setup completed

User superseded the owner peer-approval requirement: both rulesets now have a single User bypass for istiaqueahmedarik (69030256), mode always. GitHub reports current_user_can_bypass=always for both. Owner can override approval/CI/direct-push restrictions; other collaborators retain no bypass and cannot merge into master. This supersedes the earlier no-core-bypass/admin-PR-only policy. After Projects authorization, reused existing private project 3 as MCC Website — Development, linked the repository, renamed its empty numeric Estimate field to Story points, and populated #48=5, #49=8, #50=5, #51=3. Existing items/statuses and privacy preserved. Acceptance, totals, and promotions remain manual; no points credited.


## 2026-11-16 - Contributor scorecard and assignment policy

User requested contributor categories/totals and assignments limited to board members, explicitly separate from onboarding. Mirror the access list (owner and trqrizu) in a reviewed roster; apply eventual issue-assignment cleanup via trusted workflow, not a claimed native picker restriction. Credit closed-completed accepted issues with exactly one valid type/point label and one approved assignee; exclude ambiguous/shared credit. No immutable ledger, live membership sync, or automatic permission grants are claimed.


## 2026-11-17 - Improved and automatic contributor onboarding

User requested improved onboarding and automatic creation for added contributors. Use additions to the approved roster, scheduled repair and manual dispatch; invitation-only member events are webhook events, not direct Actions triggers. Skip two existing baseline members. Reuse safe token/API helper; no new access grants. Keep onboarding outside Development and contribution credit.


## 2026-11-18 - Assignment roster recovery

Correct the approved roster from two to the six observed board members. Do not grant repository permissions to overcome native assignee limits. Treat dashboardIssueNumber=0 as explicit disabled publishing; keep membership reconciliation and summary generation active. Deleted scorecard54 is not recreated.

## 2026-11-18 - Require PR conventions

The user requested PR title and description enforcement. Use Conventional Commit-style titles and exact Problem, Changes, Validation, Review notes headings. Require useful non-placeholder prose. Publish GitHub Actions status `PR convention`, with explicit owner bypass preserved. Metadata is untrusted data; validate it using trusted default-branch code. The implementation PR bootstraps via owner bypass; merge activates checks for existing and future PRs.

## 2026-11-19 - Report metadata failures on the associated PR

The metadata workflow sweeps all open master PRs to repair stale statuses after shared-head changes. A PR-triggered job reports the triggering PR's validation outcome, including shared-head failures. Each checked head still receives its own required status. Base pushes and manual reconciliation report the whole sweep.

## 2026-11-19 - Switch PR title convention to `<ISSUE>: <Title>` and add `DESIGN.md` / `CLAUDE.md`

User selected `<ISSUE>: <Title>` (`#<number>`, `<KEY>-<number>` with 2–10 uppercase letters, `NO-ISSUE`, or `Revert "..."`) and requested enforcing it everywhere (`scripts/pr-convention.mjs`, `scripts/pr-convention.test.mjs`, `.github/pull_request_template.md`, `CONTRIBUTING.md`, `AGENTS.md`, `CLAUDE.md`), while preserving the four required PR description sections (`Problem`, `Changes`, `Validation`, `Review notes`) and trusted default-branch validation in `.github/workflows/pr-convention.yml`. Also added repository `DESIGN.md` and `CLAUDE.md` (`@AGENTS.md`, `@DESIGN.md`) and modernized `AGENTS.md` to eliminate rule drift.

## 2026-11-22 - Resume the same registration campaign

User-authorized autonomous scope extends the initial forms lifecycle with Ended → Open. Preserve campaign identity, frozen definition, original start time, response rows and membership revision; clear ended_at. Only a new/deleted response changes membership freshness. Resume uses the existing database-admin guard and an atomic conditional update; invalid/concurrent losing requests return 409. See [RSD](../rsd/global-forms-resume-20261122-rsd.md) and [review](../reviews/global-forms-resume-20261122.md).
