# ORVEX Admissions OS — Codex Build Handoff

**Specification:** v1.0, 21 December 2026  
**Owner:** Naeem Shaikh / ORVEX (working brand; verify before commercial launch)  
**Status:** Implementation-ready specification for a paid-pilot candidate; not a validated business or certified production system.  
**Language:** Engineering specifications in English; India-facing example copy in English, Hindi and Marathi/Hinglish.

## 1. Product decision

Build a multi-tenant B2B **Admissions Revenue & Operations OS** for independent adult IT and professional-skills training institutes in India. Reception chat is an acquisition channel, not the product. The product is the verified journey from inquiry to course selection, counselling/demo booking, confirmed attendance, human-led admission and attributed collected fees. It gives institute owners visibility, safe workflow automation and measurable missed-opportunity recovery. It does not guarantee jobs or revenue.

Core works with first-party web chat, manual entry and CSV without WhatsApp. A real WhatsApp connector must stay disabled until business-platform eligibility, current terms, processing contract, consent, templates, billing and onboarding are independently verified. A third-party BSP is not a policy workaround. A realistic local transport simulator is mandatory.

### Design direction
Original, professional, warm-white/ink/forest-green operations UI; precise typography; task-first workflow views; restrained motion. No generic purple gradients, decorative blobs, fake partner logos, fake testimonials, fake KPI claims, or cloned proprietary interfaces. Design the actual SaaS application AND public acquisition site, not just a homepage.

### Launch wedge
Target 1–3-branch adult IT institutes with 1–8 counsellors, a repeatable course catalogue and enough real inbound leads to make delayed response costly. Start Nashik; Pune second. These are hypotheses. Review discovery with 15–20 owners before locking real pilots; do not build other verticals simultaneously. Repo can support future vertical packs without exposing a generic workflow builder in v1.

## 2. What to build (and what not to build)

**Phase A / local prototype:** repo skeleton, authenticated workspaces, lead CRM, course/batch data, verified web inquiry, deterministic workflows, owner dashboard, local simulated channel, design system, accessible responsive UI, tests.

**Phase B / pilot-ready:** durable event processing, safe AI drafting/intent classification, booking/attendance, human approvals, consent/opt-out, audit, monitoring, backup/restore, measured attribution, CSV import/export, owner onboarding. WhatsApp and Razorpay sandbox adapters only if their credentials exist; no live messaging or money without go-live gate.

**Phase C / commercial:** secure deployment in an Indian region, commercial agreements, verified channel eligibility, approved payment setup, live pilot, incident controls, invoices, legal review and support process. No claims of compliance merely because features exist.

Explicit non-goals: school/minor acquisition; medical diagnosis or clinical data; loan/EMI brokering; bulk promotional blasts; autonomous discounts/job promises; curriculum delivery/LMS; voice calls; payment/card storage; scraping contacts; fully autonomous multi-agent swarms; cross-tenant model training; custom drag-and-drop workflow builder; dozens of verticals.

## 3. Ordered reading

