# ToWin: Personal Activity and Agent Dashboard — Design

**Status:** Approved for implementation planning  
**Date:** 2026-07-13  
**Product stage:** Single-user first, SaaS-ready

## 1. Purpose and success criteria

ToWin is a private web dashboard that replaces Telegram as the primary interface for a user's personal AI agents while consolidating academic work, coding consistency, and actionable notifications.

The first release must answer one daily question: **what needs attention now?** It presents a ranked view of overdue and upcoming academic tasks, coding streak risk, integration health, and agent activity.

It must:

- Run privately on a single Linux VPS at launch.
- Be structured so it can become a multi-tenant SaaS without a data-model or service-boundary rewrite.
- Track GitHub, Codeforces, LeetCode, CSES, and eventually Canvas using authorized, reliable collection methods.
- Maintain an in-app notification inbox and deliver selected alerts by email.
- Provide both versioned, named Hermes/OpenClaw routines and restricted free-form prompts.
- Preserve source provenance and avoid presenting missing/stale data as factual user failure.

Out of scope for the first release:

- Billing, public signup, organizations beyond the initial personal tenant, or marketing pages.
- Native mobile applications. The web dashboard should be responsive and can later become a PWA.
- Remote writes to GitHub, Canvas, or coding platforms.
- Fully autonomous agent side effects.
- Unsupported credential collection or brittle web scraping of logged-in services.

## 2. Technology and deployment direction

Use a TypeScript application with a Next.js web UI/API, MongoDB, Redis, object storage, background workers, and Docker Compose.

```text
Private browser or mobile browser
             |
     Tailscale/WireGuard
             |
       TLS reverse proxy
             |
      Next.js web app + API
             |
   +---------+----------+----------------+
   |                    |                |
MongoDB               Redis       Object storage
canonical state       queues      large artifacts
   |                    |
   |       +------------+------------+
   |       |            |            |
connectors       attention     notifications
workers           worker          worker
   |                              |
external sources                     email provider

API -> agent dispatcher -> isolated Hermes and OpenClaw runners
```

### Why MongoDB and Redis

MongoDB is the canonical database for tenant-scoped application state, source-specific normalized data, audit trails, and flexible integration metadata. It supports the varying shapes of Canvas, GitHub, coding-platform, and agent data without forcing raw source payloads into a rigid relational schema.

Redis is not canonical. It provides durable worker queues, delayed jobs, retries, rate limits, concurrency controls, and short-lived cache state. Every important state transition is persisted to MongoDB before or alongside a Redis job, making a Redis outage recoverable.

Large agent artifacts and temporarily retained raw integration payloads belong in S3-compatible object storage rather than MongoDB documents.

### Deployment phases

1. **Private VPS launch:** Docker Compose, MongoDB replica set, Redis, reverse proxy, application/API, workers, runners, and encrypted backups.
2. **Early SaaS scale:** Move MongoDB to MongoDB Atlas, Redis to managed Redis, and object storage to a managed S3-compatible service. Run more worker replicas while retaining the same job contracts.
3. **Higher scale:** Independently scale API, connector workers, notification workers, and agent runners. Keep the same bounded interfaces rather than prematurely splitting the product into microservices.

## 3. SaaS-ready tenancy and authorization

The product launches with one personal tenant but treats tenancy as a non-optional invariant.

- All user-owned documents contain `tenantId`.
- Every database query, index, job, artifact reference, and authorization decision is scoped by `tenantId`.
- The initial account is a member of one tenant with an owner role.
- Tenant context comes from the authenticated server session, never from a client-submitted ID.
- Integration credentials are associated with one tenant and are unavailable to unrelated workers or agent runners.
- Future SaaS onboarding adds tenants and memberships without changing user-data ownership.

Initial collections:

