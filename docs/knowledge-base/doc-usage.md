# Doc Usage

## 2026-09-19 - codeforces-group-contest-source - Implementation Docs Used

Source:
- `docs/rsd/codeforces-group-contest-source-20260919-rsd.md`
- `docs/reviews/codeforces-group-contest-source-20260919-review.md`

Fact:
This fix used the provider/report knowledge base, current shared Codeforces adapter, a safe anonymous Codeforces API probe, Context7 Next.js 16.1.1 form guidance, the Supabase safety checklist/changelog, and a read-only source query. The supplied group URL was inaccessible to unauthenticated web tooling and returned a Cloudflare challenge; no API secret or session credential was read or replayed. The follow-up screenshot established a rejected saved API key, so credential saves now validate before encryption and report errors retain only bounded fallback diagnostics.

Applies when:
Adding or fetching Codeforces group contests in classroom or global report surfaces.

## 2026-09-19 - global-contest-report-codeforces-provider - Implementation Docs Used

Source:
- `docs/rsd/global-contest-report-codeforces-provider-20260919-rsd.md`
- `docs/reviews/global-contest-report-codeforces-provider-20260919-implementation-review.md`

Fact:
This task used `AGENTS.md`, the provider/report knowledge base, the required interface/Apple/Emil design skills, Context7 Next.js 16.1.1 cookie guidance, current Vercel Web Interface Guidelines, the Supabase/Postgres schema safety skills and changelog, a read-only live column-type check, and the existing classroom Codeforces provider implementation. These inputs kept provider credentials server-side, made the global item identity provider-aware, and reused the fetch adapter without duplicating scoring mathematics.

Applies when:
Auditing why global report rooms no longer require an up-front VJudge login, why Codeforces access is requested only for Codeforces items, or how the provider adapter joins the existing scoring pipeline.

Do not overgeneralize:
The SQL artifact was not applied, no real provider credential was replayed, and authenticated browser, production, and live mixed-provider report verification remain separate rollout checks.

## 2026-09-04 - classroom-codeforces-edu-browser-import - Implementation Docs Used

Source:
- `docs/rsd/classroom-codeforces-edu-browser-import-20260904-rsd.md`
- `docs/reviews/classroom-codeforces-edu-browser-import-20260904-implementation-review.md`

Fact:
This task used `AGENTS.md`, the classroom Codeforces knowledge base, the required interface/Apple/Emil design skills, Context7 React file-input guidance, the Supabase safety skill and current changelog check, read-only contest/roster state inspection, safe unauthenticated Codeforces route probes, and the existing EDU parser/controller/UI paths. These inputs led to a browser-assisted import rather than provider-cookie forwarding or a third-party bypass.

Applies when:
Auditing the EDU browser-save workflow, its security boundary, or why a reconnected JSESSIONID is not presented as the fix for a server-side Cloudflare challenge.

Do not overgeneralize:
No pasted credential was replayed, no live database row was mutated, and production deployment, authenticated browser QA, real saved-page import, and hosted request-size verification remain pending.

## 2026-09-04 - classroom-codeforces-unmapped-api-snapshots - Implementation Docs Used

Source:
- `docs/rsd/classroom-codeforces-unmapped-api-snapshots-20260904-rsd.md`
- `docs/reviews/classroom-codeforces-unmapped-api-snapshots-20260904-implementation-review.md`

Fact:
This task used `AGENTS.md`, the classroom contest knowledge base, Context7 discovery, the Supabase safety skill and current changelog, official Codeforces API method documentation, read-only live roster/contest inspection, and a redacted signed standings comparison. These inputs established that private-Gym access succeeded, the sole verified classroom handle appeared in neither official nor practice rows, and the pre-snapshot target filter blocked the existing trainer mapping workflow.

Applies when:
Auditing numeric Codeforces snapshot retention, a zero-handle-match fetch, or the trainer unmatched-handle workflow.

Do not overgeneralize:
No provider credential value or unrelated participant row is documented, no classroom identity was guessed, and production deployment remains a separate step.

## 2026-09-04 - classroom-codeforces-signed-failure-diagnostics - Implementation Docs Used

Source:
- `docs/reviews/classroom-codeforces-signed-failure-diagnostics-20260904-implementation-review.md`

Fact:
This task used `AGENTS.md`, the classroom provider knowledge base, Context7 discovery, the Supabase safety skill and current changelog for read-only state inspection, current Codeforces API authorization/method documentation, the deployed workflow result, the provider/server clock comparison, and the current service/test paths. Codeforces documents `FAILED.comment` as its API failure detail and requires an authenticated user who can view a private Gym.

