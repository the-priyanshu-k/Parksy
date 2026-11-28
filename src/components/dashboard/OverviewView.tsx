import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  Car,
  Compass,
  Heart,
  Loader2,
  MapPin,
  Navigation,
  QrCode,
  Search,
  ShieldCheck,
  Star,
} from 'lucide-react';
import {
  filterAndSortSpaces,
  type ParkingSpace,
  type VehicleSpec,
} from '../../lib/parkingLogic';
import type {
  BookingRecord,
  DashboardSection,
  NotificationRecord,
  UserProfileRecord,
} from '../../types/dashboard';
import { ParkingMapCanvas } from '../maps/ParkingMapCanvas';
import { formatCurrency, formatShortDateTime } from '../../lib/formatters';

interface OverviewViewProps {
  profile: UserProfileRecord;
  spaces: ParkingSpace[];
  bookings: BookingRecord[];
  vehicles: VehicleSpec[];
  savedListingIds: string[];
  notifications: NotificationRecord[];
  destination: { label: string; address: string; lat: number; lng: number };
  currentLocation: { lat: number; lng: number; address: string; source?: string } | null;
  locatingCurrent?: boolean;
  startIso: string;
  endIso: string;
  onQuickSearch: (query: string) => void;
  onNavigateTab: (tab: DashboardSection) => void;
  onOpenDetails: (spaceId: string) => void;
  onOpenQr: (booking: BookingRecord) => void;
  onOpenRoute: (booking: BookingRecord) => void;
  onFetchCurrentLocation: () => void;
  onSetManualCurrentLocation?: (query: string) => Promise<boolean>;
}

