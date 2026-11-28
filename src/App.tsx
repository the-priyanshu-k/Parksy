import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut } from 'firebase/auth';
import { auth, googleProvider } from './lib/firebase';
import type { AuthMode } from './services/parksyClient';
import type { WorkspaceState } from './types/dashboard';

const DashboardRouter = React.lazy(() => import('./components/DashboardRouter'));

interface EmailAuthEventDetail {
  isSignUp: boolean;
  role: 'user' | 'owner';
  fullName: string;
  phone: string;
  email: string;
  password: string;
  onResult?: (res: { ok: boolean; error?: string }) => void;
}

interface GoogleAuthEventDetail {
  role: 'user' | 'owner';
  ack?: () => void;
  onResult?: (res: { ok: boolean; error?: string }) => void;
}

type ParksyWindow = Window & {
  __parksyAuthBridgeReady?: boolean;
  __parksySignInWithGoogle?: (detail: GoogleAuthEventDetail) => void;
};

function formatGoogleAuthError(err: unknown): string {
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  const msg = err instanceof Error ? err.message : String(err || '');

  if (code === 'auth/popup-blocked' || msg.includes('auth/popup-blocked')) {
    return 'Your browser blocked the Google sign-in popup. Please allow popups for this site and click Google again, or use Email below.';
  }
  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    msg.includes('popup-closed-by-user') ||
    msg.includes('cancelled-popup-request')
  ) {
    return 'Google sign-in popup was closed before completing. Click Google to try again or continue with Email below.';
  }
  if (code === 'auth/unauthorized-domain' || msg.includes('auth/unauthorized-domain')) {
    return 'This preview domain is not authorized for Google Sign-In in Firebase yet. Please sign in with Email below or authorize this domain in Firebase Console.';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network-request-failed')) {
    return 'Network error while contacting Google Sign-In. Check your connection and try again.';
  }
  if (msg.includes('Quota exceeded')) {
    return 'Daily Firestore free-tier quota was reached. Please try again tomorrow or sign in with Email below.';
  }
  if (msg.startsWith('{') && msg.includes('operationType')) {
    return 'Signed in with Google, but your profile could not be loaded from Firestore. Please retry or use Email sign-in below.';
  }
  return msg || 'Google sign-in could not be completed. You can continue with Email below.';
}

function SessionLoadingOverlay({ label }: { label: string }) {
  return (
    <div className="fixed inset-0 z-[180] bg-white/95 backdrop-blur-sm flex flex-col items-center justify-center gap-3">
      <div
        className="w-7 h-7 rounded-full border-2 border-[#c6f35c] border-t-[#10291a] animate-spin"
        aria-hidden="true"
      />
      <p className="text-sm font-medium text-[#10291a]">{label}</p>
    </div>
  );
}

