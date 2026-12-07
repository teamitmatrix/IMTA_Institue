-- ─────────────────────────────────────────────────────────────────────────────
-- Admin dashboard (Build Spec: "Admin dashboard", "Extra tables"): class
-- sessions, the staff action log and settings for the student welcome page.
-- ─────────────────────────────────────────────────────────────────────────────

create table public.sessions (
  id                uuid primary key default gen_random_uuid(),
  program_id        uuid not null references public.programs (id) on delete cascade,
  type              text not null check (type in ('orientation', 'class')),
  number            smallint not null check (number > 0),
  title             text not null check (char_length(title) between 1 and 200),
  starts_at         timestamptz not null,
  duration_minutes  smallint not null default 120 check (duration_minutes between 5 and 600),
  zoom_meeting_id   text,
  recording_url     text,
  homework_text     text,
  homework_due_at   timestamptz,
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  unique (program_id, type, number)
);

create index sessions_starts_at_idx on public.sessions (starts_at);

create trigger sessions_set_updated_at
  before update on public.sessions
  for each row execute function public.set_updated_at();

-- Who changed a setting, a name or a cohort. Status changes are in status_log.
create table public.staff_log (
  id              bigint generated always as identity primary key,
  actor           text not null,
  action          text not null,
  detail          text,
  application_id  uuid references public.applications (id) on delete cascade,
  at              timestamptz not null default now()
);

create index staff_log_at_idx on public.staff_log (at desc);

alter table public.sessions enable row level security;
alter table public.staff_log enable row level security;

create policy "Staff read sessions"   on public.sessions  for select to authenticated using (public.is_staff());
create policy "Admins manage sessions" on public.sessions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "Admins read staff log" on public.staff_log for select to authenticated using (public.is_admin());

revoke all on public.sessions, public.staff_log from anon;
revoke insert, update, delete, truncate on public.staff_log from authenticated;
revoke update, delete, truncate on public.staff_log from service_role;

insert into public.site_settings (key, value, is_public, description) values
  ('setup_checklist', '["Create your accounts for the AI tools we will use", "Install Zoom and test your sound and camera", "Join the community group"]',
   false, 'Steps shown to confirmed students on the welcome page.');

notify pgrst, 'reload schema';
