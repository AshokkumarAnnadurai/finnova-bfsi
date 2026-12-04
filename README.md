# FinNova — Enterprise AI-Powered BFSI Platform (DEMO)

> **Stakeholder Demonstration Prototype Notice:** FinNova is a development prototype and stakeholder demonstration platform. All customer profiles, bank accounts, transactions, loan applications, insurance policies, claims, and compliance alerts use fictional simulated data. It does not connect to real banking networks, payment processors, or regulatory screening services.

## Technology Stack

- **Frontend:** React 19, TypeScript, Tailwind CSS v4, Lucide React, Recharts, React Router, Firebase Web SDK
- **Backend:** Node.js, Express, TypeScript, Zod validation, JWT session auth, Firebase Admin SDK, `@google/genai` (Gemini API)
- **Database & Rules:** Cloud Firestore ready (`firestore.rules`, `firestore.indexes.json`) with automatic persistent local JSON datastore (`server/data/db.json`) for zero-config DEMO runs.

## Seeded Demo Dataset

- **100** Fictional Customers (Retail, HNI, SME, Corporate)
- **120** Bank Accounts (Savings, Current, Fixed Deposit, Recurring Deposit)
- **250** Transactions (Deposit, Withdrawal, NEFT, RTGS, IMPS, UPI, Card Payment)
- **40** Loan Applications + generated repayment schedules
- **30** Insurance Policies + **15** Insurance Claims
- **32** Payment Records (History, Requests, Scheduled, Recurring, Failed)
- **25** Compliance Cases & AML Alerts
- **50** Notifications & Audit Logs
- **7** Role-Based Demo User Profiles

## Running Locally

1. Install dependencies (if not already installed):
   ```bash
   npm install && npm --prefix server install && npm --prefix client install
   ```
2. Optional: Copy `.env.example` to `.env` and add `GEMINI_API_KEY` and/or Firebase credentials. Without `.env`, FinNova runs in full persistent local DEMO mode with grounded server-side FinNova AI analytics.
3. Start both backend (`:4000`) and frontend (`:5173`):
   ```bash
   npm run dev
   ```
4. Build for production:
   ```bash
   npm run build
   ```