export default function App() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [authMode, setAuthMode] = useState<AuthMode>('parksy_email');
  const [activeRoleView, setActiveRoleView] = useState<'user' | 'owner'>('user');
  const [loadingSession, setLoadingSession] = useState(false);

  // Sync body class so landing page hides cleanly when dashboard is open
  useEffect(() => {
    const active = Boolean(workspace);
    document.body.classList.toggle('parksy-dashboard-active', active);
    if (active) {
      if (window.location.hash === '#login') {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      window.scrollTo(0, 0);
    }
    return () => {
      document.body.classList.remove('parksy-dashboard-active');
    };
  }, [workspace]);

  const googleSignInInFlightRef = useRef(false);

  // Listen for existing Firebase Auth session (Google Sign-In)
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      // Never race with an explicit interactive Google Sign-In click
      if (!fbUser || googleSignInInFlightRef.current) return;
      setLoadingSession(true);
      try {
        const { loadOrBootstrapFirebaseWorkspace } = await import('./services/parksyClient');
        const ws = await loadOrBootstrapFirebaseWorkspace(fbUser, 'user');
        setAuthMode('google_firebase');
        setActiveRoleView(ws.profile.roleMode === 'owner' ? 'owner' : 'user');
        setWorkspace(ws);
      } catch (err) {
        console.error('Failed loading Firebase workspace:', err);
      } finally {
        setLoadingSession(false);
      }
    });
    return () => unsub();
  }, []);

  // Bridge #authPage email & Google login/signup form -> Express / Firebase Auth + Dashboards
  useEffect(() => {
    const onEmailAuth = async (ev: Event) => {
      const detail = (ev as CustomEvent<EmailAuthEventDetail>).detail;
      if (!detail) return;
      setLoadingSession(true);
      try {
        const { apiLoginEmail, apiRegisterEmail } = await import('./services/parksyClient');
        const res = detail.isSignUp
          ? await apiRegisterEmail({
              fullName: detail.fullName,
              email: detail.email,
              phone: detail.phone,
              password: detail.password,
              roleMode: detail.role,
            })
          : await apiLoginEmail({
              email: detail.email,
              password: detail.password,
              roleMode: detail.role,
            });
        setAuthMode('parksy_email');
        setActiveRoleView(detail.role);
        setWorkspace(res.workspace);
        detail.onResult?.({ ok: true });
      } catch (err) {
        detail.onResult?.({
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to sign in.',
        });
      } finally {
        setLoadingSession(false);
      }
    };

    const runGoogleSignIn = (detail: GoogleAuthEventDetail) => {
      detail.ack?.();
      if (googleSignInInFlightRef.current) {
        detail.onResult?.({
          ok: false,
          error: 'Google sign-in is already open in another window.',
        });
        return;
      }

      googleSignInInFlightRef.current = true;
      // CRITICAL: Invoke signInWithPopup synchronously inside the click event turn
      // BEFORE any React state update or dynamic import so Chrome preserves user gesture activation.
      signInWithPopup(auth, googleProvider)
        .then(async (cred) => {
          setLoadingSession(true);
          const { loadOrBootstrapFirebaseWorkspace } = await import('./services/parksyClient');
          const ws = await loadOrBootstrapFirebaseWorkspace(cred.user, detail.role);
          setAuthMode('google_firebase');
          setActiveRoleView(detail.role);
          setWorkspace(ws);
          detail.onResult?.({ ok: true });
        })
        .catch((err) => {
          console.error('Google sign-in failed:', err);
          detail.onResult?.({
            ok: false,
            error: formatGoogleAuthError(err),
          });
        })
        .finally(() => {
          googleSignInInFlightRef.current = false;
          setLoadingSession(false);
        });
    };

    const onGoogleAuth = (ev: Event) => {
      const detail = (ev as CustomEvent<GoogleAuthEventDetail>).detail;
      if (!detail) return;
      runGoogleSignIn(detail);
    };

    const win = window as ParksyWindow;
    win.__parksySignInWithGoogle = runGoogleSignIn;
    win.__parksyAuthBridgeReady = true;
    window.addEventListener('parksy-email-auth', onEmailAuth);
    window.addEventListener('parksy-google-auth', onGoogleAuth);
    window.dispatchEvent(new CustomEvent('parksy-auth-bridge-ready'));
    return () => {
      window.removeEventListener('parksy-email-auth', onEmailAuth);
      window.removeEventListener('parksy-google-auth', onGoogleAuth);
      if (win.__parksySignInWithGoogle === runGoogleSignIn) {
        delete win.__parksySignInWithGoogle;
      }
    };
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      if (authMode === 'google_firebase') {
        await signOut(auth);
      } else {
        const { apiLogoutEmail } = await import('./services/parksyClient');
        await apiLogoutEmail();
      }
    } finally {
      setWorkspace(null);
      if (window.location.hash === '#login') {
        history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      const authPage = document.getElementById('authPage');
      if (authPage) {
        authPage.classList.remove('open');
        authPage.setAttribute('aria-hidden', 'true');
      }
      document.body.style.overflow = '';
    }
  }, [authMode]);

  const handleSwitchToUser = useCallback(async () => {
    setActiveRoleView('user');
    if (authMode === 'parksy_email') {
      const { apiFetchEmailWorkspace } = await import('./services/parksyClient');
      const refreshed = await apiFetchEmailWorkspace();
      if (refreshed) setWorkspace(refreshed);
    }
  }, [authMode]);

  if (!workspace && !loadingSession) {
    return null;
  }

  if (loadingSession && !workspace) {
    return <SessionLoadingOverlay label="Loading your Parksy workspace..." />;
  }

  if (!workspace) {
    return null;
  }

  return (
    <Suspense fallback={<SessionLoadingOverlay label="Loading your Parksy dashboard..." />}>
      <DashboardRouter
        workspace={workspace}
        authMode={authMode}
        activeRoleView={activeRoleView}
        onUpdateWorkspace={setWorkspace}
        onSwitchToOwner={() => setActiveRoleView('owner')}
        onSwitchToUser={() => void handleSwitchToUser()}
        onLogout={() => void handleLogout()}
      />
    </Suspense>
  );
}