Applies when:
Auditing signed Codeforces failure precedence, private Gym credential troubleshooting, or secret-safe provider error output.

## 2026-09-04 - classroom-codeforces-api-upsolves - Implementation Docs Used

Source:
- `docs/reviews/classroom-codeforces-api-upsolves-20260904-implementation-review.md`

Fact:
This task used `AGENTS.md`, the classroom contest knowledge base, Context7 discovery, the Supabase/Postgres safety skills for read-only live inspection, the current Codeforces API introduction and `contest.standings`/`contest.status` method documentation, and the prior API-based upsolve implementation from repository history. These inputs preserved Codeforces signing/rate rules and restored API-native upsolves without replaying stored or pasted credentials.

Applies when:
Auditing API-native upsolves, signed private Gym fetching, or the diagnosis of `CODEFORCES_WEB_BLOCKED` after successful API standings.

## 2026-09-04 - classroom-codeforces-signed-api-before-crawl - Implementation Docs Used

Source:
- `docs/reviews/classroom-codeforces-signed-api-before-crawl-20260904-implementation-review.md`

Fact:
This task used `AGENTS.md`, the classroom contest knowledge base, the required interface/Apple/Emil, Context7, Supabase, and Postgres skills, official Codeforces API authentication/signature guidance, current Supabase RLS guidance and changelog, read-only live table/grant inspection, and the current provider service/controller/routes/UI. These inputs preserved anonymous-first behavior, restored per-trainer signed API access without exposing secrets, and retained the bounded crawl fallback.

Applies when:
Auditing the restored Codeforces API credential input, signed request order, encrypted storage, or the combined provider access dialog.

## 2026-09-19 - Global report snapshot cache

This task used `AGENTS.md`, the contest-report knowledge base, the Supabase and Postgres schema/RLS/index/upsert/short-transaction guidance, current Supabase table/RLS/changelog documentation, Next.js 16.1.1 Server Action redirect/refresh guidance through Context7, and the required interface/Apple/Emil design skills. The new cache is a service-only Postgres table; schema application, authenticated browser QA, and live proof that repeat views make no provider request remain deployment checks.

Applies when:
Maintaining cache-first global report generation, explicit provider refresh, snapshot invalidation, or publishing from saved report data.

Do not overgeneralize:
No real trainer credential was replayed, no live signed Codeforces request was made, no database row was mutated, and production deployment/browser verification remain pending.

## 2026-09-02 - trainer-contest-report-compact-mode - Implementation Docs Used

Source:
- `docs/reviews/trainer-contest-report-compact-mode-20260902-implementation-review.md`

Fact:
This task used `AGENTS.md`, the required interface/Apple/Emil design skills, Context7 React derived-list/state guidance, current contest-report mapping decisions, and the existing shared report, Tabs, Table, ScrollArea, classroom mapping, trainer workbench, and generated-report entry points. These inputs kept the mode accessible and dense, aligned provider links consistently, and moved classroom-only filtering to report generation while preserving complete raw snapshots.

Applies when:
Auditing the Compact/Extended trainer contest report implementation.

Do not overgeneralize:
No authenticated browser session, live report data, production deployment, API change, or database mutation was performed.

## 2026-09-02 - classroom-contest-report-scroll-edu-friends - Implementation Docs Used

Source:
- `docs/reviews/classroom-contest-report-scroll-edu-friends-20260902-implementation-review.md`

Fact:
This task used `AGENTS.md`, the classroom contest knowledge base and prior EDU implementation review, Context7 React guidance, current Codeforces friends-standings documentation/search evidence, and the current report, scroll-area, provider service, controller, and trainer toast paths. These inputs kept the change classroom-scoped, session-safe, friends-only for ordinary EDU sources, and accessible for wide report tables.

Applies when:
Auditing the report scrollbar or EDU friends-only fetch behavior.

Do not overgeneralize:
No live authenticated Codeforces session, trainer browser account, production deployment, database mutation, or automatic Codeforces friend update was performed.

## 2026-08-17 - trainer-student-context-menu-simplification-20260817 - Implementation Docs Used

Source:
- `docs/reviews/trainer-student-context-menu-simplification-20260817-implementation-review.md`

Fact:
Implementation used `AGENTS.md`, the required interface/Apple/Emil design skills, Radix Context Menu documentation through Context7, Vercel's interface baseline, current `ClassroomLiveClient.js` and shadcn primitives, and classroom navigation/roster/resource project memory. These inputs drove role-prioritized progressive disclosure, shared visible/context commands, motion restraint, focus return, and scoped preservation of native browser context behavior.

