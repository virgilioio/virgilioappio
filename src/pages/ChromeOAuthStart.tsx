import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { GoGioLogo } from '@/components/GoGioLogo';
import { supabase } from '@/integrations/supabase/client';
import { getChromeExtensionRedirectUrl, validateChromeRedirectUri } from '@/constants/chromeExtension';
import { Chrome, LogIn } from 'lucide-react';
import { BrandDot } from '@/components/ui/BrandDot';

/**
 * Chrome OAuth Start Page
 * 
 * This page is opened by the Chrome extension via chrome.identity.launchWebAuthFlow.
 * 
 * Flow:
 * 1. Check if user has an active Supabase session
 * 2. If logged in: hand the extension a session of its own and redirect to its callback
 * 3. If not logged in: Show login prompt with redirect back to this page
 *
 * The hand-off (Gio for Chrome, 2026-12-17): the extension asks with `v=2`, and
 * gets `#token_hash=<one-time code>` from chrome-extension-session, which its
 * service worker trades for a fresh session (verifyOtp). The tab and the panel
 * never share a refresh token, so refreshing one can't sign the other out.
 * Without `v=2` (the old LinkedIn Companion) the hash carries `#token=<access
 * token>` as before; that path goes once the old extension is retired.
 */
export default function ChromeOAuthStart() {
  const navigate = useNavigate();
  const [needsLogin, setNeedsLogin] = useState(false);
  const [isChecking, setIsChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Read and validate redirect_uri from query string
  const search = new URLSearchParams(window.location.search);
  const redirectUriParam = search.get('redirect_uri');
  // Gio for Chrome (the side panel) asks with v=2; the old LinkedIn Companion sends nothing.
  const handoffV2 = search.get('v') === '2';
  const validatedRedirectUri = redirectUriParam && validateChromeRedirectUri(redirectUriParam)
    ? redirectUriParam
    : null;
  const invalidRedirectUri = redirectUriParam && !validatedRedirectUri;

  useEffect(() => {
    const checkSessionAndRedirect = async () => {
      // If redirect_uri was provided but invalid, show error immediately
      if (invalidRedirectUri) {
        setError('Invalid redirect URI. This extension is not authorized.');
        setIsChecking(false);
        return;
      }

      try {
        // First check if there's any session
        const { data: { session }, error: sessionError } = await supabase.auth.getSession();

        if (sessionError) {
          console.error('[ChromeOAuth] Session error:', sessionError);
          setError('Failed to check authentication status');
          setIsChecking(false);
          return;
        }

        if (!session) {
          // No session - show login prompt
          setNeedsLogin(true);
          setIsChecking(false);
          return;
        }

        // Session exists - refresh it to get a fresh, valid access token
        // This is critical: getSession() may return a cached expired token
        console.log('[ChromeOAuth] Session found, refreshing to get fresh token...');
        const { data: refreshData, error: refreshError } = await supabase.auth.refreshSession();

        if (refreshError || !refreshData.session?.access_token) {
          console.error('[ChromeOAuth] Refresh error:', refreshError);
          // Session expired and can't be refreshed - need to login again
          setNeedsLogin(true);
          setIsChecking(false);
          return;
        }

        const freshToken = refreshData.session.access_token;
        console.log('[ChromeOAuth] Got fresh token, length:', freshToken.length);

        const baseRedirect = validatedRedirectUri || getChromeExtensionRedirectUrl();
        let redirectUrl: string;
        if (handoffV2) {
          // A one-time code for a session of the extension's own.
          const { data: handoff, error: handoffError } = await supabase.functions.invoke<{ token_hash?: string; error?: string }>(
            'chrome-extension-session',
            { headers: { Authorization: `Bearer ${freshToken}` } },
          );
          if (handoffError || !handoff?.token_hash) {
            console.error('[ChromeOAuth] Hand-off failed:', handoffError?.message ?? handoff?.error);
            setError(handoff?.error || "Gio couldn't prepare the sign-in for the extension.");
            setIsChecking(false);
            return;
          }
          redirectUrl = `${baseRedirect}#token_hash=${encodeURIComponent(handoff.token_hash)}`;
        } else {
          redirectUrl = `${baseRedirect}#token=${encodeURIComponent(freshToken)}`;
        }
        
        // Use replace to avoid adding to history and ensure clean redirect
        window.location.replace(redirectUrl);
        // Keep checking state true to prevent UI flash before redirect
      } catch (err) {
        console.error('[ChromeOAuth] Unexpected error:', err);
        setError('An unexpected error occurred');
        setIsChecking(false);
      }
    };

    checkSessionAndRedirect();
  }, []);

  const handleLoginClick = () => {
    // Redirect to login with a redirect parameter to come back here, preserving redirect_uri
    const back = new URLSearchParams();
    if (validatedRedirectUri) back.set('redirect_uri', validatedRedirectUri);
    if (handoffV2) back.set('v', '2');
    const query = back.toString();
    const loginPath = `/auth?redirect=${encodeURIComponent(`/chrome-oauth/start${query ? `?${query}` : ''}`)}`;
    navigate(loginPath);
  };

  // Show loading spinner while checking session
  if (isChecking) {
    return (
      <div className="min-h-screen bg-virgilio-cream flex items-center justify-center">
        <BrandDot message="Connecting to GoGio..." />
      </div>
    );
  }

  // Show error state
  if (error) {
    return (
      <div className="min-h-screen bg-virgilio-cream flex items-center justify-center p-6">
        <div className="max-w-md w-full text-center space-y-6">
          <GoGioLogo size="lg" />
          <div className="bg-destructive/10 border border-destructive/20 rounded-lg p-4">
            <p className="text-destructive">{error}</p>
          </div>
          <Button onClick={() => window.location.reload()} variant="outline">
            Try Again
          </Button>
        </div>
      </div>
    );
  }

  // Show login prompt
  if (needsLogin) {
    return (
      <div className="min-h-screen bg-virgilio-cream flex items-center justify-center p-6">
        <div className="max-w-md w-full">
          <div className="bg-card border border-border rounded-2xl shadow-lg p-8 text-center space-y-6">
            <div className="flex justify-center">
              <GoGioLogo size="lg" />
            </div>
            
            <div className="space-y-2">
              <div className="flex justify-center">
                <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center">
                  <Chrome className="h-8 w-8 text-primary" />
                </div>
              </div>
              <h1 className="text-2xl font-semibold text-foreground">
                Connect Chrome Extension
              </h1>
              <p className="text-muted-foreground">
                You need to be logged in to GoGio to connect the Chrome extension.
              </p>
            </div>

            <Button
              onClick={handleLoginClick}
              size="lg"
              className="w-full h-12 text-base font-medium"
            >
              <LogIn className="mr-2 h-5 w-5" />
              Open GoGio Login
            </Button>

            <p className="text-xs text-muted-foreground">
              After logging in, you'll be automatically redirected back to complete the connection.
            </p>
          </div>
        </div>
      </div>
    );
  }

  // Fallback (shouldn't reach here)
  return null;
}
