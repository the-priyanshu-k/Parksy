import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  Bell,
  Building2,
  Calendar,
  CalendarClock,
  LayoutDashboard,
  Loader2,
  LogOut,
  Menu,
  MessageSquare,
  Plus,
  QrCode,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Star,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type { AuthMode } from '../../services/parksyClient';
import {
  addAuthorizedStaff,
  cancelOwnerBookingByPolicy,
  changeOwnerPassword,
  createOwnerListing,
  createOwnerSupportTicket,
  deleteOwnerListing,
  fetchOwnerWorkspace,
  markOwnerNotificationsRead,
  recordOwnerCheckIn,
  recordOwnerCheckOut,
  removeAuthorizedStaff,
  replyToOwnerReview,
  reportOwnerBookingIssue,
  reportOwnerMessage,
  reportOwnerReview,
  requestOwnerPayout,
  saveOwnerBankDetails,
  sendOwnerMessage,
  submitOwnerVerificationDoc,
  updateAuthorizedStaff,
  updateListingAvailability,
  updateOwnerListing,
  updateOwnerProfile,
  verifyOwnerQrCode,
} from '../../services/ownerClient';
import { getStaffPermissions } from '../../lib/ownerLogic';
import type {
  AvailabilityPatchPayload,
  CreateListingPayload,
  OwnerBookingRecord,
  OwnerDashboardSection,
  OwnerParkingListing,
  OwnerWorkspaceState,
} from '../../types/owner';
import { OwnerHomeView } from './OwnerHomeView';
import { OwnerSpacesView } from './OwnerSpacesView';
import { AddEditSpaceWizard } from './AddEditSpaceWizard';
import { OwnerAvailabilityView } from './OwnerAvailabilityView';
import { OwnerBookingsView } from './OwnerBookingsView';
import { OwnerQrScannerView } from './OwnerQrScannerView';
import { OwnerEarningsView } from './OwnerEarningsView';
import { OwnerMessagesView, OwnerReviewsView } from './OwnerReviewsMessagesView';
import {
  OwnerNotificationsView,
  OwnerVerificationView,
} from './OwnerNotificationsVerificationView';
import {
  OwnerProfileView,
  OwnerSettingsSupportView,
} from './OwnerProfileSettingsView';

interface OwnerDashboardShellProps {
  authMode: AuthMode;
  userId: string;
  fullName: string;
  email: string;
  phone?: string;
  photoUrl?: string;
  onSwitchToUser: () => void;
  onLogout: () => void;
}

const OWNER_NAV_ITEMS: {
  id: OwnerDashboardSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'spaces', label: 'My Parking Spaces', icon: Building2 },
  { id: 'availability', label: 'Availability', icon: CalendarClock },
  { id: 'bookings', label: 'Bookings', icon: Calendar },
  { id: 'scanner', label: 'QR Scanner', icon: QrCode },
  { id: 'earnings', label: 'Earnings & Payouts', icon: Wallet },
  { id: 'reviews', label: 'Reviews & Ratings', icon: Star },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'verification', label: 'Verification', icon: ShieldCheck },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'settings', label: 'Settings & Support', icon: Settings },
];

const PAGE_TITLES: Record<OwnerDashboardSection, string> = {
  dashboard: 'Owner Dashboard',
  spaces: 'My Parking Spaces',
  availability: 'Availability & Schedule',
  bookings: 'Bookings Management',
  scanner: 'QR Code Scanner',
  earnings: 'Earnings & Payouts',
  reviews: 'Reviews & Ratings',
  messages: 'Customer Messages',
  notifications: 'Notifications',
  verification: 'Account & Listing Verification',
  profile: 'My Profile',
  settings: 'Settings & Support',
};

