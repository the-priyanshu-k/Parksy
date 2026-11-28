import React, { Suspense, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import type { AuthMode } from '../services/parksyClient';
import type { WorkspaceState } from '../types/dashboard';
import { ErrorBoundary } from './common/ErrorBoundary';

const UserDashboardShell = React.lazy(() =>
  import('./dashboard/UserDashboardShell').then((m) => ({ default: m.UserDashboardShell }))
);

const OwnerDashboardShell = React.lazy(() =>
  import('./owner/OwnerDashboardShell').then((m) => ({ default: m.OwnerDashboardShell }))
);

interface DashboardRouterProps {
  workspace: WorkspaceState;
  authMode: AuthMode;
  activeRoleView: 'user' | 'owner';
  onUpdateWorkspace: React.Dispatch<React.SetStateAction<WorkspaceState | null>>;
  onSwitchToOwner: () => void;
  onSwitchToUser: () => void;
  onLogout: () => void;
}

function DashboardLoadingFallback() {
  return (
    <div className="fixed inset-0 z-[180] bg-white flex flex-col items-center justify-center gap-3">
      <Loader2 className="w-7 h-7 text-[#4f8a12] animate-spin" />
      <p className="text-sm font-medium text-[#10291a]">Loading your Parksy dashboard...</p>
    </div>
  );
}

export default function DashboardRouter({
  workspace,
  authMode,
  activeRoleView,
  onUpdateWorkspace,
  onSwitchToOwner,
  onSwitchToUser,
  onLogout,
}: DashboardRouterProps) {
  const [quotaBannerVisible, setQuotaBannerVisible] = useState(false);
  const [quotaDismissed, setQuotaDismissed] = useState(false);

  const mapsApiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) || '';

  // Tier 2: Google Maps Platform Quota Exceeded Banner listener
  useEffect(() => {
    const onQuota = () => {
      setQuotaBannerVisible(true);
    };
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  return (
    <ErrorBoundary>
      {/* Mandatory Section 8 Case A: Sticky Google Maps Platform Demo Quota Banner */}
      {quotaBannerVisible && !quotaDismissed && (
        <div
          role="alert"
          className="sticky top-0 z-[200] bg-amber-50 border-b border-amber-300 px-4 py-2.5 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
            <span>
              The Google Maps demo key has reached its daily quota. Map features may be limited —
              List View remains fully functional.{' '}
              <a
                href="https://developers.google.com/maps/documentation/javascript/error-messages?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold"
              >
                Learn more about Google Maps Platform quota
              </a>
            </span>
          </div>
          <button
            type="button"
            onClick={() => setQuotaDismissed(true)}
            aria-label="Dismiss quota banner"
            className="p-1 rounded hover:bg-amber-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <APIProvider apiKey={mapsApiKey} language="en" region="IN">
        <Suspense fallback={<DashboardLoadingFallback />}>
          {activeRoleView === 'owner' ? (
            <OwnerDashboardShell
              authMode={authMode}
              userId={workspace.profile.userId}
              fullName={workspace.profile.fullName}
              email={workspace.profile.email}
              phone={workspace.profile.phone}
              photoUrl={workspace.profile.photoUrl}
              onSwitchToUser={onSwitchToUser}
              onLogout={onLogout}
            />
          ) : (
            <UserDashboardShell
              workspace={workspace}
              authMode={authMode}
              onUpdateWorkspace={onUpdateWorkspace}
              onSwitchToOwner={onSwitchToOwner}
              onLogout={onLogout}
            />
          )}
        </Suspense>
      </APIProvider>
    </ErrorBoundary>
  );
}
