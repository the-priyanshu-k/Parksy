import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  CheckCircle2,
  Compass,
  Heart,
  History,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  ShieldCheck,
  SlidersHorizontal,
  Star,
} from 'lucide-react';
import {
  filterAndSortSpaces,
  validateBookingWindow,
  type FacilityKey,
  type ParkingSpace,
  type ParkingType,
  type SearchFilters,
  type SortOption,
  type VehicleSpec,
} from '../../lib/parkingLogic';
import type { BookingRecord, SavedLocationItem } from '../../types/dashboard';
import { PlacesSearchInput } from '../maps/PlacesSearchInput';
import { ParkingMapCanvas } from '../maps/ParkingMapCanvas';
import { formatCurrency, toLocalDateTimeInputValue } from '../../lib/formatters';

interface FindParkingViewProps {
  spaces: ParkingSpace[];
  bookings: BookingRecord[];
  vehicles: VehicleSpec[];
  selectedVehicleId: string;
  onSelectVehicle: (id: string) => void;
  savedListingIds: string[];
  onToggleSave: (listingId: string) => void;
  currency: string;
  destination: { label: string; address: string; lat: number; lng: number };
  onChangeDestination: (dest: { label: string; address: string; lat: number; lng: number }) => void;
  currentLocation: { lat: number; lng: number; address: string; source?: string } | null;
  locatingCurrent: boolean;
  locationError: string | null;
  onFetchCurrentLocation: () => void;
  onSetManualCurrentLocation?: (query: string) => Promise<boolean>;
  recentSearches: SavedLocationItem[];
  savedLocations: SavedLocationItem[];
  onSaveDestinationLocation: () => void;
  startIso: string;
  endIso: string;
  onChangeWindow: (startIso: string, endIso: string) => void;
  onOpenDetails: (spaceId: string) => void;
}

const ALL_PARKING_TYPES: ParkingType[] = [
  'Private driveway',
  'Garage',
  'Apartment parking',
  'Basement parking',
  'Gated residential parking',
  'Open parking',
  'Commercial parking',
];

const ALL_FACILITIES: FacilityKey[] = [
  'Covered',
  'CCTV',
  'Security guard',
  'Gated entrance',
  'EV charging',
  '24/7 access',
  'Lighting',
  'Accessibility',
];

