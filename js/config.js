// Your Supabase project's values (Supabase dashboard > Project Settings > API Keys > Publishable key).
// Both are SAFE to put in the browser: the anon key can only do what the database
// rules in supabase/schema.sql allow. NEVER put your Anthropic API key in this file.
//
// Empty on purpose: accounts were removed on 2026-12-28, so the site only saves on the visitor's device.
// Bringing accounts back also needs the sign-in code from git history (see commit 85e93d5).

export const SUPABASE_URL = '';
export const SUPABASE_ANON_KEY = '';

// Turn this on after deploying supabase/functions/ai and setting ANTHROPIC_API_KEY (see README).
export const AI_ENABLED = false;