export const OwnerDashboardShell: React.FC<OwnerDashboardShellProps> = ({
  authMode,
  userId,
  fullName,
  email,
  phone,
  photoUrl,
  onSwitchToUser,
  onLogout,
}) => {
  const authCtx = useMemo(
    () => ({ authMode, userId, fullName, email, phone, photoUrl }),
    [authMode, userId, fullName, email, phone, photoUrl]
  );

  const [workspace, setWorkspace] = useState<OwnerWorkspaceState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [activeSection, setActiveSection] = useState<OwnerDashboardSection>('dashboard');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [staffPreviewMode, setStaffPreviewMode] = useState(false);

  // Contextual deep-link state across views
  const [wizardOpen, setWizardOpen] = useState(false);
  const [editingListing, setEditingListing] = useState<OwnerParkingListing | null>(null);
  const [availabilityListingId, setAvailabilityListingId] = useState<string | null>(null);
  const [bookingsListingFilter, setBookingsListingFilter] = useState<string | null>(null);
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(null);
  const [scannerPrefillBooking, setScannerPrefillBooking] = useState<OwnerBookingRecord | null>(null);
  const [messageBookingId, setMessageBookingId] = useState<string | null>(null);
  const [supportListingId, setSupportListingId] = useState<string | null>(null);

  const permissions = useMemo(
    () => getStaffPermissions(staffPreviewMode ? 'authorized_scanner' : 'owner'),
    [staffPreviewMode]
  );

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const ws = await fetchOwnerWorkspace(authCtx);
      setWorkspace(ws);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to load Owner Dashboard.');
    } finally {
      setLoading(false);
    }
  }, [authCtx]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const handleToggleStaffPreview = (enabled: boolean) => {
    setStaffPreviewMode(enabled);
    if (enabled && !getStaffPermissions('authorized_scanner').allowedSections.includes(activeSection)) {
      setActiveSection('scanner');
    }
  };

  const unreadNotificationsCount = useMemo(
    () => (workspace ? workspace.notifications.filter((n) => !n.read).length : 0),
    [workspace]
  );

  const unreadMessagesCount = useMemo(
    () =>
      workspace
        ? workspace.messages.filter((m) => m.sender === 'customer' && !m.read).length
        : 0,
    [workspace]
  );

  const visibleNavItems = useMemo(
    () =>
      OWNER_NAV_ITEMS.filter((item) => permissions.allowedSections.includes(item.id)),
    [permissions]
  );

  const handleOpenAddWizard = () => {
    if (!permissions.canManageSpaces) return;
    setEditingListing(null);
    setWizardOpen(true);
    setMobileDrawerOpen(false);
  };

  const handleWizardSubmit = async (payload: CreateListingPayload, editingId?: string) => {
    if (editingId) {
      const res = await updateOwnerListing(authCtx, editingId, payload);
      setWorkspace(res.workspace);
    } else {
      const res = await createOwnerListing(authCtx, payload);
      setWorkspace(res.workspace);
    }
    setWizardOpen(false);
    setEditingListing(null);
    setActiveSection('spaces');
  };

  const handleTogglePauseListing = async (listing: OwnerParkingListing) => {
    const nextStatus = listing.operationalStatus === 'paused' ? 'available' : 'paused';
    const res = await updateListingAvailability(authCtx, listing.id, {
      operationalStatus: nextStatus,
    });
    setWorkspace(res.workspace);
  };

  const handleDeleteListing = async (listingId: string) => {
    const res = await deleteOwnerListing(authCtx, listingId);
    setWorkspace(res.workspace);
  };

  const handleUpdateAvailability = async (
    listingId: string,
    payload: AvailabilityPatchPayload
  ) => {
    const res = await updateListingAvailability(authCtx, listingId, payload);
    setWorkspace(res.workspace);
  };

  const handleCheckIn = async (bookingId: string) => {
    const actor = staffPreviewMode
      ? `${workspace?.staff[0]?.fullName || 'Authorized Scanner'} (Staff)`
      : workspace?.profile.fullName;
    const res = await recordOwnerCheckIn(authCtx, bookingId, actor);
    setWorkspace(res.workspace);
  };

  const handleCheckOut = async (bookingId: string) => {
    const actor = staffPreviewMode
      ? `${workspace?.staff[0]?.fullName || 'Authorized Scanner'} (Staff)`
      : workspace?.profile.fullName;
    const res = await recordOwnerCheckOut(authCtx, bookingId, actor);
    setWorkspace(res.workspace);
  };

  if (loading && !workspace) {
    return (
      <div className="min-h-screen bg-[#f6f8f6] flex flex-col items-center justify-center gap-3">
        <Loader2 className="w-7 h-7 text-[#4f8a12] animate-spin" />
        <p className="text-sm font-medium text-[#10291a]">Loading Parksy Owner Dashboard...</p>
      </div>
    );
  }

  if (loadError && !workspace) {
    return (
      <div className="min-h-screen bg-[#f6f8f6] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-[#e4e9e4] p-6 text-center space-y-4">
          <AlertTriangle className="w-8 h-8 text-[#b42318] mx-auto" />
          <div>
            <h1 className="text-base font-semibold text-[#10291a]">Unable to Load Owner Workspace</h1>
            <p className="text-xs text-[#596a60] mt-1">{loadError}</p>
          </div>
          <div className="flex gap-2 justify-center">
            <button
              type="button"
              onClick={() => void loadWorkspace()}
              className="px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a]"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!workspace) return null;

  const isSectionAllowed = permissions.allowedSections.includes(activeSection);

  const renderNavList = (onSelect?: () => void) => (
    <nav aria-label="Owner dashboard navigation" className="flex-1 overflow-y-auto px-3 py-3 space-y-0.5">
      {visibleNavItems.map((item) => {
        const Icon = item.icon;
        const active = activeSection === item.id;
        const badgeCount =
          item.id === 'notifications'
            ? unreadNotificationsCount
            : item.id === 'messages'
            ? unreadMessagesCount
            : 0;

        return (
          <button
            key={item.id}
            type="button"
            onClick={() => {
              setActiveSection(item.id);
              onSelect?.();
            }}
            aria-current={active ? 'page' : undefined}
            className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition ${
              active
                ? 'bg-[#10291a] text-white'
                : 'text-[#3f5147] hover:bg-[#edf2ed] hover:text-[#10291a]'
            }`}
          >
            <span className="flex items-center gap-2.5 min-w-0">
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#c6f35c]' : 'text-[#596a60]'}`} />
              <span className="truncate">{item.label}</span>
            </span>
            {badgeCount > 0 && (
              <span
                className={`text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                  active ? 'bg-[#c6f35c] text-[#10291a]' : 'bg-[#edf7e6] text-[#28530b]'
                }`}
              >
                {badgeCount}
              </span>
            )}
          </button>
        );
      })}
    </nav>
  );

  return (
    <div className="min-h-screen bg-[#f6f8f6] text-[#10291a] flex">
      {/* Desktop Persistent Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-[#e4e9e4] z-30">
        <div className="px-5 py-4 border-b border-[#edf1ed] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <img
              src="/assets/parksy-logo.png"
              alt="Parksy"
              className="h-7 w-auto object-contain"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
            <div>
              <div className="text-sm font-bold tracking-tight text-[#10291a]">Parksy</div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#4f8a12]">
                Owner Portal
              </div>
            </div>
          </div>
        </div>

        {renderNavList()}

        <div className="p-3 border-t border-[#edf1ed] space-y-1.5">
          {!staffPreviewMode && (
            <button
              type="button"
              onClick={onSwitchToUser}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4]"
            >
              <ArrowLeftRight className="w-3.5 h-3.5 text-[#4f8a12]" />
              Switch to Driver View
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-[#596a60] hover:bg-[#fef3f2] hover:text-[#b42318]"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-black/40"
            onClick={() => setMobileDrawerOpen(false)}
          />
          <aside className="relative w-72 max-w-[85vw] bg-white h-full flex flex-col shadow-xl z-10">
            <div className="px-4 py-4 border-b border-[#edf1ed] flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-[#10291a]">Parksy Owner</div>
                <div className="text-[11px] text-[#596a60]">{workspace.profile.fullName}</div>
              </div>
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setMobileDrawerOpen(false)}
                className="p-2 rounded-lg hover:bg-[#f4f7f4]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {renderNavList(() => setMobileDrawerOpen(false))}
            <div className="p-3 border-t border-[#edf1ed] space-y-2">
              {!staffPreviewMode && (
                <button
                  type="button"
                  onClick={onSwitchToUser}
                  className="w-full py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a]"
                >
                  Switch to Driver View
                </button>
              )}
              <button
                type="button"
                onClick={onLogout}
                className="w-full py-2 rounded-xl border border-[#fecdca] text-xs font-semibold text-[#b42318]"
              >
                Sign Out
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Staff Preview RBAC Banner */}
        {staffPreviewMode && (
          <div
            role="status"
            className="bg-[#10291a] text-white px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-[#c6f35c] shrink-0" />
              <span>
                <strong>Authorized Scanner Staff Mode Active:</strong> Restricted to QR Scanner and Assigned Bookings only. Financials, bank details, listings, and account settings are locked.
              </span>
            </div>
            <button
              type="button"
              onClick={() => handleToggleStaffPreview(false)}
              className="px-3 py-1 rounded-lg bg-[#c6f35c] text-[#10291a] font-bold hover:bg-[#b5e446] whitespace-nowrap shrink-0"
            >
              Return to Owner Role
            </button>
          </div>
        )}

        {/* Top Navigation Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur-xs border-b border-[#e4e9e4] px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="Open navigation menu"
              onClick={() => setMobileDrawerOpen(true)}
              className="lg:hidden p-2 rounded-xl border border-[#d6ded6] text-[#10291a] hover:bg-[#f4f7f4]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-bold text-[#10291a] truncate">
                {PAGE_TITLES[activeSection]}
              </h1>
              <p className="text-[11px] text-[#596a60] hidden sm:block truncate">
                {workspace.profile.businessName || 'Parksy Parking Host'} · {workspace.listings.length} space{workspace.listings.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {permissions.canManageSpaces && (
              <button
                type="button"
                onClick={handleOpenAddWizard}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] whitespace-nowrap shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span className="hidden sm:inline">Add Parking Space</span>
                <span className="sm:hidden">Add Space</span>
              </button>
            )}

            {permissions.allowedSections.includes('notifications') && (
              <button
                type="button"
                aria-label={`Notifications (${unreadNotificationsCount} unread)`}
                onClick={() => setActiveSection('notifications')}
                className="relative p-2 rounded-xl border border-[#d6ded6] text-[#10291a] hover:bg-[#f4f7f4]"
              >
                <Bell className="w-4 h-4" />
                {unreadNotificationsCount > 0 && (
                  <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-[#4f8a12] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {unreadNotificationsCount}
                  </span>
                )}
              </button>
            )}

            <div className="relative">
              <button
                type="button"
                aria-label="Open owner account menu"
                aria-expanded={accountMenuOpen}
                onClick={() => setAccountMenuOpen((o) => !o)}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl border border-[#d6ded6] hover:bg-[#f4f7f4]"
              >
                {workspace.profile.photoUrl ? (
                  <img
                    src={workspace.profile.photoUrl}
                    alt={workspace.profile.fullName}
                    className="w-7 h-7 rounded-lg object-cover"
                  />
                ) : (
                  <span className="w-7 h-7 rounded-lg bg-[#10291a] text-[#c6f35c] text-xs font-bold flex items-center justify-center">
                    {workspace.profile.fullName.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="hidden md:inline text-xs font-semibold text-[#10291a] max-w-[120px] truncate">
                  {workspace.profile.fullName}
                </span>
              </button>

              {accountMenuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-[#e4e9e4] shadow-lg py-1.5 z-40"
                >
                  <div className="px-3.5 py-2 border-b border-[#edf1ed]">
                    <div className="text-xs font-semibold text-[#10291a] truncate">
                      {workspace.profile.fullName}
                    </div>
                    <div className="text-[11px] text-[#596a60] truncate">
                      {workspace.profile.email}
                    </div>
                  </div>
                  {permissions.allowedSections.includes('profile') && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveSection('profile');
                        setAccountMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-[#10291a] hover:bg-[#f4f7f4]"
                    >
                      My Profile
                    </button>
                  )}
                  {permissions.allowedSections.includes('settings') && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setActiveSection('settings');
                        setAccountMenuOpen(false);
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-[#10291a] hover:bg-[#f4f7f4]"
                    >
                      Settings &amp; Team Access
                    </button>
                  )}
                  {!staffPreviewMode && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setAccountMenuOpen(false);
                        onSwitchToUser();
                      }}
                      className="w-full text-left px-3.5 py-2 text-xs text-[#28530b] font-semibold hover:bg-[#edf7e6]"
                    >
                      Switch to Driver Dashboard
                    </button>
                  )}
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full text-left px-3.5 py-2 text-xs text-[#b42318] hover:bg-[#fef3f2]"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Section Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {!isSectionAllowed ? (
            <div className="bg-white rounded-2xl border border-[#e4e9e4] p-10 text-center space-y-3">
              <ShieldAlert className="w-8 h-8 text-[#b42318] mx-auto" />
              <h2 className="text-base font-semibold text-[#10291a]">Restricted Section</h2>
              <p className="text-xs text-[#596a60] max-w-md mx-auto">
                Authorized Scanner Staff accounts only have access to QR Code Scanning and Assigned Bookings. Financial records, payout accounts, and owner settings are restricted.
              </p>
              <button
                type="button"
                onClick={() => setActiveSection('scanner')}
                className="px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold"
              >
                Go to QR Scanner
              </button>
            </div>
          ) : (
            <>
              {activeSection === 'dashboard' && (
                <OwnerHomeView
                  workspace={workspace}
                  onNavigate={(sec) => setActiveSection(sec)}
                  onAddSpace={handleOpenAddWizard}
                  onOpenBooking={(b) => {
                    setSelectedBookingId(b.id);
                    setActiveSection('bookings');
                  }}
                  onManageSpaceAvailability={(listingId) => {
                    setAvailabilityListingId(listingId);
                    setActiveSection('availability');
                  }}
                />
              )}

              {activeSection === 'spaces' && (
                <OwnerSpacesView
                  listings={workspace.listings}
                  bookings={workspace.bookings}
                  currency={workspace.profile.currency}
                  onAddSpace={handleOpenAddWizard}
                  onEditSpace={(listing) => {
                    setEditingListing(listing);
                    setWizardOpen(true);
                  }}
                  onManageAvailability={(listingId) => {
                    setAvailabilityListingId(listingId);
                    setActiveSection('availability');
                  }}
                  onViewSpaceBookings={(listingId) => {
                    setBookingsListingFilter(listingId);
                    setActiveSection('bookings');
                  }}
                  onTogglePause={handleTogglePauseListing}
                  onDeleteSpace={handleDeleteListing}
                  onContactSupport={(listingId) => {
                    setSupportListingId(listingId);
                    setActiveSection('settings');
                  }}
                />
              )}

              {activeSection === 'availability' && (
                <OwnerAvailabilityView
                  listings={workspace.listings}
                  bookings={workspace.bookings}
                  initialListingId={availabilityListingId}
                  onUpdateAvailability={handleUpdateAvailability}
                  onOpenBooking={(b) => {
                    setSelectedBookingId(b.id);
                    setActiveSection('bookings');
                  }}
                />
              )}

              {activeSection === 'bookings' && (
                <OwnerBookingsView
                  bookings={workspace.bookings}
                  listings={workspace.listings}
                  currency={workspace.profile.currency}
                  initialListingFilter={bookingsListingFilter}
                  initialSelectedBookingId={selectedBookingId}
                  isStaffReadOnly={staffPreviewMode}
                  onCheckIn={handleCheckIn}
                  onCheckOut={handleCheckOut}
                  onCancelBooking={async (bookingId, reason) => {
                    const res = await cancelOwnerBookingByPolicy(authCtx, bookingId, reason);
                    setWorkspace(res.workspace);
                  }}
                  onReportIssue={async (bookingId, issue) => {
                    const res = await reportOwnerBookingIssue(authCtx, bookingId, issue);
                    setWorkspace(res.workspace);
                  }}
                  onVerifyInScanner={(b) => {
                    setScannerPrefillBooking(b);
                    setActiveSection('scanner');
                  }}
                  onContactCustomer={(b) => {
                    setMessageBookingId(b.id);
                    setActiveSection('messages');
                  }}
                />
              )}

              {activeSection === 'scanner' && (
                <OwnerQrScannerView
                  bookings={workspace.bookings}
                  prefillBooking={scannerPrefillBooking}
                  onClearPrefill={() => setScannerPrefillBooking(null)}
                  onVerifyQr={(payload) => verifyOwnerQrCode(authCtx, payload)}
                  onCheckIn={handleCheckIn}
                  onCheckOut={handleCheckOut}
                />
              )}

              {activeSection === 'earnings' && (
                <OwnerEarningsView
                  ownerName={workspace.profile.fullName}
                  currency={workspace.profile.currency}
                  listings={workspace.listings}
                  bookings={workspace.bookings}
                  transactions={workspace.transactions}
                  bankDetails={workspace.bankDetails}
                  payouts={workspace.payouts}
                  onSaveBankDetails={async (payload) => {
                    const res = await saveOwnerBankDetails(authCtx, payload);
                    setWorkspace(res.workspace);
                  }}
                  onRequestPayout={async (amount) => {
                    const res = await requestOwnerPayout(authCtx, amount);
                    setWorkspace(res.workspace);
                  }}
                />
              )}

              {activeSection === 'reviews' && (
                <OwnerReviewsView
                  reviews={workspace.reviews}
                  listings={workspace.listings}
                  onReplyReview={async (reviewId, reply) => {
                    const res = await replyToOwnerReview(authCtx, reviewId, reply);
                    setWorkspace(res.workspace);
                  }}
                  onReportReview={async (reviewId, reason) => {
                    const res = await reportOwnerReview(authCtx, reviewId, reason);
                    setWorkspace(res.workspace);
                  }}
                />
              )}

              {activeSection === 'messages' && (
                <OwnerMessagesView
                  messages={workspace.messages}
                  listings={workspace.listings}
                  initialBookingId={messageBookingId}
                  onSendMessage={async (threadId, body) => {
                    const res = await sendOwnerMessage(authCtx, { threadId, body });
                    setWorkspace(res.workspace);
                  }}
                  onReportMessage={async (messageId, reason) => {
                    const res = await reportOwnerMessage(authCtx, messageId, reason);
                    setWorkspace(res.workspace);
                  }}
                />
              )}

              {activeSection === 'notifications' && (
                <OwnerNotificationsView
                  notifications={workspace.notifications}
                  onMarkRead={async (id) => {
                    const res = await markOwnerNotificationsRead(authCtx, id);
                    setWorkspace(res.workspace);
                  }}
                  onNavigate={(sec) => setActiveSection(sec)}
                />
              )}

              {activeSection === 'verification' && (
                <OwnerVerificationView
                  accountStatus={workspace.profile.verificationStatus}
                  accountNote={workspace.profile.verificationNote}
                  documents={workspace.verificationDocs}
                  listings={workspace.listings}
                  onSubmitDocument={async (payload) => {
                    const res = await submitOwnerVerificationDoc(authCtx, payload);
                    setWorkspace(res.workspace);
                  }}
                />
              )}

              {activeSection === 'profile' && (
                <OwnerProfileView
                  profile={workspace.profile}
                  isGoogleAuth={authMode === 'google_firebase'}
                  onUpdateProfile={async (patch) => {
                    const res = await updateOwnerProfile(authCtx, patch);
                    setWorkspace(res.workspace);
                  }}
                  onChangePassword={async (curr, next) => {
                    await changeOwnerPassword(authCtx, curr, next);
                  }}
                />
              )}

              {activeSection === 'settings' && (
                <OwnerSettingsSupportView
                  profile={workspace.profile}
                  listings={workspace.listings}
                  bookings={workspace.bookings}
                  staff={workspace.staff}
                  tickets={workspace.tickets}
                  staffPreviewMode={staffPreviewMode}
                  initialSupportListingId={supportListingId}
                  onToggleStaffPreview={handleToggleStaffPreview}
                  onUpdateProfile={async (patch) => {
                    const res = await updateOwnerProfile(authCtx, patch);
                    setWorkspace(res.workspace);
                  }}
                  onAddStaff={async (payload) => {
                    const res = await addAuthorizedStaff(authCtx, payload);
                    setWorkspace(res.workspace);
                  }}
                  onToggleStaffStatus={async (staffId, nextStatus) => {
                    const res = await updateAuthorizedStaff(authCtx, staffId, {
                      status: nextStatus,
                    });
                    setWorkspace(res.workspace);
                  }}
                  onRemoveStaff={async (staffId) => {
                    const res = await removeAuthorizedStaff(authCtx, staffId);
                    setWorkspace(res.workspace);
                  }}
                  onCreateTicket={async (payload) => {
                    const res = await createOwnerSupportTicket(authCtx, payload);
                    setWorkspace(res.workspace);
                  }}
                  onLogout={onLogout}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-20 bg-white border-t border-[#e4e9e4] grid grid-cols-5 py-1.5 px-1"
      >
        {(
          [
            { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
            { id: 'spaces', label: 'Spaces', icon: Building2 },
            { id: 'bookings', label: 'Bookings', icon: Calendar },
            { id: 'scanner', label: 'Scan QR', icon: QrCode },
            { id: 'earnings', label: 'Earnings', icon: Wallet },
          ] as const
        )
          .filter((item) => permissions.allowedSections.includes(item.id))
          .map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSection(item.id)}
                className={`flex flex-col items-center justify-center gap-0.5 py-1 rounded-lg text-[10px] font-semibold ${
                  active ? 'text-[#4f8a12]' : 'text-[#596a60]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
      </nav>

      {/* 10-Step Add / Edit Parking Space Wizard Modal */}
      {wizardOpen && (
        <AddEditSpaceWizard
          initialListing={editingListing}
          currency={workspace.profile.currency}
          onCancel={() => {
            setWizardOpen(false);
            setEditingListing(null);
          }}
          onSubmit={handleWizardSubmit}
        />
      )}
    </div>
  );
};
