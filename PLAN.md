# ORVEX implementation checklist

Inventory: specifications only at intake; no existing application, locks, migrations or tests. Preserve the [source pack](00_START_HERE.md) in place.

- [x] 0a. Prove tenant separation on PostgreSQL with disposable fixtures, app and worker roles. [Evidence](CHANGELOG.md)
- [x] 0b core. Workspace dependencies, four-service Compose, CI definition, local environment validation and telemetry skeleton.
- [ ] 0b deferred. Verify optional MinIO build and smoke; hosted CI not run.
- [x] 0c foundations. Local realm discovery and read-only PostgreSQL membership transactions with pool reuse tests.
- [x] 0c local auth. Keycloak code flow, PostgreSQL sessions, protected logout, membership-scoped overview, API health and DB readiness.
- [x] 0c simulator. Owner dashboard, in-page navigation, PostgreSQL fixture worker, durable history and browser checks.
- [x] 0c local accessibility. Edge keyboard flow, 320px reflow and nine axe scans on fresh disposable services.
- [ ] 0c remaining. Manual zoom and screen-reader checks, broader navigation as screens ship, independent fresh-clone timing, provider failure coverage. Track invitation and workspace switching separately under FR-01.
- [x] 1a. Owner creates and publishes an initial local course revision with exact price and expiry.
- [x] 1b. Append-only course revisions, owner-approved feature list and scheduled batch creation with pinned publication and total seats.
- [x] 1c. Owner manual adult intake, scoped identity matching, assignment, initial stages, task replacement and timeline.
- [x] 1d local demo. Isolated web form, adult check, session permission and withdrawal, web lead capture, assigned counsellor login, open tasks and completion.
- [x] 1e. Owner count drill-downs, signed lead pagination, confirmed repeat review and one internal escalation per overdue task.
- [x] 1f local. Northstar branch setup, daily IST hours, one pre-provisioned counsellor invitation, public homepage and generated owner setup OpenAPI.
- [x] 1g local. Counsellor revocation, unused branch archival, reasoned task snooze, public routes and encrypted demo pilot intake.
- [x] 1h local. Document the current HTTP surface, check response contracts, share workspace navigation and paginate open tasks.
- [x] 1i local. Two fixture sites, signed one-time frame bootstrap, branch-scoped course lookup and submission, generated TypeScript declarations and drift check.
- [x] 1j local. Contact-wide opt-out, effective web permission checks, visitor privacy intake and owner review queue.
- [ ] 1 remaining. Operator-managed site registration, conversational handoff, general team onboarding, account reinstatement, separate identity merge and reviewed public copy. Verified rights fulfilment remains in Phase 4.
- [x] 2a. Persist session-scoped web enquiries, staff takeover/release, encrypted notes, web replies, withdrawal and polling.
- [x] 2b. Two-way visitor messages, per-staff unread state and encrypted drafts, authenticated SSE invalidations with polling fallback.
- [ ] 2 remaining. Cursor history, provider delivery controls, demo scheduling, booking races and attendance.
- [ ] 3. Evaluate controlled drafts against approved facts.
- [ ] 4. Privacy lifecycle, imports, reporting and usage caps.
- [ ] 5. Human enrolment and verified receipt reconciliation.
- [ ] 6. Optional approved sandbox connectors; otherwise mocks.
- [ ] 7. Restore, security, accessibility, load and pilot review.

Follow [phase gates](docs/14_BUILD_SEQUENCE.md) and [evidence matrix](spec/TRACEABILITY.md). No live effects. Validate demand before broad expansion.

## Open risks
- Engineering: pooled scope leaks — require role and connection reuse tests before staff routes.
- Operations: duplicate jobs — transactional outbox and consumer dedup before delivery.
- Product: demand unverified — interview 15–20 owners and seek three written commitments.
- Owner: eligibility, privacy review and merchant approval outstanding — web/manual only.
