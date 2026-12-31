# Thaiyal Kanakku (தையல் கணக்கு)

Offline-first, mobile-first, tablet-friendly order tracker for tailors and boutiques — bilingual in **Tamil and English**, encrypted locally on the device, with **no ads, no trackers, no data sales, and no payment processing**.

> The application name lives in one single config constant: [`src/config/app.ts`](src/config/app.ts) (`APP_CONFIG` / `APP_NAME` / `APP_NAME_TA`). Change it there to rename the app everywhere.

---

## Run Steps

```bash
npm install
npm run dev          # Local dev server with instant demo data
npm test             # Run unit, property-based, RBAC, sync & server tests
npm run build        # Type-check and production PWA build
npm run server       # Self-hostable E2EE sync & status-link server (port 8787)
```

Self-hosted single-container sync server:

```bash
docker compose up -d --build
```

Demo data loads automatically on first run: **3 workers, 60 customers, 120 orders across all stages, 1 active festival peak with overload days, linked alterations, outsourced embroidery/fall-pico jobs, ledger advances/balances, and explicitly fictional example price lists**.

---

## Tech Stack & Justification (Camera & Notifications)

**Choice:** Installable **Offline-First Progressive Web App (PWA)** — React 18, TypeScript, Vite, Tailwind CSS, `vite-plugin-pwa` (Workbox), Web Crypto API (AES-256-GCM + PBKDF2-SHA256), bundled `@fontsource/noto-sans-tamil` + `@fontsource/atkinson-hyperlegible`.

- **Why PWA first:** Zero Play Store friction on low-end shop Android phones and tablets, instant offline caching via Workbox, direct browser HarfBuzz Tamil Unicode shaping for **100% accurate Tamil slips/tags/bills** (PDF & thermal 58mm/80mm print stylesheets), and built-in Web Crypto without native binary bloat.
- **Camera trade-offs:** Uses `<input type="file" accept="image/*" capture="environment">` + HTML Canvas re-encoding to **strip EXIF/GPS metadata** before AES-GCM encrypted storage, plus native `FaceDetector` privacy warnings where supported (garments/cloth/design photos only).
- **Local notification trade-offs:** Web PWAs on Android Chrome support service-worker notifications when installed; however, **iOS Safari and aggressively killed background tabs have weaker scheduled local-alarm reliability than a native app**. Shops needing guaranteed background alarms can wrap this exact Vite build in Capacitor without changing domain code.

---

## Reusable Core Modules

No external khata or reminder repos were present in this repository, so both were built cleanly as reusable, dependency-light modules:

- [`src/modules/ledger/index.ts`](src/modules/ledger/index.ts) — Append-only integer-paise khata ledger (`₹1 = 100 paise`), reversing entries, order/customer statement reconciliation, daily cash book by payment mode.
- [`src/modules/reminders/index.ts`](src/modules/reminders/index.ts) — Polite messaging policy engine (quiet hours, daily per-customer cap, opt-out respect), bilingual template interpolation, `wa.me` & `sms:` click-to-chat builders, send log without message body storage, and off-by-default WhatsApp Business / TRAI DLT adapter stubs.

---

## Data Model Overview

All state (`AppState` in [`src/types/domain.ts`](src/types/domain.ts)) persists locally encrypted with **AES-256-GCM** inside IndexedDB (`src/lib/storage.ts`).

- **Customers** — Tamil & English names, optional phone, area, preferred language, groups (`regular`, `wedding`, `school`), family links, opt-out flag.
- **Measurement Profiles** — Versioned per person + garment template with `takenAt`, `takenBy`, explicit unit (`in` or `cm`), never overwritten; neutral side-by-side diff with unit conversion.
- **Orders & Custody Log** — Order #, tag #, garments, neckline/sleeve choices from editable templates, reference photos, linked alterations (`parentOrderId`, waived or charged), trial & delivery dates, capacity override reason, custody items received/returned with photos & tag numbers, stage history, delivery acknowledgement (tap or signature).
- **Ledger Entries** — Immutable integer-paise entries (`charge`, `advance`, `part_payment`, `balance`, `discount`, `waiver`, `refund`, `reversal`).
- **Price Lists & Quotes** — Dated versions keeping historical order prices intact; demo rates flagged `isFictionalExample: true`.
- **Workload, Trials, Festival Peaks, Outsourced Jobs, Piece Rates, Status Links, Audit Logs, Sync Events, Pilot Metrics.**

---

## Privacy & Security Design (DPDP Notice — Not Legal Advice)

- **Zero ads, zero third-party trackers, zero data sales.** CSP in `index.html` blocks arbitrary external origins.
- **Local encrypted storage:** AES-256-GCM via Web Crypto; optional PIN app lock (`PBKDF2` + constant-time SHA-256 verify); encrypted JSON backup & restore wizard; soft delete with undo for non-ledger data; one-tap full erasure.
- **Photo hygiene:** Canvas re-encode strips EXIF/GPS metadata; policy & `FaceDetector` guard warns staff to save only garment, cloth, and design photos (no customer faces or bodies). Design gallery requires explicit consent and hides all customer names.
- **Customer status links:** 256-bit CSPRNG URL-safe tokens stored hashed (`SHA-256`), expiring, revocable, rate-limited, served with `X-Robots-Tag: noindex, nofollow` and strict `Content-Security-Policy: default-src 'none'`.
- **RBAC & Sync:** `owner`, `cutter`, `tailor`, `helper` (limited views), `accountant` (read-only). Sync server (`server/index.mjs`) stores only opaque E2EE ciphertext envelopes.
- **Optional AI (OFF by default):** Treats register photos/text as untrusted (`<UNTRUSTED_DATA>` isolation + directive redaction), exposes outbound payload preview before sending, and never mutates the ledger or measurements without confirmation.

