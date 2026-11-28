import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Calendar,
  Car,
  CreditCard,
  Heart,
  HelpCircle,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageSquare,
  QrCode,
  Search,
  User,
  X,
} from 'lucide-react';
import {
  DEFAULT_CENTER,
  DESTINATION_PRESETS,
  SAMPLE_PARKING_SPACES,
  getParkingSpacesForLocation,
  resolveParkingSpaceById,
} from '../../data/sampleSpaces';
import { haversineDistanceKm, type ParkingSpace, type VehicleSpec } from '../../lib/parkingLogic';
import {
  detectUserCurrentLocation,
  geocodeManualCurrentLocation,
  type LocationSource,
} from '../../lib/locationService';
import type {
  BookingRecord,
  BookingStatus,
  DashboardSection,
  PaymentRecord,
  SavedLocationItem,
  SupportTicketRecord,
  UserProfileRecord,
  WorkspaceState,
} from '../../types/dashboard';
import {
  cancelBookingMutation,
  createSupportTicketMutation,
  deleteVehicleMutation,
  extendBookingMutation,
  markNotificationsReadMutation,
  saveVehicleMutation,
  sendMessageMutation,
  submitReviewMutation,
  toggleSavedListingMutation,
  updateBookingStatusMutation,
  updateProfileMutation,
  type AuthMode,
} from '../../services/parksyClient';
import { getDefaultBookingWindow } from '../../lib/formatters';
import { OverviewView } from './OverviewView';
import { FindParkingView } from './FindParkingView';
import { MyBookingsView } from './MyBookingsView';
import { MyQrCodesView } from './MyQrCodesView';
import { MyVehiclesView } from './MyVehiclesView';
import { SavedParkingView } from './SavedParkingView';
import { PaymentsHistoryView } from './PaymentsHistoryView';
import { MessagesView, NotificationsView } from './MessagesNotificationsView';
import { HelpSupportView, MyProfileView } from './ProfileSupportView';
import { ParkingDetailModal } from './ParkingDetailModal';
import { CheckoutModal } from './CheckoutModal';
import { BookingConfirmationModal } from './BookingConfirmationModal';
import { QrPassModal } from '../qr/QrCodeCard';
import { RouteNavigationModal } from '../maps/RouteNavigationModal';

import { fetchPublicOwnerListings } from '../../services/ownerClient';

interface UserDashboardShellProps {
  workspace: WorkspaceState;
  authMode: AuthMode;
  onUpdateWorkspace: React.Dispatch<React.SetStateAction<WorkspaceState | null>>;
  onSwitchToOwner?: () => void;
  onLogout: () => void;
}

const NAV_ITEMS: { id: DashboardSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'find', label: 'Find Parking', icon: MapPin },
  { id: 'bookings', label: 'My Bookings', icon: Calendar },
  { id: 'qrcodes', label: 'My QR Codes', icon: QrCode },
  { id: 'vehicles', label: 'My Vehicles', icon: Car },
  { id: 'saved', label: 'Saved Parking', icon: Heart },
  { id: 'payments', label: 'Payments & History', icon: CreditCard },
  { id: 'messages', label: 'Messages', icon: MessageSquare },
  { id: 'notifications', label: 'Notifications', icon: Bell },
  { id: 'profile', label: 'My Profile', icon: User },
  { id: 'support', label: 'Help & Support', icon: HelpCircle },
];