export const OverviewView: React.FC<OverviewViewProps> = ({
  profile,
  spaces,
  bookings,
  vehicles,
  savedListingIds,
  notifications,
  destination,
  currentLocation,
  locatingCurrent = false,
  startIso,
  endIso,
  onQuickSearch,
  onNavigateTab,
  onOpenDetails,
  onOpenQr,
  onOpenRoute,
  onFetchCurrentLocation,
  onSetManualCurrentLocation,
}) => {
  const [quickQuery, setQuickQuery] = useState('');
  const [selectedMapSpace, setSelectedMapSpace] = useState<string | null>(null);
  const [editingCurrentLoc, setEditingCurrentLoc] = useState(false);
  const [manualLocInput, setManualLocInput] = useState('');
  const [savingManualLoc, setSavingManualLoc] = useState(false);

  const firstName = profile.fullName.trim().split(/\s+/)[0] || 'Driver';
  const defaultVehicle = vehicles.find((v) => v.isDefault) || vehicles[0] || null;

  const upcomingOrActiveBooking = useMemo(() => {
    const candidates = bookings.filter(
      (b) => b.bookingStatus === 'active' || b.bookingStatus === 'upcoming'
    );
    candidates.sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso));
    return candidates[0] || null;
  }, [bookings]);

  const nearbySpaces = useMemo(
    () =>
      filterAndSortSpaces(
        spaces,
        {
          destinationLat: destination.lat,
          destinationLng: destination.lng,
          radiusKm: 10,
          startIso,
          endIso,
          maxHourlyRate: null,
          parkingTypes: [],
          facilities: [],
          minRating: 0,
          onlyVerified: false,
          onlyAvailableNow: true,
          onlyCompatible: false,
          sortBy: 'recommended',
          queryText: '',
        },
        defaultVehicle
      ),
    [spaces, destination, startIso, endIso, defaultVehicle]
  );

  const savedSpaces = useMemo(
    () => spaces.filter((s) => savedListingIds.includes(s.id)).slice(0, 3),
    [spaces, savedListingIds]
  );

  const handleQuickSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onQuickSearch(quickQuery.trim());
  };

  return (
    <div className="space-y-6">
      {/* Welcome & Quick Search Band */}
      <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold text-[#10291a] tracking-tight">
              Welcome back, {firstName}
            </h1>
            <p className="mt-1 text-sm text-[#57685e]">
              Find a safe and convenient parking space near your destination.
            </p>
          </div>
          <form onSubmit={handleQuickSubmit} className="flex flex-col sm:flex-row gap-2 w-full lg:w-auto lg:min-w-[440px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6c7c72] absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="Where are you heading? (e.g. Indiranagar, Mumbai, Delhi)"
                className="w-full h-11 pl-10 pr-3 rounded-xl border border-[#dce3dc] bg-[#fafcfa] text-sm text-[#10291a] placeholder:text-[#7b8b81] focus:outline-none focus:bg-white focus:border-[#10291a]"
              />
            </div>
            <button
              type="submit"
              className="h-11 px-5 rounded-xl bg-[#10291a] text-white text-sm font-medium hover:bg-[#1a3e28] inline-flex items-center justify-center gap-1.5 shrink-0 transition-colors"
            >
              Find Parking
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        </div>

        {/* 4 Quick Actions */}
        <div className="mt-5 pt-5 border-t border-[#f0f3f0] grid grid-cols-2 lg:grid-cols-4 gap-3">
          {(
            [
              {
                tab: 'find' as DashboardSection,
                label: 'Find Parking',
                sub: `${nearbySpaces.length} bays available near ${destination.label}`,
                icon: MapPin,
              },
              {
                tab: 'qrcodes' as DashboardSection,
                label: 'My QR Codes',
                sub: `${bookings.filter((b) => b.qrStatus === 'valid').length} active access pass(es)`,
                icon: QrCode,
              },
              {
                tab: 'vehicles' as DashboardSection,
                label: 'My Vehicles',
                sub: defaultVehicle
                  ? `${defaultVehicle.brand} ${defaultVehicle.model} · ${defaultVehicle.plateNumber}`
                  : 'Add your vehicle',
                icon: Car,
              },
              {
                tab: 'saved' as DashboardSection,
                label: 'Saved Parking',
                sub: `${savedListingIds.length} bookmarked space(s)`,
                icon: Heart,
              },
            ] as const
          ).map(({ tab, label, sub, icon: Icon }) => (
            <button
              key={tab}
              type="button"
              onClick={() => onNavigateTab(tab)}
              className="text-left p-3.5 rounded-xl border border-[#e7ece7] bg-[#fafcfa] hover:border-[#10291a] hover:bg-white transition-colors group"
            >
              <div className="flex items-center justify-between">
                <Icon className="w-4 h-4 text-[#4f8a12]" />
                <ArrowRight className="w-3.5 h-3.5 text-[#8a998f] group-hover:text-[#10291a] transition-colors" />
              </div>
              <div className="mt-2.5 text-sm font-semibold text-[#10291a]">{label}</div>
              <div className="mt-0.5 text-xs text-[#5d6e63] truncate">{sub}</div>
            </button>
          ))}
        </div>
      </section>

      {/* Active / Upcoming Booking Card + Map Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 space-y-6">
          {/* Next Booking Summary */}
          <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5">
            <div className="flex items-center justify-between mb-3.5">
              <h2 className="text-sm font-semibold text-[#10291a]">Upcoming / Active Booking</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('bookings')}
                className="text-xs font-medium text-[#4f8a12] hover:underline"
              >
                All bookings
              </button>
            </div>

            {upcomingOrActiveBooking ? (
              <div className="space-y-4">
                <div className="flex gap-3.5">
                  <img
                    src={upcomingOrActiveBooking.listingPhoto}
                    alt={upcomingOrActiveBooking.listingTitle}
                    className="w-20 h-20 rounded-xl object-cover border border-[#e4e9e4] shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="text-[11px] font-mono text-[#3b7209] font-semibold uppercase">
                      {upcomingOrActiveBooking.bookingStatus} · {upcomingOrActiveBooking.id}
                    </div>
                    <h3 className="text-sm font-semibold text-[#10291a] mt-0.5 leading-snug">
                      {upcomingOrActiveBooking.listingTitle}
                    </h3>
                    <p className="text-xs text-[#596a60] mt-1 font-mono">
                      {formatShortDateTime(upcomingOrActiveBooking.startIso)} –{' '}
                      {formatShortDateTime(upcomingOrActiveBooking.endIso)}
                    </p>
                    <p className="text-xs text-[#596a60] mt-0.5">
                      {upcomingOrActiveBooking.vehicleLabel} ·{' '}
                      <span className="font-mono">{upcomingOrActiveBooking.vehiclePlate}</span>
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => onOpenQr(upcomingOrActiveBooking)}
                    className="py-2.5 px-3 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] inline-flex items-center justify-center gap-1.5"
                  >
                    <QrCode className="w-3.5 h-3.5 text-[#c6f35c]" />
                    Open QR Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRoute(upcomingOrActiveBooking)}
                    className="py-2.5 px-3 rounded-xl border border-[#dce3dc] text-[#10291a] text-xs font-medium hover:bg-[#f4f7f4] inline-flex items-center justify-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#4f8a12]" />
                    Navigate
                  </button>
                </div>
              </div>
            ) : (
              <div className="py-6 text-center">
                <Calendar className="w-7 h-7 text-[#7d8f83] mx-auto mb-2" />
                <p className="text-sm font-medium text-[#10291a]">No upcoming reservation yet</p>
                <p className="text-xs text-[#5d6e63] mt-1">
                  Reserve a nearby private driveway, garage, or EV bay in seconds.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigateTab('find')}
                  className="mt-3.5 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-medium"
                >
                  Browse Available Spots
                </button>
              </div>
            )}
          </section>

          {/* Recent Activity */}
          <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-semibold text-[#10291a]">Recent Activity</h2>
              <button
                type="button"
                onClick={() => onNavigateTab('notifications')}
                className="text-xs font-medium text-[#4f8a12] hover:underline"
              >
                View all
              </button>
            </div>
            {notifications.length === 0 ? (
              <p className="text-xs text-[#64756a] py-3">
                Your booking confirmations, receipts, and QR updates will appear here.
              </p>
            ) : (
              <div className="divide-y divide-[#f0f3f0]">
                {notifications.slice(0, 4).map((n) => (
                  <button
                    key={n.id}
                    type="button"
                    onClick={() => onNavigateTab(n.targetTab)}
                    className="w-full py-2.5 text-left hover:bg-[#fafcfa] flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#10291a] flex items-center gap-1.5">
                        {!n.read && <span className="w-1.5 h-1.5 rounded-full bg-[#4f8a12]" />}
                        <span className="truncate">{n.title}</span>
                      </div>
                      <p className="text-[11px] text-[#5c6d62] mt-0.5 line-clamp-1">{n.body}</p>
                    </div>
                    <span className="text-[10px] font-mono text-[#76877c] shrink-0">
                      {new Date(n.createdAtIso).toLocaleDateString([], {
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Live Map Preview */}
        <section className="xl:col-span-7 bg-white rounded-2xl border border-[#e4e9e4] p-5 flex flex-col">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
            <div>
              <h2 className="text-sm font-semibold text-[#10291a]">
                Parking Map Around {destination.label}
              </h2>
              <p className="text-xs text-[#5d6e63]">
                Click any location pin to preview pricing, availability, and book immediately.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onFetchCurrentLocation}
                disabled={locatingCurrent}
                className="px-3 py-1.5 rounded-xl bg-[#edf7e6] text-[#1f4a07] text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#e1f2d5] disabled:opacity-60"
              >
                {locatingCurrent ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Compass className="w-3.5 h-3.5" />
                )}
                {locatingCurrent ? 'Locating...' : 'Near Me'}
              </button>
              <button
                type="button"
                onClick={() => onNavigateTab('find')}
                className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4]"
              >
                Open Full Map
              </button>
            </div>
          </div>

          {currentLocation && (
            <div className="mb-3 px-3 py-2 rounded-xl bg-blue-50/70 border border-blue-200/80 text-xs text-blue-900 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Compass className="w-3.5 h-3.5 shrink-0 text-blue-600" />
                  <span className="truncate">
                    <strong>Current Location:</strong> {currentLocation.address}
                  </span>
                  <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-white/80 text-blue-700 border border-blue-200 shrink-0">
                    {currentLocation.source === 'browser_gps'
                      ? 'Exact GPS'
                      : currentLocation.source === 'manual'
                        ? 'Pinned'
                        : 'Approx. Network'}
                  </span>
                </div>
                {onSetManualCurrentLocation && (
                  <button
                    type="button"
                    onClick={() => setEditingCurrentLoc((v) => !v)}
                    className="text-[11px] font-semibold text-blue-700 hover:underline shrink-0"
                  >
                    {editingCurrentLoc ? 'Cancel' : 'Set Exact Area'}
                  </button>
                )}
              </div>
              {editingCurrentLoc && onSetManualCurrentLocation && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!manualLocInput.trim() || savingManualLoc) return;
                    setSavingManualLoc(true);
                    const ok = await onSetManualCurrentLocation(manualLocInput);
                    setSavingManualLoc(false);
                    if (ok) {
                      setManualLocInput('');
                      setEditingCurrentLoc(false);
                    }
                  }}
                  className="flex gap-1.5"
                >
                  <input
                    type="text"
                    value={manualLocInput}
                    onChange={(e) => setManualLocInput(e.target.value)}
                    placeholder="Type your exact street, locality, or city..."
                    className="flex-1 h-8 px-2.5 rounded-lg border border-blue-200 bg-white text-xs text-[#10291a] focus:outline-none focus:border-[#10291a]"
                  />
                  <button
                    type="submit"
                    disabled={savingManualLoc}
                    className="h-8 px-3 rounded-lg bg-[#10291a] text-white text-xs font-medium hover:bg-[#1a3e28] disabled:opacity-50"
                  >
                    {savingManualLoc ? 'Setting...' : 'Update'}
                  </button>
                </form>
              )}
            </div>
          )}

          <ParkingMapCanvas
            center={{ lat: destination.lat, lng: destination.lng }}
            destinationLabel={destination.label}
            currentLocation={currentLocation}
            spaces={nearbySpaces}
            selectedId={selectedMapSpace}
            onSelectSpace={setSelectedMapSpace}
            onOpenDetails={onOpenDetails}
            heightClass="h-[340px]"
          />
        </section>
      </div>

      {/* Recommended Nearby Spaces */}
      <section className="space-y-3.5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#10291a]">Recommended Nearby Spaces</h2>
            <p className="text-xs text-[#5d6e63]">
              Sample marketplace listings ranked by compatibility, verification, and distance.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('find')}
            className="text-xs font-semibold text-[#4f8a12] hover:underline inline-flex items-center gap-1"
          >
            Explore all
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {nearbySpaces.slice(0, 3).map(({ space, distanceKm }) => (
            <article
              key={space.id}
              className="bg-white rounded-2xl border border-[#e4e9e4] overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/10] bg-[#edf1ed] overflow-hidden">
                <img
                  src={space.photos[0]}
                  alt={space.title}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold text-[#10291a] leading-snug">
                    {space.title}
                  </h3>
                  <span className="text-sm font-mono font-bold text-[#10291a] shrink-0 tabular-nums">
                    {formatCurrency(space.hourlyRate, profile.currency)}/hr
                  </span>
                </div>
                <div className="mt-1 text-xs text-[#596a60] flex flex-wrap items-center gap-1.5">
                  <span>{space.neighborhood}</span>
                  <span>·</span>
                  <span className="font-mono">{distanceKm.toFixed(1)} km</span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-0.5 text-[#10291a] font-medium">
                    <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                    {space.rating.toFixed(1)}
                  </span>
                  {space.ownerVerified && (
                    <>
                      <span>·</span>
                      <ShieldCheck className="w-3.5 h-3.5 text-[#4f8a12]" />
                    </>
                  )}
                </div>
                <div className="mt-auto pt-3.5 flex items-center justify-between border-t border-[#f0f3f0]">
                  <span className="text-[11px] text-[#637469]">
                    {space.facilities.slice(0, 2).join(' · ')}
                  </span>
                  <button
                    type="button"
                    onClick={() => onOpenDetails(space.id)}
                    className="px-3 py-1.5 rounded-xl bg-[#10291a] text-white text-xs font-medium hover:bg-[#1a3e28]"
                  >
                    Book Spot
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Saved Parking Preview */}
      {savedSpaces.length > 0 && (
        <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-[#10291a]">Saved Parking Preview</h2>
            <button
              type="button"
              onClick={() => onNavigateTab('saved')}
              className="text-xs font-medium text-[#4f8a12] hover:underline"
            >
              Compare &amp; manage
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {savedSpaces.map((sp) => (
              <button
                key={sp.id}
                type="button"
                onClick={() => onOpenDetails(sp.id)}
                className="flex items-center gap-3 p-2.5 rounded-xl border border-[#e8ede8] hover:border-[#10291a] text-left transition-colors"
              >
                <img
                  src={sp.photos[0]}
                  alt={sp.title}
                  className="w-14 h-14 rounded-lg object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#10291a] truncate">{sp.title}</div>
                  <div className="text-[11px] text-[#596a60] font-mono mt-0.5">
                    {formatCurrency(sp.hourlyRate, profile.currency)}/hr · ★ {sp.rating.toFixed(1)}
                  </div>
                </div>
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