> **Disclaimer (Not Legal Advice):** The plain-language Tamil & English privacy notice is aligned with the principles of India's **Digital Personal Data Protection (DPDP) Act, 2023** and **DPDP Rules, 2025** (verified 2026-12-31; source: [MeitY / PIB](https://www.pib.gov.in/) and DPDP Rules phased enforcement — Rule 3 notice/consent, Rules 6–7 security safeguards, Rule 8 retention/erasure). Confirm specific shop obligations with a qualified legal advisor.

---

## Verified India GST & Messaging Guidance (Not Tax/Legal Advice)

**Thaiyal Kanakku is NOT accounting, GST, or tax software.** It provides simple bill/receipt formats and reminders only. All GST fields are optional, off by default, editable by the shop, and never hardcoded as tax rules.

- **GST (Verified 2026-12-31, CBIC / GST Council guidelines):**
  - Pure tailoring/stitching services on customer-supplied cloth (SAC 9988) generally attract **5% GST** (2.5% CGST + 2.5% SGST intra-state, 5% IGST inter-state) when registered.
  - Ready-made garments currently follow a value-based rate slab (**5%** up to ₹2,500 per piece; **18%** above ₹2,500 per piece on full value, per current CBIC summaries).
  - Aggregate turnover threshold for mandatory registration is generally **₹20 lakh** (₹10 lakh in specified special category states), with mandatory registration triggers for inter-state taxable supplies.
  - **Confirm current notifications, SAC/HSN classification, and registration status with a qualified Chartered Accountant.**
- **Commercial Messaging (Verified 2026-12-31):**
  - Default mode uses click-to-chat `wa.me` and `sms:` links from the shop's own phone — no bulk messaging provider.
  - Optional SMS APIs require **TRAI DLT** Principal Entity, Header, Content Template, and URL whitelisting under TCCCPR ([trai.gov.in](https://www.trai.gov.in/)).
  - Optional **WhatsApp Business API** does not use TRAI DLT, but requires Meta template approval, explicit opt-in consent, and clear opt-out mechanisms under Meta Business Policy and India's DPDP Act.

---

## Evaluation & Verification Status

### Verified Automatically in Code (`npm test` & `npm run build`)
- **Ledger correctness:** Property-based tests (`fast-check`, 100 runs) confirming customer statements always reconcile with sum of order balances, integer paise precision holds, reversals restore prior balances exactly, and daily cash books reverse accurately.
- **Security & RBAC:** Authorization matrix tests (100% pass across all 5 roles), unauthorized sync event rejection, idempotent sync replay, high-entropy status token generation, constant-time PIN verification, XSS escaping + CSP + `noindex` headers on status-link server, and AI prompt-injection delimiter isolation.
- **Core features:** Tamil/Tanglish/English phonetic search, Tamil & English spoken measurement parsing (including half/quarter words like `அரை`), measurement diff conversion, quiet hours/caps/opt-out enforcement, `wa.me`/`sms:`/`upi://pay` links, RFC 5545 `.ics` export, festival overload detection, capacity-safe date suggestion, and trial slot conflict avoidance.

### Field Evaluation Remaining (Requires Real Shops & Consent)
The built-in **Evaluation & Pilot Timing Log** inside Settings lets teams collect field data honestly:
- Reconstructing 2+ months of real shop notebooks (anonymized, with permission).
- Counter speed benchmarks (new order, repeat order, delivery) vs paper notebook across 5+ shops on low-end phones offline.
- Tamil voice entry accuracy in noisy shop floors & paper register extraction accuracy on real handwritten pages.
- 2-month live pilot across 3+ shops (tracking missed deliveries, "is it ready?" calls, balance disputes, satisfaction, and dropped features).
- Usability testing with 5+ tailors (including low-literacy/older users) and 10+ customers.

---

## Known Limitations

- Web PWA scheduled background notifications are less reliable on iOS Safari than native OS alarms.
- Face detection uses the native browser `FaceDetector` API where available; browsers lacking it show a manual privacy reminder instead of running a heavy ML bundle offline.
- Offline voice recognition depends on browser `SpeechRecognition` support (falls back cleanly to editable confirm-screen text or configured Bhashini / Sarvam AI adapters).
- Sync server uses a single-container JSONL + JSON file store (`DATA_DIR=/data`); for multi-shop SaaS deployments you should add TLS termination, backup rotation, and stronger auth.
- Note: A standalone `juice` design generation was skipped because the connected Juice account currently has `0` credits remaining; the UI uses a custom warm South-Indian craft design system (`#FAF7F2` parchment, `#8B2635` zari crimson, `#B47B2B` antique gold, `#2F6F4E` sage, bundled Noto Sans Tamil + Atkinson Hyperlegible).
