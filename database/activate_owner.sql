-- Run AFTER database/setup.sql and creating the dedicated Auth user.
-- Change the email here AND ownerEmail in assets/js/config-v7.js only if you use another account.
-- No password is stored here. The password is managed in Supabase Authentication.
DO $$
DECLARE owner_id uuid;
BEGIN
  SELECT id INTO owner_id FROM auth.users WHERE lower(email) = lower('unzip-owner@unzip.website');
  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'Create the owner account in Authentication > Users first.';
  END IF;
  INSERT INTO public.unzip_admins(user_id) VALUES(owner_id) ON CONFLICT DO NOTHING;
END $$;
-- Verify the account is present in the allowlist.
SELECT a.user_id, u.email FROM public.unzip_admins a JOIN auth.users u ON a.user_id=u.id;
