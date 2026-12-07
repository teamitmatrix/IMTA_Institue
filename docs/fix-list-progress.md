# IMTA Institute Website: Fix List Progress Report

**Date:** 23 Nov 2026
**Source:** "IMTA Institute Website — Fix List for Developer" (20 Nov 2026, 19 items)
**State of the code:** All changes are in the local working tree. **Not committed and not deployed.** The live Supabase database has not been touched.

---

> **Update, 24 Nov 2026:** the table in section 2 is current. Sections 1 and 3–9 describe the 23 Nov state. See also `build-spec-step-1.md`.

## 1. Summary

| Status | Count | Items |
|---|---|---|
| Done in code | 4 | 2, 10, 13, 14 |
| Code done, waiting for content from Ayyan | 2 | 1 (fees), 3 (policy approval) |
| Partly done | 2 | 15 (icons were already done; LinkedIn URL still needed), 16 (note and FAQ done; link pattern needs a decision) |
| Planned, waiting for approval | 4 | 8, 12, 17, 18 |
| Not started | 7 | 4, 5, 6, 7, 9, 11, 19 |

**What a visitor sees on the live site after these changes are deployed** (the config is still empty):

- There are no prices anywhere yet. The Pricing section and the cost/refund FAQs stay hidden until a fee or refund policy is entered.
- Every course is in waitlist mode. The CTAs say "Join the waitlist", and "Seats are limited" no longer appears.
- The footer links to Privacy Policy and Terms of Service. Both pages are live but `noindex` until approved.
- The country dropdown starts blank, with Pakistan, Saudi Arabia, UAE and USA at the top.
- The footer course names match the catalog.
- The automation courses and the tools FAQ explain that Zapier and Make may need a paid or trial plan.

No fake prices, dates, testimonials, instructors, stats or logos were added.

---

## 2. Status of all 19 items

| # | Fix | Priority | Status | Notes |
|---|---|---|---|---|
| 1 | Pricing section and fees | P1 | **Flagship live from config** | Other course fees and the refund policy need content |
| 2 | Cohort dates or waitlist CTAs | P1 | **Done** | Switches between Option A and Option B automatically, based on the start date |
| 3 | Privacy Policy and Terms | P1 | **Code done, draft needs approval** | `noindex` until `legalStatus.approved = true` |
| 4 | Founder headshot | P1 | Not started | Needs the photo |
| 5 | Instructor profiles | P2 | Not started | Needs names or a decision |
| 6 | Testimonials | P2 | Not started | Needs real quotes |
| 7 | Certificate details | P2 | Not started | Needs the attendance threshold, verification details and a sample |
| 8 | Soften 3 claims | P2 | **Done** | Also softened "AI skills that get you hired". The "AI won't replace professionals…" headline still needs a decision |
| 9 | Founder links | P2 | Not started | Needs URLs |
| 10 | Footer course names | P3 | **Done** | Names now come from the catalog |
| 11 | Standardise card fields | P3 | **Done** | Level, Duration, Live sessions, Format. Workshops show "Live workshop"; AI in Daily Life still needs its session count |
| 12 | "Which best describes you?" | P3 | **Waiting for approval** | Needs a DB migration (enum); the plan is ready |
| 13 | "Website" honeypot field | P3 | **Already correct** | Verified: `aria-hidden`, `tabIndex=-1`, positioned off-screen |
| 14 | Country dropdown default | P3 | **Done** | Both forms |
| 15 | Social icons and LinkedIn | P3 | Partly done | Icons with `aria-label` were already live; LinkedIn needs a URL |
| 16 | Paid-tools note and link pattern | P3 | **Done** | Header and footer both link to pages; homepage anchors still work |
| 17 | Move "For companies" up | B2B | **Done** | Directly after Flagship; header "For teams" opens `/for-teams` |
| 18 | Team-training form | B2B | **Waiting for approval** | Needs a DB migration (check constraint and a new column); the plan is ready |
| 19 | Case study and logos | B2B | **Code done, needs content** | `data/teams.ts`; hidden until `approved: true` |

---

## 3. Details of what was applied

### Item 1: Pricing (P1)

**What was built:**
- `data/enrollment.ts` is the single config file. It holds the fees for all 10 courses in PKR, SAR and USD (all `null` for now), plus `paymentMethods`, `instalments` and `refundPolicy` (all empty).
- A **Pricing section** on the homepage, placed just before the FAQ. It **renders nothing until at least one fee is set**. The Payment methods, Instalments and Refund policy blocks each appear only once filled.
- **Fees** are shown on the course cards, the Flagship "Program format" card and the course page's enroll card.
- New **FAQ entries:** "How much does it cost?" appears only when a fee exists; "What is your refund policy?" appears only when a refund policy exists.
- **SEO:** the Course JSON-LD gets `offers` only when real fees exist.
- **Supabase:** a published `cohort_information` row with `fee_amount` overrides the config fee for that row's currency.
- **Formatting:** fees show with currency codes, e.g. `PKR 25,000 · SAR 1,200 · USD 300`. They are formatted on the server to avoid hydration mismatches.

