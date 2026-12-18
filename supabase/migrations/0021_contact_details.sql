-- Contact details mentors and mentees share with each other, now that
-- messaging and scheduling are switched off in the app.
--
-- user_profiles.phone (existing) is now saved as "+<country code> <digits>".
-- whatsapp: a phone number in the same format (WhatsApp links need the full
-- international number). telegram: a username without the @.
--
-- Apply in Supabase after 0020 (idempotent).

alter table public.user_profiles
  add column if not exists whatsapp text,
  add column if not exists telegram text;