Applies when:
Auditing why the task uses visible overflow plus scoped context acceleration and remains UI-only.

Do not overgeneralize:
This documentation pass did not authorize server behavior, dependency, global design-system, or unrelated dirty-worktree changes. Authenticated multi-viewport browser QA remains a follow-up check.

## 2026-08-10 - trainer-classroom-codeforces-contests-20260810 - Docs Used

Source:
- `docs/reviews/trainer-classroom-codeforces-contests-20260810-implementation-review.md`

Fact:
This task used `AGENTS.md`, the project knowledge base, the required `supabase`, `supabase-postgres-best-practices`, `interface-design`, `apple-design`, `emil-design-eng`, and `context7` skills, Context7 React form/accessibility docs, current Supabase changelog/RLS/privilege guidance, Vercel Web Interface Guidelines, official Codeforces API help/method docs for authentication/rate-limit/`contest.standings`, and current classroom contest controller/service/UI source.

Applies when:
Auditing the historical 2026-08-10 classroom Codeforces API-credential implementation. The 2026-09-04 decision restores a narrower anonymous-then-signed-then-crawl flow; use its current RSD and review for rollout guidance.

Do not overgeneralize:
Do not use this historical entry as current rollout guidance. Current classroom Codeforces fetching can use encrypted API credentials for signed retries and uses HTTP-only JSESSIONID only for crawling.

## 2026-08-10 - admin-full-user-csv-20260810 - Docs Used

Source:
- Current implementation pass

Fact:
This task used `AGENTS.md`, the project knowledge base, the required `interface-design`, `apple-design`, `emil-design-eng`, `context7`, and `supabase-postgres-best-practices` skills, Context7 Hono JSON handler docs, Context7 React controlled form docs, Context7 Next.js Server Actions docs, Postgres batch insert/short transaction/constraint references, read-only live `users` table column/index inspection, and current `/admin/trainers`, `classroomController.ts`, and `classroomRoute.ts` source.

Applies when:
Auditing why admin full-user creation reused `/admin/trainers`, why no schema migration was added, why CSV parsing is browser-local but validation is server-owned, or why password hashing is done before the batch insert.

Do not overgeneralize:
This docs pass did not run a live authenticated browser session or insert real users into production data.

## 2026-08-09 - trainer-existing-classroom-discord-binding-20260809 - Docs Used

Source:
- `docs/reviews/trainer-existing-classroom-discord-binding-20260809-implementation-review.md`

Fact:
This task used `AGENTS.md`, all relevant Discord and trainer knowledge-base entries, the required `interface-design`, `apple-design`, `emil-design-eng`, `context7`, `supabase`, and `supabase-postgres-best-practices` skills, Context7 Next.js 16.1.1 Route Handler docs, Context7 Hono JSON handler docs, the 2026-08-09 Supabase changelog, Postgres index/short-transaction/privilege references, and current Discord controller/route/proxy/settings-card source.

Applies when:
Auditing why existing-classroom Discord binding lives in Settings, why it reuses creation binding logic, or why direct Postgres verification used Bun's env loader without printing secrets.

Do not overgeneralize:
No live Discord channel smoke was run for this follow-up, and no new schema migration or Supabase advisor run was required.

## 2026-08-09 - trainer-shared-discord-guild-classrooms-20260809 - Docs Used

Source:
- `docs/reviews/trainer-shared-discord-guild-classrooms-20260809-implementation-review.md`

Fact:
This task used `AGENTS.md`, the existing Discord RSD/technical decisions/ADR/task/review, current Discord SQL/controllers/provisioning/queue/command/thread/UI source, all relevant knowledge-base files, the `context7`, `supabase`, and `supabase-postgres-best-practices` skills, official Discord API documentation through Context7, the 2026-08-09 Supabase changelog, and Postgres constraint/index/lock/privilege best-practice references. The UI change was copy-only, so the new-interface design stack was not required.

Applies when:
Auditing the shared Discord guild topology, migration method, external permission revalidation, or why direct Postgres verification was used.

Do not overgeneralize:
Supabase MCP/advisors and a live two-classroom Discord guild smoke were unavailable; database schema behavior, bundles, lint, production client build, and exact-ID source routing were verified instead.

## 2026-08-09 - trainer-student-roster-apple-redesign-20260809 - Docs Used

Source:
- `docs/reviews/trainer-student-roster-apple-redesign-20260809-implementation-review.md`

