# ZipBi — Cafe & Restaurant Discovery Platform & Management Suite

> Modern, full-stack platform for cafe discovery and multi-tier business administration. Built with React 19, TypeScript, Vite, Tailwind CSS v4, and Supabase (PostgreSQL with Row-Level Security).

---

## 🌟 Overview

**ZipBi** is an end-to-end cafe and restaurant management and discovery ecosystem designed with three integrated portals:

1. **Public Discovery Directory (`/`)**: High-performance, consumer-facing cafe exploration experience featuring dynamic locality filtering, price tiers, interactive Google Maps routing, shop operating timings, and digital/PDF menu cards.
2. **Normal Admin Portal (`/admin/*`)**: Intuitive self-serve dashboard for business owners and managers. Features a 5-step guided onboarding wizard, autosaving drafts, structured menu builder, bulk text menu parser, Google Drive media integration, and real-time review feedback loops.
3. **Super Admin Command Center (`/super-admin/*`)**: Administrative control plane with real-time KPI metrics, pending review queues (Approve, Request Changes, Reject), admin team invitation management, platform activity audit logs, and permanent transactional deletion.

---

## 🏗️ Architecture & Technology Stack

| Layer | Technologies |
|---|---|
| **Frontend Framework** | [React 19](https://react.dev/), [TypeScript](https://www.typescriptlang.org/) |
| **Build Tool & Bundler** | [Vite 6+](https://vitejs.dev/) with SWC / Oxc |
| **Styling & Design System** | [Tailwind CSS v4](https://tailwindcss.com/), [Lucide React](https://lucide.dev/) icons |
| **State & Data Fetching** | [TanStack React Query](https://tanstack.com/query/latest) with custom broadcast sync channels |
| **Routing & Forms** | [React Router v7](https://reactrouter.com/), [React Hook Form](https://react-hook-form.com/), [Zod](https://zod.dev/) |
| **Mapping & Geospatial** | [Leaflet](https://leafletjs.com/), [React-Leaflet](https://react-leaflet.js.org/) |
| **Backend & Database** | [Supabase](https://supabase.com/) (PostgreSQL 15+, Supabase Auth, Row-Level Security, Database Triggers, PL/pgSQL Stored Procedures) |

---

## 📂 Project Directory Structure

```text
zipbi/
├── public/                 # Static public assets and brand icons
├── src/
│   ├── assets/             # Brand logos and illustration assets
│   ├── components/         # Shared reusable UI primitives & layout shells
│   │   ├── layout/         # PublicHeader, AdminHeader, Sidebar, Navigation
│   │   └── shared/         # Card, Modal, Badge, Button, ShopTimingsInput, etc.
│   ├── features/           # Domain-driven feature modules
│   │   ├── auth/           # Login, Password Reset, Accept Invite flows
│   │   ├── directory/      # Public Cafe Directory, Detail Modal, Menu Viewer
│   │   ├── normal-admin/   # 5-Step Business Wizard, My Listings, Profile
│   │   └── super-admin/    # Review Queue, Admin Team, Registry, Activity Logs
│   ├── lib/
│   │   ├── supabase/       # Supabase client, API client methods, mock fallbacks
│   │   └── utils/          # Formatting, Google Drive parser, validators, maps
│   ├── routes/             # App routing and Role-Based Route Guards
│   ├── types/              # Centralized TypeScript definitions & domain models
│   ├── App.tsx             # Root Application Component
│   ├── index.css           # Tailwind CSS directives & global animations
│   └── main.tsx            # Application entry point
├── supabase/
│   └── migrations/         # 12 Versioned SQL schema migrations
├── .env.example            # Environment variable template
├── .gitignore              # Git ignore configuration
├── package.json            # Dependencies and build scripts
├── tsconfig.json           # TypeScript configuration
└── vite.config.ts          # Vite configuration
```

---

## 🚀 Key Functional Modules

### 1. Public Cafe Directory
- **Strict Data Isolation**: Row-Level Security (RLS) ensures only approved, non-archived businesses are visible to visitors.
- **Rich Cafe Cards**: Displays cover photos, category badges, price tier labels (*Budget-friendly*, *Mid-range*, *Premium*, *Luxury*), localities, and formatted operating hours (e.g., `9:00 AM – 10:00 PM`).
- **Interactive Menu Viewer**: Seamlessly view category-wise dishes, prices, and dietary tags (Veg, Non-Veg, Egg, Vegan), or open embedded Google Drive PDF menu cards.

### 2. Normal Admin Portal
- **5-Step Onboarding Wizard**:
  - **Step 1: Business Details**: Name, category, price tier, contact number, and business bio.
  - **Step 2: Location & Address**: Street address, locality selector (supports custom localities), Google Maps link validator, and Leaflet pin selector.
  - **Step 3: Shop Timings**: Clean custom 12-hour / 24-hour time selector for general opening and closing hours.
  - **Step 4: Menu Setup**: Option A (category & item-by-item builder), Option B (bulk text auto-parser), or Option C (Google Drive PDF menu card link).
  - **Step 5: Media & Cover Photo**: Direct Google Drive sharing link parser with instant live image preview.
- **Autosave Drafts & Status Tracking**: Seamlessly save progress, resume drafts, and view admin reviewer feedback for any requested changes.

### 3. Super Admin Command Center
- **Executive Overview**: Real-time listing counters, pending review notifications, and team activity streams.
- **Review Queue**: Comprehensive review interface allowing Super Admins to approve businesses, request changes with mandatory feedback notes, or reject listings.
- **Admin Team Management**: Send secure email invitations, monitor invite acceptance statuses (`pending` -> `active`), and activate/deactivate accounts.
- **Permanent Business Deletion**: Transactional, hard-delete capability via `delete_business_permanently` RPC that securely cascades child records (`menu_categories`, `menu_items`, `feedback`, `media`), cleans storage references, unlinks logs, and records a permanent audit entry in `activity_logs`.
- **Immutable Activity Logs**: Complete audit trail tracking logins, submissions, approvals, rejections, invitations, and deletions.

---

## 🗄️ Database & Schema Migrations

The database is built on PostgreSQL with Supabase migrations located in `supabase/migrations/`:

| Migration | Purpose |
|---|---|
| `001_initial_schema.sql` | Base schema: `admins`, `businesses`, `menu_categories`, `menu_items`, `activity_logs`, RLS policies, and triggers |
| `002_seed_data.sql` | Initial seed dataset for development and preview |
| `003_performance_optimizations.sql` | Strategic B-tree indexes on lookup fields (`status`, `locality`, `created_by`, `business_id`) |
| `004_normal_admin_and_invitations.sql` | Normal Admin invitation tokens, accept invite workflows, and role permissions |
| `005_bootstrap_super_admin.sql` | Bootstrap initial Super Admin profile |
| `006_fix_auth_user_deletion_and_fkeys.sql` | Foreign key cascades and safe user deletion handlers |
| `007_sync_super_admin_and_triggers.sql` | Auto-sync between `auth.users` and `public.admins` |
| `008_admin_workflow_and_rls_fixes.sql` | RLS policy hardening for business submissions, draft saving, and reviews |
| `009_business_submission_enhancements.sql` | 4-tier price levels, custom localities, and Google Drive PDF menu card support |
| `010_reverification_and_review_enhancements.sql` | Resubmission workflow, feedback loop, and status transition audit logs |
| `011_add_shop_timings.sql` | General opening & closing hours column (`shop_timings`) and validation |
| `012_permanent_business_deletion.sql` | Transactional permanent business deletion function (`delete_business_permanently`) and audit logging |
| `013_media_storage_and_archival.sql` | Direct Supabase Storage buckets, storage RLS policies, WebP optimization variants, and Google Drive archival columns |

---

## 🛠️ Getting Started

### Prerequisites
- **Node.js**: v18.0.0 or higher
- **npm** / **yarn** / **pnpm**
- A **Supabase** project instance

### Installation & Local Setup

1. **Clone the repository**:
   ```bash
   git clone https://github.com/Amarnath2007/Project-Zipbi.git
   cd Project-Zipbi
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment Variables**:
   Copy `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Provide your Supabase credentials in `.env`:
   ```env
   VITE_SUPABASE_URL=https://your-project.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   VITE_ENABLE_MOCK_FALLBACK=false
   ```

4. **Run Database Migrations**:
   Execute the migration scripts in sequential order (`001` through `012`) in your Supabase project's **SQL Editor**.

5. **Start Development Server**:
   ```bash
   npm run dev
   ```
   Open [http://localhost:5173](http://localhost:5173) in your browser.

6. **Production Build**:
   ```bash
   npm run build
   ```
   Compiles optimized production assets to `dist/`.

---

## 🔒 Security & Data Integrity

- **Row-Level Security (RLS)** enabled across all sensitive database tables (`businesses`, `menu_categories`, `menu_items`, `admins`, `activity_logs`, `notifications`, `business_feedback`).
- **Role Isolation**: Strict separation of Super Admin (`super_admin`) and Normal Admin (`normal_admin`) privileges enforced both in client route guards and PostgreSQL functions (`SECURITY DEFINER`).
- **Sanitized Inputs**: Form validation powered by Zod and sanitized Google Drive URL transformers to prevent malicious file embeds.

---

## 📄 License

Proprietary — All rights reserved by **ZipBi**.