export const FindParkingView: React.FC<FindParkingViewProps> = ({
  spaces,
  bookings,
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  savedListingIds,
  onToggleSave,
  currency,
  destination,
  onChangeDestination,
  currentLocation,
  locatingCurrent,
  locationError,
  onFetchCurrentLocation,
  onSetManualCurrentLocation,
  recentSearches,
  savedLocations,
  onSaveDestinationLocation,
  startIso,
  endIso,
  onChangeWindow,
  onOpenDetails,
}) => {
  const [searchInput, setSearchInput] = useState(destination.label);
  const [editingCurrentLoc, setEditingCurrentLoc] = useState(false);
  const [manualLocInput, setManualLocInput] = useState('');
  const [savingManualLoc, setSavingManualLoc] = useState(false);
  useEffect(() => {
    setSearchInput(destination.label);
  }, [destination.label]);
  const [radiusKm, setRadiusKm] = useState<number>(10);
  const [maxHourlyRate, setMaxHourlyRate] = useState<number | null>(null);
  const [parkingTypes, setParkingTypes] = useState<ParkingType[]>([]);
  const [facilities, setFacilities] = useState<FacilityKey[]>([]);
  const [minRating, setMinRating] = useState<number>(0);
  const [onlyVerified, setOnlyVerified] = useState<boolean>(false);
  const [onlyAvailableNow, setOnlyAvailableNow] = useState<boolean>(false);
  const [onlyCompatible, setOnlyCompatible] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>('recommended');
  const [viewMode, setViewMode] = useState<'split' | 'list' | 'map'>('split');
  const [showFilters, setShowFilters] = useState<boolean>(false);
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(null);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null,
    [vehicles, selectedVehicleId]
  );

  const timeValidation = useMemo(() => validateBookingWindow(startIso, endIso, 1), [startIso, endIso]);

  const bookingsByListing = useMemo(() => {
    const map: Record<string, { startIso: string; endIso: string; bookingStatus: string }[]> = {};
    for (const b of bookings) {
      if (!map[b.listingId]) map[b.listingId] = [];
      map[b.listingId].push(b);
    }
    return map;
  }, [bookings]);

  const filters: SearchFilters = useMemo(
    () => ({
      destinationLat: destination.lat,
      destinationLng: destination.lng,
      radiusKm,
      startIso,
      endIso,
      maxHourlyRate,
      parkingTypes,
      facilities,
      minRating,
      onlyVerified,
      onlyAvailableNow,
      onlyCompatible,
      sortBy,
      queryText: '',
    }),
    [
      destination,
      radiusKm,
      startIso,
      endIso,
      maxHourlyRate,
      parkingTypes,
      facilities,
      minRating,
      onlyVerified,
      onlyAvailableNow,
      onlyCompatible,
      sortBy,
    ]
  );

  const scoredSpaces = useMemo(
    () => filterAndSortSpaces(spaces, filters, selectedVehicle, bookingsByListing),
    [spaces, filters, selectedVehicle, bookingsByListing]
  );

  const toggleType = (t: ParkingType) =>
    setParkingTypes((prev) => (prev.includes(t) ? prev.filter((x) => x !== t) : [...prev, t]));

  const toggleFacility = (f: FacilityKey) =>
    setFacilities((prev) => (prev.includes(f) ? prev.filter((x) => x !== f) : [...prev, f]));

  const clearFilters = () => {
    setMaxHourlyRate(null);
    setParkingTypes([]);
    setFacilities([]);
    setMinRating(0);
    setOnlyVerified(false);
    setOnlyAvailableNow(false);
    setOnlyCompatible(false);
    setRadiusKm(10);
  };

  const activeFilterCount =
    (maxHourlyRate !== null ? 1 : 0) +
    parkingTypes.length +
    facilities.length +
    (minRating > 0 ? 1 : 0) +
    (onlyVerified ? 1 : 0) +
    (onlyAvailableNow ? 1 : 0) +
    (onlyCompatible ? 1 : 0);

  return (
    <div className="space-y-5">
      {/* Location & Time Control Bar */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <PlacesSearchInput
            value={searchInput}
            onChangeValue={setSearchInput}
            onSelectLocation={(loc) => {
              setSearchInput(loc.label);
              onChangeDestination(loc);
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onFetchCurrentLocation}
              disabled={locatingCurrent}
              className="h-10 px-3.5 rounded-xl bg-[#edf7e6] border border-[#cde6ba] text-[#1f4a07] text-xs font-semibold hover:bg-[#e1f2d5] inline-flex items-center gap-1.5 transition-colors"
            >
              {locatingCurrent ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Compass className="w-3.5 h-3.5" />
              )}
              Fetch My Current Location
            </button>

            <button
              type="button"
              onClick={onSaveDestinationLocation}
              title="Bookmark current destination"
              className="h-10 px-3 rounded-xl border border-[#dce3dc] text-[#10291a] text-xs font-medium hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
            >
              <Bookmark className="w-3.5 h-3.5 text-[#4f8a12]" />
              Save Pin
            </button>
          </div>
        </div>

        {/* Distinct Current Location vs Destination Display */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#54655b] border-t border-[#f0f3f0] pt-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-[#10291a]" />
              <strong className="text-[#10291a]">Destination:</strong> {destination.label} (
              {destination.address})
            </span>
            {currentLocation && (
              <span className="inline-flex flex-wrap items-center gap-1.5 text-blue-700">
                <Compass className="w-3.5 h-3.5" />
                <strong>Current Location:</strong> {currentLocation.address}
                <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                  {currentLocation.source === 'browser_gps'
                    ? 'Exact GPS'
                    : currentLocation.source === 'manual'
                      ? 'Pinned'
                      : 'Approx. Network'}
                </span>
                {onSetManualCurrentLocation && (
                  <button
                    type="button"
                    onClick={() => setEditingCurrentLoc((v) => !v)}
                    className="underline font-medium ml-1"
                  >
                    {editingCurrentLoc ? 'Cancel' : 'Set exact area'}
                  </button>
                )}
              </span>
            )}
          </div>
          {locationError && <span className="text-amber-700 font-medium">{locationError}</span>}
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
            className="flex gap-2 pt-1"
          >
            <input
              type="text"
              value={manualLocInput}
              onChange={(e) => setManualLocInput(e.target.value)}
              placeholder="Enter your exact current area, landmark, or street..."
              className="flex-1 h-9 px-3 rounded-xl border border-[#dce3dc] bg-[#fafcfa] text-xs text-[#10291a] focus:outline-none focus:bg-white focus:border-[#10291a]"
            />
            <button
              type="submit"
              disabled={savingManualLoc}
              className="h-9 px-3.5 rounded-xl bg-[#10291a] text-white text-xs font-medium hover:bg-[#1a3e28] disabled:opacity-50"
            >
              {savingManualLoc ? 'Updating...' : 'Save Current Location'}
            </button>
          </form>
        )}

        {/* Recent & Saved Location Shortcuts */}
        {(recentSearches.length > 0 || savedLocations.length > 0) && (
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            {savedLocations.map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setSearchInput(loc.label);
                  onChangeDestination(loc);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#f4f7f4] hover:bg-[#e9f1e7] text-[#10291a] inline-flex items-center gap-1 border border-[#e3eae3]"
              >
                <Bookmark className="w-3 h-3 text-[#4f8a12]" />
                {loc.label}
              </button>
            ))}
            {recentSearches.slice(0, 3).map((loc) => (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setSearchInput(loc.label);
                  onChangeDestination(loc);
                }}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-[#f4f7f4] text-[#4c5d53] inline-flex items-center gap-1 border border-[#e4e9e4]"
              >
                <History className="w-3 h-3 text-[#708076]" />
                {loc.label}
              </button>
            ))}
          </div>
        )}

        {/* Arrival, Departure, Radius, Vehicle Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div>
            <label className="text-[11px] font-medium text-[#5c6d62] block mb-1">Arrival</label>
            <input
              type="datetime-local"
              value={toLocalDateTimeInputValue(new Date(startIso))}
              onChange={(e) => {
                const d = new Date(e.target.value);
                if (!Number.isNaN(d.getTime())) onChangeWindow(d.toISOString(), endIso);
              }}
              className="w-full h-9 px-2.5 rounded-xl border border-[#dce3dc] text-xs font-mono text-[#10291a]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#5c6d62] block mb-1">Departure</label>
            <input
              type="datetime-local"
              value={toLocalDateTimeInputValue(new Date(endIso))}
              onChange={(e) => {
                const d = new Date(e.target.value);
                if (!Number.isNaN(d.getTime())) onChangeWindow(startIso, d.toISOString());
              }}
              className="w-full h-9 px-2.5 rounded-xl border border-[#dce3dc] text-xs font-mono text-[#10291a]"
            />
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#5c6d62] block mb-1">
              Active Vehicle
            </label>
            <select
              value={selectedVehicle?.id || ''}
              onChange={(e) => onSelectVehicle(e.target.value)}
              className="w-full h-9 px-2.5 rounded-xl border border-[#dce3dc] bg-white text-xs text-[#10291a]"
            >
              {vehicles.length === 0 && <option value="">No vehicle added</option>}
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.nickname} · {v.vehicleType} ({v.plateNumber})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="text-[11px] font-medium text-[#5c6d62] block mb-1">
              Search Radius
            </label>
            <div className="grid grid-cols-4 gap-1">
              {[1, 3, 5, 10].map((km) => (
                <button
                  key={km}
                  type="button"
                  onClick={() => setRadiusKm(km)}
                  className={`h-9 rounded-lg text-xs font-mono font-medium border transition-colors ${
                    radiusKm === km
                      ? 'bg-[#10291a] text-white border-[#10291a]'
                      : 'bg-white text-[#46574c] border-[#dce3dc] hover:bg-[#f4f7f4]'
                  }`}
                >
                  {km}km
                </button>
              ))}
            </div>
          </div>
        </div>

        {!timeValidation.valid && (
          <div className="text-xs text-red-700 font-medium flex items-center gap-1.5">
            <AlertTriangle className="w-3.5 h-3.5" />
            {timeValidation.error}
          </div>
        )}
      </div>

      {/* Filter Toolbar & View Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`h-9 px-3.5 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
              showFilters || activeFilterCount > 0
                ? 'border-[#10291a] bg-[#10291a] text-white'
                : 'border-[#dce3dc] bg-white text-[#10291a] hover:bg-[#f4f7f4]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
          </button>

          <select
            aria-label="Sort parking spaces"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="h-9 px-3 rounded-xl border border-[#dce3dc] bg-white text-xs font-medium text-[#10291a]"
          >
            <option value="recommended">Sort: Recommended</option>
            <option value="nearest">Sort: Nearest</option>
            <option value="lowest_price">Sort: Lowest Price</option>
            <option value="highest_rating">Sort: Highest Rating</option>
            <option value="most_reviewed">Sort: Most Reviewed</option>
          </select>

          <span className="text-xs text-[#596a60] ml-1">
            <strong className="font-mono text-[#10291a]">{scoredSpaces.length}</strong> spaces within{' '}
            {radiusKm} km
          </span>
        </div>

        <div className="inline-flex rounded-xl border border-[#dce3dc] bg-white p-0.5">
          {(
            [
              { id: 'split', label: 'Split', icon: MapIcon },
              { id: 'list', label: 'List', icon: List },
              { id: 'map', label: 'Map', icon: MapPin },
            ] as const
          ).map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setViewMode(id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                viewMode === id
                  ? 'bg-[#10291a] text-white'
                  : 'text-[#4d5e54] hover:text-[#10291a]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Expandable Filter Panel */}
      {showFilters && (
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4 sm:p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-[#10291a] uppercase tracking-wider">
              Refine Parking Spaces
            </h3>
            <button
              type="button"
              onClick={clearFilters}
              className="text-xs text-[#4f8a12] font-medium hover:underline"
            >
              Reset all filters
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="font-medium text-[#46574c] block mb-1.5">
                Max Hourly Rate: {maxHourlyRate ? formatCurrency(maxHourlyRate, currency) : 'Any'}
              </label>
              <input
                type="range"
                min={50}
                max={150}
                step={5}
                value={maxHourlyRate ?? 150}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setMaxHourlyRate(val >= 150 ? null : val);
                }}
                className="w-full accent-[#10291a]"
              />
            </div>

            <div>
              <label className="font-medium text-[#46574c] block mb-1.5">Minimum Rating</label>
              <div className="flex gap-1.5">
                {[0, 4.0, 4.5, 4.8].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setMinRating(r)}
                    className={`px-2.5 py-1.5 rounded-lg border font-mono ${
                      minRating === r
                        ? 'bg-[#10291a] text-white border-[#10291a]'
                        : 'bg-white text-[#4c5d53] border-[#dce3dc]'
                    }`}
                  >
                    {r === 0 ? 'Any' : `${r}+`}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyAvailableNow}
                  onChange={(e) => setOnlyAvailableNow(e.target.checked)}
                  className="accent-[#10291a]"
                />
                <span>Available for selected time only</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyCompatible}
                  onChange={(e) => setOnlyCompatible(e.target.checked)}
                  className="accent-[#10291a]"
                />
                <span>Compatible with active vehicle only</span>
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onlyVerified}
                  onChange={(e) => setOnlyVerified(e.target.checked)}
                  className="accent-[#10291a]"
                />
                <span>Verified owners only</span>
              </label>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#f0f3f0] text-xs">
            <div>
              <div className="font-medium text-[#46574c] mb-2">Parking Type</div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_PARKING_TYPES.map((t) => {
                  const active = parkingTypes.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleType(t)}
                      className={`px-2.5 py-1 rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#10291a] text-white border-[#10291a]'
                          : 'bg-white text-[#48594f] border-[#dce3dc] hover:bg-[#f4f7f4]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>
            <div>
              <div className="font-medium text-[#46574c] mb-2">Facilities</div>
              <div className="flex flex-wrap gap-1.5">
                {ALL_FACILITIES.map((f) => {
                  const active = facilities.includes(f);
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => toggleFacility(f)}
                      className={`px-2.5 py-1 rounded-lg border transition-colors ${
                        active
                          ? 'bg-[#10291a] text-white border-[#10291a]'
                          : 'bg-white text-[#48594f] border-[#dce3dc] hover:bg-[#f4f7f4]'
                      }`}
                    >
                      {f}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Results Area: Split / List / Map */}
      <div
        className={`grid gap-5 ${
          viewMode === 'split' ? 'grid-cols-1 xl:grid-cols-12' : 'grid-cols-1'
        }`}
      >
        {/* Listing Cards */}
        {viewMode !== 'map' && (
          <div
            className={`${
              viewMode === 'split' ? 'xl:col-span-7' : ''
            } grid grid-cols-1 md:grid-cols-2 gap-4 content-start`}
          >
            {scoredSpaces.length === 0 ? (
              <div className="md:col-span-2 bg-white rounded-2xl border border-[#e4e9e4] p-8 text-center">
                <MapPin className="w-8 h-8 text-[#788a7e] mx-auto mb-2" />
                <h4 className="text-sm font-semibold text-[#10291a]">
                  No parking spaces match these filters
                </h4>
                <p className="text-xs text-[#5d6e63] mt-1">
                  Try widening your search radius to 10 km or clearing a few filters.
                </p>
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-3 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-medium"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              scoredSpaces.map(({ space, distanceKm, compatibility, availableForWindow }) => {
                const isSaved = savedListingIds.includes(space.id);
                const isSelected = selectedSpaceId === space.id;
                return (
                  <article
                    key={space.id}
                    onMouseEnter={() => setSelectedSpaceId(space.id)}
                    className={`bg-white rounded-2xl border overflow-hidden transition-colors flex flex-col ${
                      isSelected ? 'border-[#10291a]' : 'border-[#e4e9e4]'
                    }`}
                  >
                    <div className="relative aspect-[16/10] bg-[#edf1ed] overflow-hidden">
                      <img
                        src={space.photos[0]}
                        alt={space.title}
                        className="w-full h-full object-cover"
                      />
                      <button
                        type="button"
                        aria-label={isSaved ? 'Remove from saved' : 'Save parking space'}
                        onClick={() => onToggleSave(space.id)}
                        className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 flex items-center justify-center shadow hover:bg-white"
                      >
                        <Heart
                          className={`w-4 h-4 ${
                            isSaved ? 'fill-red-600 text-red-600' : 'text-[#314238]'
                          }`}
                        />
                      </button>
                      {!availableForWindow && (
                        <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#10291a]/90 text-white text-[11px] font-medium">
                          Unavailable for selected slot
                        </div>
                      )}
                    </div>

                    <div className="p-4 flex-1 flex flex-col">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-[#10291a] leading-snug">
                          {space.title}
                        </h3>
                        <div className="text-right shrink-0">
                          <div className="text-sm font-mono font-bold text-[#10291a] tabular-nums">
                            {formatCurrency(space.hourlyRate, currency)}
                            <span className="text-[11px] font-normal text-[#637469]">/hr</span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-1 text-xs text-[#596a60] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                        <span>{space.parkingType}</span>
                        <span>·</span>
                        <span className="font-mono">{distanceKm.toFixed(1)} km</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 text-[#10291a] font-medium">
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                          {space.rating.toFixed(1)}
                        </span>
                        <span>({space.reviewCount})</span>
                        {space.ownerVerified && (
                          <>
                            <span>·</span>
                            <span className="inline-flex items-center gap-0.5 text-[#3b7209] font-medium">
                              <ShieldCheck className="w-3 h-3" />
                              Verified
                            </span>
                          </>
                        )}
                      </div>

                      <p className="mt-2 text-[11px] text-[#5c6d62] line-clamp-1">
                        {space.facilities.slice(0, 4).join(' · ')}
                      </p>

                      {selectedVehicle && (
                        <div
                          className={`mt-2.5 text-[11px] flex items-center gap-1.5 ${
                            compatibility.compatible ? 'text-[#3b7209]' : 'text-red-700 font-medium'
                          }`}
                        >
                          {compatibility.compatible ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                              <span>Fits {selectedVehicle.nickname}</span>
                            </>
                          ) : (
                            <>
                              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              <span>Incompatible with {selectedVehicle.nickname}</span>
                            </>
                          )}
                        </div>
                      )}

                      <div className="mt-auto pt-3.5 flex items-center justify-between gap-2 border-t border-[#f0f3f0]">
                        <span className="text-[11px] text-[#66766c] font-mono">
                          Day {formatCurrency(space.dailyRate, currency)}
                        </span>
                        <button
                          type="button"
                          onClick={() => onOpenDetails(space.id)}
                          className="px-3.5 py-1.5 rounded-xl bg-[#10291a] text-white text-xs font-medium hover:bg-[#1a3e28] transition-colors"
                        >
                          View Details &amp; Book
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}

        {/* Map Canvas */}
        {viewMode !== 'list' && (
          <div className={viewMode === 'split' ? 'xl:col-span-5' : ''}>
            <div className="sticky top-20">
              <ParkingMapCanvas
                center={{ lat: destination.lat, lng: destination.lng }}
                destinationLabel={destination.label}
                currentLocation={currentLocation}
                spaces={scoredSpaces}
                selectedId={selectedSpaceId}
                onSelectSpace={setSelectedSpaceId}
                onOpenDetails={onOpenDetails}
                onMapClickLocation={(coords) => {
                  onChangeDestination({
                    label: `Dropped Pin (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`,
                    address: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
                    lat: coords.lat,
                    lng: coords.lng,
                  });
                  setSearchInput(`Dropped Pin (${coords.lat.toFixed(3)}, ${coords.lng.toFixed(3)})`);
                }}
                heightClass={viewMode === 'map' ? 'h-[600px]' : 'h-[560px]'}
              />
              <p className="mt-2 text-[11px] text-[#64756a]">
                Tip: Click any location pin for quick pricing &amp; details, or click anywhere on the map to
                move your search destination.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