Fact:
This task used `AGENTS.md`, the required `interface-design`, `apple-design`, `emil-design-eng`, and `context7` skills, Motion for React docs through Context7, Apple Human Interface Guidelines, Vercel Web Interface Guidelines, `docs/knowledge-base/project-index.md`, `patterns.md`, `decisions.md`, `quality-rules.md`, `hci-rules.md`, `doc-usage.md`, `docs/rsd/trainer-pre-enrolled-students-20260727-rsd.md`, and `ClassroomLiveClient.js` source inspection to keep the redesign UI-only and preserve roster semantics.

Applies when:
Auditing future classroom People UI work, Apple-inspired roster decisions, or why authenticated browser visual QA remains a residual check.

Do not overgeneralize:
The docs pass did not authorize server/API/schema/auth changes, dependency additions, broad classroom redesign, or production data screenshots in this environment.

## 2026-08-02 - trainer-compact-ui-cleanup-20260802 - Implementation Review Docs Used

Source:
- `docs/reviews/trainer-compact-ui-cleanup-20260802-implementation-review.md`

Fact:
Implementation review used the approved RSD, approved technical decisions, approved task plan, trainer client source, targeted ESLint, full client lint, production build output, headless Chrome route checks, and source audit of endpoint strings/route targets to verify the compact trainer UI cleanup.

Applies when:
Auditing the shipped trainer compact UI cleanup, mini-laptop verification limitations, or why authenticated browser layout QA remains a residual risk.

Do not overgeneralize:
The review did not prove authenticated trainer data screenshots because protected trainer routes redirected to `/login` in the headless session.

## 2026-08-02 - trainer-compact-ui-cleanup-20260802 - Task Plan Docs Used

Source:
- `docs/tasks/trainer-compact-ui-cleanup-20260802-task-plan.md`

Fact:
The approved task plan used the approved RSD, approved technical decisions, `AGENTS.md`, trainer/classroom knowledge-base entries, and current trainer route client files to sequence serial UI-only edits across dashboard, form builder, form detail, static verification, visual verification, implementation review, and memory updates.

Applies when:
Coordinating or auditing this trainer compact UI cleanup and its serial write scope.

Do not overgeneralize:
The plan does not approve server/API/schema/auth changes, route changes, new dependencies, or classroom live internals.

## 2026-08-02 - trainer-compact-ui-cleanup-20260802 - Technical Decision Docs Used

Source:
- `docs/decisions/trainer-compact-ui-cleanup-20260802-technical-decisions.md`

Fact:
The approved technical decision package used the approved RSD, `AGENTS.md`, trainer/classroom knowledge-base entries, current trainer route client files, global Tailwind tokens, and shadcn/lucide component context to choose a UI-only compact redesign with no route/API/auth/schema/dependency changes.

Applies when:
Auditing future trainer compact UI decisions, mini-laptop readability work, or route/process preservation for trainer pages.

Do not overgeneralize:
The decision package did not approve classroom live internals, behavior refactors, server changes, or global theme rewrites.

## 2026-08-02 - trainer-compact-ui-cleanup-20260802 - RSD Docs Used

Source:
- `docs/rsd/trainer-compact-ui-cleanup-20260802-rsd.md`

Fact:
The approved RSD used `AGENTS.md`, the interface-design skill, trainer/classroom knowledge-base entries, `TrainerDashboardClient.js`, `TrainerFormsClient.js`, `TrainerFormDetailClient.js`, `globals.css`, `tailwind.config.js`, and local shadcn/lucide component context to scope a UI-only trainer cleanup for mini-laptop readability.

Applies when:
Auditing future trainer compact UI work, trainer route presentation changes, or why this cleanup excludes server/API/classroom-live internals.

Do not overgeneralize:
The RSD did not approve endpoint, route, authorization, schema, dependency, or classroom live workflow changes.

## 2026-08-01 - trainer-submission-thread-bubbles-20260801 - Docs Used

Source:
- `docs/reviews/trainer-submission-thread-bubbles-20260801-implementation-review.md`

Fact:
This task used `AGENTS.md`, the approved RSD, technical decisions, ADR-0009, the student-thread realtime implementation review, classroom knowledge-base entries, `ClassroomThreadsTab.js`, `StudentThreadBubbleDock.js`, `ClassroomLiveClient.js`, and `classroomController.ts` to keep bubble behavior on the active student-thread model with server-owned submission-reference validation.

Applies when:
Auditing future trainer pending-submission discussion, floating thread bubbles, or student-thread message metadata changes.

Do not overgeneralize:
The docs pass did not include authenticated live browser QA or live database negative-case execution.

## 2026-07-27 - trainer-feature-futureproof-crud-schedule-submission-20260727 - Docs Used

Source:
- `docs/reviews/trainer-feature-futureproof-crud-schedule-submission-20260727-implementation-review.md`

