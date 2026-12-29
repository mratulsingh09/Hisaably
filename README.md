# Hisaably

Smart expense and subscription manager with group bill splitting, built with an Obsidian fintech UI.

## Tech Stack
- **Frontend**: React 19, Vite, TypeScript (strict), Tailwind CSS v4, Axios, Lucide Icons
- **Backend**: Node.js LTS, Express 5, TypeScript (strict), MySQL 8.4 (`mysql2`), JWT + `bcryptjs`, `node-cron`, Zod
- **Shared**: `/shared/types.ts`

## Architecture

```mermaid
flowchart LR
  UI["React + Vite Frontend\n(Obsidian UI)"] -->|Axios + JWT| API["Express 5 API\n(Zod + authMiddleware)"]
  API -->|mysql2 Pool| DB[("MySQL 8.4\nhisaably")]
  CRON["node-cron\n(0 0 * * * Asia/Kolkata)"] -->|Auto-log renewals| DB
```

## Project Structure

```text
Hisaably/
├── backend/
│   ├── config/
│   │   ├── db.ts                # MySQL connection pool
│   │   └── schema.sql           # Database & table definitions
│   ├── jobs/
│   │   └── renewalCron.ts       # Startup catch-up + midnight IST renewal job
│   ├── middleware/
│   │   └── auth.ts              # JWT verification middleware
│   ├── routes/
│   │   ├── auth.ts              # Register, login, /me
│   │   ├── budgets.ts           # Category budgets joined with monthly spend
│   │   ├── expenses.ts          # Expense CRUD + streaming CSV export
│   │   ├── groups.ts            # Groups, equal/exact splits, settle shares
│   │   └── subscriptions.ts     # Subscription CRUD + pause/resume
│   ├── utils/
│   │   ├── __tests__/utils.test.ts
│   │   ├── csv.ts               # CSV & formula-injection escaping
│   │   ├── dates.ts             # IST dates & billing_day month-end clamping
│   │   ├── money.ts             # Integer paise arithmetic & equal split rounding
│   │   └── simplifyDebt.ts      # Greedy debt simplification
│   ├── .env.example
│   ├── seed.ts                  # Demo users, expenses, budgets, subscriptions, group
│   └── server.ts
├── frontend/
│   └── src/
│       ├── components/          # Layout, Skeleton, EmptyState
│       ├── context/             # AuthContext, ToastContext
│       ├── lib/                 # api.ts (Axios JWT interceptor), format.ts (en-IN ₹)
│       └── pages/               # Login, Register, Overview, Transactions, Subscriptions, Groups
└── shared/
    └── types.ts                 # Shared TypeScript interfaces
```

## Setup

### 1. Database
Run [`backend/config/schema.sql`](backend/config/schema.sql) in MySQL 8.4.

### 2. Backend
```bash
cd backend
cp .env.example .env
# Edit .env with your MySQL credentials and JWT_SECRET
npm install
npm run seed   # Optional demo data (aarav@example.com / password123)
npm run dev
```

Run unit tests:
```bash
cd backend
npm test
```

### 3. Frontend
```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.
