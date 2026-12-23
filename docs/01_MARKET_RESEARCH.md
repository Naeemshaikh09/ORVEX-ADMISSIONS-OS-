# 01 — Indian market research & competitive strategy

**Research snapshot: 21 December 2026.** Sources in [15_SOURCES_DECISIONS](15_SOURCES_DECISIONS.md); [Sxx] are local source IDs. Public facts are not proof of demand for our product. Customer metrics, hypotheses, economics and scorecards below are explicitly assumptions until interviews and pilots verify them.

## Executive thesis
India has a large and increasingly formalized SMB market and a strong conversational-commerce channel. Ministry of MSME FY2025–26 annual report records ~7.61 crore Udyam/Udyam Assist registrations as of 31 January 2026, including informal micro enterprises [S01]. This is context, **not** our TAM or count of qualified buyers. Meta reports a Kantar 2025 survey in which 91% of Indian online adults message businesses weekly [S02]; it is a Meta-reported survey, not a census or proof of willingness to pay. Meta also introduced native Business AI in India with multilingual replies, lead capture and appointment support [S02]. Generic FAQ/booking is commoditizing.

**Opportunity:** sell a narrow, accountable operational outcome where messages must connect to structured business facts and staff action. Admission enquiries for adult skill-training programs are a repeatable process with batch dates, seats, prices, demos, attendance, counsellor tasks and fee reconciliation. We can test locally because founder understands IT education and has access to Nashik/Pune markets. Differentiation is a hypothesis, not an absence of competition.

**Core strategic constraint:** Meta's terms restrict providers offering AI when AI is the primary functionality in affected jurisdictions and include limitations on business data used to train/improve models [S03–S05]. Terms can change and Meta has discretion. Positioning alone does not establish eligibility. Design the business OS independently from AI and WhatsApp; verify terms with actual integration/provider account and consent before enabling live WhatsApp. A web-chat and CRM-only paid pilot is possible without relying on the channel.

## Problem hypotheses to validate

| Job-to-be-done | Current workaround | Failure signal to measure | Our approach |
|---|---|---|---|
| Respond to enquiries during class/off-hours | Owner/staff WhatsApp Business quick replies | median and p90 time to first useful response; inquiries with no reply | verified answer + queue; human unavailable status |
| Convert interested leads to counselling/demo | Calls, diary, WhatsApp notes | % qualified leads with booked demo; booking errors | availability/capacity and explicit confirmations |
| Handle repeated fees/batch/syllabus queries | Manually typed details | wrong/stale claims; handling minutes | approved structured catalogue; versioned FAQ |
| Recover pending opportunities | ad hoc call lists | overdue next-action tasks; opt-in rate; returned qualified leads | capped, consented reminder/tasks, staff approval |
| See admissions actually collected | Sheet, UPI screenshot, payment desk | CRM vs receipt discrepancy | authoritative receipt/manual reconciled evidence; no fake attribution |
| Keep institute's control | generic bot or several tools | opt-outs, misquotes, AI override times, owner trust | human-first inbox, scope permissions, audit, stop switch |

Do not extrapolate missed messages into lost revenue without baseline. Count unique enquiries, not raw messages. Track qualified leads and attendance separately. Treat a no-reply customer as an open or cold lead, not a lost sale or no-show.

## Vertical screening (qualitative hypotheses 1–5)

Weights: founder access 25%; economic pain 25%; workflow repeatability 20%; low regulatory/data risk 15%; SMB onboarding simplicity 15%. Score 5 means favorable; competition is evaluated independently (all have competitors).

| Vertical | Access | Pain | Repeatability | Risk ease | Onboarding | Weighted/5 | Why / uncertainty |
|---|---:|---:|---:|---:|---:|---:|---|
| Adult IT/professional training | 5 | 4 | 5 | 4 | 4 | 4.45 | founder knows buyer/student needs; admissions CRM competition high |
| Car workshops / independent service | 3 | 4 | 5 | 4 | 3 | 3.80 | repeat service, estimate/status; existing workshop software |
| Salons / premium services | 3 | 3 | 5 | 4 | 4 | 3.70 | simple appointments; willingness-to-pay risk |
| Dental clinics | 3 | 4 | 5 | 2 | 3 | 3.55 | valuable capacity but sensitive medical context and credible direct competitors |
| Restaurants | 3 | 3 | 3 | 4 | 2 | 3.00 | low transaction margins, POS/ordering complexity |

