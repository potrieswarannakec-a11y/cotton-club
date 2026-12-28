/* MothersTextiles — Cotton Club | Public Supabase Client Config */
/* Note: Only the public publishable key is placed here. Security is enforced server-side via Postgres RLS. */
window.MT_SUPABASE_URL = "https://ooiijutjrgufubavquut.supabase.co";
window.MT_SUPABASE_PUBLISHABLE_KEY = "sb_publishable_HzCfIN7zCVTNg51sgxKweg_DoZHwkdt";
window.mtSupabase = window.supabase
  ? window.supabase.createClient(window.MT_SUPABASE_URL, window.MT_SUPABASE_PUBLISHABLE_KEY)
  : null;
