-- ─────────────────────────────────────────────────────────────────────────────
-- Teachers and who teaches whom (admin dashboard).
--
-- teachers             one row per teacher; archived, never deleted
-- teacher_programs     which programs (cohorts) a teacher can teach
-- teacher_assignments  one teacher per enrolled student (a confirmed application)
--
-- Same security model as the rest: staff READ through RLS, only the server
-- WRITES (with the secret key, after checking the caller). Triggers enforce the
-- rules whoever writes.
--
-- Custom error codes: IM006 student is not enrolled, or the teacher is archived
-- or does not teach that program · IM007 teacher is full
-- ─────────────────────────────────────────────────────────────────────────────

create table public.teachers (
  id             uuid primary key default gen_random_uuid(),
  full_name      text not null check (char_length(full_name) between 2 and 80),
  email          text unique check (char_length(email) <= 254 and email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  whatsapp_e164  text check (whatsapp_e164 ~ '^\+[1-9]\d{6,14}$'),
  expertise      text check (char_length(expertise) <= 300),
  -- Free text, e.g. "Mon, Wed 8–10 pm PKT".
  availability   text check (char_length(availability) <= 300),
  -- Off = takes no new students (on leave, full schedule). Current students stay.
  is_available   boolean not null default true,
  -- Empty = no limit.
  max_students   integer check (max_students between 1 and 1000),
  notes          text check (char_length(notes) <= 1000),
  -- Off = archived: hidden from assignment. Kept for history.
  is_active      boolean not null default true,
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create trigger teachers_set_updated_at
  before update on public.teachers
  for each row execute function public.set_updated_at();

create table public.teacher_programs (
  teacher_id  uuid not null references public.teachers (id) on delete cascade,
  program_id  uuid not null references public.programs (id) on delete cascade,
  primary key (teacher_id, program_id)
);

create index teacher_programs_program_idx on public.teacher_programs (program_id);

create table public.teacher_assignments (
  application_id  uuid primary key references public.applications (id) on delete cascade,
  teacher_id      uuid not null references public.teachers (id),
  assigned_by     text not null check (char_length(assigned_by) <= 254),
  assigned_at     timestamptz not null default now()
);

create index teacher_assignments_teacher_idx on public.teacher_assignments (teacher_id);

-- Only enrolled students, only active teachers who teach that program, and
-- never past a teacher's limit. The teacher row is locked so two staff
-- assigning at once cannot both take the last place.
create function public.check_teacher_assignment()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  t public.teachers;
  app_program uuid;
  app_status public.application_status;
  taken integer;
begin
  if tg_op = 'UPDATE' and new.teacher_id = old.teacher_id and new.application_id = old.application_id then
    return new;
  end if;

  select * into t from public.teachers where id = new.teacher_id for update;
  select program_id, status into app_program, app_status from public.applications where id = new.application_id;

  if app_status is distinct from 'confirmed' then
    raise exception 'Only enrolled (confirmed) students can get a teacher' using errcode = 'IM006';
  end if;
  if not t.is_active then
    raise exception 'This teacher is archived' using errcode = 'IM006';
  end if;
  if not exists (select 1 from public.teacher_programs where teacher_id = t.id and program_id = app_program) then
    raise exception 'This teacher does not teach that program' using errcode = 'IM006';
  end if;

  if t.max_students is not null then
    select count(*) into taken
      from public.teacher_assignments ta
      join public.applications a on a.id = ta.application_id
     where ta.teacher_id = t.id and a.status = 'confirmed' and ta.application_id <> new.application_id;
    if taken >= t.max_students then
      raise exception 'This teacher is full' using errcode = 'IM007';
    end if;
  end if;
  return new;
end;
$$;

create trigger teacher_assignments_check
  before insert or update on public.teacher_assignments
  for each row execute function public.check_teacher_assignment();

alter table public.teachers enable row level security;
alter table public.teacher_programs enable row level security;
alter table public.teacher_assignments enable row level security;

create policy "Staff read teachers"            on public.teachers            for select to authenticated using (public.is_staff());
create policy "Staff read teacher programs"    on public.teacher_programs    for select to authenticated using (public.is_staff());
create policy "Staff read teacher assignments" on public.teacher_assignments for select to authenticated using (public.is_staff());

revoke all on public.teachers, public.teacher_programs, public.teacher_assignments from anon;
revoke insert, update, delete, truncate on public.teachers, public.teacher_programs, public.teacher_assignments from authenticated;
revoke all on function public.check_teacher_assignment from public, anon, authenticated;

notify pgrst, 'reload schema';
