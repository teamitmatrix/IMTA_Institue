-- ─────────────────────────────────────────────────────────────────────────────
-- Enrolment core (Build Spec: "Flow and status lifecycle", "Data model").
--
-- Security model: staff may READ through RLS; nobody WRITES through RLS. The
-- server writes with the secret key after checking the caller. Triggers
-- validate and log every status change, whoever makes it.
--
-- Custom error codes: IM001 invalid change · IM002 program full ·
-- IM003 scholarship seats used · IM004 program closed · IM005 invalid code
-- ─────────────────────────────────────────────────────────────────────────────

create type public.application_status as enum (
  'submitted', 'payment_submitted', 'needs_review', 'info_requested', 'paid',
  'scholarship_review', 'confirmed', 'rejected', 'waitlisted', 'expired',
  'cancelled', 'refunded'
);
create type public.payment_region as enum ('PK', 'INTL');
create type public.payment_method as enum ('bank', 'jazzcash', 'easypaisa', 'stripe', 'none');
create type public.student_proof_type as enum ('email', 'id_upload');

-- ── References and tokens ───────────────────────────────────────────────────
create sequence public.application_ref_seq;

-- IMTA-26-0042 (year of application, Pakistan time). Grows past 9999 safely.
create function public.next_application_ref()
returns text
language sql
volatile
set search_path = ''
as $$
  select 'IMTA-' || to_char(now() at time zone 'Asia/Karachi', 'YY') || '-'
         || lpad(n::text, greatest(4, char_length(n::text)), '0')
    from nextval('public.application_ref_seq'::regclass) as n;
$$;

-- 64 hex characters from two random UUIDs (244 random bits).
create function public.new_application_token()
returns text
language sql
volatile
set search_path = ''
as $$
  select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
$$;

