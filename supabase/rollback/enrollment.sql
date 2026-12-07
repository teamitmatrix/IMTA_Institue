-- Undoes migrations 20261123000100 … 20261126000100. Only for a failed launch:
-- it refuses to run once anything real has been stored in the new tables.
-- Run it with `npm run db -- rollback --yes`.

do $$
begin
  if exists (select 1 from public.applications)
     or exists (select 1 from public.teachers)
     or exists (select 1 from public.corporate_inquiries where team_size is not null and company_size is null)
     or exists (select 1 from storage.objects where bucket_id in ('payment-proofs', 'student-ids')) then
    raise exception 'The enrolment tables hold real data. Rolling back would delete it.';
  end if;
end $$;

-- Policies and functions back to the JWT-based staff check.
drop policy "Admins manage staff" on public.staff_members;
alter policy "Staff manage settings" on public.site_settings using (public.is_staff()) with check (public.is_staff());
alter policy "Staff manage courses"  on public.courses using (public.is_staff()) with check (public.is_staff());
alter policy "Staff manage cohorts"  on public.cohort_information using (public.is_staff()) with check (public.is_staff());

drop table public.teacher_assignments, public.teacher_programs, public.teachers;
drop function public.check_teacher_assignment();

drop table public.staff_log, public.sessions, public.status_log, public.messages, public.stripe_events,
           public.payment_proofs, public.applications, public.payment_accounts, public.discount_codes, public.programs;

drop function public.create_application(jsonb);
drop function public.transition_application(uuid, public.application_status, public.application_status, text, text);
drop function public.log_application_status();
drop function public.enforce_application_lifecycle();
drop function public.seats_taken(uuid);
drop function public.holds_seat(public.application_status);
drop function public.allowed_next_statuses(public.application_status);
drop function public.new_application_token();
drop function public.next_application_ref();
drop sequence public.application_ref_seq;
drop type public.application_status, public.payment_region, public.payment_method, public.student_proof_type;

create or replace function public.is_staff()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce((auth.jwt() -> 'app_metadata' ->> 'role') in ('admin', 'staff'), false);
$$;
drop function public.is_admin();
drop function public.current_staff_role();
drop table public.staff_members;
drop type public.staff_role;

-- Team form columns.
drop function public.submit_team_inquiry;
drop index public.corporate_inquiries_status_idx;
alter table public.corporate_inquiries
  drop constraint corporate_inquiries_has_size,
  drop column team_size, drop column timeline, drop column source, drop column utm_source,
  drop column utm_medium, drop column utm_campaign, drop column tag,
  alter column contact_name set not null,
  alter column company_size set not null,
  alter column training_interests set not null;

delete from public.site_settings where key in (
  'payment_reminder_hours', 'payment_expiry_hours', 'review_alert_hours', 'student_email_suffixes', 'whatsapp_enabled',
  'program_links', 'team_inquiry_email', 'admin_alert_numbers', 'setup_checklist');

-- The old table gets its name back, and its function points at it again.
alter table public.legacy_applications rename to applications;
alter index public.legacy_applications_pkey           rename to applications_pkey;
alter index public.legacy_applications_open_unique    rename to applications_open_unique;
alter index public.legacy_applications_created_at_idx rename to applications_created_at_idx;
alter index public.legacy_applications_status_idx     rename to applications_status_idx;

do $$
declare
  v_definition text;
begin
  select replace(pg_get_functiondef(p.oid), 'public.legacy_applications', 'public.applications') into v_definition
    from pg_proc p where p.proname = 'submit_application' and p.pronamespace = 'public'::regnamespace;
  execute v_definition;
end $$;

notify pgrst, 'reload schema';

-- The two empty storage buckets stay (Supabase only deletes buckets through its API).
