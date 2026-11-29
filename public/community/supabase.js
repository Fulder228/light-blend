import { loadCommunityConfig, isCommunityConfigured } from './config.js';

let clientPromise = null;

/**
 * The browser client. It is created only when config.json has both public
 * values, and the SDK is imported lazily so a page without a backend never
 * pulls a network dependency.
 */
export async function getSupabaseClient() {
  const config = await loadCommunityConfig();
  if (!isCommunityConfigured(config)) return null;

  if (!clientPromise) {
    clientPromise = import('@supabase/supabase-js')
      .then(({ createClient }) =>
        createClient(config.supabaseUrl, config.supabaseAnonKey, {
          auth: {
            // Implicit flow: an emailed confirmation or recovery link carries
            // the session itself, so it works in whichever browser opens it
            // (a phone, another machine). PKCE ties the link to a verifier
            // stored in the browser that started the request, which fails
            // the moment you open the mail somewhere else. Redirects always
            // land on account.html, which has no hash routes of its own.
            flowType: 'implicit',
            detectSessionInUrl: true,
            persistSession: true,
            autoRefreshToken: true,
          },
        })
      )
      .catch((error) => {
        clientPromise = null;
        throw error;
      });
  }

  return clientPromise;
}
