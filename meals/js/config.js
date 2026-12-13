// Supabase project for the family's data. Neither value is a secret: the
// publishable key only lets a browser talk to the project, and the database's
// row level security refuses everything unless a family member is signed in.
// See meals/SETUP.md.
export const CONFIG = {
  SUPABASE_URL: 'https://mamjhyelhyvauymohnbf.supabase.co',
  SUPABASE_KEY: 'sb_publishable_QoA_uxbbGs-Q8JYK_9Yl-A_cNBEKQdj',
  // Kids sign in with their first name; this made-up domain turns it into the
  // account's email. Must match KID_DOMAIN in supabase/functions/family/index.ts.
  KID_DOMAIN: 'kids.meals.invalid',
};

export const isConfigured = () => !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_KEY);
export const isDemo = () => new URLSearchParams(location.search).has('demo');
