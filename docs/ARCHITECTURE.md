# ZipBi System Architecture & Technical Specifications

This document outlines the architecture, data models, state machines, and security policies governing the ZipBi platform.

---

## 1. System Topology

```mermaid
flowchart TD
    subgraph Client["Frontend Application (React 19 + TypeScript + Vite)"]
        PublicApp["Public Cafe Directory (/)\nRead-only Explorer"]
        AdminApp["Normal Admin Portal (/admin/*)\nBusiness Wizard & Listings"]
        SuperApp["Super Admin Portal (/super-admin/*)\nReview Queue & Management"]
    end

    subgraph AuthLayer["Supabase Authentication"]
        AuthService["GoTrue Auth Service\n(Email/Password, Invites)"]
    end

    subgraph Database["Supabase PostgreSQL 15+"]
        AdminsTbl["public.admins\n(role, status, profile)"]
        BizTbl["public.businesses\n(name, category, price, timings, status)"]
        MenuCatTbl["public.menu_categories"]
        MenuItemsTbl["public.menu_items"]
        FeedbackTbl["public.business_feedback"]
        ActivityTbl["public.activity_logs"]
    end

    PublicApp -->|Public Queries (Approved Only)| BizTbl
    AdminApp -->|Authenticated Client| AuthService
    AdminApp -->|Own Listings CRUD| BizTbl
    SuperApp -->|Authenticated Client| AuthService
    SuperApp -->|Super Admin Stored Procedures| Database
```

---

## 2. Role-Based Access Control (RBAC)

| Capability | Public Visitor | Normal Admin | Super Admin |
|---|:---:|:---:|:---:|
| Browse Approved Listings | ✅ | ✅ | ✅ |
| View Draft / Pending / Archived Listings | ❌ | ✅ (Own Only) | ✅ (All) |
| Create / Edit Business Draft | ❌ | ✅ (Own Only) | ✅ (All) |
| Submit Business for Review | ❌ | ✅ (Own Only) | ✅ (All) |
| Approve / Reject / Request Changes | ❌ | ❌ | ✅ |
| Archive / Unarchive Listings | ❌ | ❌ | ✅ |
| Permanently Delete Business | ❌ | ❌ | ✅ |
| Invite Normal Admins | ❌ | ❌ | ✅ |
| View System Audit Logs | ❌ | ❌ | ✅ |

---

## 3. Business Lifecycle State Machine

```mermaid
stateDiagram-v2
    [*] --> draft: Admin creates business
    draft --> draft: Autosave progress
    draft --> submitted: Submit for review
    submitted --> under_review: Super Admin opens review
    under_review --> approved: Super Admin Approves
    under_review --> changes_requested: Super Admin Requests Changes
    under_review --> rejected: Super Admin Rejects
    changes_requested --> submitted: Normal Admin addresses feedback & resubmits
    approved --> archived: Super Admin archives
    archived --> approved: Super Admin restores
    any_state --> [*]: Super Admin Permanently Deletes
```

---

## 4. Key Database Functions & Stored Procedures

1. **`is_super_admin()`**:
   - `RETURNS boolean` (SECURITY DEFINER)
   - Checks if `auth.uid()` corresponds to an active admin record with `role = 'super_admin'`.

2. **`is_active_admin()`**:
   - `RETURNS boolean` (SECURITY DEFINER)
   - Verifies caller has an active admin record (`status = 'active'`).

3. **`submit_business(p_business_id UUID)`**:
   - Transitions a business from `draft` or `changes_requested` to `submitted`.
   - Records an immutable activity log entry.

4. **`delete_business_permanently(p_business_id UUID)`**:
   - Enforces caller is an active Super Admin.
   - Captures snapshot metadata of the business for audit integrity.
   - Deletes all child entities in a single atomic transaction:
     - `menu_items`
     - `menu_categories`
     - `business_feedback`
     - `notifications`
     - unlinks previous `activity_logs.business_id` (preserves historical logs)
     - deletes `businesses` row
   - Records `BUSINESS_DELETED` action in `public.activity_logs`.