Fact:
This task used `AGENTS.md`, the project knowledge base, prior schedule/submission/topic RSDs, `ClassroomLiveClient.js`, `classroomController.ts`, `classroomRoute.ts`, and existing `MarkdownRenderer`/CodeMirror dependency context to keep the change DB-stable, dependency-free, and aligned with trainer-owned verdict rules.

Applies when:
Auditing future trainer group, schedule, topic CRUD, or submission proof work.

Do not overgeneralize:
This doc pass did not validate production-scale data volume or introduce a full topic lifecycle policy beyond archive/unassign and focused resource/problem CRUD.

## 2026-07-25 - swiss-minimal-learning-ui-refresh-20260725 - Documentation Learning

Source:
- `docs/reviews/swiss-minimal-learning-ui-refresh-20260725-implementation-review.md`

Used docs:
- `AGENTS.md`
- `docs/rsd/swiss-minimal-learning-ui-refresh-20260725-rsd.md`
- `docs/decisions/swiss-minimal-learning-ui-refresh-20260725-technical-decisions.md`
- `docs/tasks/swiss-minimal-learning-ui-refresh-20260725-task-plan.md`
- `docs/knowledge-base/project-index.md`
- `docs/knowledge-base/patterns.md`
- `docs/knowledge-base/decisions.md`
- `docs/knowledge-base/quality-rules.md`
- `docs/knowledge-base/mistakes.md`
- `docs/adr/0001-browser-side-gemma-webgpu-writing-assistant.md`
- `docs/adr/0002-markdown-source-classroom-resources.md`

What changed:
The prior AI and markdown ADRs constrained this UI refresh to preserve draft-only writing assistance and safe classroom resource markdown rendering. Knowledge-base UI-only rules constrained the task to preserve endpoints, handlers, polling, routes, and authorization-bearing guards.

Stale or missing:
No dedicated visual design guide existed for classroom live or student dashboard surfaces before this task.

## 2026-07-25 - past-class-detail-visualization-20260725 - Documentation Learning

Source:
- `docs/reviews/past-class-detail-visualization-20260725-implementation-review.md`

Used docs:
- `AGENTS.md`
- `docs/rsd/past-class-detail-visualization-20260725-rsd.md`
- `docs/decisions/past-class-detail-visualization-20260725-technical-decisions.md`
- `docs/tasks/past-class-detail-visualization-20260725-task-plan.md`
- `docs/knowledge-base/project-index.md`
- `docs/knowledge-base/patterns.md`
- `docs/knowledge-base/decisions.md`
- `docs/knowledge-base/quality-rules.md`
- `docs/knowledge-base/mistakes.md`
- `docs/adr/0002-markdown-source-classroom-resources.md`

What changed:
ADR-0002 kept resource markdown rendering on the safe `allowRawHtml={false}` path. Knowledge-base classroom UI rules preserved polling and endpoint behavior. Source inspection showed that class-specific resources were stored but filtered out of classroom details.

Stale or missing:
No `docs/knowledge-base/hci-rules.md` file existed before this task, so one was created with the completed-session selection rule.

## 2026-07-25 - trainer-class-tags-chat-shadcn-refresh-20260725 - Docs Used

Source:
- `docs/reviews/trainer-class-tags-chat-shadcn-refresh-20260725-implementation-review.md`

Fact:
This task used `AGENTS.md`, the classroom knowledge base, RSD orchestrator references, shadcn Bubble/Message docs, and focused classroom client/server source inspection. The shadcn docs determined the local Bubble/Message split; the KB preserved polling caution.

Applies when:
Auditing future trainer/classroom UI or chat changes.

Do not overgeneralize:
The docs did not define a complete design system; custom styling still came from project-specific UI requirements.

## 2026-07-25 - classroom-resource-reader-problem-preview-20260725 - Docs Used

Source:
- `docs/rsd/classroom-resource-reader-problem-preview-20260725-rsd.md`
- `docs/decisions/classroom-resource-reader-problem-preview-20260725-technical-decisions.md`
- `docs/tasks/classroom-resource-reader-problem-preview-20260725-task-plan.md`

Fact:
This task used `AGENTS.md`, classroom knowledge-base entries, ADR-0002, `ClassroomLiveClient.js`, `classroomController.ts`, and RSD orchestrator HCI/code-quality references to pick no-AI resource authoring, a dedicated resource reader route, client-side list batching first, and explicit problem preview.

Applies when:
Auditing future classroom resource/problem UX work.

Do not overgeneralize:
This docs pass did not validate production data volume, so server pagination remains a future measurement-based decision.

## 2026-07-25 - classroom-team-topic-board-chat-20260725 - RSD Docs Used