-- ── applications ────────────────────────────────────────────────────────────
create table public.applications (
  id                          uuid primary key default gen_random_uuid(),
  public_ref                  text not null unique default public.next_application_ref()
                                check (public_ref ~ '^IMTA-\d{2}-\d{4,}$'),
  -- Random; used in /pay/<token>.
  token                       text not null unique default public.new_application_token()
                                check (char_length(token) >= 32),
  -- Separate from `token`: the duplicate rule can show a /pay link to someone who
  -- only knows the email, and that must never open the class links in /welcome.
  welcome_token               text not null unique default public.new_application_token()
                                check (char_length(welcome_token) >= 32),
  program_id                  uuid not null references public.programs (id),
  full_name                   text not null check (char_length(full_name) between 2 and 80),
  email                       text not null check (char_length(email) <= 254 and email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp_e164               text not null check (whatsapp_e164 ~ '^\+[1-9]\d{6,14}$'),
  country_code                char(2) not null check (country_code ~ '^[A-Z]{2}$'),
  region                      public.payment_region not null,
  profile_type                text check (profile_type in ('working_professional', 'job_seeker', 'manager', 'business_owner', 'other')),
  role_company                text check (char_length(role_company) <= 150),
  university                  text check (char_length(university) <= 150),
  student_proof_type          public.student_proof_type,
  student_id_path             text unique, -- private bucket `student-ids`
  is_scholarship              boolean not null default false,
  scholarship_reference       text check (char_length(scholarship_reference) <= 300),
  scholarship_note            text check (char_length(scholarship_note) <= 500),
  payment_method              public.payment_method not null,
  price_amount                numeric(10, 2) not null,  -- frozen at submission
  price_currency              text not null check (price_currency in ('PKR', 'USD', 'SAR')),
  discount_code               text references public.discount_codes (code),
  status                      public.application_status not null,
  -- Start of the current 24h/72h payment window; reset on every return to "submitted".
  submitted_at                timestamptz,
  reminder_sent_at            timestamptz,
  status_changed_at           timestamptz not null default now(),
  stripe_checkout_session_id  text unique,
  stripe_payment_intent_id    text unique, -- maps charge.refunded back to the application
  source                      text check (char_length(source) <= 60),
  utm_source                  text check (char_length(utm_source) <= 150),
  utm_medium                  text check (char_length(utm_medium) <= 150),
  utm_campaign                text check (char_length(utm_campaign) <= 150),
  consent_terms               boolean not null check (consent_terms),
  consent_whatsapp_updates    boolean not null default false,
  source_path                 text check (char_length(source_path) <= 500),
  user_agent                  text check (char_length(user_agent) <= 500),
  ip_hash                     text check (char_length(ip_hash) = 64),
  created_at                  timestamptz not null default now(),
  updated_at                  timestamptz not null default now(),
  confirmed_at                timestamptz,

  constraint applications_region_matches_country check ((region = 'PK') = (country_code = 'PK')),
  constraint applications_currency_matches_region check ((region = 'PK') = (price_currency = 'PKR')),
  constraint applications_payment_path check (
    case
      when is_scholarship then region = 'PK' and payment_method = 'none' and price_amount = 0
                               and coalesce(scholarship_reference, '') <> ''
      when region = 'PK'  then payment_method in ('bank', 'jazzcash', 'easypaisa') and price_amount > 0
      else                     payment_method = 'stripe' and price_amount > 0
    end
  )
);

-- One active application per email + program.
create unique index applications_active_email_unique
  on public.applications (email, program_id)
  where status in ('submitted', 'payment_submitted', 'needs_review', 'info_requested',
                   'paid', 'scholarship_review', 'confirmed', 'waitlisted');

create index applications_program_status_idx on public.applications (program_id, status);
create index applications_status_idx         on public.applications (status, status_changed_at);
create index applications_whatsapp_idx       on public.applications (whatsapp_e164, program_id);
create index applications_created_at_idx     on public.applications (created_at desc);
create index applications_discount_idx       on public.applications (discount_code) where discount_code is not null;

create trigger applications_set_updated_at
  before update on public.applications
  for each row execute function public.set_updated_at();

-- ── payment_proofs ──────────────────────────────────────────────────────────
create table public.payment_proofs (
  id               uuid primary key default gen_random_uuid(),
  application_id   uuid not null references public.applications (id) on delete cascade,
  file_path        text,                -- private bucket `payment-proofs`; NULL after retention delete
  file_hash        text,                -- perceptual fingerprint (lib/payments/images.ts)
  extracted        jsonb,               -- AI output, JSON only
  flags            text[] not null default '{}' check (
                     flags <@ array['AMOUNT_LOW', 'WRONG_RECEIVER', 'DUPLICATE_TXN',
                                    'DUPLICATE_IMAGE', 'DATE_MISMATCH', 'UNREADABLE']
                   ),
  uploaded_at      timestamptz not null default now(),
  processed_at     timestamptz,         -- NULL = AI check still to run
  file_deleted_at  timestamptz
);

create index payment_proofs_application_idx on public.payment_proofs (application_id, uploaded_at desc);
-- Not unique: a repeated transaction ID is flagged, never blocked.
create index payment_proofs_txn_idx         on public.payment_proofs ((extracted ->> 'transaction_id'));

-- ── stripe_events ───────────────────────────────────────────────────────────
create table public.stripe_events (
  event_id        text primary key,     -- idempotency
  application_id  uuid references public.applications (id) on delete set null,
  type            text not null,
  payload         jsonb not null,
  received_at     timestamptz not null default now(),
  processed_at    timestamptz           -- NULL = received but not finished; safe to retry
);

create index stripe_events_application_idx on public.stripe_events (application_id);

-- ── messages ────────────────────────────────────────────────────────────────
create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  application_id  uuid references public.applications (id) on delete cascade, -- NULL = not about one application
  corporate_inquiry_id uuid references public.corporate_inquiries (id) on delete cascade,
  audience        text not null default 'student' check (audience in ('student', 'admin')),
  channel         text not null check (channel in ('whatsapp', 'email')),
  template        text not null,
  recipient       text,                -- email address or E.164 number; NULL = not configured yet
  subject         text,
  body            text,
  -- WhatsApp template parameters, in order ({{1}}, {{2}}, …).
  parameters      text[] not null default '{}',
  status          text not null default 'queued' check (status in ('queued', 'sent', 'delivered', 'failed')),
  attempts        smallint not null default 0,
  provider_id     text,
  error           text,
  -- e.g. "<application>:enrolment_confirmed:email" — a retry cannot send twice.
  dedupe_key      text unique,
  created_at      timestamptz not null default now(),
  sent_at         timestamptz
);

create index messages_application_idx on public.messages (application_id, created_at desc);
create index messages_provider_idx    on public.messages (provider_id);
create index messages_unsent_idx      on public.messages (created_at) where status in ('queued', 'failed');

