# Rogaistudio — Production Cloudflare Pages, D1 & Google OAuth Setup Guide

Everything in this architecture runs on **Cloudflare's Free Plan** (Cloudflare Pages + Pages Functions + Cloudflare D1 Free Tier + optional Cloudflare Workers AI Free Tier + optional Cloudflare Turnstile Free Tier). No paid Cloudflare plan is required.

## Step 1: Create the Cloudflare D1 Database & Apply Migrations
1. Install Wrangler or use Cloudflare Dashboard → **Storage & Databases → D1 SQL Database → Create** and name it `rogaistudio-db`.
2. Copy the generated `database_id` into `wrangler.toml`.
3. Apply the schema migration:
   ```bash
   npx wrangler d1 migrations apply rogaistudio-db --remote
   ```
4. In Cloudflare Dashboard → **Workers & Pages → rog-aistudio → Settings → Bindings**, add a **D1 Database binding**:
   - **Variable name:** `DB`
   - **D1 database:** `rogaistudio-db`
5. *(Optional)* Add a **Workers AI binding** with variable name `AI` to activate the 4 free Cloudflare edge image models (10,000 Neurons/day).

## Step 2: Configure Google Cloud Console OAuth 2.0
1. Open [Google Cloud Console → APIs & Services → Credentials](https://console.cloud.google.com/apis/credentials).
2. Configure the **OAuth consent screen** (External) with only minimal scopes: `openid`, `email`, `profile`.
3. Create an **OAuth 2.0 Client ID** (Application type: **Web application**):
   - **Authorized JavaScript origins:**
     - `https://rog-aistudio.pages.dev`
     - `http://localhost:8788` *(for local testing only)*
   - **Authorized redirect URIs:**
     - `https://rog-aistudio.pages.dev/api/auth/google/callback`
     - `http://localhost:8788/api/auth/google/callback` *(for local testing only)*
4. Copy the **Client ID** and **Client Secret**.

## Step 3: Set Encrypted Secrets in Cloudflare Pages
In Cloudflare Dashboard → **Workers & Pages → rog-aistudio → Settings → Variables and Secrets** (set Production and Preview separately, marked **Encrypt**):
- `GOOGLE_CLIENT_ID` — Your Google OAuth 2.0 Web Client ID
- `GOOGLE_CLIENT_SECRET` — Your Google OAuth 2.0 Web Client Secret
- `OWNER_EMAIL` — Your exact Google account email (first sign-in matching this email atomically claims the single owner record in `admin_settings`)
- `SESSION_SECRET` — Random 64-character hex string (`openssl rand -hex 32`)
- `APP_ORIGIN` — `https://rog-aistudio.pages.dev`
- *(Optional)* `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET_KEY` — Free Cloudflare Turnstile keys for promo-redemption anti-bot protection

## Step 4: Deploy & Claim Owner Account
1. Push this repository to GitHub (never commit `.dev.vars`) and connect it to Cloudflare Pages (`rog-aistudio`).
2. Visit `https://rog-aistudio.pages.dev/`, click **Sign in with Google**, accept the Terms & Privacy Policy, and sign in with your configured `OWNER_EMAIL` Google account.
3. Click the **Admin** button in the header to generate your first unpredictable promo code and share it on Rival OG's channels.

## Local Testing
```bash
cp .dev.vars.example .dev.vars
# Fill in local OAuth credentials in .dev.vars
npm test
npx wrangler pages dev . --d1=DB=rogaistudio-db --local
```

## Remaining Security Limitations (Honest Disclosure)
- No web application is invulnerable; defense in depth reduces risk but cannot eliminate it.
- Public third-party providers (Hugging Face ZeroGPU and AI Horde) run directly from the user's browser after `/api/generate` reserves credits; a determined user could still visit Hugging Face or AI Horde directly outside Rogaistudio.
- Legal pages (`terms.html`, `privacy.html`, `contact.html`) contain clearly marked `[OWNER_CONTACT_EMAIL_PLACEHOLDER]` fields that must be updated and reviewed before commercial launch.
