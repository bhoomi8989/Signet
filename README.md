# Signet — OfferTrust Portal

> **Sealed. Verified. Trusted.**  
> *OfferTrust: A Transparent and Verified Recruitment Offer Portal.*

Signet is a full-stack cryptographic recruitment offer notary and verification platform designed to eliminate forged offer letters, hidden multiple-offer conflicts, and opaque compensation practices across campus placement cells, corporate HR teams, and candidates—while keeping private salary details strictly under candidate consent.

---

## Problem Statement

Campus and early-career hiring suffers from a three-sided trust deficit:
1. **Fake & Altered Offer Letters**: Unverified PDFs are easily forged or tampered with, making it hard for placement cells and background checkers to verify authenticity without calling HR manually.
2. **Offer Reneging & Undisclosed Competing Offers**: Candidates sometimes juggle undisclosed offers, while recruiters lack a privacy-preserving way to request proof of competing offers without violating candidate confidentiality.
3. **Lack of Compensation Transparency & Accountability**: Students struggle to compare true fixed vs. variable in-hand pay across roles, and fraudulent recruiters or agencies face no unified, due-process accountability across institutions.

---

## Solution Overview

Signet solves all three challenges with a **notary-grade verification vault** combining cryptographic provenance, pure-JS document OCR, consent-gated sharing, and transparent governance:
- **Official Cryptographic Issuance**: Approved HR recruiters issue official offer PDFs embedded with a scannable **QR code**, unique Offer ID (`SG-YYYY-XXXXXX`), **SHA-256** document fingerprint, **RSA-2048** digital signature, and an immutable block on Signet's **hash-chained public ledger**.
- **OCR Intake + 4-Way Duplicate & Fraud Risk Scoring**: Candidate-uploaded PDFs/images are checked for valid magic bytes, parsed via pure-JS OCR (`pdf-parse` + `tesseract.js`), tested across 4 duplicate dimensions (file hash, candidate+company+role, CTC similarity, timeline), and scored (`0–100`) by rule-based + optional Gemini/Anthropic AI analysis.
- **Granular Consent Vault**: Candidates control visibility per offer (`All Verified HR`, `Specific Company Only`, or `Private`) and field-level permissions (`existence`, `company`, `role`, `CTC breakdown`), respond to HR consent requests, and revoke access anytime.
- **Zero-PII Public Verifier**: Anyone can verify an Offer ID or QR code on `/verify` and inspect the authenticity certificate, RSA signature, and ledger block without ever seeing salary or personal candidate data.
- **Accountable Fraud, Blacklist & Appeal Governance**: Any logged-in role can file encrypted fraud reports. Platform Admins investigate unified case dossiers, issue **Verified-Fraud + evidence-gated** blacklists, maintain a public-safe registry, and adjudicate due-process appeals—with every action recorded in a SHA-256 hash-chained audit trail.

---

## System Architecture

```mermaid
flowchart TB
    subgraph Client["Frontend (/client — React 19 + Vite + Tailwind CSS v4)"]
        PUB["Public Pages<br/>Landing · /verify · /ledger · /appeal"]
        CAND["Candidate Portal<br/>Vault · OCR Upload · Consent · Compare"]
        HR["HR & Company Admin<br/>Queue · Issue PDF+QR · Bulk CSV · Records"]
        ADM["Platform Admin & Analytics<br/>Transparency · Fraud Cases · Blacklist · Audit"]
    end

    subgraph API["Backend API (/server — Express + TypeScript MVC)"]
        AUTH["Auth & RBAC Middleware<br/>JWT · bcrypt · Blacklist Check · Rate Limit"]
        OCR["OCR & Fraud Engine<br/>pdf-parse · tesseract.js · 4-Way Dup · Gemini/Rule"]
        CRYPTO["Notary Crypto & PDF Service<br/>RSA-2048 Sign · AES-256-GCM Vault · PDFKit + QR"]
        CHAIN["Integrity Chains<br/>Hash-Chained Ledger · Hash-Chained Audit Log"]
        CRON["Cron Scheduler<br/>Auto-Expire Outdated Offers"]
    end

    subgraph Storage["Persistence & Encrypted Vault"]
        MONGO[("MongoDB Atlas<br/>(or mongodb-memory-server fallback)")]
        DISK["Encrypted File Vault<br/>Outside Public Webroot"]
    end

    Client -->|Bearer JWT + REST JSON / Multipart| AUTH
    AUTH --> OCR
    AUTH --> CRYPTO
    AUTH --> CHAIN
    CRON --> MONGO
    OCR --> MONGO
    CRYPTO --> MONGO
    CRYPTO --> DISK
    CHAIN --> MONGO
```

