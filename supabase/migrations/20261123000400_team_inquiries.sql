-- ─────────────────────────────────────────────────────────────────────────────
-- Team-training quote form (Fix List item 18). Extends corporate_inquiries.
-- The deployed form and submit_corporate_inquiry() keep working: old columns
-- and values stay, and fields the new form does not ask for become optional.
-- ─────────────────────────────────────────────────────────────────────────────

alter table public.corporate_inquiries
  add column team_size    text check (team_size in ('1-10', '11-50', '51-200', '200+')),
  add column timeline     text check (char_length(timeline) <= 100),
  add column source       text check (char_length(source) <= 60),
  add column utm_source   text check (char_length(utm_source) <= 150),
  add column utm_medium   text check (char_length(utm_medium) <= 150),
  add column utm_campaign text check (char_length(utm_campaign) <= 150),
  -- Separates these leads from individual applications.
  add column tag          text not null default 'team-training' check (char_length(tag) <= 60),
  alter column contact_name       drop not null,
  alter column company_size       drop not null,
  alter column training_interests drop not null,
  add constraint corporate_inquiries_has_size check (team_size is not null or company_size is not null);

create index corporate_inquiries_status_idx on public.corporate_inquiries (status, created_at desc);

-- A repeat inquiry from the same work email within 24 hours refreshes the open
-- one. The first visit's source and UTM values are kept.
create function public.submit_team_inquiry(
  p_company_name  text,
  p_work_email    text,
  p_team_size     text,
  p_format        text,
  p_country_code  text,
  p_timeline      text,
  p_message       text default null,
  p_source        text default null,
  p_utm_source    text default null,
  p_utm_medium    text default null,
  p_utm_campaign  text default null,
  p_source_path   text default null,
  p_user_agent    text default null,
  p_ip_hash       text default null
)
returns table (inquiry_id uuid, is_duplicate boolean)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_id uuid;
begin
  if p_team_size is null or p_format is null or p_format not in ('online', 'on_site') then
    raise exception 'team_size and format are required' using errcode = '23514';
  end if;

  -- Serialize submissions from the same address.
  perform pg_advisory_xact_lock(hashtext('team-inquiry:' || lower(p_work_email)));

  update public.corporate_inquiries c
     set company_name        = p_company_name,
         team_size           = p_team_size,
         delivery_preference = p_format,
         country_code        = p_country_code,
         timeline            = p_timeline,
         message             = coalesce(p_message, c.message),
         submission_count    = c.submission_count + 1,
         source_path         = p_source_path,
         user_agent          = p_user_agent,
         ip_hash             = p_ip_hash
   where c.id = (
           select c2.id from public.corporate_inquiries c2
            where c2.work_email = lower(p_work_email)
              and c2.status = 'new'
              and c2.created_at > now() - interval '24 hours'
            order by c2.created_at desc
            limit 1
         )
  returning c.id into v_id;

  if v_id is not null then
    return query select v_id, true;
    return;
  end if;

  insert into public.corporate_inquiries
    (company_name, work_email, team_size, delivery_preference, country_code, timeline, message,
     source, utm_source, utm_medium, utm_campaign, source_path, user_agent, ip_hash)
  values
    (p_company_name, lower(p_work_email), p_team_size, p_format, p_country_code, p_timeline, p_message,
     p_source, p_utm_source, p_utm_medium, p_utm_campaign, p_source_path, p_user_agent, p_ip_hash)
  returning id into v_id;

  return query select v_id, false;
end;
$$;

revoke all on function public.submit_team_inquiry from public, anon, authenticated;
grant execute on function public.submit_team_inquiry to service_role;

notify pgrst, 'reload schema';
