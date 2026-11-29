# ZipBi – Supabase Auth & Resend Custom SMTP Setup Guide

This guide walks you through configuring **Resend** as the **Custom SMTP Provider** for Supabase Auth in ZipBi, deploying the `invite-admin` Edge Function, and configuring the branded email templates.

---

## 1. Resend Account & API Key Preparation

1. Log into your [Resend Dashboard](https://resend.com/overview).
2. Navigate to **API Keys** and click **Create API Key**:
   - **Name**: `ZipBi Supabase SMTP`
   - **Permission**: `Full access` or `Sending access`
   - **Domain**: Select your domain (or `All domains` if testing).
3. Copy the generated key (starts with `re_...`).
   > ⚠️ **Security Warning**: Keep this API key confidential. Never place it in the frontend, `.env` file, or public source code. It is only entered inside the Supabase Dashboard.

### Sender Email Note:
- **With Verified Domain (e.g., zipbi.in)**: You can use any address like `team@zipbi.in`, `invite@zipbi.in`, or `notifications@zipbi.in`.
- **Without Custom Domain (Testing)**: Resend provides `onboarding@resend.dev` as the default test sender (delivers only to your Resend account email address).

---

## 2. Configure Custom SMTP in Supabase Dashboard

1. Open your [Supabase Project Dashboard](https://supabase.com/dashboard/project/qjrdbcvkmqhjuqmczcbi).
2. Go to **Project Settings** (gear icon at the bottom left) → **Authentication**.
3. Scroll down to **SMTP Settings** and enable **"Enable Custom SMTP"**.
4. Fill in the fields with the exact Resend configuration:

| Setting | Value |
|---|---|
| **Sender email** | Your verified Resend email (e.g. `team@zipbi.in` or `onboarding@resend.dev`) |
| **Sender name** | `ZipBi Team` |
| **Host** | `smtp.resend.com` |
| **Port** | `465` (or `587`) |
| **Minimum interval between emails** | `60` seconds (or default) |
| **Username** | `resend` |
| **Password** | *Your Resend API Key* (`re_...`) |

5. Click **Save Changes**.

---

## 3. Configure Redirect URLs in Supabase Auth

To ensure the activation links redirect to your app's `/auth/accept-invite` page:

1. In Supabase Dashboard, go to **Authentication** → **URL Configuration**.
2. Set **Site URL**:
   - Local: `http://localhost:5173`
   - Production: `https://your-domain.com`
3. Under **Redirect URLs**, add the following URLs:
   - `http://localhost:5173/auth/accept-invite`
   - `http://127.0.0.1:5173/auth/accept-invite`
   - `http://localhost:5173/**`
   - `http://127.0.0.1:5173/**`
   - *(Add production URL when deploying, e.g. `https://your-domain.com/auth/accept-invite`)*
4. Click **Save**.

---

## 4. Install Branded ZipBi Email Templates

In Supabase Dashboard, go to **Authentication** → **Email Templates**:

### A. "Invite user" Template
- **Subject**: `You're Invited to Join ZipBi!`
- **Body**: Copy and paste the entire HTML from [`supabase/email-templates/invite-user.html`](file:///d:/projects/1.%20Start-up%20Zipbi/supabase/email-templates/invite-user.html).
- Click **Save**.

### B. "Reset Password" Template
- **Subject**: `Reset Your ZipBi Password`
- **Body**: Copy and paste the entire HTML from [`supabase/email-templates/reset-password.html`](file:///d:/projects/1.%20Start-up%20Zipbi/supabase/email-templates/reset-password.html).
- Click **Save**.

### C. "Confirm signup" Template
- **Subject**: `Confirm Your ZipBi Account`
- **Body**: Copy and paste the entire HTML from [`supabase/email-templates/confirm-signup.html`](file:///d:/projects/1.%20Start-up%20Zipbi/supabase/email-templates/confirm-signup.html).
- Click **Save**.

### D. "Change Email Address" Template
- **Subject**: `Confirm Email Change on ZipBi`
- **Body**: Copy and paste the entire HTML from [`supabase/email-templates/change-email.html`](file:///d:/projects/1.%20Start-up%20Zipbi/supabase/email-templates/change-email.html).
- Click **Save**.

---

## 5. Deploy the `invite-admin` Edge Function

To deploy the updated Edge Function to your Supabase project:

```powershell
npx supabase login
npx supabase link --project-ref qjrdbcvkmqhjuqmczcbi
npx supabase functions deploy invite-admin --no-verify-jwt
```

> **Note**: JWT verification is handled inside the function code to verify that the calling token belongs to an active `SUPER_ADMIN`. Passing `--no-verify-jwt` ensures the function can receive the caller's JWT directly and perform custom role verification.

---

## 6. End-to-End Verification Test

1. Navigate to **Admin Team** (`http://127.0.0.1:5173/super-admin/team`).
2. Click **Add / Invite Admin**.
3. Enter a candidate's name (e.g. `Test Admin`) and an email you have access to.
4. Click **Send Invitation**:
   - The Super Admin sees a live spinner.
   - The Edge Function invokes Supabase Auth's `inviteUserByEmail()`.
   - Supabase Auth connects to `smtp.resend.com` and delivers the email.
   - The candidate's record is added to the Team table with status **Pending**.
5. Open your email inbox:
   - Check the branded ZipBi email received from `ZipBi Team`.
   - Click **Accept Invitation & Set Password**.
6. On the `/auth/accept-invite` screen:
   - Set a secure password and enter full name.
   - Click **Activate Account & Enter Workspace**.
   - Your account status changes to **Active** and redirects into `/admin/home`!
7. Check [Resend Dashboard → Emails](https://resend.com/emails) to observe real-time delivery logs, opens, and clicks.