**Analysis:** This fully meets the fix-list requirement on the code side. Once Ayyan sends the fees, only data needs to be entered; no new code is needed.

### Item 2: Cohort dates and waitlist (P1)

**Before:** Only the flagship's cohort was read, the fee supported a single currency and the time zone was formatted for the US. "Reserve your seat" and "Seats are limited" were always visible, even next to "Announced soon".

**Now:** Each course has its own cohort config (`startDate`, `sessionDays`, `sessionTimes`, `timeZone`, `language`). A published Supabase row overrides the start date, session times and time zone.

| | Option B (no start date, live now) | Option A (start date set) |
|---|---|---|
| Flagship card CTA | Join the waitlist | Reserve your seat |
| Course page, mobile bar and form button | Join the waitlist | Apply / Submit application |
| Form success title | "You're on the waitlist" | "Application received" |
| "Seats are limited" / "Limited seats" | Hidden | Shown |
| Flagship card | Next cohort: "Announced soon" | Date, session days, times (PKT/AST) and language |
| Course card | Nothing extra | "Starts January 12, 2027" |
| FAQ "What time are the sessions?" | Dates not announced yet, join the waitlist | Real date, days, times and language |

- If the start date passes, the course **automatically returns to waitlist mode**.
- Time zones: `Asia/Karachi` shows as **PKT** and `Asia/Riyadh` as **AST**. A plain label such as "PKT / AST" is shown as entered.

**Analysis:** This covers Option B now and Option A later, with no manual switch. Notes:
- The header and hero "Apply now" buttons were kept, because they are generic and the form itself shows "Join the waitlist". This can be changed if wanted.
- Waitlist sign-ups are stored in the same `applications` table.
- `sessionDays` and `language` come from config only. Adding them to Supabase would need a migration, which was not done.

### Item 3: Privacy Policy and Terms of Service (P1)

**What was built:**
- `/privacy` and `/terms` pages. The text lives in `data/legal.ts`.
- Links in the footer ("Institute" group), and a Privacy Policy link under the submit button of **both** forms. It opens in a new tab so a filled-in form is not lost.
- While `legalStatus.approved = false`:
  - both pages are `noindex` and left out of the sitemap;
  - the "DRAFT, pending owner approval" note appears only in the code and in `next dev`, never in production.
- No cookie notice was added, because the site runs no analytics, advertising cookies or tracking pixels (verified in the code).

**The policy reflects what the code actually does:**
- Application fields: name, email, role, learner status, country, course and an optional message.
- Corporate inquiry fields.
- Page path, user agent and a salted hash of the IP address (the raw IP is never stored).
- Hashed rate-limit records, deleted within about a day.
- Storage in Supabase.

**Items left blank until IMTA decides:** legal entity name, address, retention period, governing law and minimum age. Hidden values do not appear on the page.

### Item 10: Footer course names (P3)

The footer's "Popular courses" labels now come from `data/courses.ts`, so they can never drift from the catalog again.

| Before | After |
|---|---|
| AI Interview Prep | AI for Job Seekers: Interview Prep |
| AI for Beginners | AI in Daily Life |

### Item 13: "Website" field (P3)

No change was needed. The field is already a proper honeypot: `aria-hidden`, `tabIndex={-1}`, positioned off-screen, and silently dropped by the server.

### Item 14: Country dropdown (P3)

- Both forms (application and corporate) now default to a blank "Select country".
- The "Most common" group at the top lists Pakistan, Saudi Arabia, UAE and USA. All other countries follow alphabetically, each listed once.
- The Zod schema rejects a blank value with "Please choose your country." Tests were added for both forms.

### Item 15: Social links (P3), partly done

An earlier commit (`5a17c78`) had already replaced the raw URLs with icons that carry `aria-label`. The LinkedIn icon is still waiting for its URL.

### Item 16: Paid-tools note (P3), partly done

- This note now appears on the cards and course pages of every course that uses Zapier or Make (AI Automation & Agents, and the Flagship, AI for Professionals): *"Some automation exercises may need a paid or trial plan of Zapier or Make; n8n can be self-hosted for free."*
- The tools FAQ was corrected to say "Most chat-assistant exercises work on the free versions…" and now includes the note.
- **Link pattern:** waiting for approval (see section 4).

---

## 4. Decisions waiting for approval

| Item | Proposal | Decision needed |
|---|---|---|
| 8 | 2 wording options for each of the 3 claims | Pick one option per claim |
| 16 | Header and "Apply now" link to pages (`/courses`, `/flagship`, `/for-teams`, `/faq`, `/apply`); in-page homepage buttons stay as anchors | Yes or no |
| 17 | Move "For companies" directly after Flagship; header "For teams" links to `/for-teams` | Approve the order, and choose `/for-teams` or `/#teams` |
| 12 | Add 4 enum values to the DB without removing any; "Working professional" reuses the existing `professional` value | Approve the migration |
| 18 | `200+` allowed while keeping the old size values; a new nullable `timeline` column; a 13-parameter function next to the old one for zero downtime; label changed to "Team size" | Approve the migration, the timeline options and the label |

