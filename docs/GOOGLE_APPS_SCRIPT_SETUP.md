# Google Apps Script Setup Guide: Automated Media Archival

This guide explains how to set up the automated Google Drive archival service for ZipBi original media.

---

## 1. Create the Google Apps Script Web App

1. Visit [script.google.com](https://script.google.com) and click **+ New Project**.
2. Rename the project to **ZipBi Media Archival**.
3. Replace the code in `Code.gs` with the exact content from [`google-apps-script/Code.gs`](file:///d:/projects/1.%20Start-up%20Zipbi/google-apps-script/Code.gs).

---

## 2. Set Up the Secret Key

1. Click on the ⚙️ **Project Settings** (gear icon on the left sidebar).
2. Scroll down to **Script Properties** and click **Edit script properties**.
3. Click **Add script property**:
   - **Property**: `ARCHIVAL_SECRET`
   - **Value**: A secret passphrase of your choice (e.g. `zipbi_super_secure_archival_key_2026`)
4. Click **Save script properties**.

---

## 3. Deploy as a Web App

1. Click the blue **Deploy** button (top right) -> **New deployment**.
2. Click the gear icon next to "Select type" and choose **Web app**.
3. Fill in the deployment configuration:
   - **Description**: `ZipBi Media Archival Service v1`
   - **Execute as**: `Me (your email)`
   - **Who has access**: `Anyone` *(Note: The endpoint is strictly authenticated via your `ARCHIVAL_SECRET` token inside the payload)*
4. Click **Deploy**.
5. Google will ask you to authorize access to your Google Drive and external network requests:
   - Click **Authorize access**.
   - Choose your Google Account.
   - Click **Advanced** -> **Go to ZipBi Media Archival (unsafe)**.
   - Click **Allow**.
6. Copy the **Web App URL** provided (it looks like `https://script.google.com/macros/s/.../exec`).

---

## 4. Add to Your ZipBi Environment

Add the Web App URL and matching secret to your `.env` file:

```env
VITE_GOOGLE_APPS_SCRIPT_ARCHIVE_URL=https://script.google.com/macros/s/AKfycb.../exec
VITE_ARCHIVAL_SECRET=zipbi_super_secure_archival_key_2026
```

---

## 5. How It Operates

- When Super Admin approves a business, ZipBi generates short-lived signed URLs for the private original media in Supabase Storage.
- Google Apps Script downloads the original files and creates the structured folders:
  ```text
  My Drive/
  └── ZipBi/
      └── Archived Businesses/
          └── Coimbatore/
              └── {Business Name}/
                  ├── cover-original.jpg
                  └── menu-original.pdf
  ```
- Google Apps Script returns the folder and file IDs.
- ZipBi updates the business record in Supabase with `media_archival_status: 'completed'`.
- If Google Drive is temporarily unavailable or not yet configured, the business **still publishes successfully on Supabase Storage**, and Super Admin can retry archival at any time from the Business Details view.
