# React + TypeScript AdTech Conversion Funnel & S2S Tracking Starter

[![Live Demo](https://img.shields.io/badge/Live%20Demo-GitHub%20Pages-10b981?style=for-the-badge)](https://aleks-puzanov.github.io/react-ts-ad-tracking-starter/)
[![React 18](https://img.shields.io/badge/React-18-6366f1?style=for-the-badge)](https://react.dev/)
[![TypeScript Strict](https://img.shields.io/badge/TypeScript-Strict-3178c6?style=for-the-badge)](https://www.typescriptlang.org/)

A production-grade AdTech and performance marketing starter template built with **React 18**, **TypeScript (strict mode)**, **Vite**, **Tailwind CSS**, and **Lucide React**. Designed for high-spend paid acquisition funnels that require lossless attribution, GTM/GA4 Enhanced Conversions, Meta Pixel CAPI deduplication, and resilient Server-to-Server (S2S) Postbacks.

---

## Live Interactive Demo

**[Open Live Demo on GitHub Pages](https://aleks-puzanov.github.io/react-ts-ad-tracking-starter/)**

Use the built-in **AdTech Debug Console** at the bottom of the screen to:
1. Click **Simulate Paid Ad Click** to inject realistic `gclid`, `gbraid`, `wbraid`, `fbclid`, and `utm_*` parameters without reloading the page.
2. Walk through the 4-step conversion funnel and watch typed events stream into `window.dataLayer` and `window.fbq` in real time.
3. Inspect the generated **S2S Postback URL** and test the exponential backoff retry queue (`503 -> 200` recovery).

---

## Tracking Architecture

```text
Paid Ad Click (?utm_source=google&gclid=...&fbclid=...)
        │
        ▼
┌──────────────────────────────────────────────────────────┐
│  src/utils/adTracker.ts                                  │
│  - Auto-captures 9 ad parameters on bootstrap            │
│  - Dual persistence: localStorage + SameSite=Lax cookie  │
│  - Configurable TTL (default: 30 days)                   │
│  - Web Crypto SHA-256 PII hashing for Enhanced Conv.     │
└───────────────┬──────────────────────┬───────────────────┘
                │                      │
                ▼                      ▼
   ┌────────────────────────┐   ┌─────────────────────────┐
   │ window.dataLayer (GTM) │   │ window.fbq (Meta Pixel) │
   │ GA4 Enhanced Conv.     │   │ Shared eventID for CAPI │
   └────────────────────────┘   └─────────────────────────┘
                │
                ▼
┌──────────────────────────────────────────────────────────┐
│  src/utils/s2sPostback.ts                                │
│  - Builds signed S2S query URL (click_id, payout, etc.)  │
│  - Exponential backoff retry queue (up to 3 attempts)    │
│  - Safe Simulation Mode + Custom Live Endpoint toggle    │
└──────────────────────────────────────────────────────────┘
```

---

## Core Modules

### 1. Multi-Step Conversion Funnel (`src/components/ConversionFunnel.tsx`)
- **Step 1 - Configuration**: Offer & stack selector with live signal booster add-ons (`offer_selected`, `addon_toggled`).
- **Step 2 - Lead Qualification**: Spend bracket, active channels, attribution bottleneck, and rollout timeline with dynamic **Lead Score (0-100)** and payout tier multiplier (`lead_qualified`).
- **Step 3 - Lead Submission**: Strict client-side validation + live local **Web Crypto SHA-256** hashing of email and phone before emitting `generate_lead`.
- **Step 4 - Confirmation**: Attribution breakdown, transaction ID, S2S Postback delivery receipt, and one-click replay.

### 2. Persistent Ad Tracker (`src/utils/adTracker.ts`)
- Captures all 9 standard paid acquisition identifiers:
  - `utm_source`, `utm_medium`, `utm_campaign`, `utm_content`, `utm_term`
  - `gclid`, `gbraid`, `wbraid`, `fbclid`
- Persists attribution state across sessions in both `localStorage` and first-party cookies with automatic TTL expiration.
- Resolves primary `click_id` priority (`gclid > gbraid > wbraid > fbclid > generated`).
- Provides strongly typed `trackEvent()` with simultaneous dispatch to `window.dataLayer` and `window.fbq`.

### 3. S2S Postback Dispatcher (`src/utils/s2sPostback.ts`)
- Builds complete postback URLs containing `click_id`, `payout`, `currency`, `status`, `event_name`, `transaction_id`, `utm_source`, `utm_campaign`, and `ts`.
- Implements an asynchronous retry queue with exponential backoff (`400ms`, `800ms`, up to 3 attempts).
- Ships with **Safe Simulation Mode** enabled by default for zero-risk QA and portfolio demonstrations.

### 4. Built-In AdTech Debug Console (`src/components/AdTechDebugConsole.tsx`)
- Docked collapsible developer drawer showing:
  - Captured attribution table + storage/TTL telemetry
  - Live `window.dataLayer` & `window.fbq` JSON stream with copy-to-clipboard
  - S2S Postback URL inspector, custom endpoint override, and retry simulation button

---

## Local Development

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
npm run preview
```

---

## Automated Deployment

This repository includes `.github/workflows/deploy.yml` configured for **GitHub Pages** via GitHub Actions (`base: '/react-ts-ad-tracking-starter/'` in `vite.config.ts`). Every push to `main` automatically type-checks, builds, and deploys the static bundle.

---

## Author

Built by **Aleks Puzanov** - Founder & Architect @ApexSmartCorp
