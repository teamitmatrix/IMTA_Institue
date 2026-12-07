# Build Spec, Step 1: config and database

Covers the groundwork for M2–M5 (central config, pricing, schema). No form, payment, message or admin screen is built yet.
Nothing is committed or deployed, and the live database has not been changed.

## Gap against the Build Spec (modules due 29 Nov)

| Module | In the repo now | Still to build |
|---|---|---|
| M1 Website fixes | 19-item list: see `fix-list-progress.md`. Flagship price, early bird and start date now show | Refund policy, policy approval, students program page, items 4–7, 9, 12, 15, 18 and content for 19 |
| M2 Enrolment form | **Built, 24 Nov:** form, `/pay/<token>` page, team form. Tested against a local Postgres, not Supabase | Screenshot upload and Stripe on `/pay` (M3) |
| M3 Payments | **Built, 24 Nov:** upload, AI check, flags, Stripe, webhook, hourly job. Tested on local stand-ins, not real Stripe, Claude, Resend or Meta | Try it with real test keys |
| M4 Notifications | **Built, 25 Nov:** all spec templates, email + WhatsApp, message log, retries, `wa.me` fallback, class reminder, delivery webhook, `/welcome` with schedule and `.ics` | Real accounts and Meta approval |
| M5 Admin | **Built, 25 Nov:** login, queue, review, all applications, CSV, team leads, unsent messages, settings, audit log | Try it with real Supabase Auth |

## What was added

- `data/programs.ts`: default prices, dates, payment methods and timing. The database overrides it.
- `lib/data/programs.ts`: `getPrograms()` for pages (cached, with fallback) and `readProgram()` for charging (live, no fallback, so an old price is never charged).
- `lib/data/enrollment-settings.ts`: 24 h reminder, 72 h expiry, 12 h review alert, student email endings.
- `lib/enrollment/`: price quote, status rules, display fees, validation of staff edits.
- `supabase/migrations/20261123000100` to `…500`: schema, row-level security, functions and buckets.

## Effect on existing work

- The existing `applications` table is **renamed** to `legacy_applications` with all its rows. `submit_application()` keeps its signature, so the deployed form works before and after.
- `corporate_inquiries` is extended, not replaced. The old form and function still work; the new form will call `submit_team_inquiry()`.
- `is_staff()` now checks the `staff_members` allow-list instead of the JWT `app_metadata` role. Any account that relied on that role must be added to `staff_members`.
- The privacy draft now covers the M2 and M3 data.
- Deploy order: apply the migrations **before** deploying this code. The new forms cannot save without them.
- The hourly job deletes student IDs uploaded without an application after a day.

## Choices to confirm with Ayyan

1. "Until 15 Dec" includes all of 15 Dec, Pakistan time. The students early bird uses the same date (the spec gives it only for professionals).
2. SAR applies to Saudi Arabia only; UAE and all others pay USD. Students in Saudi Arabia pay USD 39, because there is no SAR price.
3. Unpaid applications hold a seat for 72 hours, and scholarship seats count toward the program seat limit.
4. Duplicate rule: built as specified (same email **or** WhatsApp number shows the existing `/pay` link). To keep that safe, `/pay` shows no personal details and `/welcome` uses its own `welcome_token`, so a `/pay` link can never open class links. Confirmed and scholarship applications get a neutral "already applied" message.
5. An applicant who returns to an expired application keeps the old price and gets a new 72 hours, subject to seats. A new submission gets the current price.
6. `info_requested` can expire, but the spec gives no time limit. No limit is set.

## Problems in the spec

- **Admin WhatsApp group:** the spec notes bots cannot run in normal groups, so `admin_new_payment` must go to individual numbers (`admin_alert_numbers`).
- **Hourly job:** check the Vercel plan. Hobby cron runs at most once a day, so this needs Pro or Supabase `pg_cron`.
- **8 MB uploads:** Vercel functions reject request bodies above about 4.5 MB, so files must go straight to Supabase Storage with a signed upload URL.
- **HEIC:** the standard `sharp` build does not decode HEIC; a separate converter is needed.
- **Students program:** "AI & Tech Foundations for Students" is not in the website catalog ("AI for Students" is a different 3-week course), so it has no public page or price yet.
- **Other 8 courses:** the new form lists only two programs. The old form and waitlist stay until Ayyan decides.

## Needed from Ayyan

**Content**
- Seat limit, session days and times, language and end date for both programs
- Bank (title, IBAN), JazzCash and Easypaisa details, with receiver names and last 4 digits
- Refund policy, instalments, referral and group code rules
- Zoom and community links, session list, admin alert numbers
- Admin and coordinator emails
- Team-training timeline options (current list is in `lib/validations/team-inquiry.ts`) and the inbox for those leads (`team_inquiry_email` in `site_settings`)
- Launch Playbook, to check against this spec
- Privacy and Terms approval

**Accounts:** Meta Business verification and WhatsApp number, Stripe (IMTA Networks LLC), Supabase and Vercel under IMTA, Resend with imta.io DNS, an AI API key with a spending cap.

**Environment variables** (names are in `.env.example`): `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `OPENAI_API_KEY`, `RESEND_API_KEY`, `EMAIL_FROM`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, `WHATSAPP_WEBHOOK_VERIFY_TOKEN`, `CRON_SECRET`, `SENTRY_DSN` (optional).

## Going live with payments

1. **Stripe:** add the webhook `https://institute.imta.io/api/webhooks/stripe` for `checkout.session.completed` and `charge.refunded`, and set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET`.
2. **Hourly job:** `.github/workflows/hourly-job.yml` calls `/api/cron/hourly` every hour (works on any Vercel plan). Set `CRON_SECRET` on Vercel, and the same `CRON_SECRET` secret plus a `SITE_URL` variable in GitHub → Settings → Secrets and variables → Actions.
3. **AI check:** set `OPENAI_API_KEY` (the same key as the chatbot) with a spending cap. Without it every proof is flagged `UNREADABLE` and goes to review.
4. **Email:** set `RESEND_API_KEY` and `EMAIL_FROM`. **Admin alerts:** set `notification_email` and `admin_alert_numbers` in `site_settings`.
5. **WhatsApp:** submit the templates in `lib/notifications/templates.ts` (language `en`, variables in order of appearance), then set the two WhatsApp variables and `whatsapp_enabled` to true. Templates that differ from the spec: hold times are variables, `payment_reminder_card` is new, and two admin alerts are new.

Until a channel is set up its messages stay `queued`, and are never sent if older than 24 hours.

## Applying the migrations

1. Back up the database. Apply to a Supabase branch or test project first, in filename order.
2. Run `npm run verify:supabase` (needs all seven migrations, up to `20261125000100_admin`).
3. Add the first admin: `insert into staff_members (email, role) values ('<imta email>', 'admin');`
4. In Supabase Auth, turn off password sign-up, so staff sign in only by one-time code.
5. In Supabase Auth > Email templates, put `{{ .Token }}` in the Magic Link and Confirm signup templates (the default sends a link, not a code), and set up custom SMTP: the built-in mailer is heavily rate-limited.
6. Run `npm run test:integration` (real Postgres in memory, no outside service) before every deploy.
