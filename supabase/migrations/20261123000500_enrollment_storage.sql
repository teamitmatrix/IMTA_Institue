-- ─────────────────────────────────────────────────────────────────────────────
-- Private buckets for payment screenshots and student IDs. No storage.objects
-- policies on purpose: only the server (secret key) can read or write, and
-- staff see files through signed URLs that expire in 10 minutes.
-- ─────────────────────────────────────────────────────────────────────────────

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('payment-proofs', 'payment-proofs', false, 8388608,
   array['image/jpeg', 'image/png', 'image/heic', 'image/heif', 'application/pdf']),
  ('student-ids', 'student-ids', false, 5242880,
   array['image/jpeg', 'image/png', 'application/pdf'])
on conflict (id) do update set
  public             = excluded.public,
  file_size_limit    = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