Source:
- `docs/rsd/classroom-team-topic-board-chat-20260725-rsd.md`

Fact:
The RSD used `AGENTS.md`, classroom knowledge-base entries, current `ClassroomLiveClient.js`, `classroomController.ts`, `classroomRoute.ts`, `dbInit.ts`, YouKn0wWho topic-list inspiration, tldraw sync docs, Hono/Bun WebSocket docs, and dotLottie React docs.

Applies when:
Auditing future classroom topic, team analytics, board broadcast, or chat-bubble decisions.

Do not overgeneralize:
This RSD docs pass did not yet approve a final data model or board transport; those belong to the technical decision package.

## 2026-07-25 - classroom-team-topic-board-chat-20260725 - Technical Decision Docs Used

Source:
- `docs/decisions/classroom-team-topic-board-chat-20260725-technical-decisions.md`

Fact:
The approved technical decision package used the RSD, AGENTS, classroom knowledge base, `dbInit.ts`, `classroomController.ts`, `ClassroomLiveClient.js`, YouKn0wWho topic-list, tldraw sync docs, Hono/Bun WebSocket docs, and dotLottie React docs to choose classroom-scoped topics, separate team-topic progress, derived analytics, in-memory app-hosted tldraw sync, polling chat bubble, and dotLottie pet rendering.

Applies when:
Auditing implementation or future changes to classroom topic/team assignments, board sync, analytics, or chat bubble behavior.

Do not overgeneralize:
The decisions do not approve permanent board persistence, public demo sync, global topic marketplace, or realtime chat conversion.

## 2026-07-25 - classroom-team-topic-board-chat-20260725 - Task Plan Docs Used

Source:
- `docs/tasks/classroom-team-topic-board-chat-20260725-task-plan.md`

Fact:
The approved task plan used the accepted RSD, technical decisions, ADR-0003, ADR-0004, AGENTS, classroom knowledge base, quality/HCI rules, and worktree-parallelism guidance to select serial main-workspace implementation.

Applies when:
Auditing implementation sequencing or why no parallel worktrees were used.

Do not overgeneralize:
Future classroom tasks can use parallel worktrees when write scopes are genuinely disjoint.

## 2026-07-25 - trainer-team-dashboard-ide-monitor-20260725 - Docs Used

Source:
- `docs/reviews/trainer-team-dashboard-ide-monitor-20260725-implementation-review.md`

Fact:
This task used AGENTS, RSD orchestrator HCI/code-quality/doc-audit references, ADR-0002, ADR-0003, classroom knowledge-base entries, `ClassroomLiveClient.js`, `classroomController.ts`, `classroomRoute.ts`, and `dbInit.ts` to implement topic editor reuse, assignment visibility reduction, team dashboard, and IDE monitor storage/API/UI.

Applies when:
Auditing future classroom IDE monitor, topic assignment visibility, markdown resource editor, or trainer team dashboard work.

Do not overgeneralize:
No current doc defines IDE log retention; future retention work needs a new decision.
## 2026-07-25 - trainer-ide-tracking-team-edit-20260725 - Docs Used

Source:
- `docs/rsd/trainer-ide-tracking-team-edit-20260725-rsd.md`
- `docs/decisions/trainer-ide-tracking-team-edit-20260725-technical-decisions.md`
- `docs/tasks/trainer-ide-tracking-team-edit-20260725-task-plan.md`

Fact:
This task used `AGENTS.md`, project knowledge-base entries for IDE/team work, and RSD orchestrator references for auto gates, HCI, code quality, and documentation audit.

## 2026-07-27 - optional-problem-difficulty-trainer-feature-20260727 - Docs Used

Source:
- `docs/reviews/optional-problem-difficulty-trainer-feature-20260727-implementation-review.md`

Fact:
This task used `AGENTS.md`, project knowledge base, `ClassroomLiveClient.js`, `classroomController.ts`, and prior trainer feature RSDs to make problem difficulty optional across forms, controllers, imports, and UI badges without DB schema changes.

Applies when:
Auditing future problem creation, topic problem forms, or difficulty display decisions.

Do not overgeneralize:
This entry records documentation use for this scoped task only.

## 2026-07-28 - trainer-updates-problem-threads-20260728 - Technical Decision Docs Used

Source:
- `docs/decisions/trainer-updates-problem-threads-20260728-technical-decisions.md`
- `docs/adr/0007-classroom-problem-thread-update-model.md`

