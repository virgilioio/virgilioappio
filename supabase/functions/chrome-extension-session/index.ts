// chrome-extension-session (Gio for Chrome, phase 0, 2026-12-17)
//
// Gives the Chrome extension a session of its own. The sign-in page
// (/chrome-oauth/start) calls this with the signed-in person's own token; the
// answer is a one-time code (Supabase's hashed magic-link token) that the
// extension's service worker trades for a fresh session with verifyOtp.
//
// Why not hand over the browser's session: a refresh token belongs to one
// client. Two clients refreshing the same one trip Supabase's reuse detection
// and sign each other out. The code opens a second session for the same
// person, so the tab and the panel never share a token.
//
// The code is single-use, expires with the project's OTP window, and travels
// only in a URL hash to the extension's chromiumapp.org callback (never to a
// server). Nothing is stored here.
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.45.0';
import { handlePreflight, corsHeadersFor } from "../_shared/cors.ts";

const admin = createClient(
  Deno.env.get('SUPABASE_URL') ?? '',
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
);

function json(body: unknown, status: number, cors: Record<string, string>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

serve(async (req) => {
  const pre = handlePreflight(req);
  if (pre) return pre;
  const cors = corsHeadersFor(req.headers.get('Origin') ?? req.headers.get('origin') ?? undefined);

  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405, cors);

  const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  if (!token) return json({ error: 'Sign in first.' }, 401, cors);

  const { data: { user }, error: authError } = await admin.auth.getUser(token);
  if (authError || !user?.email) return json({ error: 'Sign in first.' }, 401, cors);

  // Only an active member gets a session for the extension. The gateway checks
  // seats and workspaces on every call after this.
  const { data: member } = await admin
    .from('members')
    .select('id')
    .eq('user_id', user.id)
    .eq('user_status', 'active')
    .limit(1)
    .maybeSingle();
  if (!member) return json({ error: 'This account is not an active member of a workspace.' }, 403, cors);

  const { data, error } = await admin.auth.admin.generateLink({ type: 'magiclink', email: user.email });
  const hashed = data?.properties?.hashed_token;
  if (error || !hashed) {
    console.error('[chrome-extension-session] generateLink failed:', error?.message ?? 'no hashed_token');
    return json({ error: 'Could not prepare the sign-in. Try again.' }, 500, cors);
  }

  console.log(`[chrome-extension-session] code issued for user ${user.id.slice(0, 8)}`);
  return json({ token_hash: hashed }, 200, cors);
});