| Collection | Responsibility |
|---|---|
| `tenants`, `users`, `memberships` | Tenant identity and authorization. |
| `integrations`, `integrationSecrets` | Connection metadata, capability state, encrypted tokens, health, and sync cursors. |
| `sourceRecords` | Source-ID mapping and change detection for normalized records. |
| `tasks` | Assignments and manually entered obligations. |
| `activityEvents` | Immutable coding and GitHub evidence. |
| `streakDefinitions`, `streakDays` | User rules and derived calendar-day status. |
| `attentionItems` | Persisted explanations for why something needs attention. |
| `notifications` | Canonical in-app inbox and alert lifecycle. |
| `agentRoutines`, `agentRuns` | Versioned routines, prompt runs, approvals, and results. |
| `auditEvents` | Security-relevant, append-only events. |
| `outboxEvents` | Transactional records that trigger downstream workers. |

Important compound indexes include `{ tenantId, dueAt }`, `{ tenantId, occurredAt }`, `{ tenantId, status, createdAt }`, and source-specific uniqueness indexes such as `{ tenantId, sourceType, externalId }`.

## 4. Source collection and normalization

### Common connector contract

Every source adapter must:

1. Validate the selected collection method and discover available capabilities.
2. Pull incrementally using a cursor, watermark, or bounded reconciliation window.
3. Normalize source records into ToWin data without discarding source identifiers, timestamps, confidence, or source revisions.
4. Upsert idempotently so a retry cannot duplicate tasks, activity events, or notifications.
5. Update source health and write an `outboxEvent` in the same MongoDB transaction where supported.
6. Enqueue derivation work through Redis.
7. Perform scheduled bounded reconciliations to recover missed events.

Each integration displays its capability and health explicitly:

- `official-api`
- `public-api`
- `browser-assisted`
- `manual-import`
- `unavailable`
- `stale`
- `error`

A connector failure must be visible and actionable but must not create repetitive alerts or silently change user history.

### Source policy

| Source | Initial method | Handling |
|---|---|---|
| GitHub | Least-privilege documented API/token or OAuth. | First reliable integration. Track selected public/private activity as configured; poll incrementally and reconcile daily. |
| Codeforces | Public documented API by handle. | First reliable coding integration. Poll submissions on a reasonable cadence and respect platform limits. |
| LeetCode | Official export/API if available; otherwise opt-in browser-assisted or manual import. | Do not require undocumented server-side scraping. Make partial coverage explicit. |
| CSES | User-authorized export, browser-assisted data, or manual evidence. | Do not store CSES passwords or scrape authenticated pages. |
| Canvas | Feasibility gate before implementation: approved API/OAuth, personal access token, or permitted iCalendar/calendar feed. | Read-only assignments and notices first. If institutional policy or access prevents reliable sync, mark it unavailable and allow manual tasks/calendar import. |

No adapter may use stored site passwords or bypass a platform's institutional controls.

### Normalized state

- A **task** is an assignment or manually maintained obligation with source, context/course, due time, completion status, and user override state.
- An **activity event** is immutable evidence such as a GitHub contribution or accepted problem submission. It includes `occurredAt`, `receivedAt`, source type, external ID, confidence, and the user's local activity day.
- A **source record** preserves the source ID, revision, and mapping to a normalized task/event.
- A **streak definition** says which sources and event types qualify, the IANA timezone, daily cutoff, rest-day rules, and whether manual evidence is accepted.
- A **streak day** records qualifying evidence and a status: `met`, `not-met`, or `unknown`.

A sync failure that affects a streak results in `unknown`, not `not-met`. Delayed source events cause the affected local calendar day to be recalculated according to `occurredAt`, not the worker receipt timestamp.

## 5. Attention model and notifications

The dashboard is an explainable attention queue rather than an opaque productivity score. An `attentionItem` records the rule, source, due date/cutoff, freshness, and supported action that made it relevant.

Priority order:

1. Overdue task.
2. Urgent task due soon.
3. Near-due task.
4. Streak at risk before the configured cutoff.
5. Stale or failing integration whose data affects tasks or streaks.
6. Informational activity, successful syncs, and successful agent runs.

Initial supported actions are open source, mark local completion, dismiss, snooze, re-sync, change streak rules, and trigger an approved routine. Local completion is visibly a ToWin override; it does not imply that an external system was updated.

### Unified inbox