---

## Feature List Mapped to the Problem Statement

| Problem Challenge | Signet Feature & Implementation |
|---|---|
| Forged / tampered offer letters | **RSA-2048 Digital Signatures**, SHA-256 document hashing, PDFKit official certificates with embedded QR codes, and **Public Offer Verifier** (`/verify/:offerId`) |
| Duplicate or altered candidate uploads | **Magic-Byte Upload Guard**, pure-JS **OCR Auto-Fill**, **4-Way Duplicate Detection**, and **0–100 Fraud Risk Scoring** before HR verification |
| Competing offer verification vs. privacy | **Granular Consent Vault** (All Verified HR / Specific Company / Private), **HR Check Candidate Offers**, and auditable **Consent Request / Approve / Deny / Revoke** workflow |
| Confusing CTC vs. actual take-home pay | **Side-by-Side Offer Comparison** (`/candidate/compare`) computing estimated annual/monthly in-hand pay, fixed vs. variable split, and Best Value highlight |
| Opaque hiring market data | **Transparency Dashboard** (`/transparency`) with Recharts analytics and **k-anonymity (`n >= 3`)** role benchmarks (`"Not enough data to protect privacy"` below threshold) |
| Rogue recruiters / fraudulent entities | **Fraud Reporting** (`/fraud-reports`), **5-Stage Case Investigation Workbench**, **Evidence-Gated Blacklist**, **Public-Safe Registry**, **Appeals & Reversal** (`/appeal`), and **Decisions Log** |
| Tamper-evident compliance | **SHA-256 Hash-Chained Ledger Explorer** (`/ledger`) + **Hash-Chained Audit Trail** with `"Audit integrity: OK"` live cryptographic verifier |

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite 8, Tailwind CSS v4 (custom Parchment & Candlelit dark theme tokens), React Router v7, Recharts, Framer Motion, Lucide React, React Hot Toast
- **Backend**: Node.js, Express 4, TypeScript (`tsx`), Zod validation, Helmet, CORS, Express Rate Limit, Node-Cron
- **Database**: MongoDB with Mongoose 9 + automatic `mongodb-memory-server` fallback for zero-config local execution
- **Security & Cryptography**: JWT (`jsonwebtoken`), `bcryptjs`, Node `crypto` (RSA-2048-SHA256 signatures, AES-256-GCM file encryption, SHA-256 hash chaining), magic-byte validation, NoSQL key sanitization
- **Document & AI Pipeline**: `pdfkit`, `qrcode`, `pdf-parse`, `tesseract.js`, `csv-parse`, optional `@google/genai` (Gemini) / Anthropic fraud analysis with deterministic rule-based fallback

---

## Local Setup Steps

### Prerequisites
- Node.js `v20+` and npm `v10+`
- Optional: a **MongoDB Atlas** connection string (if omitted, Signet automatically launches an in-memory MongoDB server and seeds realistic demo data on startup).

### 1. Install Dependencies & Configure Environment
```bash
git clone <your-repo-url>
cd signet-offertrust
npm install
cp .env.example .env
```

### 2. Run Locally with One Command
```bash
npm run dev
```
This launches both:
- **Frontend (Vite)**: `http://localhost:3000`
- **Backend (Express API)**: `http://localhost:5001` (proxied automatically via `/api`)

### Useful Scripts
- `npm run dev` — Start both `/server` and `/client` concurrently
- `npm run build` — Production build of `/client` into `/dist`
- `npm run start` — Serve production Express API (and `/dist` if present) on port `3000`
- `npm run seed` — Manually seed / reset demo data into MongoDB
- `npm run lint` — Run TypeScript typechecking (`tsc --noEmit`)
- `npm run test:api` — Execute the 18-suite end-to-end API integration test harness

---

## Demo Credentials

All seeded demo accounts use password **`Demo@123`** (and can be clicked directly from the **Quick Demo Login** grid on `/login`):

| Role | Email | Password | Portal Highlights |
|---|---|---|---|
| **Candidate** | `candidate@demo.com` | `Demo@123` | Aarav Mehta — view offers, OCR upload, consent vault, compare CTC |
| **HR Recruiter** | `hr@demo.com` | `Demo@123` | Ananya Verma (Apex Cloud Systems) — verification queue, issue PDF+QR, candidate offer checks |
| **Company Admin** | `company@demo.com` | `Demo@123` | Rohan Malhotra (Apex Cloud Systems) — verify company profile, approve HR, bulk CSV issue |
| **Platform Admin** | `admin@demo.com` | `Demo@123` | Dr. Kavita Rao (Placement Coordinator) — analytics, fraud cases, blacklists, appeals, integrity checks |