Result: **adult professional training** first. Re-score with 15–20 interviews. No minors, test-prep schools, clinical use or payment lending in first release. If 3 credible adult institutes will not pilot after a valid outreach sample, do not blindly build more; test workshop segment before pivot. Keep a reusable core but only ship one vertical pack.

## Buyer segments and qualification
- Ideal: independent physical/hybrid training institute, ~1–3 branches, ~1–8 counsellors, owner accessible, multiple courses with batch/demo schedule; ≥50 identifiable new inquiries/mo or measurable missed-follow-up pain. These thresholds are hypotheses; do not reject automatically solely by size.
- Buyer: founder/director or branch manager with permission to adopt software; champions: admission lead and counsellors. Users: owners, staff, platform support, consenting adult learners. Economic buyer is institute, not student.
- Adjacent future: language/professional certification trainers, workforce training franchises. Avoid large universities requiring complex ERP and procurement until validated; sole tutors with too few leads likely prefer free app.
- Trigger: upcoming admissions cycle, ad spend, overload, multi-person handling, inconsistent records. Disqualify chronic unsolicited marketing, misleading placement practices, no owner champion, no stable published catalogue, unwilling to measure or consent, asking for unlawful data use, minors-first operation, or existing CRM solves pain adequately.
- Jobs-to-be-done: faster useful response, one trusted next action, consistent course facts, booked/attended demonstrations, clean payment ledger and measured work saved. Lead volume alone is not proof.

## Competitive intelligence (public vendor descriptions, not feature testing)

| Rival / substitute | Evidence and capabilities | Threat | Verification needed | Positioning response |
|---|---|---|---|---|
| WhatsApp Business App + Meta AI | Native messaging, support, FAQ, qualification, booking and Indian languages [S02] | Very high | country/account eligibility, future charges, record integrations | low-friction first-party workflow & evidence layer; do not sell basic chat |
| Meritto | admission CRM, web/WhatsApp bot, demo scheduling, scoring, payments, reports, integrations [S06] | High | quotes, SMB onboarding cost, current capabilities | start narrower/simpler adult institutes; integrate/export not rip-and-replace |
| LeadSquared | multi-centre admissions CRM, communications, central capture [S07] | High | quote and SMB suitability | owner-led onboarding and manual approval, no enterprise procurement promise |
| AdmitFlow | coaching admissions automation, fee follow-up, customized pricing [S08] | Very high | live demo, contracts, actual fees, adult segment fit | prove faster setup & pragmatic migration, only after pilots |
| Admitrix | lead pipeline, branches, fees, automation; advertised starting ₹6,000/mo [S09] | High | inclusions, taxes, channel fees and seat limits | transparent usage and small rollout; not price race |
| LeadSetu | coaching CRM with batches, instalment reminders and WhatsApp [S10] | High | live demo, cost, integration | workflow evidence and controlled agent; avoid unsupported claims |
| WATI | broad WhatsApp AI/messaging/inbox, Growth/Pro/Business tiers [S11] | High | current quote including credits, fees and onboarding | connect to admissions facts, do not duplicate generic broadcasts |
| Interakt | WhatsApp AI, CRM, marketing/support modules [S12] | High | latest local tariff, AI units, tax terms | narrow workflow and measurable pilot |
| AiSensy | broad WhatsApp automation; publishes updated India service rates [S13] | High | current total effective cost, provider margin | integrate verified workflow if needed, not speculative cheaper claim |
| Google Sheets / diary / Business app | existing low-cost manual status and quick replies | Highest practical substitute | per-inquiry hours, handoff errors, owner trust | CSV import/export; improve one process, avoid forced migration |
| Local agency & custom CRM | tailored, service-led implementation | medium | maintenance and handoff costs | repeatable onboarding with bounded support; owned data export |