`notifications` is the source of truth for the in-app inbox. It stores task and streak alerts, source sync failure/recovery, agent-run lifecycle events, and approval requests. Each notification has a stable deduplication key and lifecycle:

```text
new -> seen -> acknowledged | snoozed | resolved | expired
```

Notifications are generated only on meaningful state transitions or threshold crossings, preventing repeat alerts on every source poll.

### Email channel

Email is a delivery channel, not a second notification store.

- Send immediately for overdue tasks, urgent due tasks, and imminent streak risk.
- Send a scheduled digest for lower-priority upcoming work and completed agent runs.
- Honor timezone-aware quiet hours.
- Stop repeat delivery when an item is acknowledged, snoozed, resolved, or expires.
- Email actions may only acknowledge, snooze, or open the authenticated dashboard using short-lived, single-purpose links.
- Email must not contain secrets, private agent output, or privileged actions such as routine approval, credential changes, or destructive operations.

## 6. Hermes and OpenClaw agent controls

The dashboard is the control plane; it never invokes an agent CLI directly in an HTTP request handler.

### Job lifecycle

```text
queued -> validated -> awaiting-approval? -> running
       -> succeeded | failed | cancelled | timed-out
```

A user action creates a durable `agentRun` and a Redis job. The dispatcher validates the tenant, agent backend, workspace, routine revision or free-form prompt, and permission profile. It passes a minimal execution envelope to an isolated runner and receives normalized status/artifact events.

Each run stores agent backend, inputs, exact routine revision, permission profile, approval history, timestamps, resource-limit outcome, redacted logs, result summary, and artifact references.

### Named routines

Named routines are versioned templates such as “daily brief” or “review my current work.” A routine defines:

- Agent backend.
- Prompt template and permitted input fields.
- Workspace scope.
- Read/write permissions.
- Network allowlist.
- Required secret references, if any.
- CPU, memory, disk, process, and wall-clock limits.
- Whether a human approval is required for each run.
- Retention and visibility rules for output artifacts.

Changing a routine creates a new revision; prior runs retain the exact version they used.

### Free-form prompts

Free-form prompts are permitted so ToWin can replace Telegram as an agent interface, but their default profile is deliberately restricted:

- No host shell access.
- No dashboard database, Redis, email credentials, integration credentials, or Docker socket access.
- No unrelated files or directories.
- No network access unless a specific destination is approved.
- Explicit selection of a workspace and permission profile.
- Explicit, logged approval for writes, credential use, broad network access, or external side effects.
- Clear disclosure if a selected backend sends content to a remote model provider.

External source content and repository files are untrusted input. The app must label/minimize it and not allow it to silently direct a privileged agent action.

### Runner isolation

Hermes and OpenClaw each run as separate identities and execution boundaries. A runner has no root privileges, no host Docker socket, no access to service secrets or application storage, only an explicit workspace mount, resource quotas, wall-clock limits, and deny-by-default outbound network access. Per-run working storage has an explicit retention/deletion policy.

For arbitrary untrusted code execution, future high-risk routines should use a disposable VM/microVM boundary. Rootless containers or equivalent sandboxing are the practical v1 baseline, not a claim of absolute isolation.

## 7. Authentication, secrets, privacy, and operations

### Private launch access

- Place the application behind a TLS reverse proxy.
- Restrict access through Tailscale or WireGuard during the private launch.
- Use a real application account with secure session cookies, CSRF protection, login rate limits, session rotation, and passkey or TOTP support.
- Require reauthentication for sensitive actions such as integration changes and elevated agent permissions.
- Keep MongoDB, Redis, workers, runner control ports, and object storage private to the VPS network.

Public internet access is deferred until the product has a hardened public authentication and operational posture.

### Secrets

Secrets are referenced by identifier in application documents and stored encrypted with least-privilege access controls. They include integration tokens, email credentials, session/signing keys, encryption keys, and optional model-provider keys.

Rules:

- Never pass unrelated integration secrets to an agent runner.
- Never expose secrets in UI logs, agent output, errors, or backups.
- Use source-specific minimum-read tokens where possible.
- Support per-integration revocation and disablement.
- Encrypt backups independently and test restore procedures.

### Retention

