# Rogaistudio Security & Architecture Audit Report

## 1. Original Architecture Discovered
- **Frontend:** Single-file static HTML (`index.html`, 241 KB) using vanilla JS, GSAP 3.13.0 + ScrollTrigger, Lenis 1.3.11, and Google Fonts.
- **Models:** 213 cataloged open-source/open-weight models across Hugging Face ZeroGPU (37 Gradio v5 Spaces), AI Horde (149 volunteer-GPU checkpoints), Cloudflare Workers AI (4 edge models), and Hub/Colab links (23 models).
- **Existing Backend Stubs:** Cloudflare Pages Functions (`auth.js`, `generate.js`, `redeem.js`, `cf-image.js`, `_session.js`) targeting Cloudflare KV (`ROGAI_KV`), but **not connected to the frontend**—all frontend auth, credits, and promo state ran exclusively in `localStorage`.

## 2. Classified Security Findings

### Critical
1. **Unauthenticated Manual Gmail Sign-In (`index.html`):** Users typed any `@gmail.com` string into `gmailInput` with zero Google OAuth verification, allowing trivial impersonation of any account including the owner.
2. **Client-Side Credit & Account Authority (`localStorage`):** Credit balances, starter bonuses, promo redemptions, and model prices were enforced only in browser JavaScript and `localStorage`, allowing unlimited credit manipulation via DevTools.
3. **Hardcoded Owner Email & Plaintext Promo Code in Frontend:** `OWNER_EMAIL` (`abulfoyezchoudhary@gmail.com`) and promo code `rival1stpc` were embedded in plaintext inside `index.html`.
4. **Non-Transactional KV Accounting:** Existing KV stubs (`generate.js`, `redeem.js`) used read-modify-write patterns without atomic transactions, idempotency keys, or ledger auditing, enabling double-redemption and race-condition exploits.

### High
5. **Missing CSRF & Origin Allowlist Enforcement:** State-changing API endpoints lacked strict `Origin` verification and CSRF protections.
6. **Weak HTTP Security Headers (`_headers`):** Missing `Content-Security-Policy` and `Strict-Transport-Security`; `X-Frame-Options` used `SAMEORIGIN` instead of `DENY`.
7. **Unvalidated Image Uploads:** Reference image uploads relied solely on HTML `accept="image/*"` without binary magic-byte inspection, MIME verification, or file-size limits.
8. **Unrestricted Custom Space Input:** User-added Hugging Face Spaces were saved directly in `localStorage` without server-side validation or third-party security disclosures.

### Medium
9. **Inconsistent Pricing & FAQ Copy:** FAQ listed outdated `5–20` / `15–30` pricing instead of actual catalog prices (`3–18` image, `15–35` video, `0` Hub).
10. **Missing Legal & Privacy Disclosures:** No Terms of Service, Privacy Policy, Third-Party Models & Licenses page, Contact page, or recorded Terms acceptance prior to sign-in.

### Low
11. **Missing `.gitignore` & `.dev.vars.example`:** Risk of accidentally committing local secrets during development.