Do not claim competitor features are absent unless tested. No fake comparison grid checkmarks, performance benchmarks or lower-price guarantees. Invite 3 owner-approved competitor demos, compare same use case (fee, next batch, demo, consent, staff takeover, export, reporting, failure behavior) using permitted accounts, ask quotes and record inclusion/exclusion. No scraping restricted data. Recheck every quarter.

## Opportunity sizing: bottom-up only
No authoritative estimate found for the number of independent adult Indian IT-training institutes fitting ICP. Avoid a fabricated market size. Build a deduplicated prospect ledger by city, branch, website and business eligibility; ask owner; count qualified opportunities. Do not count all MSME registrations. Illustrative planning:
- If 50 reachable, verified ICP accounts in Nashik/Pune and 10% activate, 5 customers × ₹2,999 average software fee = ₹14,995 MRR (before fees/taxes/cost).
- If 200 such accounts later and 10% activate, 20 × ₹2,999 = ₹59,980 MRR.
- If 1,000 genuine qualified reachable accounts nationally, 10% activate = 100 × ₹2,999 = ₹299,900 MRR.
These are conditional scenarios, not measured SAM/SOM, pipeline or forecasts. Count organizations (branches separately in plan), avoid franchise double counting, include reachable/qualified/paid funnel assumptions, measured CAC and retention. TAM formulation: count verified target category nationally × validated ARPA × 12. SAM subset by region/language/provider eligibility. SOM constrained by reachable founder/team bandwidth and conversion.

## India-specific challenges and product response

| Challenge | Design response | Validation |
|---|---|---|
| Price-sensitive SMB and existing free app | paid pilot with outcome report, clear usage caps, owner training | ask current spend and willingness to pay; invoice on time |
| Hinglish, Roman Marathi/Hindi, mixed script | language detection + answer in customer's language, exact entity extraction, no translation of names | native-speaker dataset; ambiguities prompt |
| Staff trust/control | manual handoff and draft-first; audit every proposed action | interview and UAT; time to stop bot |
| Mobile/small screens and intermittent networks | lightweight PWA-friendly responsive web (no offline PII cache); show reconnect, manual refresh | 360px Android slow network tests |
| Old spreadsheets and messy names | preview/dedupe/rollback import, export | import real anonymized samples with permission |
| Multiple branches, overlapping demos | per-branch permissions, atomic reservation and waitlist | race tests |
| UPI and fee records | provider checkout hosted; receipt/manual payment verification | reconciliation samples, no screenshot as proof |
| Template/consent/number onboarding | official connector, fail-closed, status and quota health | approved live credential gate |
| Vendor dependency and rules | channel-independent CRM, export, provider adapters, web first | simulate outages and loss of WhatsApp authorization |
| Unverified placement promises | published course data, no salary/placement guarantee logic, escalate | CCPA guidance review [S14], red-team suite |
| Privacy/child data | adult-first, minimal data, per-purpose consent, deletion and access controls | approved data map and counsel review [S15–S17] |
| Founder support capacity | fixed pilot scope, structured onboarding checklist, tiered support | record hours/client and churn reason |

## What can become defensible (not a moat today)
Consent-aware admissions data model; owner-approved multilingual course/branch fact schema; dependable transactional workflows; evaluation corpus built on synthetic/consented permitted data (not WhatsApp business data for general training); trusted audit and export; integration adapters; accumulated opt-in operational improvement evidence; local field service and onboarding. APIs/LLMs are commodities. No lock-in through withholding customer data. Measure time-to-value and retention before scaling.

## Stop / continue criteria (proposed)
Discovery: 15–20 interviews, ≥5 demonstrate recent measurable pain and owner access, ≥3 sign bounded pilot agreement. Pilot 30 days: baseline collected for ≥2 weeks or available agreed historical window; ≥3 paid or at least 2/3 willing to pay with specific price and date; critical factual/tenant/action violations 0 in evaluation and pilot; owner reports evidence-backed benefit, adequate support and cost; ≥80% eligible verified FAQs correct in early shadow test moving toward ≥95%; no spam complaints pattern or policy violations. No poor-fit customer pressure. If thresholds fail, iterate one variable or pivot after documenting evidence. Do not present these as proven benchmarks.