-- ── status_log (append-only) ────────────────────────────────────────────────
create table public.status_log (
  id              bigint generated always as identity primary key,
  -- Cascade so a privacy erasure request can remove a whole application.
  application_id  uuid not null references public.applications (id) on delete cascade,
  from_status     public.application_status,
  to_status       public.application_status not null,
  actor           text not null,        -- 'system' or staff email
  reason          text,
  at              timestamptz not null default now()
);

create index status_log_application_idx on public.status_log (application_id, id);

-- ── Lifecycle rules ─────────────────────────────────────────────────────────
-- Mirrors lib/enrollment/status.ts (checked by tests/programs.test.ts).
create function public.allowed_next_statuses(p_from public.application_status)
returns public.application_status[]
language sql
immutable
set search_path = ''
as $$
  select (case p_from
    when 'submitted'          then array['payment_submitted', 'paid', 'scholarship_review', 'expired']
    when 'payment_submitted'  then array['needs_review']
    when 'needs_review'       then array['confirmed', 'rejected', 'info_requested']
    when 'info_requested'     then array['payment_submitted', 'expired']
    when 'paid'               then array['confirmed']
    when 'scholarship_review' then array['confirmed', 'rejected']
    when 'confirmed'          then array['cancelled', 'refunded']
    when 'waitlisted'         then array['submitted']
    when 'expired'            then array['submitted']
    else array[]::text[]
  end)::public.application_status[];
$$;

-- Statuses that hold a seat.
create function public.holds_seat(p_status public.application_status)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_status in ('submitted', 'payment_submitted', 'needs_review', 'info_requested',
                      'paid', 'scholarship_review', 'confirmed');
$$;

create function public.seats_taken(p_program_id uuid)
returns integer
language sql
stable
set search_path = ''
as $$
  select count(*)::integer from public.applications a
   where a.program_id = p_program_id and public.holds_seat(a.status);
$$;

create function public.enforce_application_lifecycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_seat_limit        integer;
  v_scholarship_limit integer;
  v_status_changed    boolean := tg_op = 'INSERT';
  v_takes_seat        boolean;
  v_grants_scholarship boolean;
begin
  if tg_op = 'UPDATE' then
    if new.public_ref <> old.public_ref or new.token <> old.token or new.welcome_token <> old.welcome_token
       or new.price_amount <> old.price_amount or new.price_currency <> old.price_currency
       or new.is_scholarship <> old.is_scholarship then
      raise exception 'public_ref, token, price and scholarship flag cannot change' using errcode = 'IM001';
    end if;

    v_status_changed := new.status <> old.status;
    if v_status_changed and not (new.status = any (public.allowed_next_statuses(old.status))) then
      raise exception 'Status cannot change from % to %', old.status, new.status using errcode = 'IM001';
    end if;
    -- A scholarship request skips payment; a paying applicant skips scholarship review.
    if v_status_changed and (new.is_scholarship and new.status in ('payment_submitted', 'paid')
                             or not new.is_scholarship and new.status = 'scholarship_review') then
      raise exception 'Status % does not match the enrolment path', new.status using errcode = 'IM001';
    end if;
    v_takes_seat := public.holds_seat(new.status)
                    and (not public.holds_seat(old.status) or new.program_id <> old.program_id);
  else
    if new.status not in ('submitted', 'scholarship_review', 'waitlisted') then
      raise exception 'An application cannot start as %', new.status using errcode = 'IM001';
    end if;
    v_takes_seat := public.holds_seat(new.status);
  end if;

  -- Also when a confirmed scholarship student moves to another cohort.
  v_grants_scholarship := new.status = 'confirmed' and new.is_scholarship
                          and (v_status_changed or (tg_op = 'UPDATE' and new.program_id <> old.program_id));

  if v_takes_seat or v_grants_scholarship then
    -- Lock the program so concurrent requests cannot oversell it.
    select p.seat_limit, p.scholarship_limit into v_seat_limit, v_scholarship_limit
      from public.programs p where p.id = new.program_id for update;

    if v_takes_seat and v_seat_limit is not null
       and public.seats_taken(new.program_id) >= v_seat_limit then
      raise exception 'Program is full' using errcode = 'IM002';
    end if;

    if v_grants_scholarship and (
         select count(*) from public.applications a
          where a.program_id = new.program_id and a.is_scholarship and a.status = 'confirmed' and a.id <> new.id
       ) >= v_scholarship_limit then
      raise exception 'All scholarship seats are used' using errcode = 'IM003';
    end if;
  end if;

  if v_status_changed then
    new.status_changed_at := now();
    if new.status = 'submitted' then
      new.submitted_at := now();
      new.reminder_sent_at := null;
    elsif new.status = 'confirmed' then
      new.confirmed_at := now();
    end if;
  end if;
  return new;
