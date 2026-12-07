# Requirements audit and test plan

**Date:** 25 Nov 2026. Checked against "Complete Build Spec" and "Fix List for Developer".
Nothing is committed or deployed, and no migration has been run on Supabase.

**Evidence:** U = unit test, I = integration test (real Postgres, real server code, stand-ins for outside services), B = checked in a browser, M = still needs a manual test with real accounts.

## 1. Acceptance tests from the Build Spec

| Test | Result | Evidence |
|---|---|---|
| Pakistan professional, early bird: thank-you page shows PKR 14,999 and the reference | Pass | U, I, B |
| … WhatsApp + email within 1 minute | Sent through stand-ins | I, **M** |
| Real JazzCash screenshot: fields correct, no flags, "Looks good" | Logic passes | I, **M** (needs real receipts and the AI key) |
| Lower amount: `AMOUNT_LOW` | Pass | U, I |
| Same screenshot twice: `DUPLICATE_IMAGE` + `DUPLICATE_TXN` | Pass | U, I, **M** (real screenshots) |
| Approve: `confirmed`, messages, working `/welcome` link | Pass | I, B |
| Request info: reason + link; re-upload returns to the queue | Pass | I |
| Stripe test card: confirmed, one confirmation even if the webhook repeats | Pass | I, **M** (Stripe test mode) |
| `.edu.pk`: no ID; Gmail: ID required | Pass | U, B |
| Scholarship: review, confirmation never mentions it, 11th blocked | Pass | I |
| 24 h: one reminder; 72 h: expired, seat count drops | Pass | I |
| Program full: `waitlisted` | Pass | I, B |
| Early bird ends: new applications pay the regular price, earlier ones keep theirs | Pass | U, I |
| Wrong `/pay` or `/welcome` token: 404 | Pass | I |
| Screenshot URL without admin login: denied | Pass | I, **M** (real bucket) |
| Whole flow on a phone | Form, login, approve: pass | B; upload screen **M** |
| Price changed in Settings shows without a deploy | Pass | B |

## 2. Modules due 29 Nov

| Module | Status | Left |
|---|---|---|
| M2 Enrolment form | Done | – |
| M3 Payments | Done | Real keys |
| M4 Notifications | Done | Real accounts, Meta approval |
| M5 Admin | Done | Real Supabase Auth. Optional items not built: Google sign-in (the code option is), Google Sheet sync |
| M1 Website fixes | See section 3 | Content from Ayyan |
| Security | Done: private files, 10-minute links, random tokens, allow-list, 12 h timeout, signed webhooks, honeypot, 5 submissions per hour, content checks, 6-month file deletion | Sentry not set up; database backups depend on the Supabase plan |

Later modules (M6–M14) are not started. Class reminders (A8) are already in.

## 3. Fix List

| # | Item | Status |
|---|---|---|
| 1 | Pricing | Done, both programs. **Missing:** refund policy, instalments, fees of the 8 other courses |
| 2 | Cohort dates | Done. **Missing:** session days, times, language |
| 3 | Privacy and Terms | Done, draft. **Missing:** approval and the blank legal details |
| 7 | Certificate | Rules now on the curriculum and in the FAQ. **Missing:** sample image |
| 8, 10, 11, 12, 13, 14, 16, 17, 18 | | Done. 11: AI in Daily Life still needs its session count |
| 4, 5, 6, 9, 15, 19 | Photo, instructors, testimonials, links, LinkedIn, case study | Waiting for content (19 is coded) |

## 4. Gaps this audit found and fixed

1. A scholarship request did not alert the admin. It does now.
2. A student ID asked for again would have gone through the payment upload, and so to the AI. It now has its own upload that never does.
3. The students program's price was missing from Pricing and the cost FAQ.
4. The certificate rules were not on the site.
5. One application could have claimed, or removed, a student ID file that belonged to another one, if its path leaked. Now refused.

## 5. Decisions for Ayyan

- The welcome page shows the Join button at all times; the "10 minutes before" rule is part of M11.
- A freed seat is offered to the waitlist with a button; automatic offers (A25) are due 8 Jan.
- Admin alerts go to numbers, not a WhatsApp group: the API can't post in normal groups.
- WhatsApp template differences: see `build-spec-step-1.md`.

## 6. Backup and migration

Use a test Supabase project first. Stop on any error: every command that changes data is one transaction, so a failure changes nothing.

1. Put the database URL in `.env.local` (`SUPABASE_DB_URL`). Check that it is the project you mean.
2. `npm run db -- status` should list 8 pending migrations (the last one adds teachers).
3. `npm run db -- backup` saves every row to `backups/` (git-ignored, personal data: keep it private). On a paid plan, also make a backup in the Supabase dashboard.
4. `npm run db -- rehearse` runs all 7, checks that every old row is unchanged, and undoes everything. It locks the old tables for a few seconds.
5. `npm run db -- migrate --yes` does the same and keeps it. It refuses without a backup from the last hour.
6. `npm run verify:supabase`
7. If something is wrong before any real application arrives: `npm run db -- rollback --yes`.

## 7. Manual test list

Do these on the test project, with test keys.

**Setup**
- [ ] Supabase Auth: password sign-up off; `{{ .Token }}` in the Magic Link and Confirm signup templates; custom SMTP
- [ ] Add yourself: `insert into staff_members (email, role) values ('…', 'admin');`
- [ ] Settings: seat limit, accounts with receiver names and last 4, Zoom link, one session, alert email and number

**Student**
- [ ] Apply as a professional from Pakistan on a phone: price, reference and account are right; the email arrives
- [ ] Upload a real JazzCash, Easypaisa and bank receipt, and an iPhone HEIC photo
- [ ] Use the same screenshot on a second application: both duplicate flags
- [ ] Apply as a student with Gmail (ID asked) and with a university email (not asked)
- [ ] Apply from Saudi Arabia: Stripe shows SAR; pay with 4242 4242 4242 4242; confirmed within a minute
- [ ] Refund that payment in Stripe: status `refunded`, welcome page gone
- [ ] Scholarship request: message, admin alert, no payment page
- [ ] Open the welcome link: Zoom, checklist, schedule; import the calendar file on a phone

**Admin**
- [ ] Sign in with the code; a non-listed email never gets one
- [ ] Coordinator: no Settings, no scholarship export
- [ ] Zoom a screenshot; Request info, re-upload, Approve; Reject with a reason
- [ ] "Send on WhatsApp" opens the right chat; "Mark as sent"
- [ ] Change a price: the home page, flagship page and form show it
- [ ] Leave the admin 12 hours: signed out

**Team form**
- [ ] Send a request: it is in Team leads, and the email reaches the team inbox