| Document | Contract |
|---|---|
| [AGENTS.md](AGENTS.md) | Coding-agent rules, invariants, completion gate |
| [01_MARKET_RESEARCH](docs/01_MARKET_RESEARCH.md) | Market evidence, alternatives, qualification, risks |
| [02_GTM_ECONOMICS](docs/02_GTM_ECONOMICS.md) | Customers, interviews, prospects, pilot, pricing, unit economics |
| [03_PRODUCT_REQUIREMENTS](docs/03_PRODUCT_REQUIREMENTS.md) | Personas, user stories, phases, features, screen acceptance |
| [04_DOMAIN_WORKFLOWS](docs/04_DOMAIN_WORKFLOWS.md) | State machines, actions, operational rules |
| [05_SYSTEM_ARCHITECTURE](docs/05_SYSTEM_ARCHITECTURE.md) | Stack, monorepo, runtime, event & protocol choices |
| [06_DATABASE](docs/06_DATABASE.md) | Schema, tenancy, concurrency, migrations, indexes |
| [07_API_CONTRACT](docs/07_API_CONTRACT.md) | Endpoints, DTOs, authentication, webhooks, error contracts |
| [08_AI_AGENT_RUNTIME](docs/08_AI_AGENT_RUNTIME.md) | Tool contracts, retrieval, prompts, policies, evaluations |
| [09_SECURITY_PRIVACY](docs/09_SECURITY_PRIVACY.md) | Security controls, threat model, India compliance, go-live blockers |
| [10_INTEGRATIONS](docs/10_INTEGRATIONS.md) | Messaging, calendar, payment, CSV, web widget |
| [11_DESIGN_SYSTEM](docs/11_DESIGN_SYSTEM.md) | Complete public and application screen designs, responsive behavior |
| [12_TESTING_ACCEPTANCE](docs/12_TESTING_ACCEPTANCE.md) | Tests, test cases, load, evaluation, release criteria |
| [13_DEVOPS_RUNBOOK](docs/13_DEVOPS_RUNBOOK.md) | Environments, CI/CD, monitoring, reliability, operational playbooks |
| [14_BUILD_SEQUENCE](docs/14_BUILD_SEQUENCE.md) | Codex phases, artifacts, acceptance, handoff |
| [15_SOURCES_DECISIONS](docs/15_SOURCES_DECISIONS.md) | Research references, ADRs, assumptions and external verification |

Priority: safety/compliance invariants > data/domain contracts > API/UX > implementation preferences. If a conflict is discovered, write an ADR and fix specs before changing scope.

## 4. Exact prompt to paste into Codex

> You are the lead engineer and product designer building ORVEX Admissions OS from the attached specification. Read AGENTS.md, this file and every document in docs/ in the prescribed order. Treat safety, domain state machines, data model, API contracts, accessibility, test acceptance and build sequence as requirements. Start by inspecting the existing repository; do not overwrite existing work without verifying. Create PLAN.md and a requirements-to-tests traceability matrix. Implement phase 0 and phase 1 first, including monorepo, typed contracts, local Docker services, safe auth, real persistence, seeded fictional demo data, a working simulator, tests and original design system. Then proceed in order, one vertical slice at a time, running tests and reviewing UX at each gate. Do not substitute a static mockup for functionality. Do not hardcode credentials, live customer data, pricing assumptions, model names, unverified provider behavior, production claims, or integration success. All controls must work. Never enable production WhatsApp, live payments, or external side effects without the explicit go-live gate. Report blockers and verify with official docs. Preserve an easy local mock-provider path, complete README and environment examples. At each phase, show what works, tests run, open issues, and next actions. Do not skip accessibility, security, or database isolation to finish faster. Build a complete production-minded pilot product, not a generic landing page.

## 5. Handoff procedure

1. Extract the ZIP in your local project workspace; preserve filenames and relative links. Copy AGENTS.md into repository root and keep the remaining playbook as versioned /spec.
2. Run Codex with the prompt above. It should inspect the repo and output a phase plan before coding.
3. Use only local fictional seeds and mock adapters initially. Set LIVE_PROVIDER flags false by default. Provider credentials are operator secrets, never pasted into markdown or committed.
4. Validate adult institute client interviews in parallel. Industry choice, list price, region, legal entity and provider account decisions remain gates; they do not prevent building a local prototype.
5. Review milestones after each phase. If pilots show the segment is wrong, revise the vertical pack and economics before scaling.

## 6. Expected final deliverables from Codex

- Working Next.js public site and authenticated app; real backend API/worker; PostgreSQL migrations and typed contracts; local Docker setup; deployment templates.
- Original responsive design system and complete routes, loading/error/empty/permission states.
- Unit, integration, e2e, accessibility, security, AI eval and load suites with actual results.
- API OpenAPI JSON, generated client types, event registry, schema diagram, docs, operator runbooks and evidence-based release checklist.
- Seeded demo, no real student data, no paid services required locally, test/sandbox integrations gated.
- CHANGELOG, ADRs and clear list of implemented vs deferred requirements.

This is a design and engineering blueprint, not a completed app, certification, live customer list, or guarantee of income.