**Design note for item 17:** moving the navy band puts two white sections next to each other (AudienceBenefits and About), and the new Pricing section is also white. Check this in a preview once both are in place.

---

## 5. How to fill in content later

**Fees, dates and payment terms:** `data/enrollment.ts`

```ts
"ai-for-professionals": {
  fees: { PKR: 25000, SAR: 1200, USD: 300 },            // any can stay null
  cohort: {
    startDate: "2027-01-12",                              // switches to "Reserve your seat"
    sessionDays: "Mon, Wed, Fri",
    sessionTimes: "8:00–10:00 pm",
    timeZone: "Asia/Karachi",                             // shows as PKT
    language: "English",
  },
},
...
export const pricingDetails = {
  paymentMethods: ["Bank transfer", "Debit or credit card"],
  instalments: "…",
  refundPolicy: "…",
};
```

The start date, session times, time zone and fee can also be set from Supabase (`cohort_information`, `is_published = true`). The site refreshes about every hour.

**Legal pages:** `data/legal.ts`. Fill in `legalConfig`, then set `legalStatus.approved = true` and `lastUpdated`.

---

## 6. Questions for Ayyan / IMTA

**Item 1:** fees in PKR, SAR and USD for each course, payment methods, instalment option and refund terms.

**Item 2:** next cohort start date, session days and times, time zone and language of instruction.

**Item 3** (all needed before approving the policy):
1. Registered legal entity name and address
2. Contact email for privacy requests (is `institute@imta.io` correct?)
3. How long application and inquiry data is kept
4. Governing law and jurisdiction
5. Minimum age, since "AI for Students" may attract under-18s
6. Hosting provider and Supabase region, to name them in the policy
7. Approval of the commitments written into the draft (waitlist members will be told the dates, recordings are for personal use only, no guaranteed outcomes)

**Other items:** founder headshot (4), instructors (5), testimonials (6), certificate details (7), LEAP/TV/LinkedIn URLs (9), AI in Daily Life session count (11), company LinkedIn URL (15), case study and logos (19).

---

## 7. Verification

| Check | Result |
|---|---|
| TypeScript (`tsc --noEmit`) | 0 errors |
| ESLint | Clean |
| Unit tests | 23 of 23 pass (7 new) |
| Production build | Passes, 39 pages |
| Live crawl (`next start`) | 20 pages, 526 internal links, 0 broken |
| Option B on the production server | No Pricing section, no scarcity copy, "Join the waitlist" shown, cost FAQ hidden |
| Option A (tested locally with temporary values, then reverted) | Pricing, fees, dates, PKT, language, "Reserve your seat" and JSON-LD `offers` all render correctly |
| Legal pages | HTTP 200, `noindex, follow`, not in the sitemap, no draft banner in production |
| External links | imta.io, Facebook and Instagram all return 200 |

New tests check:
- the shipped config contains no fees or dates;
- fee and time-zone formatting;
- Option A and Option B output in the FAQ, the format card and the card summary;
- blank country rejection;
- the country pin order.

---

## 8. Files changed (38 files, +1111 / −202 lines)

**New (8):**
- `data/enrollment.ts`: fees, cohorts and payment terms config
- `data/legal.ts`: policy drafts and the approval flag
- `lib/utils/enrollment-format.ts`: fee, date and time-zone formatting
- `components/sections/pricing-section.tsx`
- `components/layout/legal-page.tsx`
- `app/privacy/page.tsx`, `app/terms/page.tsx`
- `tests/enrollment.test.ts`

**Modified (30):**
- **Data and types:** `types/content.ts`, `lib/data/cohort.ts`, `data/site.ts`, `data/flagship.ts`, `data/faq.ts`, `data/home.ts`, `data/navigation.ts`, `data/courses.ts`, `data/countries.ts`
- **Pages and SEO:** `app/page.tsx`, `app/flagship/page.tsx`, `app/courses/page.tsx`, `app/courses/[slug]/page.tsx`, `app/sitemap.ts`, `lib/seo/json-ld.ts`
- **Sections:** `program-format-card.tsx`, `apply-section.tsx`, `faq-section.tsx`, `courses-section.tsx`
- **Course components:** `course-card.tsx`, `course-facts.tsx`, `course-explorer.tsx`, `course-content.tsx`, `enroll-card.tsx`, `related-courses.tsx`, `mobile-apply-bar.tsx`
- **Forms:** `application-form.tsx`, `corporate-inquiry-form.tsx`, `form-parts.tsx`
- **Tests:** `tests/validation.test.ts`

---

## 9. Before deploying

1. Review the diff and commit it on a branch.
2. Deploy. **These changes need no database migration.** Items 12 and 18 will need migrations later, and they must run before their code is deployed.
3. After deploying, check on the live site:
   - the homepage shows "Join the waitlist" and no Pricing section;
   - `/privacy` and `/terms` load;
   - both forms show the blank country option.