Fact:
The approved technical decision package used `AGENTS.md`, the approved RSD, classroom no-polling and notification-removal decisions, `userRoute.ts`, `sendEmail.ts`, `classroomController.ts`, `ClassroomLiveClient.js`, and RSD orchestrator HCI/code-quality/worktree references to choose load/action-only Updates, namespaced classroom user settings, explicit problem-thread references, event-backed email only, no destructive old-chat table drops, and serial implementation due overlapping dirty source files.

Applies when:
Auditing future classroom Updates/problem-thread implementation, notification behavior, or why the task avoided parallel worktrees.

## 2026-07-29 - trainer-updates-problem-threads-20260728 - Implementation Review Docs Used

Source:
- `docs/reviews/trainer-updates-problem-threads-20260728-implementation-review.md`

Fact:
Implementation review verified the approved RSD, technical decisions, ADR, task plan, classroom controller/routes, user settings routes, email helper, and classroom live UI against requirement satisfaction, security, HCI, code-quality, and verification checks.

Applies when:
Auditing the shipped Updates/problem-thread implementation, read receipt behavior, or why topic thread access requires assignment scope.

Do not overgeneralize:
This review did not prove live SMTP delivery; it verified code paths, build/lint, and safety constraints.

Do not overgeneralize:
This documents planning inputs for this feature; future tasks still need their own source review and gate-satisfied decisions.

## 2026-07-31 - trainer-student-classroom-threads-realtime-20260731 - Implementation Review Docs Used

Source:
- `docs/reviews/trainer-student-classroom-threads-realtime-20260731-implementation-review.md`

Fact:
This implementation used AGENTS, the approved RSD, technical decisions, ADR-0008, approved task plan, classroom knowledge-base entries, RSD orchestrator HCI/code-quality/doc-audit references, Supabase Broadcast docs, Supabase Storage docs, and current source entry points in `ClassroomLiveClient.js`, `TeamMatrixClient.js`, `classroomController.ts`, `classroomRoute.ts`, `UpdatesTab.js`, `PrioritySettings.js`, and legacy problem-thread components.

Applies when:
Auditing student-thread realtime, private classroom attachments, Updates/Threads/Settings tab behavior, or legacy problem-thread UI treatment.

Do not overgeneralize:
The implementation review did not prove live Supabase upload/download or two-browser realtime delivery; it verified code paths, build/lint, route shape, and safety constraints.
# 2026-09-01 - admin-student-profile-readiness-20260901 - Docs Used

This task used `AGENTS.md`, the repository knowledge base, the required `interface-design`, `apple-design`, `emil-design-eng`, `context7`, and `supabase` skills, current Motion accessibility documentation, current Vercel Web Interface Guidelines, current Supabase changelog, and the existing admin authorization/proxy/UI patterns. These inputs drove the server-owned completeness rule, minimal admin response, URL-backed range/status state, focusable overflow table, purposeful transform/opacity motion, and reduced-motion behavior.

Applies when:
Auditing why this tool uses installed `framer-motion`, avoids a new chart dependency, keeps the token in the server proxy, or treats CSV safety and visual accessibility as part of the export contract.
## 2026-09-02 - contest-score-adjustment-rules - Implementation Docs Used

Source:
- `docs/reviews/contest-score-adjustment-rules-20260902-implementation-review.md`

Fact:
This task used `AGENTS.md`, the contest-scoring knowledge base and prior score-pair decisions, the required interface/Apple/Emil design skills, Context7 React immutable-array and Radix scrollable-dialog guidance, Supabase schema guidance and changelog checks, Postgres data-type/constraint/short-transaction rules, the current Vercel Web Interface Guidelines, and existing scoring UI/service/controller/migration/test entry points.

Applies when:
Auditing why adjustments use ordered immutable UI state, existing accessible primitives, structured JSON, server validation, a version-locked write transaction, a global no-op default, a classroom penalty-zero default, and a viewport-bounded dialog.

Do not overgeneralize:
The migration was not applied live, and no authenticated browser or production deployment verification was performed.

## 2026-09-19 - Global Codeforces identity resolution docs used

Source:
- `docs/rsd/global-codeforces-identity-resolution-20260919-rsd.md`
- `docs/reviews/global-codeforces-identity-resolution-20260919-review.md`

Fact:
This task used `AGENTS.md`, existing global/classroom report identity patterns, the interface-design/Apple/Emil skill stack, Context7 Next.js Server Action and file-input guidance, Supabase/Postgres schema and RLS guidance, the current Supabase changelog, the current Vercel Web Interface Guidelines, and the live read-only user/index schema shape. Those inputs drove immutable user-ID mappings, server-side bounded CSV validation, atomic replacement, explicit source routes, accessible progressive fields, and fail-closed publication.