end;
$$;

create trigger applications_enforce_lifecycle
  before insert or update on public.applications
  for each row execute function public.enforce_application_lifecycle();

-- Actor and reason come from transition_application() via transaction-local settings.
create function public.log_application_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.status <> old.status then
    insert into public.status_log (application_id, from_status, to_status, actor, reason)
    values (new.id,
            case when tg_op = 'UPDATE' then old.status end,
            new.status,
            coalesce(nullif(current_setting('imta.actor', true), ''), 'system'),
            nullif(current_setting('imta.reason', true), ''));
  end if;
  return null;
end;
$$;

create trigger applications_log_status
  after insert or update on public.applications
  for each row execute function public.log_application_status();

-- The one way the server changes a status. Returns false (and does nothing)
-- when the row is no longer in p_from, so double clicks and repeated webhooks
-- are harmless: send messages only when this returns true.
create function public.transition_application(
  p_application_id uuid,
  p_from           public.application_status,
  p_to             public.application_status,
  p_actor          text,
  p_reason         text default null
)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_changed boolean;
begin
  if coalesce(p_actor, '') = '' then
    raise exception 'actor is required' using errcode = '22023';
  end if;
  if p_to in ('rejected', 'info_requested') and coalesce(trim(p_reason), '') = '' then
    raise exception 'A reason is required' using errcode = '22023';
  end if;

  perform set_config('imta.actor', p_actor, true);
  perform set_config('imta.reason', coalesce(p_reason, ''), true);
  update public.applications set status = p_to where id = p_application_id and status = p_from;
  v_changed := found;
  perform set_config('imta.actor', '', true);
  perform set_config('imta.reason', '', true);
  return v_changed;
end;
$$;

-- Creates an application, or reports the active one it duplicates.
-- Price and student eligibility are computed by the server (lib/enrollment).
--
-- A duplicate (same email OR WhatsApp) returns the existing /pay token, so that
-- page must not show personal details. welcome_token is never returned.
create function public.create_application(p jsonb)
returns table (application_id uuid, public_ref text, token text, status public.application_status, is_duplicate boolean)
language plpgsql
security invoker
set search_path = ''
as $$
#variable_conflict use_column
declare
  v_program public.programs;
  v_code    public.discount_codes;
  v_email   text := lower(trim(p ->> 'email'));
  v_phone   text := p ->> 'whatsapp_e164';
  v_schol   boolean := coalesce((p ->> 'is_scholarship')::boolean, false);
  v_app     public.applications;
  v_status  public.application_status;
