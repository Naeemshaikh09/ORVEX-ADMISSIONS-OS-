# 11 — UI/UX and original visual system

## Design thesis

The product should feel like a calm admissions operations room: authoritative, warm and fast, not “AI magic.” Use editorial hierarchy, dense but breathable tables, explicit statuses and clear next action. Desktop supports multi-panel work; mobile supports triage and quick action rather than squeezing desktop. No purple gradient, glass-card grid, robot mascots, decorative counters, fake logos/testimonials or constant animation. No copied WATI/Interakt/Linear/HubSpot interface. AI appears as a controlled assistant with source/status, not the brand identity.

## Tokens

- Colors: Canvas `#F5F2EA`, Surface `#FFFEFA`, Ink `#17211B`, Muted `#667069`, Forest `#135D46`, Forest-dark `#0A4434`, Blue/info `#285C89`, Amber `#A15C10`, Red `#A33A32`, Border `#D9D7CE`, Focus `#0B6BCE`. Dark mode deferred; do not ship incomplete theme. All text/status contrast WCAG AA; never status by color alone.
- Typography: locally hosted licensed variable sans (e.g. Inter) for UI and serif (e.g. Source Serif 4) only for public hero/editorial accents; fallbacks system. UI 14/20, body 16/24, metric 28/34, page title 32/38 desktop and 26/32 mobile. Tables min 13/18. Do not use tiny gray explanatory copy.
- Spacing 4px base: 4,8,12,16,20,24,32,48,64. Radius 6 controls, 10 panels, 16 public media. Shadow only popover/elevated action. Border 1px. Content max public 1200px; app fluid with 240px rail and min 0 content. Touch target minimum 44×44 where possible; visible focus 2px/2px offset.
- Motion: 120–180ms opacity/transform, no parallax or endless decorative animation; respect reduced-motion. Skeleton only when shape known; otherwise progress/status text. Success animation not needed.

Components must cover: Button variants (primary/secondary/quiet/destructive, loading/disabled reason), Link, Input/textarea/select/combobox/date-time, Checkbox/radio/switch (switch only immediate settings), Banner, Alert, Toast (noncritical only), Dialog/Drawer, Tooltip (not required for comprehension), Badge/status, Avatar fallback, Tabs, Breadcrumb, Data table, Kanban with list alternative, Timeline, Empty/Error/Permission/Offline state, KPI with definition/drill-down, Chart + accessible table, Command search, Pagination, Filter chips, Approval card, Conversation bubble, Internal note, Agent evidence card, Policy rule, Audit diff, Usage meter. Storybook optional; component route/documentation and axe tests required.

## App shell

Desktop ≥1280: left navigation 232px with institute switch, Overview, Work (Inbox, Leads, Calendar, Tasks), Admissions (Catalogue, Applications, Payments), Automation (Knowledge, Workflows, Approvals, Agent Control), Analyze (Reports, Audit), Settings. Header has page title/breadcrumb, branch selector, date/status and contextual primary action; no decorative search unless implemented. Content max readable but data tables full. Right inspector 360px for selected item; never cover primary data.

Tablet 768–1279: collapsible icon rail, main; inspector drawer. Mobile <768: top institute/branch, bottom nav Home/Inbox/Leads/Tasks/More; list-detail navigation pages, sticky safe primary action, filter drawer, no Kanban default, agenda calendar. Preserve URL and selection. Avoid horizontal scroll except explicitly labeled table with card/list alternative. Staff mobile sign-in and MFA usable.

Global states: loading, first-use empty with one action, filtered empty with clear filters, unauthorized with correct request access path, offline/degraded with what still works, stale data timestamp/retry, provider disconnected, partial error, archived/read-only, demo data banner. Never show zero metrics before data without “No data yet”. Optimistic UI only reversible low-risk actions; booking/payment/send waits for server authoritative result.

## Public website screens

### Home `/`
Header: ORVEX wordmark (text), Product, For Training Institutes, Security, Pricing, Sign in; CTA “Request pilot.” Hero two-column: headline “Every admission enquiry gets a verified next step.” Short line: capture enquiries, answer approved course facts, book demos and hand off to counsellors with audit. CTA request pilot, secondary view product. Right side original operational timeline mock using fictional “Northstar Skills Lab — Demo workspace”, clearly labeled. No fake customer count.

Sections: problem journey from enquiry to next action; 3 outcome pillars (verified information, controlled workflows, measurable operations); product sequence visual; human control panel; India-specific language/WhatsApp statement carefully worded (“official connector available only after eligibility and setup”); security summary; simple plan hypothesis or “pilot pricing” tied to current published plan config; FAQ; CTA. Footer legal/contact/status placeholder only if actual. Do not claim 24/7, placement improvement or revenue boost before measured service.

### Product `/product`
Interactive static feature narrative: Inbox -> Lead record -> Demo -> Tasks -> Reports; each screenshot produced from actual app seeded fictional data once built, not invented image. Include “What AI can/cannot do,” integrations, role controls. Feature links to demo/request.

### Solution `/solutions/training-institutes`
Personas owner/counsellor; admission lifecycle; course/batch exact facts; consent; manual existing spreadsheet path. No competitor shaming. Include eligibility: adult professional institutes, stable catalogue, owner champion.