Do not overgeneralize:
The migration was not applied live, and no authenticated browser or production deployment verification was performed.

## 2026-11-22 - Campaign resume sources and verification

Used AGENTS.md, CONTRIBUTING.md, DESIGN.md, initial forms RSD/feature documentation, selective knowledge-base entries, UI design stack, PostgreSQL short-transaction guidance, Jev-routed read-only investigation/review and current official Hono app.request documentation through Context7. Real loopback handlers/database and Next proxy browser checks are recorded in the [implementation review](../reviews/global-forms-resume-20261122.md); hosted changes remain unverified.

## 2026-11-28 - Deleted scoring unit recovery review

Sources used:
- `AGENTS.md` and `CONTRIBUTING.md`
- Contest-scoring/composite/adjustment entries in `project-index.md`, `decisions.md`, `patterns.md`, and `quality-rules.md`
- Shared scoring service, both controller loaders, and existing scoring/formula tests

Validation:
From repository root, `bun test src/services/contestScoringService.test.ts src/services/contestFormula.test.ts` passed 27 tests with 119 assertions. `bun build server/src/controllers/contestRoomController.ts server/src/controllers/classroomContestController.ts --target=bun --packages=external --outdir=/tmp/mcc-scoring-delete-check` bundled both controller entry points successfully. `git diff --check` passed.

Not verified:
Hosted database, authenticated browser workflow, external provider credentials, production deployment, and full TypeScript type checking. No migration or environment change is required. This is a bounded backend bugfix; the UI is unchanged.


## 2026-12-19 - BAPS public API compatibility

Source: `docs/reviews/baps-api-compatibility-20261219.md`.

The bounded BAPS fetch fix used AGENTS.md, CONTRIBUTING.md, relevant provider/pagination knowledge-base rules, the Jev router and diagnosing-bugs skill, and fresh unauthenticated reads of the linked BAPS page and current API. The current API retains the prior JSON contract on `api.bapsoj.org`; the previous host returned 403. Preserve full-operation legacy fallback, complete paging, hours-to-minutes normalization and exact-domain parsing. Synthetic regression tests and direct adapter reads are distinct from authenticated browser, database and deployment verification. Saved standings/list behavior remains unchanged.


## 2026-12-31 - Progsity IUPC standings import

Source: `docs/reviews/progsity-iupc-standings-20261231.md`.

Issue #112 used AGENTS.md, CONTRIBUTING.md, the BAPS compatibility review as the provider pattern, and fresh unauthenticated reads of the public Progsity contest and standings endpoints. The captured board confirmed that `attempts` includes the accepted run and that cell penalty already includes the solve minute. Preserve complete-board validation (matching page totals, distinct entries equal `total`), the public team ICPC limit, and the rule that re-sync never removes a saved snapshot before a complete live board loads. Synthetic tests and the direct adapter comparison are distinct from the in-memory saved-standings fixture used for browser checks; no hosted database or deployment was verified.

## 2026-12-31 - Weekly Solo rating rules

Source: `docs/rsd/weekly-solo-rating-rules-20261231-rsd.md`.

Issues #118, #119 and #120, AGENTS.md, CONTRIBUTING.md and existing RSD formats were used. Rule content comes from `mcc_rating_small_pool_update.pdf` (8 December 2026, Section 5 added 31 December 2026), `mcc_rating_detailed_report.pdf` (28 November 2026, updated 31 December 2026) and contributor answers to the gaps they left. The research simulations were not rerun; formula outputs and worked examples were recomputed with `node --test scripts/weekly-solo-rules-reference.test.mjs` (18 passed).

## 2026-12-31 - Weekly Solo shared rating contract

Source: `docs/rsd/weekly-solo-rating-rules-20261231-rsd.md` (Part C).

Issues #118 and #121, AGENTS.md security and migration rules, the global forms migrations (RLS and revoke pattern), `server/tests/fixtures/global-forms-baseline.sql` (`users` columns) and the seat-plan admin route (Hono JWT plus admin check) were used. Source PDF sections are listed in C1. Maintainer approval was given to the contributor on 2026-12-31 and is recorded in the RSD. Sample payload numbers were recomputed with `node --test scripts/weekly-solo-rules-reference.test.mjs` (19 passed).

## 2026-12-31 - Weekly Solo hand-calculated rating fixture

Source: `docs/features/weekly-solo-rating-fixtures.md`.

Issue #122 and Part C of `docs/rsd/weekly-solo-rating-rules-20261231-rsd.md` (field names, configuration version 1) were used. Weights were derived by hand, including the geometric-series denominator, and checked with `node --test scripts/weekly-solo-rules-reference.test.mjs` (23 passed).