- Retain normalized tasks and activity events according to the user's trend/streak needs.
- Keep raw source payloads only briefly, encrypted, for connector diagnostics.
- Keep agent logs and artifacts for a limited, configurable period; allow explicit deletion.
- Retain a minimal audit record for authorization changes, approvals, and integration security events.
- Do not add third-party analytics by default.

## 8. MVP milestones

### Milestone 0: Foundations and contracts

Define and test tenant scoping, collection schemas, connector capability states, attention policy, agent permission profiles, authentication, backup/restore procedures, and the rule that free-form prompts do not gain privileged execution automatically.

### Milestone 1: Private dashboard foundation

Deliver authenticated private access, MongoDB/Redis/object-storage wiring, manual tasks and manual activity evidence, attention view for overdue/near-due tasks, canonical in-app inbox, selected email delivery, source-health display, and audit logging.

### Milestone 2: Reliable activity sources

Deliver GitHub and Codeforces connectors, idempotent synchronization, reconciliation, source-health reporting, configurable dashboard streaks, and streak-at-risk attention rules.

### Milestone 3: Agent control-plane MVP

Deliver named routines and restricted free-form prompts, durable job queue, run history, status updates, cancellation, artifacts, explicit permission approvals, and isolated Hermes/OpenClaw runners.

### Milestone 4: Degraded-capability coding sources

Add LeetCode and CSES through their permitted, reliable collection method. Clearly label official, browser-assisted, manual-import, and unavailable modes.

### Milestone 5: Canvas feasibility and read-only launch

After confirming institutional policy and available access, implement the best permitted read-only Canvas method. Test updated/removed assignments, timezones, term transitions, partial source access, and fallback behavior.

## 9. Verification strategy

### Data and connector correctness

- Fixture-based tests for every supported connector mode.
- Duplicate fetches cannot duplicate source records, events, tasks, attention items, or notifications.
- Delayed events update the correct timezone-adjusted local day.
- Test daylight saving time, all-day due dates, changed deadlines, source deletions, malformed data, rate limiting, expired credentials, and source outages.

### Attention and notification correctness

- Test priority ordering and each threshold crossing.
- Verify that completed, dismissed, and snoozed tasks behave predictably.
- Verify stale source data creates an `unknown` state rather than a falsely broken streak.
- Test inbox deduplication, quiet hours, email retries, expiring action links, and idempotent acknowledgement.

### Agent safety and reliability

- Test that runners cannot access host secrets, MongoDB/Redis, unrelated directories, the Docker socket, or blocked destinations.
- Test timeout, cancellation, resource-limit enforcement, and runner crash recovery.
- Test that free-form prompt privileges never exceed the selected profile.
- Test audit completeness for approvals and capability changes.

### Operational recovery

- Regularly restore MongoDB data and encrypted object artifacts into an isolated test environment.
- Confirm source cursors, notification state, routine revisions, and audit records recover correctly.
- Test integration-token revocation and rotation without cross-tenant or service-wide failure.

## 10. Explicit decisions and open implementation discoveries

Approved decisions:

- MongoDB is canonical; Redis runs jobs and cache responsibilities.
- The product is single-user first but SaaS-ready through tenant-scoped data and service boundaries.
- Private VPS deployment comes first.
- The morning view prioritizes what needs attention.
- Notifications are canonical in-app, with actionable email alerts.
- GitHub, Codeforces, LeetCode, CSES, and Canvas are target sources; Canvas requires a feasibility gate.
- Hermes and OpenClaw controls include named routines and free-form prompts with explicit privilege elevation.

Implementation discoveries needed before building their adapters/runners:

- The exact headless/server invocation, authentication model, and output-streaming interfaces available for the installed Hermes and OpenClaw versions.
- The user's Canvas institution policy and the permitted source of assignment/calendar data.
- Which official, user-authorized export, or browser-assisted collection method is both reliable and permitted for LeetCode and CSES.
- VPS provider, email provider, domain/DNS plan, and preferred private-network tool.

These discoveries may select an adapter implementation, but they must not weaken the collection, tenant isolation, or agent-permission boundaries defined in this document.