### Security `/security`
Plain-language data map, tenant isolation, encryption, access, retention controls, subprocessors link placeholder (only when accurate), incident contact; explicitly state verification targets, not certification. Disclosure/security email only when functioning.

### Pricing `/pricing`
One recommended Growth pilot first; later tier cards generated from server plan config. Clearly distinguish software fee, taxes, channel/model usage and external fees; usage definition, caps, cancellation/export. No “unlimited” or strikethrough fake discount. Current date/effective version.

### Demo/contact
Fictional guided demo with no real outbound. Contact form organization/name/business email/phone optional/preferred method/city/current process/consent to respond, anti-abuse; success displays reference and email if actually sent. Do not say booked until persisted. Privacy/terms actual reviewed text before public launch.

## Workspace key screens

### Overview
Title/date/branch/data freshness. Top: pending human queue, overdue tasks, channel health, agent mode. KPI row: unique new leads, first useful response median/p90, demo bookings, attendance, confirmed admissions/verified net receipt (permission). Each has definition tooltip and drill-down. Funnel with numerator/denominator and immature cohort warning; workflow work queue; usage/cost meter; recent audited activity. Demo org banner.

### Inbox
Three-pane desktop: queue/filter list (unassigned/mine/waiting/approval), conversation, contextual lead inspector. Message bubbles show customer/staff/assistant, delivery status text and time; internal note amber labeled. Composer shows active transport/purpose/window, cost/category where relevant; send disabled reason. Agent draft card includes source facts, sensitive warning and approve/edit/handoff. “Take over” prominent; agent mode chip. Mobile queue -> conversation -> details. No reply if thread HUMAN confusion.

### Leads
List is default: name/masked contact, course, stage, owner, next action, source, last activity. Filter branch/stage/course/assignee/source/date; saved views P1. Board optional desktop with keyboard move confirmation. Detail header stage/owner/next action; tabs Timeline, Conversation, Booking, Application, Payments, Data & consent. Transition modal shows allowed states/reason. Merge preview shows conflicts and history.

### Calendar
Week/day desktop and agenda mobile; branch/resource/course filters. Session cards show time/course/capacity booked/held/available. Create/edit session drawer; conflict/capacity validation. Booking hold countdown and reschedule atomic result. Attendance roster with Confirm attended/no-show after grace, bulk action requires confirm and each outcome audit. External calendar health visible.

### Tasks
My/Team/Overdue/Unassigned; group Today/Upcoming/Later. Quick complete asks outcome; snooze reason. Task deep link. No gamified leaderboard. Managers see SLA and assignment.

### Catalogue
Course cards/table with Published/Draft/Expired, fee, branch, next batch; create wizard. Editor sections Facts, Claims, Prices, Eligibility, Policies, Batches; revision diff and preview exactly as prospect sees. Publish requires permission/approval. AI cannot edit published data.

### Agent Control
Large mode segmented control with confirmation and exact effect. Global/channel/thread pauses, allowed intents/tools matrix, business hours, language, cap. Evaluation card shows prompt/model revision, dataset date/case count, measured metrics and failed critical count; enable guarded only when gate passes. Simulation panel input -> proposed answer/evidence/action/blocked reason, no real send. Emergency stop visible owner.

### Approvals and automation
Approval queue sorted risk/expiry; preview exact outgoing content/action/facts/cost and why approval required; approve/reject with re-auth if critical; stale card cannot execute. Workflows show fixed recipe tiles, trigger/steps/stop conditions/mode; settings only, no freeform builder. Knowledge list draft/published/expired with scan/review.

### Reports/audit/settings
Reports show cohort/period toggle, definitions and export permission; chart accessible table. Audit filter actor/action/object/result/date; redacted changes and request ID, immutable. Settings profiles: branches, team, channels health/onboarding, templates status, privacy/retention/rights, billing/usage. Credential values never displayed after set. Disconnect destructive confirm + effects. Ops UI is visually distinct and requires separate privilege.

## Content and locale

Product UI simple English first, localization keys for essential Hindi/Marathi. Customer replies mirror opted language; avoid slang unless institute approves. Example copy:
- Disclosure: “Hi, I’m the automated admissions assistant for {Institute}. I use the institute’s approved course information. You can type ‘human’ anytime.”
- Unknown: “I can’t verify that from the institute’s current information. I’ve asked a counsellor to help.”
- Booking: “I can hold Saturday, 11:00 AM IST for 5 minutes. Confirm this slot?”
- No placement promise: “Placement support details vary by course. A counsellor can explain the institute’s published policy; I can’t guarantee a job or salary.”
- Opt-out: “Understood. We won’t send further messages for this purpose. You can contact the institute whenever you need help.”
Translations require native review, not literal machine copy.

## Accessibility and responsive acceptance

Semantic landmarks/headings; skip link; input labels/errors programmatically associated; keyboard all flows including board alternative; focus not obscured; dialog trap/return; status live regions sparing; charts table; contrast; 200% zoom/reflow; no hover-only; 44px target aim; text spacing; reduced motion; locale/readout; masked contact not ambiguous. Test NVDA/Chrome Windows, VoiceOver/Safari if available, keyboard, axe at 360×800, 768×1024, 1440×900. Public forms retain values on validation. Error messages state fix. Screenshots/manual visual review all P0 pages; no overlap/clipping/overflow.