Sample seeded Offer ID for instant public checks on `/verify`: **`SG-2026-0003E8`**

---

## MongoDB Atlas Setup Instructions

1. Create a free M0 cluster in [MongoDB Atlas](https://www.mongodb.com/atlas).
2. Under **Database Access**, create a database user with `readWrite` permissions.
3. Under **Network Access**, allow your Render outbound IPs (or `0.0.0.0/0` for serverless/PaaS deployments).
4. Copy the SRV connection string (`mongodb+srv://<user>:<password>@<cluster>.mongodb.net/signet?retryWrites=true&w=majority`).
5. Set `MONGODB_URI` in `/server/.env` (or Render Environment Variables). Leave blank locally if you prefer automatic `mongodb-memory-server` fallback.

---

## Deployment Configuration (Vercel + Render)

### Backend on Render (`/server` via `render.yaml`)
1. Connect your repository in Render using **New Blueprint** (`render.yaml` is at repo root).
2. Set environment variables (`server/.env.example`):
   - `MONGODB_URI` (MongoDB Atlas URI)
   - `CLIENT_URL` & `CORS_ORIGINS` (your Vercel domain, e.g. `https://signet-offertrust.vercel.app`)
   - `JWT_SECRET` & `ENCRYPTION_KEY` (auto-generated by `render.yaml`)
   - Optional: `GEMINI_API_KEY` or `ANTHROPIC_API_KEY`
3. Render monitors **`GET /health`** (returns `{ success: true, status: "ok", dbConnected, rsaKeyId, ... }`).

### Frontend on Vercel (`/client` via `client/vercel.json`)
1. Import the project into Vercel with Root Directory set to **`client`** (using `client/vercel.json` SPA rewrites).
2. Set environment variable (`client/.env.example`):
   - `VITE_API_URL=https://<your-render-service>.onrender.com`
3. Deploy — all React Router paths (`/verify/:id`, `/ledger`, `/appeal`, `/candidate/*`, `/hr/*`, `/company/*`, `/admin/*`) rewrite cleanly to `index.html`.

---

## Screenshots & Portal Showcase

- **Notarized Landing & Sealed Envelope**: Interactive wax-seal envelope reveal, instant Offer ID verifier, role entry cards, and Candlelit Dark Mode toggle (`/`).
- **Public Verification Certificate & Ledger Explorer**: Aged parchment certificate with animated wax stamp, RSA-2048 signature verification, and SHA-256 linked block explorer (`/verify`, `/ledger`).
- **Candidate Vault & CTC Intelligence**: Drag-and-drop OCR offer upload, 4-way duplicate & fraud risk feedback, per-offer consent switches, and Recharts in-hand salary comparison (`/candidate/*`).
- **HR & Company Admin Console**: Side-by-side verification queue, live vintage offer certificate preview + PDFKit/QR download, candidate competing-offer checker, and CSV bulk issuer (`/hr/*`, `/company/*`).
- **Transparency, Fraud Workbench & Blacklist Governance**: K-anonymous Recharts benchmarks (`n >= 3`), 5-stage fraud investigation case view, Verified-Fraud-gated blacklisting, due-process appeals (`/appeal`), and hash-chained Decisions Log (`/transparency`, `/admin/*`).

---

## Judging Criteria Mapping

| Judging Criterion | How Signet Addresses It |
|---|---|
| **Problem Understanding** | Targets every side of OfferTrust: employers verifying authenticity & competing offers, candidates protecting salary privacy & decoding CTC, and placement cells enforcing institutional accountability. |
| **Functionality** | End-to-end working workflows across 4 roles with real file encryption, PDF+QR generation, OCR extraction, consent requests, status lifecycle tracking, CSV/PDF exports, fraud investigations, blacklists, and appeals. |
| **AI Tools & Tech Stack** | Pure-JS OCR (`pdf-parse` + `tesseract.js`) paired with optional Gemini (`@google/genai`) / Anthropic fraud risk analysis and deterministic fallback; modern React 19 + Tailwind v4 + Express + TypeScript + Mongoose stack. |
| **Features & Innovation** | Vintage notary UX paired with RSA-2048 signatures, dual SHA-256 hash chains (Public Ledger + Audit Log), k-anonymous (`n >= 3`) salary benchmarks, 4-way duplicate matching, and evidence-gated blacklists with appeal reversal. |
| **Implementation** | Clean MVC backend architecture, strict TypeScript (`tsc --noEmit` passing), Zod schema validation, AES-256-GCM storage outside webroot, in-memory JWT sessions, Recharts visualizations, and 18 passing automated integration test suites. |