export const UserDashboardShell: React.FC<UserDashboardShellProps> = ({
  workspace,
  authMode,
  onUpdateWorkspace,
  onSwitchToOwner,
  onLogout,
}) => {
  const [activeTab, setActiveTab] = useState<DashboardSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const [publicOwnerSpaces, setPublicOwnerSpaces] = useState<ParkingSpace[]>([]);

  useEffect(() => {
    let active = true;
    fetchPublicOwnerListings().then((list) => {
      if (active) setPublicOwnerSpaces(list);
    });
    return () => {
      active = false;
    };
  }, []);

  // Location & Booking Search Context
  const [destination, setDestination] = useState<{
    label: string;
    address: string;
    lat: number;
    lng: number;
  }>({
    label: DESTINATION_PRESETS[0].label,
    address: DESTINATION_PRESETS[0].address,
    lat: DESTINATION_PRESETS[0].lat,
    lng: DESTINATION_PRESETS[0].lng,
  });
  const [currentLocation, setCurrentLocation] = useState<{
    lat: number;
    lng: number;
    address: string;
    source?: LocationSource;
  } | null>(null);
  const [locatingCurrent, setLocatingCurrent] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  const [recentSearches, setRecentSearches] = useState<SavedLocationItem[]>([]);
  const [savedLocations, setSavedLocations] = useState<SavedLocationItem[]>([
    {
      id: 'saved-mgroad',
      label: 'Office · MG Road',
      address: DESTINATION_PRESETS[1].address,
      lat: DESTINATION_PRESETS[1].lat,
      lng: DESTINATION_PRESETS[1].lng,
    },
  ]);

  const defaultWindow = useMemo(() => getDefaultBookingWindow(), []);
  const [startIso, setStartIso] = useState<string>(defaultWindow.startIso);
  const [endIso, setEndIso] = useState<string>(defaultWindow.endIso);

  const [selectedVehicleId, setSelectedVehicleId] = useState<string>(
    () =>
      workspace.vehicles.find((v) => v.isDefault)?.id || workspace.vehicles[0]?.id || ''
  );

  // Active Modals
  const [detailSpaceId, setDetailSpaceId] = useState<string | null>(null);
  const [checkoutSpace, setCheckoutSpace] = useState<ParkingSpace | null>(null);
  const [confirmedState, setConfirmedState] = useState<{
    booking: BookingRecord;
    payment: PaymentRecord;
  } | null>(null);
  const [qrModalBooking, setQrModalBooking] = useState<BookingRecord | null>(null);
  const [routeBooking, setRouteBooking] = useState<BookingRecord | null>(null);

  // Deep links for Messages / Support
  const [messagePrefill, setMessagePrefill] = useState<{
    listingId: string;
    bookingId?: string;
  } | null>(null);
  const [supportBookingId, setSupportBookingId] = useState<string | null>(null);

  const activeVehicle = useMemo(
    () =>
      workspace.vehicles.find((v) => v.id === selectedVehicleId) ||
      workspace.vehicles.find((v) => v.isDefault) ||
      workspace.vehicles[0] ||
      null,
    [workspace.vehicles, selectedVehicleId]
  );

  const unreadNotificationsCount = useMemo(
    () => workspace.notifications.filter((n) => !n.read).length,
    [workspace.notifications]
  );

  const handleDestinationChange = useCallback(
    (dest: { label: string; address: string; lat: number; lng: number }) => {
      setDestination(dest);
      setRecentSearches((prev) => {
        const next: SavedLocationItem = {
          id: `rec-${Date.now()}`,
          label: dest.label,
          address: dest.address,
          lat: dest.lat,
          lng: dest.lng,
        };
        return [next, ...prev.filter((r) => r.label !== dest.label)].slice(0, 5);
      });
    },
    []
  );

  const handleFetchCurrentLocation = useCallback(
    async (options?: { moveDestination?: boolean }) => {
      const shouldMoveDestination = options?.moveDestination !== false;
      setLocationError(null);
      setLocatingCurrent(true);

      try {
        const resolved = await detectUserCurrentLocation();
        if (!resolved) {
          setLocationError(
            'Could not auto-detect your exact location. Click "Set Exact Location" to enter your area.'
          );
          return null;
        }

        setCurrentLocation({
          lat: resolved.lat,
          lng: resolved.lng,
          address: resolved.address,
          source: resolved.source,
        });
        if (shouldMoveDestination) {
          handleDestinationChange({
            label: resolved.label,
            address: resolved.address,
            lat: resolved.lat,
            lng: resolved.lng,
          });
        }
        return resolved;
      } catch {
        setLocationError('Could not detect current location. You can enter your exact area below.');
        return null;
      } finally {
        setLocatingCurrent(false);
      }
    },
    [handleDestinationChange]
  );

  const handleSetManualCurrentLocation = useCallback(
    async (query: string, moveDestination = true): Promise<boolean> => {
      setLocationError(null);
      const resolved = await geocodeManualCurrentLocation(query);
      if (!resolved) {
        setLocationError('Could not find that area. Try adding your city name.');
        return false;
      }
      setCurrentLocation({
        lat: resolved.lat,
        lng: resolved.lng,
        address: resolved.address,
        source: 'manual',
      });
      if (moveDestination) {
        handleDestinationChange({
          label: resolved.label,
          address: resolved.address,
          lat: resolved.lat,
          lng: resolved.lng,
        });
      }
      return true;
    },
    [handleDestinationChange]
  );

  const handleQuickSearch = async (query: string) => {
    const trimmed = query.trim();
    if (trimmed) {
      const match = DESTINATION_PRESETS.find(
        (p) =>
          p.label.toLowerCase().includes(trimmed.toLowerCase()) ||
          p.address.toLowerCase().includes(trimmed.toLowerCase())
      );
      if (match) {
        handleDestinationChange(match);
      } else {
        try {
          const res = await fetch(`/api/geocode/forward?address=${encodeURIComponent(trimmed)}`);
          if (res.status === 429) {
            window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          } else if (res.ok) {
            const data = (await res.json()) as {
              formattedAddress?: string;
              lat?: number;
              lng?: number;
            };
            if (typeof data.lat === 'number' && typeof data.lng === 'number') {
              handleDestinationChange({
                label: trimmed.split(',')[0].trim() || data.formattedAddress || trimmed,
                address: data.formattedAddress || trimmed,
                lat: data.lat,
                lng: data.lng,
              });
            }
          }
        } catch {
          // Keep current destination if geocoding network call fails
        }
      }
    }
    setActiveTab('find');
  };

  const handleToggleSave = async (listingId: string) => {
    const currentlySaved = workspace.savedListingIds.includes(listingId);
    const nextSaved = await toggleSavedListingMutation(
      authMode,
      workspace.profile.userId,
      listingId,
      currentlySaved
    );
    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      const set = new Set(prev.savedListingIds);
      if (nextSaved) set.add(listingId);
      else set.delete(listingId);
      return { ...prev, savedListingIds: Array.from(set) };
    });
  };

  const handleSaveVehicle = async (vehicle: Omit<VehicleSpec, 'id'> & { id?: string }) => {
    const updatedList = await saveVehicleMutation(
      authMode,
      workspace.profile.userId,
      vehicle,
      workspace.vehicles
    );
    onUpdateWorkspace((prev) => (prev ? { ...prev, vehicles: updatedList } : prev));
    const def = updatedList.find((v) => v.isDefault) || updatedList[0];
    if (def) setSelectedVehicleId(def.id);
  };

  const handleDeleteVehicle = async (vehicleId: string) => {
    const updatedList = await deleteVehicleMutation(authMode, vehicleId, workspace.vehicles);
    onUpdateWorkspace((prev) => (prev ? { ...prev, vehicles: updatedList } : prev));
    if (selectedVehicleId === vehicleId) {
      setSelectedVehicleId(updatedList[0]?.id || '');
    }
  };

  const handleCancelBooking = async (booking: BookingRecord) => {
    const res = await cancelBookingMutation(authMode, workspace.profile.userId, booking);
    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === res.booking.id ? res.booking : b)),
        payments: prev.payments.map((p) =>
          p.id === res.booking.paymentId
            ? { ...p, status: res.booking.paymentStatus, refundAmount: res.booking.refundAmount }
            : p
        ),
        notifications: [res.notification, ...prev.notifications],
      };
    });
  };

  const handleExtendBooking = async (booking: BookingRecord, extraHours: number) => {
    const res = await extendBookingMutation(
      authMode,
      workspace.profile.userId,
      booking,
      extraHours,
      workspace.bookings
    );
    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        bookings: prev.bookings.map((b) => (b.id === res.booking.id ? res.booking : b)),
        payments: res.payment ? [res.payment, ...prev.payments] : prev.payments,
      };
    });
  };

  const handleMarkBookingLifecycle = async (booking: BookingRecord, status: BookingStatus) => {
    const updated = await updateBookingStatusMutation(authMode, booking, status);
    onUpdateWorkspace((prev) =>
      prev
        ? { ...prev, bookings: prev.bookings.map((b) => (b.id === updated.id ? updated : b)) }
        : prev
    );
  };

  const handleSendMessage = async (payload: {
    listingId: string;
    bookingId?: string;
    body: string;
  }) => {
    const msg = await sendMessageMutation(authMode, workspace.profile.userId, payload);
    onUpdateWorkspace((prev) => (prev ? { ...prev, messages: [...prev.messages, msg] } : prev));
  };

  const handleMarkNotificationsRead = async (id?: string) => {
    await markNotificationsReadMutation(authMode, workspace.notifications, id);
    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        notifications: prev.notifications.map((n) =>
          !id || n.id === id ? { ...n, read: true } : n
        ),
      };
    });
  };

  const handleUpdateProfile = async (patch: Partial<UserProfileRecord>) => {
    await updateProfileMutation(authMode, workspace.profile.userId, patch);
    onUpdateWorkspace((prev) =>
      prev
        ? { ...prev, profile: { ...prev.profile, ...patch, updatedAtIso: new Date().toISOString() } }
        : prev
    );
  };

  const handleCreateTicket = async (payload: {
    bookingId?: string;
    category: SupportTicketRecord['category'];
    priority: 'normal' | 'urgent';
    subject: string;
    description: string;
  }) => {
    const ticket = await createSupportTicketMutation(authMode, workspace.profile.userId, payload);
    onUpdateWorkspace((prev) => (prev ? { ...prev, tickets: [ticket, ...prev.tickets] } : prev));
  };

  const handleSubmitReview = async (payload: {
    bookingId: string;
    listingId: string;
    rating: number;
    safetyRating: number;
    accuracyRating: number;
    accessRating: number;
    comment: string;
  }) => {
    const rev = await submitReviewMutation(
      authMode,
      workspace.profile.userId,
      workspace.profile.fullName,
      payload
    );
    onUpdateWorkspace((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        reviews: [rev, ...prev.reviews],
        bookings: prev.bookings.map((b) =>
          b.id === payload.bookingId ? { ...b, reviewSubmitted: true } : b
        ),
      };
    });
  };

  const locationSpaces = useMemo(() => {
    const base = getParkingSpacesForLocation(destination, 14);
    const nearbyOwner = publicOwnerSpaces.filter(
      (s) => haversineDistanceKm(destination.lat, destination.lng, s.lat, s.lng) <= 35
    );
    const map = new Map<string, ParkingSpace>();
    for (const s of nearbyOwner) map.set(s.id, s);
    for (const s of base) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    return Array.from(map.values());
  }, [destination, publicOwnerSpaces]);

  const allKnownSpaces = useMemo(() => {
    const map = new Map<string, ParkingSpace>();
    for (const s of publicOwnerSpaces) map.set(s.id, s);
    for (const s of locationSpaces) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    for (const s of SAMPLE_PARKING_SPACES) {
      if (!map.has(s.id)) map.set(s.id, s);
    }
    for (const id of workspace.savedListingIds) {
      if (!map.has(id)) {
        const resolved = resolveParkingSpaceById(id, destination.label);
        if (resolved) map.set(id, resolved);
      }
    }
    for (const b of workspace.bookings) {
      if (!map.has(b.listingId)) {
        const resolved = resolveParkingSpaceById(b.listingId, b.listingAddress);
        if (resolved) map.set(b.listingId, { ...resolved, title: b.listingTitle, address: b.listingAddress });
      }
    }
    for (const m of workspace.messages) {
      if (!map.has(m.listingId)) {
        const resolved = resolveParkingSpaceById(m.listingId, m.listingTitle);
        if (resolved) map.set(m.listingId, { ...resolved, title: m.listingTitle });
      }
    }
    return Array.from(map.values());
  }, [publicOwnerSpaces, locationSpaces, workspace.savedListingIds, workspace.bookings, workspace.messages, destination.label]);

  const detailSpace = useMemo(
    () =>
      allKnownSpaces.find((s) => s.id === detailSpaceId) ||
      (detailSpaceId ? resolveParkingSpaceById(detailSpaceId, destination.label) || null : null),
    [allKnownSpaces, detailSpaceId, destination.label]
  );

  const detailDistance = useMemo(() => {
    if (!detailSpace) return null;
    return haversineDistanceKm(destination.lat, destination.lng, detailSpace.lat, detailSpace.lng);
  }, [detailSpace, destination]);

  const currentNavLabel = NAV_ITEMS.find((i) => i.id === activeTab)?.label || 'Overview';

  return (
    <div className="min-h-screen bg-[#f6f8f6] text-[#10291a] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-[#e4e9e4] z-30">
        <div className="px-5 py-4 border-b border-[#edf1ed]">
          <div className="flex items-center gap-2.5">
            <svg viewBox="0 0 32 32" className="w-7 h-7 text-[#10291a] shrink-0" aria-hidden="true">
              <path fill="currentColor" d="M16 2l12 7v14l-12 7-12-7V9z" />
              <path fill="#c6f35c" d="M16 8c-4 4-5 9-1 16 1-5 4-9 8-11-3 0-5 1-7 3 0-3 0-5 0-8z" />
            </svg>
            <div>
              <div className="text-base font-bold tracking-tight text-[#10291a] leading-none">
                Parksy
              </div>
              <div className="text-[10px] text-[#5c6d62] mt-0.5">
                Your Space. Their Spot.
              </div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto" aria-label="User Dashboard Navigation">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center justify-between transition-colors ${
                  active
                    ? 'bg-[#10291a] text-white'
                    : 'text-[#425348] hover:bg-[#f2f6f2] hover:text-[#10291a]'
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon className={`w-4 h-4 ${active ? 'text-[#c6f35c]' : 'text-[#5b6d61]'}`} />
                  <span>{label}</span>
                </span>
                {id === 'notifications' && unreadNotificationsCount > 0 && (
                  <span
                    className={`text-[10px] font-mono font-semibold px-1.5 py-0.5 rounded-full ${
                      active ? 'bg-[#c6f35c] text-[#10291a]' : 'bg-[#edf7e6] text-[#285609]'
                    }`}
                  >
                    {unreadNotificationsCount}
                  </span>
                )}
                {id === 'qrcodes' &&
                  workspace.bookings.filter((b) => b.qrStatus === 'valid').length > 0 && (
                    <span
                      className={`text-[10px] font-mono ${
                        active ? 'text-[#c6f35c]' : 'text-[#5b6d61]'
                      }`}
                    >
                      {workspace.bookings.filter((b) => b.qrStatus === 'valid').length}
                    </span>
                  )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-[#edf1ed] space-y-1">
          {onSwitchToOwner && (
            <button
              type="button"
              onClick={onSwitchToOwner}
              className="w-full px-3 py-2 rounded-xl border border-[#dce3dc] text-xs font-semibold text-[#10291a] hover:bg-[#f2f6f2] transition-colors text-center"
            >
              Switch to Owner Portal
            </button>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="w-full px-3 py-2 rounded-xl text-xs font-medium text-[#54655b] hover:bg-red-50 hover:text-red-700 flex items-center gap-2.5 transition-colors"
          >
            <LogOut className="w-4 h-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-16 lg:pb-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 backdrop-blur border-b border-[#e4e9e4] px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden w-9 h-9 rounded-xl border border-[#dce3dc] flex items-center justify-center text-[#10291a]"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-[#10291a] truncate">
                {currentNavLabel}
              </div>
              <div className="hidden sm:block text-[11px] text-[#637469] truncate">
                Your Space. Their Spot. A Smarter Way to Park.
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('find')}
              className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-[#dce3dc] bg-[#fafcfa] text-xs text-[#4e5f55] hover:border-[#10291a] hover:text-[#10291a]"
            >
              <Search className="w-3.5 h-3.5 text-[#4f8a12]" />
              Quick Search
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('notifications')}
              aria-label="Open notifications"
              className="relative w-9 h-9 rounded-xl border border-[#dce3dc] flex items-center justify-center text-[#324339] hover:bg-[#f4f7f4]"
            >
              <Bell className="w-4 h-4" />
              {unreadNotificationsCount > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#4f8a12] text-white text-[10px] font-mono font-bold flex items-center justify-center">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((v) => !v)}
                className="flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-xl border border-[#dce3dc] hover:bg-[#f4f7f4]"
              >
                <div className="w-6 h-6 rounded-full bg-[#10291a] text-[#c6f35c] text-[10px] font-bold flex items-center justify-center overflow-hidden">
                  {workspace.profile.photoUrl ? (
                    <img
                      src={workspace.profile.photoUrl}
                      alt={workspace.profile.fullName}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    workspace.profile.fullName.slice(0, 2).toUpperCase()
                  )}
                </div>
                <span className="hidden md:inline text-xs font-medium text-[#10291a] max-w-[110px] truncate">
                  {workspace.profile.fullName}
                </span>
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-48 bg-white rounded-xl border border-[#dce3dc] shadow-xl py-1.5 z-40 text-xs">
                  <div className="px-3 py-1.5 border-b border-[#f0f3f0]">
                    <div className="font-semibold text-[#10291a] truncate">
                      {workspace.profile.fullName}
                    </div>
                    <div className="text-[11px] text-[#637469] truncate">
                      {workspace.profile.email}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setActiveTab('profile');
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-[#f4f7f4] text-[#10291a]"
                  >
                    My Profile &amp; Preferences
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      setActiveTab('qrcodes');
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-[#f4f7f4] text-[#10291a]"
                  >
                    My QR Codes
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountMenuOpen(false);
                      onLogout();
                    }}
                    className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-700 border-t border-[#f0f3f0]"
                  >
                    Sign Out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Active Section Body */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1360px] w-full mx-auto">
          {activeTab === 'overview' && (
            <OverviewView
              profile={workspace.profile}
              spaces={locationSpaces}
              bookings={workspace.bookings}
              vehicles={workspace.vehicles}
              savedListingIds={workspace.savedListingIds}
              notifications={workspace.notifications}
              destination={destination}
              currentLocation={currentLocation}
              locatingCurrent={locatingCurrent}
              startIso={startIso}
              endIso={endIso}
              onQuickSearch={(q) => void handleQuickSearch(q)}
              onNavigateTab={setActiveTab}
              onOpenDetails={setDetailSpaceId}
              onOpenQr={setQrModalBooking}
              onOpenRoute={setRouteBooking}
              onFetchCurrentLocation={() => void handleFetchCurrentLocation({ moveDestination: true })}
              onSetManualCurrentLocation={(q) => handleSetManualCurrentLocation(q, true)}
            />
          )}

          {activeTab === 'find' && (
            <FindParkingView
              spaces={locationSpaces}
              bookings={workspace.bookings}
              vehicles={workspace.vehicles}
              selectedVehicleId={activeVehicle?.id || ''}
              onSelectVehicle={setSelectedVehicleId}
              savedListingIds={workspace.savedListingIds}
              onToggleSave={(id) => void handleToggleSave(id)}
              currency={workspace.profile.currency}
              destination={destination}
              onChangeDestination={handleDestinationChange}
              currentLocation={currentLocation}
              locatingCurrent={locatingCurrent}
              locationError={locationError}
              onFetchCurrentLocation={() => void handleFetchCurrentLocation({ moveDestination: true })}
              onSetManualCurrentLocation={(q) => handleSetManualCurrentLocation(q, true)}
              recentSearches={recentSearches}
              savedLocations={savedLocations}
              onSaveDestinationLocation={() => {
                setSavedLocations((prev) =>
                  prev.some((l) => l.label === destination.label)
                    ? prev
                    : [
                        ...prev,
                        {
                          id: `saved-${Date.now()}`,
                          label: destination.label,
                          address: destination.address,
                          lat: destination.lat,
                          lng: destination.lng,
                        },
                      ]
                );
              }}
              startIso={startIso}
              endIso={endIso}
              onChangeWindow={(s, e) => {
                setStartIso(s);
                setEndIso(e);
              }}
              onOpenDetails={setDetailSpaceId}
            />
          )}

          {activeTab === 'bookings' && (
            <MyBookingsView
              bookings={workspace.bookings}
              payments={workspace.payments}
              spaces={allKnownSpaces}
              onOpenQr={setQrModalBooking}
              onNavigateRoute={setRouteBooking}
              onCancelBooking={handleCancelBooking}
              onExtendBooking={handleExtendBooking}
              onMarkBookingLifecycle={handleMarkBookingLifecycle}
              onMessageOwner={(b) => {
                setMessagePrefill({ listingId: b.listingId, bookingId: b.id });
                setActiveTab('messages');
              }}
              onReportIssue={(b) => {
                setSupportBookingId(b.id);
                setActiveTab('support');
              }}
              onSubmitReview={handleSubmitReview}
              onGoFindParking={() => setActiveTab('find')}
            />
          )}

          {activeTab === 'qrcodes' && (
            <MyQrCodesView
              bookings={workspace.bookings}
              onOpenQr={setQrModalBooking}
              onNavigateRoute={setRouteBooking}
              onGoFindParking={() => setActiveTab('find')}
            />
          )}

          {activeTab === 'vehicles' && (
            <MyVehiclesView
              vehicles={workspace.vehicles}
              onSaveVehicle={handleSaveVehicle}
              onDeleteVehicle={handleDeleteVehicle}
            />
          )}

          {activeTab === 'saved' && (
            <SavedParkingView
              spaces={allKnownSpaces}
              savedListingIds={workspace.savedListingIds}
              currency={workspace.profile.currency}
              onToggleSave={(id) => void handleToggleSave(id)}
              onOpenDetails={setDetailSpaceId}
              onGoFindParking={() => setActiveTab('find')}
            />
          )}

          {activeTab === 'payments' && (
            <PaymentsHistoryView
              payments={workspace.payments}
              bookings={workspace.bookings}
              currency={workspace.profile.currency}
            />
          )}

          {activeTab === 'messages' && (
            <MessagesView
              messages={workspace.messages}
              spaces={allKnownSpaces}
              initialListingId={messagePrefill?.listingId}
              initialBookingId={messagePrefill?.bookingId}
              onSendMessage={handleSendMessage}
            />
          )}

          {activeTab === 'notifications' && (
            <NotificationsView
              notifications={workspace.notifications}
              onMarkRead={handleMarkNotificationsRead}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'profile' && (
            <MyProfileView
              profile={workspace.profile}
              onUpdateProfile={handleUpdateProfile}
              onLogout={onLogout}
            />
          )}

          {activeTab === 'support' && (
            <HelpSupportView
              bookings={workspace.bookings}
              tickets={workspace.tickets}
              prefillBookingId={supportBookingId}
              onCreateTicket={handleCreateTicket}
            />
          )}
        </main>
      </div>

      {/* Compact Mobile Bottom Navigation (56px — well under 15% of 844px viewport) */}
      <nav
        aria-label="Mobile quick navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 h-14 bg-white border-t border-[#e4e9e4] grid grid-cols-5"
      >
        {(
          [
            { id: 'overview', label: 'Home', icon: LayoutDashboard },
            { id: 'find', label: 'Find', icon: MapPin },
            { id: 'bookings', label: 'Bookings', icon: Calendar },
            { id: 'qrcodes', label: 'QR', icon: QrCode },
            { id: 'profile', label: 'Profile', icon: User },
          ] as const
        ).map(({ id, label, icon: Icon }) => {
          const active = activeTab === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setActiveTab(id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium ${
                active ? 'text-[#10291a]' : 'text-[#6c7d72]'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#4f8a12]' : ''}`} />
              <span>{label}</span>
            </button>
          );
        })}
      </nav>

      {/* Mobile Full Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-[130] flex">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[82vw] bg-white h-full flex flex-col z-10 shadow-2xl">
            <div className="px-4 py-3.5 border-b border-[#edf1ed] flex items-center justify-between">
              <span className="font-bold text-[#10291a]">Parksy Dashboard</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="w-8 h-8 rounded-lg border border-[#e4e9e4] flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 p-3 space-y-0.5 overflow-y-auto">
              {NAV_ITEMS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setActiveTab(id);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full px-3 py-2.5 rounded-xl text-xs font-medium flex items-center gap-2.5 ${
                      active ? 'bg-[#10291a] text-white' : 'text-[#425348] hover:bg-[#f2f6f2]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${active ? 'text-[#c6f35c]' : 'text-[#5b6d61]'}`} />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
            <div className="p-3 border-t border-[#edf1ed]">
              <button
                type="button"
                onClick={onLogout}
                className="w-full px-3 py-2 rounded-xl text-xs font-medium text-red-700 hover:bg-red-50 flex items-center gap-2"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      <ParkingDetailModal
        space={detailSpace}
        distanceKm={detailDistance}
        currency={workspace.profile.currency}
        vehicles={workspace.vehicles}
        selectedVehicleId={activeVehicle?.id || ''}
        onSelectVehicle={setSelectedVehicleId}
        startIso={startIso}
        endIso={endIso}
        onChangeWindow={(s, e) => {
          setStartIso(s);
          setEndIso(e);
        }}
        existingBookings={workspace.bookings}
        reviews={workspace.reviews}
        isSaved={detailSpace ? workspace.savedListingIds.includes(detailSpace.id) : false}
        onToggleSave={(id) => void handleToggleSave(id)}
        onMessageOwner={(sp) => {
          setDetailSpaceId(null);
          setMessagePrefill({ listingId: sp.id });
          setActiveTab('messages');
        }}
        onProceedToCheckout={(sp) => {
          setDetailSpaceId(null);
          setCheckoutSpace(sp);
        }}
        onClose={() => setDetailSpaceId(null)}
      />

      <CheckoutModal
        open={Boolean(checkoutSpace)}
        space={checkoutSpace}
        vehicle={activeVehicle}
        startIso={startIso}
        endIso={endIso}
        currency={workspace.profile.currency}
        authMode={authMode}
        userId={workspace.profile.userId}
        onClose={() => setCheckoutSpace(null)}
        onPaymentFailedRecord={(failedPayment) => {
          onUpdateWorkspace((prev) =>
            prev ? { ...prev, payments: [failedPayment, ...prev.payments] } : prev
          );
        }}
        onSuccess={({ booking, payment, notification }) => {
          onUpdateWorkspace((prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              bookings: [booking, ...prev.bookings],
              payments: [payment, ...prev.payments],
              notifications: [notification, ...prev.notifications],
            };
          });
          setCheckoutSpace(null);
          setConfirmedState({ booking, payment });
        }}
      />

      <BookingConfirmationModal
        booking={confirmedState?.booking || null}
        payment={confirmedState?.payment || null}
        onFollowRoute={(b) => {
          setConfirmedState(null);
          setRouteBooking(b);
        }}
        onViewQr={(b) => {
          setConfirmedState(null);
          setQrModalBooking(b);
        }}
        onViewBookings={() => {
          setConfirmedState(null);
          setActiveTab('bookings');
        }}
        onReturnDashboard={() => {
          setConfirmedState(null);
          setActiveTab('overview');
        }}
      />

      <QrPassModal
        booking={qrModalBooking}
        onClose={() => setQrModalBooking(null)}
        onNavigate={(b) => {
          setQrModalBooking(null);
          setRouteBooking(b);
        }}
      />

      <RouteNavigationModal
        open={Boolean(routeBooking)}
        onClose={() => setRouteBooking(null)}
        origin={currentLocation}
        onUpdateOrigin={(next) =>
          setCurrentLocation({
            lat: next.lat,
            lng: next.lng,
            address: next.address,
            source: 'manual',
          })
        }
        onFetchCurrentLocation={() => handleFetchCurrentLocation({ moveDestination: false })}
        destination={
          routeBooking
            ? {
                lat: routeBooking.listingLat,
                lng: routeBooking.listingLng,
                title: routeBooking.listingTitle,
                address: routeBooking.listingAddress,
              }
            : { lat: DEFAULT_CENTER.lat, lng: DEFAULT_CENTER.lng, title: '', address: '' }
        }
      />
    </div>
  );
};
