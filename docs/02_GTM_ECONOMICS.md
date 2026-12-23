# 02 — Go-to-market, commercial model and field research

## Offer and brand
Working brand: ORVEX Admissions OS (verify trademark/domain). Sell “Every enquiry has a next action” rather than “AI replaces human staff”. Customer buys lower enquiry leakage, accurate information, reliable follow-up and a record of admissions. Counsellors still make nuanced, placement, refund and career claims decisions. Service-assisted onboarding first, subscription software after proof. Landing page targets adult IT institutes only.

### Positioning statement
For independent career-skills institutes with enquiry overload and scattered admissions records, ORVEX is a controlled admissions operations workspace that connects enquiries to verified courses, counselling and admissions; unlike a generic chat automation setup, it combines actionable business records, staff control and evidence of outcomes. This is positioning to test, not a superiority claim.

## Public prospect research shortlist (not clients; no outreach done)
The following published sites advertise relevant training/demo/admission activities. They are discovery leads, not confirmed pain, eligibility, buying intent or endorsements.

| Organization / city | Public evidence | Discovery angle | Public source |
|---|---|---|---|
| SCOPE / Nashik Satpur & Govind Nagar | Full-stack, AI/data, courses, counselling and demo pages | multi-branch routing, demos; decision-maker and incumbent tools | [Website](https://scope.org.in/locations/nashik) [S18] |
| G-TEC JAINx Nashik | Java/Python, data and other professional courses | varied catalogue and batch routing | [Website](https://nashik.gtecjainxeducation.com/) [S19] |
| TechnoKraft Training & Solution / Nashik | published SAP, full stack, analytics training | enquiry to counsellor/demo | [Website](https://tts.net.in/) [S20] |
| Advanto Software / Pune | full stack, testing, Python and data courses | branch/course lead handling; existing tools and permissions | [Website](https://advantoinfotech.in/) [S21] |
| TechSummitTrainers / Pune | published multi-track IT courses and hybrid offerings | mode/batch availability and qualifying enquiries | [Website](https://techsummittrainers.com/it-courses-aundh) [S22] |

Start with founder-accessible Nashik owners; Pune after 3 useful conversations. Add 15–30 organizations using official contact pages/directories, dedupe by owning business, verify adult-focused segment and current contact route. Do not extract personal emails/phone lists, impersonate a student, or send unsolicited WhatsApp campaigns. Public business contact does not equal WhatsApp consent. Use official contact form, permitted email/phone or in-person meeting; one respectful follow-up if appropriate, stop on opt-out. No claims about vendor course success or placements.

### Prospect tracking CSV (local private file, not public product)
organization, city, branch_count_verified, official_url, buyer_role, contact_channel, source_date, incumbent_tool, adult_only_fit, monthly_unique_inquiries_est_or_measured, pain_example, owner_permission, interview_date, qualification_score, next_action, status, consent_basis, opt_out. Avoid customer personal data in sales ledger; keep official organization contact only.

## Discovery interview script (20–30 min)
Do not pitch first. Ask for recent events, count, workflow and consequences; distinguish estimates vs evidence.
1. How many inbound unique inquiries did you receive last 30 days, across which channels? Could you show anonymized counts?
2. Who responds at 10am, during classes, evenings, weekends? What happens after a missed message?
3. Walk through the last 5 enquiries: how did status, next action, course/fee and demo get recorded?
4. Last specific lead you think was missed. When? What was lost, and how do you know?
5. What questions recur? Are prices, discounts, batches, eligibility, refund policy and placement assistance approved in writing?
6. Current software/WhatsApp provider and bill? Staff seats, implementation, renewal/lock-in? What works well? What is painful?
7. How do you track demo attendance, application and fee receipt? Any double bookings or unresolved records?
8. Which messages have explicit consent? How do customers decline? Are leads adults? How are minors handled?
9. Who may edit fees, decide discount, send payment link, export records, approve AI messages?
10. If existing tool solves this, why change? Which system must remain source of truth?
11. What daily metrics matter? What would a useful 30-day improvement look like? What can you measure now?
12. Would you schedule an owner-approved 30-day paid pilot if it works against agreed metrics? Which amount, scope and date? Would you pay setup? What concerns?
13. Can owner designate one champion and spend 30 minutes onboarding, plus weekly 15 minutes? Can they permit anonymized aggregate measurement?
14. What would make them stop using it? What support/uptime do they expect?
15. Ask a referral only after useful outcome; permission first.

Scoring 0–2 each: concrete pain, measurable volume, owner authority, workflow repeatability, ready catalogue, willingness to pay, permission/data readiness. ≥10/14 and no disqualifier -> pilot candidate. Keep actual quotes and raw notes privately with permission. Do not turn interview estimates into published market facts.

### First outreach (English/Hinglish; customize)
“Hi, I'm Naeem from ORVEX, a software engineer researching how local IT institutes manage enquiries and demo bookings. I'm speaking with owners to understand their current process; I am not asking for student data. Could I request 15 minutes to learn how your admissions team handles missed follow-ups? If there is a clear problem we can show a small, opt-in pilot. No obligation.” For permission-based follow-up one short message, no repeated outreach.

## Pilot design
- Scope: one branch, 1–3 staff, 2–5 courses, one demo resource, first-party web inbox or approved business-owned messaging connector, 30 days max; no bulk marketing, student minors, autonomous discounts or live payment collection unless separately approved. Agree baseline and test scenarios. Written DPA/service agreement, support hours, access ownership, unsubscribe and exit/export plan; owner controls number and credentials.
- Onboarding: owner identity and company details; roles/MFA; approved course catalogue and claims; set IST schedule; permitted contact data import dry run; configure channel in sandbox; assign tasks; test with synthetic leads, rollback and kill switch; shadow mode days 1–7; approve eligible guarded automation after quality sign-off; weekly review.
- Baseline: last 14–30 days comparable hours/campaign mix; unique eligible inquiries, response times, booked/attended demos, qualified leads, actual admissions/collected values and staff work minutes. If inaccessible, instrument first two weeks rather than invent baseline. Track season/campaign and sample size.
- Outcomes: median/p90 first useful response (human or grounded automated answer, excluding auto-ack), qualified-to-demo, demo show rate, paid enrollments (reconciled), overdue task reduction, satisfied/opt-out rate, per-tenant COGS, human override/unsafe blocked requests, support hours. Report absolute numerator/denominator and comparison; no causality claim without controlled design.
- Attributed revenue: state rule in docs/04; payment received net refunds, explicit linked source, do not credit unassisted entire sale or double count. Include assisted revenue separately from incremental estimate. Never estimate conversion revenue from unconfirmed lead.
- End pilot: owner review with examples, agreed price, actual invoice, data export and deletion if exit. Ask reference with explicit approval; no fake testimonials. Do not keep sending after cancellation.

## Pricing hypothesis (software only, before applicable taxes, not guaranteed)
Prefer flat seat/branch tier with transparently capped metered usage; Meta/BSP fees passed through directly to business-owned account where possible, not disguised as unlimited AI. Set limits from measured unit costs. Owner-configurable hard spending cap; no unapproved auto-overages.

| Tier | Test monthly fee | Seats / branches | Included agent drafted/answered turns | Cap behavior |
|---|---:|---|---:|---|
| Starter | ₹1,499 | 2 / 1 | 500 | stop AI, manual inbox remains; owner top-up only after approval |
| Growth | ₹2,999 | 5 / 1 | 2,000 | booking, reminders, metrics; same hard cap |
| Business | ₹5,999 | 10 / 3 | 5,000 | additional branch workflow, export, opt-in integrations; verify support cost |

A turn is one AI generation request serving an end-user message; retries for provider failures do not consume included turn twice. Embeddings and background evaluation counted internally, not separately billed until disclosed. Client payment provider fees, channel fees, taxes/addons separately itemized. Do not expose all three tiers until maintenance/support economics verified. Start one Growth-design pilot at ₹2,999 target or smaller paid pilot ₹999 credited on first renewal; pricing hypotheses only, no hidden auto renewal. Consider optional setup ₹2,000–₹5,000 (after owner-approved scoped work); don't charge until written agreement. No refund/promise automated by LLM.

### Unit economics: reproducible assumptions, not market-price claim

Use Meta current rate card [S04] and reported 1 Oct 2026 India rates [S23] as a historical input: service beyond first 1,000 eligible delivered messages per number/month ₹0.115; utility/auth ₹0.115; marketing ₹0.8631. Templates, free entry windows, BSP fees, taxes, account status and future pricing vary; recheck actual bill. Do not classify re-engagement as utility just to lower cost.

Example Growth tenant: 1,500 eligible service messages + 200 utility + 50 marketing. Approx Meta = 500×0.115 + 200×0.115 + 50×0.8631 = ₹123.655 (~₹124) before other fees/taxes, assuming no other free window/tiers. 2k AI turns × illustrative ₹0.20 fully allocated/turn = ₹400. Infrastructure allocation ₹200; support 1 hour × founder time ₹400; misc/payment fees assumption ₹100. Combined variable/direct cost ~₹1,224 if ORVEX covers messaging; contribution ~₹1,775 (59.2% of ₹2,999) before CAC, fixed overhead, tax and owner salary. If channel directly billed, separately show channel cost to customer, ORVEX direct cost ~₹1,100. Stress: 2× model usage, support 3h, provider markup: contribution may fall below target or negative. Cap, optimize deterministic answers and adjust plan after measured use.
- AI cost formula in paise: ((input_tokens×input_USD_per_1M + output_tokens×output_USD_per_1M + cached_tokens×cached_rate)/1e6)×actual INR/USD×100 + provider features. Version rates by model/effective date; use measured token counts, not a universal per-message price. Avoid double count cached tokens. Embedding and evaluation separate.
- MRR = active paying org monthly recurring software fees; exclude setup, tax, pass-through. ARR run-rate = MRR×12, not signed turnover. Gross/contribution margin = (revenue net discounts – directly attributable delivery/support cost)/revenue. CAC = attributable outreach/travel/demo/founder sales time ÷ new paid clients. Simple payback months = CAC/monthly contribution if positive. Don't invent churn/LTV before cohorts.
- 5×₹2,999 = ₹14,995 monthly software; 20× = ₹59,980; 50× = ₹149,950. These are scenarios, not guarantees. At 50 accounts, one hour/client/month is 50 hours of support plus sales/development; staff need, not just server scaling.
- Suggested 90-day expense ceiling for founder to approve: domain/hosting/testing ₹3–5k, model/testing ₹1–3k, local travel ₹2–4k, contingency ₹3k; no paid ads or enterprise annual commitment until pilots, no spend undertaken here. Actual providers and cloud costs quote before purchase.

## Sales stages and cadences
Lead identified -> discovery scheduled -> qualified -> demo -> pilot agreed -> onboarding -> active pilot -> paid -> renewal/lost. Owner of each step and next action. 15 owner interviews in first 2 weeks; 3 bounded pilots; 3–5 paid after useful outcomes as aspirational gate, not promise. First 90 days focus local, not nationwide. Offer product walkthrough with a fictional institute, then actual private setup; never use real prospect branding/data without approval. Keep founder job prep compatible; allocate ~10 hours/week engineering + field calls; adjust based on commitments.

## Pilot agreement outline (not legal template)
Scope and exclusions; data roles and subprocessors; purpose/retention/deletion/export; consent/channel/TOS obligations; owners/revocation; support hours and incident contact; usage limits/costs/taxes; pilot expiry/payment terms; approval of public claims and references; data export fallback; termination and no automatic marketing. Obtain qualified India legal/tax review before actual contract.
