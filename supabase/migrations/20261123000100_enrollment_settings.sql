-- ─────────────────────────────────────────────────────────────────────────────
-- Enrolment settings (Build Spec: "Settings", "Data model"): staff allow-list,
-- programs + prices, discount codes, payment accounts and timing windows.
-- Everything here is editable without a deploy.
-- ─────────────────────────────────────────────────────────────────────────────

-- ── Staff allow-list and roles ──────────────────────────────────────────────
create type public.staff_role as enum ('admin', 'coordinator');

create table public.staff_members (
  email       text primary key check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role        public.staff_role not null,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now()
);

alter table public.staff_members enable row level security;

-- Role of the signed-in user, or NULL. Reads auth.users (not the JWT) so that
-- removing someone takes effect immediately and unconfirmed emails never match.
create function public.current_staff_role()
returns public.staff_role
language sql
stable
security definer
set search_path = ''
as $$
  select s.role
    from auth.users u
    join public.staff_members s on s.email = lower(u.email)
   where u.id = auth.uid()
     and u.email_confirmed_at is not null
     and s.is_active;
$$;

create function public.is_admin()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(public.current_staff_role() = 'admin', false);
$$;

-- Was: app_metadata.role in the JWT. No admin UI shipped with that version.
create or replace function public.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select public.current_staff_role() is not null;
$$;

create policy "Admins manage staff" on public.staff_members for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Coordinators review applications only; settings become Admin-only.
alter policy "Staff manage settings" on public.site_settings
  using (public.is_admin()) with check (public.is_admin());
alter policy "Staff manage courses" on public.courses
  using (public.is_admin()) with check (public.is_admin());
alter policy "Staff manage cohorts" on public.cohort_information
  using (public.is_admin()) with check (public.is_admin());

-- ── Programs (one row per program per cohort) ───────────────────────────────
create table public.programs (
  id                 uuid primary key default gen_random_uuid(),
  slug               text not null check (slug in ('professionals', 'students')),
  cohort             smallint not null default 1 check (cohort > 0),
  -- The cohort the public form enrols into (at most one per slug).
  is_current         boolean not null default false,
  name               text not null check (char_length(name) between 2 and 120),
  schedule_text      text check (char_length(schedule_text) <= 300),
  start_date         date not null,
  end_date           date check (end_date >= start_date),
  -- NULL = not set yet = no limit enforced.
  seat_limit         integer check (seat_limit > 0),
  scholarship_limit  integer not null default 0 check (scholarship_limit >= 0),
  -- {"PK":{"regular":…,"early":…,"group":…},"INTL":{"USD":{"regular":…,"early":…},"SAR":{…}}}
  prices             jsonb not null check (
                       jsonb_typeof(prices -> 'PK' -> 'regular') is not distinct from 'number'
                       and jsonb_typeof(prices -> 'INTL' -> 'USD' -> 'regular') is not distinct from 'number'
                     ),
  -- Exclusive: early-bird prices apply while now() < early_bird_ends_at.
  early_bird_ends_at timestamptz,
  is_open            boolean not null default true,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  unique (slug, cohort)
);

create unique index programs_one_current on public.programs (slug) where is_current;

create trigger programs_set_updated_at
  before update on public.programs
  for each row execute function public.set_updated_at();

alter table public.programs enable row level security;

-- Names, dates and prices are public. Class links are NOT stored here.
create policy "Current programs are public" on public.programs for select to anon, authenticated
  using (is_current or public.is_staff());
create policy "Admins manage programs" on public.programs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Mirrors data/programs.ts (checked by tests/programs.test.ts).
-- seat_limit, schedule_text and end_date stay NULL until Ayyan confirms them.
insert into public.programs
  (slug, cohort, is_current, name, start_date, scholarship_limit, prices, early_bird_ends_at)
values
  ('professionals', 1, true, 'AI for Professionals', '2027-01-11', 0,
   '{"PK":{"regular":19999,"early":14999},"INTL":{"USD":{"regular":199,"early":149},"SAR":{"regular":749,"early":549}}}',
   '2026-12-16T00:00:00+05:00'),
  ('students', 1, true, 'AI & Tech Foundations for Students', '2027-01-16', 10,
   '{"PK":{"regular":2499,"early":1999,"group":1999},"INTL":{"USD":{"regular":39}}}',
   '2026-12-16T00:00:00+05:00');

-- ── Group and referral codes (private; validated by the server) ─────────────
create table public.discount_codes (
  code        text primary key check (code ~ '^[A-Z0-9-]{3,32}$'),
  kind        text not null check (kind in ('group', 'referral')),
  program_id  uuid references public.programs (id) on delete cascade, -- NULL = any program
  -- group_price: uses prices.PK.group · percent: 1–99 off · amount: fixed sum off, in `currency`
  type        text not null check (type in ('group_price', 'percent', 'amount')),
  value       numeric(10, 2),
  currency    text check (currency in ('PKR', 'USD', 'SAR')),
  max_uses    integer check (max_uses > 0),
  expires_at  timestamptz,
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  constraint discount_codes_value_valid check (
    case type
      when 'group_price' then value is null and currency is null
      when 'percent'     then value is not null and value between 1 and 99 and currency is null
      else                    value is not null and value > 0 and currency is not null
    end
  )
);

alter table public.discount_codes enable row level security;
create policy "Staff read codes" on public.discount_codes for select to authenticated
  using (public.is_staff());
create policy "Admins manage codes" on public.discount_codes for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ── Payment accounts (private; shown only to an applicant after submit) ─────
-- Not seeded: account details must come from Ayyan.
create table public.payment_accounts (
  id              uuid primary key default gen_random_uuid(),
  method          text not null check (method in ('bank', 'jazzcash', 'easypaisa')),
  account_title   text not null,
  account_number  text not null,          -- IBAN or wallet number
  bank_name       text,
  instructions    text,
  -- Used by the WRONG_RECEIVER check.
  receiver_names  text[] not null default '{}',
  receiver_last4  text[] not null default '{}',
  is_active       boolean not null default true,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create trigger payment_accounts_set_updated_at
  before update on public.payment_accounts
  for each row execute function public.set_updated_at();

alter table public.payment_accounts enable row level security;
create policy "Staff read payment accounts" on public.payment_accounts for select to authenticated
  using (public.is_staff());
create policy "Admins manage payment accounts" on public.payment_accounts for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ── Timing windows and private links ────────────────────────────────────────
insert into public.site_settings (key, value, is_public, description) values
  ('payment_reminder_hours', '24', false, 'Hours in "submitted" before the one payment reminder.'),
  ('payment_expiry_hours',   '72', false, 'Hours in "submitted" before the application expires and the seat is released.'),
  ('review_alert_hours',     '12', false, 'Hours in "needs_review" before the admin is alerted.'),
  ('student_email_suffixes', '[".edu.pk", ".edu"]', false, 'University email endings that skip the student ID upload.'),
  ('whatsapp_enabled',       'false', false, 'Set to true once Meta has approved the templates.'),
  ('program_links',          '{}', false, 'Private: Zoom and community links per program. TBC by Ayyan.'),
  ('team_inquiry_email',     'null', false, 'Private: inbox for team-training leads, separate from student applications. TBC by Ayyan.'),
  ('admin_alert_numbers',    '[]', false, 'Private: E.164 WhatsApp numbers for admin alerts. TBC by Ayyan.');

revoke all on public.staff_members, public.discount_codes, public.payment_accounts from anon;
revoke insert, update, delete, truncate on public.programs from anon;