begin
  -- Serializes submissions per program: duplicate and seat checks cannot race.
  select * into v_program from public.programs pr where pr.id = (p ->> 'program_id')::uuid for update;
  if not found or not v_program.is_open or not v_program.is_current then
    raise exception 'Program is not open' using errcode = 'IM004';
  end if;

  select * into v_app from public.applications a
   where a.program_id = v_program.id
     and (a.email = v_email or a.whatsapp_e164 = v_phone)
     and (public.holds_seat(a.status) or a.status = 'waitlisted')
   order by (a.email = v_email and a.whatsapp_e164 = v_phone) desc, (a.email = v_email) desc, a.created_at
   limit 1;
  if found then
    return query select v_app.id, v_app.public_ref, v_app.token, v_app.status, true;
    return;
  end if;

  if v_program.slug = 'professionals' and (p ->> 'profile_type') is null then
    raise exception 'profile_type is required' using errcode = '23514';
  elsif v_program.slug = 'students' and (
          coalesce(p ->> 'university', '') = '' or (p ->> 'student_proof_type') is null
          or ((p ->> 'student_proof_type') = 'id_upload' and coalesce(p ->> 'student_id_path', '') = '')) then
    raise exception 'university and student proof are required' using errcode = '23514';
  end if;
  if v_schol and v_program.scholarship_limit = 0 then
    raise exception 'This program has no scholarships' using errcode = '23514';
  end if;

  if (p ->> 'discount_code') is not null then
    select * into v_code from public.discount_codes d where d.code = p ->> 'discount_code' for update;
    if not found or not v_code.is_active
       or v_code.expires_at <= now()
       or v_code.program_id <> v_program.id
       or (select count(*) from public.applications a
            where a.discount_code = v_code.code
              and (public.holds_seat(a.status) or a.status = 'waitlisted')) >= v_code.max_uses then
      raise exception 'Discount code is not valid' using errcode = 'IM005';
    end if;
  end if;

  v_status := case
    when public.seats_taken(v_program.id) >= v_program.seat_limit then 'waitlisted'
    when v_schol then 'scholarship_review'
    else 'submitted'
  end;

  insert into public.applications
    (program_id, full_name, email, whatsapp_e164, country_code, region, profile_type, role_company,
     university, student_proof_type, student_id_path, is_scholarship, scholarship_reference,
     scholarship_note, payment_method, price_amount, price_currency, discount_code, status,
     source, utm_source, utm_medium, utm_campaign, consent_terms, consent_whatsapp_updates,
     source_path, user_agent, ip_hash)
  values
    (v_program.id, p ->> 'full_name', v_email, v_phone, p ->> 'country_code',
     (case when p ->> 'country_code' = 'PK' then 'PK' else 'INTL' end)::public.payment_region,
     p ->> 'profile_type', p ->> 'role_company', p ->> 'university',
     (p ->> 'student_proof_type')::public.student_proof_type, p ->> 'student_id_path',
     v_schol,
     case when v_schol then p ->> 'scholarship_reference' end,
     case when v_schol then p ->> 'scholarship_note' end,
     (p ->> 'payment_method')::public.payment_method,
     (p ->> 'price_amount')::numeric, p ->> 'price_currency', p ->> 'discount_code', v_status,
     p ->> 'source', p ->> 'utm_source', p ->> 'utm_medium', p ->> 'utm_campaign',
     coalesce((p ->> 'consent_terms')::boolean, false),
     coalesce((p ->> 'consent_whatsapp_updates')::boolean, false),
     p ->> 'source_path', p ->> 'user_agent', p ->> 'ip_hash')
  returning * into v_app;

  return query select v_app.id, v_app.public_ref, v_app.token, v_app.status, false;
end;
$$;

-- ── Row Level Security: staff read, nobody writes ───────────────────────────
alter table public.applications   enable row level security;
alter table public.payment_proofs enable row level security;
alter table public.stripe_events  enable row level security;
alter table public.messages       enable row level security;
alter table public.status_log     enable row level security;

create policy "Staff read applications"   on public.applications   for select to authenticated using (public.is_staff());
create policy "Staff read proofs"         on public.payment_proofs for select to authenticated using (public.is_staff());
create policy "Admins read Stripe events" on public.stripe_events  for select to authenticated using (public.is_admin());
create policy "Staff read messages"       on public.messages       for select to authenticated using (public.is_staff());
create policy "Staff read status log"     on public.status_log     for select to authenticated using (public.is_staff());

revoke all on public.applications, public.payment_proofs, public.stripe_events,
              public.messages, public.status_log from anon;
revoke insert, update, delete, truncate on public.applications, public.payment_proofs, public.stripe_events,
              public.messages, public.status_log from authenticated;
-- Append-only, even for the server.
revoke update, delete, truncate on public.status_log from service_role;
revoke all on sequence public.application_ref_seq from anon, authenticated;

revoke all on function public.create_application(jsonb) from public, anon, authenticated;
revoke all on function public.transition_application(uuid, public.application_status, public.application_status, text, text)
  from public, anon, authenticated;
revoke all on function public.seats_taken(uuid) from public, anon, authenticated;
revoke all on function public.next_application_ref() from public, anon, authenticated;
grant execute on function public.create_application(jsonb) to service_role;
grant execute on function public.transition_application(uuid, public.application_status, public.application_status, text, text)
  to service_role;
grant execute on function public.seats_taken(uuid) to service_role;
grant execute on function public.next_application_ref() to service_role;

notify pgrst, 'reload schema';
