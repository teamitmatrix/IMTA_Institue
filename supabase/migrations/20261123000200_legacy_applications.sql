-- ─────────────────────────────────────────────────────────────────────────────
-- Frees the name `applications` for the enrolment system without losing data.
--
-- The live course-interest form writes to `applications`, whose shape does not
-- fit the Build Spec. The table is renamed (rows, policies and triggers stay)
-- and submit_application() is repointed with the SAME signature, so the
-- deployed site keeps working before and after this migration.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.applications rename to legacy_applications;
alter index public.applications_pkey           rename to legacy_applications_pkey;
alter index public.applications_open_unique    rename to legacy_applications_open_unique;
alter index public.applications_created_at_idx rename to legacy_applications_created_at_idx;
alter index public.applications_status_idx     rename to legacy_applications_status_idx;

create or replace function public.submit_application(
  p_full_name      text,
  p_email          text,
  p_role_title     text,
  p_course_slug    text,
  p_country_code   text,
  p_learner_status public.learner_status,
  p_message        text,
  p_source_path    text,
  p_user_agent     text,
  p_ip_hash        text
)
returns table (application_id uuid, is_duplicate boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  update public.legacy_applications a
     set full_name        = p_full_name,
         role_title       = p_role_title,
         country_code     = p_country_code,
         learner_status   = p_learner_status,
         message          = coalesce(p_message, a.message),
         submission_count = a.submission_count + 1,
         source_path      = p_source_path,
         user_agent       = p_user_agent,
         ip_hash          = p_ip_hash
   where a.email = lower(p_email)
     and a.course_slug = p_course_slug
     and a.status in ('new', 'contacted')
  returning a.id into v_id;

  if v_id is not null then
    return query select v_id, true;
    return;
  end if;

  begin
    insert into public.legacy_applications
      (full_name, email, role_title, course_slug, country_code, learner_status, message, source_path, user_agent, ip_hash)
    values
      (p_full_name, lower(p_email), p_role_title, p_course_slug, p_country_code, p_learner_status, p_message, p_source_path, p_user_agent, p_ip_hash)
    returning id into v_id;
    return query select v_id, false;
  exception when unique_violation then
    -- A concurrent request inserted the same email + course first.
    select a.id into v_id
      from public.legacy_applications a
     where a.email = lower(p_email)
       and a.course_slug = p_course_slug
       and a.status in ('new', 'contacted');
    return query select v_id, true;
  end;
end;
$$;
