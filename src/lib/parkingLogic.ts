export type VehicleType = 'Hatchback' | 'Sedan' | 'SUV' | 'Motorcycle' | 'Van' | 'Other';

export type ParkingType =
  | 'Private driveway'
  | 'Garage'
  | 'Apartment parking'
  | 'Basement parking'
  | 'Gated residential parking'
  | 'Open parking'
  | 'Commercial parking';

export type FacilityKey =
  | 'CCTV'
  | 'Security guard'
  | 'Gated entrance'
  | 'Covered'
  | 'EV charging'
  | 'Lighting'
  | '24/7 access'
  | 'Secure access control'
  | 'Accessibility';

export type SortOption =
  | 'recommended'
  | 'nearest'
  | 'lowest_price'
  | 'highest_rating'
  | 'most_reviewed';

export interface VehicleSpec {
  id: string;
  nickname: string;
  vehicleType: VehicleType;
  brand: string;
  model: string;
  plateNumber: string;
  color: string;
  lengthMeters: number;
  widthMeters: number;
  heightMeters: number;
  isDefault: boolean;
  photoUrl?: string;
}

export interface TimeWindowBlock {
  startIso: string;
  endIso: string;
  reason?: string;
}

export interface ParkingSpace {
  id: string;
  ownerId: string;
  ownerName: string;
  ownerVerified: boolean;
  ownerResponseTime: string;
  title: string;
  parkingType: ParkingType;
  address: string;
  neighborhood: string;
  city: string;
  lat: number;
  lng: number;
  hourlyRate: number;
  dailyRate: number;
  overnightRate: number;
  minDurationHours: number;
  rating: number;
  reviewCount: number;
  maxLengthMeters: number;
  maxWidthMeters: number;
  maxHeightMeters: number;
  allowedVehicleTypes: VehicleType[];
  facilities: FacilityKey[];
  photos: string[];
  accessInstructions: string;
  entryExitRules: string;
  cancellationPolicy: string;
  freeCancellationHoursBefore: number;
  isAvailable: boolean;
  isSampleListing: boolean;
  blockedWindows: TimeWindowBlock[];
}

export interface CompatibilityResult {
  compatible: boolean;
  reasons: string[];
}

export interface TimeValidationResult {
  valid: boolean;
  durationHours: number;
  error?: string;
}

export interface BillingBreakdown {
  durationHours: number;
  rateMode: 'hourly' | 'daily' | 'overnight';
  parkingCharge: number;
  platformFee: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  promoApplied: string | null;
}

export interface SearchFilters {
  destinationLat: number;
  destinationLng: number;
  radiusKm: number;
  startIso: string;
  endIso: string;
  maxHourlyRate: number | null;
  parkingTypes: ParkingType[];
  facilities: FacilityKey[];
  minRating: number;
  onlyVerified: boolean;
  onlyAvailableNow: boolean;
  onlyCompatible: boolean;
  sortBy: SortOption;
  queryText: string;
}

/**
 * Haversine distance in kilometers between two geographic points.
 */
export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Checks whether a vehicle fits the parking space type and physical dimensions.
 */
export function checkVehicleCompatibility(
  vehicle: Pick<
    VehicleSpec,
    'vehicleType' | 'lengthMeters' | 'widthMeters' | 'heightMeters'
  > | null,
  space: Pick<
    ParkingSpace,
    'allowedVehicleTypes' | 'maxLengthMeters' | 'maxWidthMeters' | 'maxHeightMeters'
  >
): CompatibilityResult {
  if (!vehicle) {
    return { compatible: true, reasons: [] };
  }
  const reasons: string[] = [];
  if (!space.allowedVehicleTypes.includes(vehicle.vehicleType)) {
    reasons.push(
      `${vehicle.vehicleType} vehicles are not permitted in this space (allowed: ${space.allowedVehicleTypes.join(', ')}).`
    );
  }
  if (vehicle.lengthMeters > space.maxLengthMeters) {
    reasons.push(
      `Vehicle length (${vehicle.lengthMeters.toFixed(1)}m) exceeds bay length (${space.maxLengthMeters.toFixed(1)}m).`
    );
  }
  if (vehicle.widthMeters > space.maxWidthMeters) {
    reasons.push(
      `Vehicle width (${vehicle.widthMeters.toFixed(1)}m) exceeds bay width (${space.maxWidthMeters.toFixed(1)}m).`
    );
  }
  if (vehicle.heightMeters > space.maxHeightMeters) {
    reasons.push(
      `Vehicle height (${vehicle.heightMeters.toFixed(1)}m) exceeds clearance height (${space.maxHeightMeters.toFixed(1)}m).`
    );
  }
  return {
    compatible: reasons.length === 0,
    reasons,
  };
}

/**
 * Validates arrival and departure times against current time and space minimum duration.
 */
export function validateBookingWindow(
  startIso: string,
  endIso: string,
  minDurationHours = 1,
  nowMs: number = Date.now()
): TimeValidationResult {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
    return { valid: false, durationHours: 0, error: 'Select valid arrival and departure dates and times.' };
  }
  // Allow 5-minute grace for immediate bookings selected in the UI
  if (startMs < nowMs - 5 * 60 * 1000) {
    return { valid: false, durationHours: 0, error: 'Arrival time cannot be in the past.' };
  }
  if (endMs <= startMs) {
    return { valid: false, durationHours: 0, error: 'Departure time must be after arrival time.' };
  }
  const durationHours = Math.round(((endMs - startMs) / (1000 * 60 * 60)) * 100) / 100;
  if (durationHours < minDurationHours) {
    return {
      valid: false,
      durationHours,
      error: `Minimum booking duration for this space is ${minDurationHours} hour${minDurationHours > 1 ? 's' : ''}.`,
    };
  }
  return { valid: true, durationHours };
}

/**
 * Returns true if two ISO intervals overlap strictly (end == start is allowed).
 */
export function doWindowsOverlap(
  aStartIso: string,
  aEndIso: string,
  bStartIso: string,
  bEndIso: string
): boolean {
  const aStart = Date.parse(aStartIso);
  const aEnd = Date.parse(aEndIso);
  const bStart = Date.parse(bStartIso);
  const bEnd = Date.parse(bEndIso);
  if (!Number.isFinite(aStart) || !Number.isFinite(aEnd) || !Number.isFinite(bStart) || !Number.isFinite(bEnd)) {
    return false;
  }
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Determines whether a space is truly available for the requested time window.
 */
export function isSpaceAvailableForWindow(
  space: Pick<ParkingSpace, 'isAvailable' | 'blockedWindows'>,
  startIso: string,
  endIso: string,
  existingBookings: { startIso: string; endIso: string; bookingStatus: string }[] = []
): boolean {
  if (!space.isAvailable) return false;
  for (const blk of space.blockedWindows) {
    if (doWindowsOverlap(startIso, endIso, blk.startIso, blk.endIso)) {
      return false;
    }
  }
  for (const bk of existingBookings) {
    if (bk.bookingStatus === 'cancelled') continue;
    if (doWindowsOverlap(startIso, endIso, bk.startIso, bk.endIso)) {
      return false;
    }
  }
  return true;
}

/**
 * Calculates itemized parking charges, platform fee, taxes, and promo discount.
 */
export function calculateBillingBreakdown(
  space: Pick<ParkingSpace, 'hourlyRate' | 'dailyRate' | 'overnightRate'>,
  startIso: string,
  endIso: string,
  promoCode?: string
): BillingBreakdown {
  const startMs = Date.parse(startIso);
  const endMs = Date.parse(endIso);
  const rawHours = Math.max(1, Math.ceil((endMs - startMs) / (1000 * 60 * 60)));

  const startHour = new Date(startMs).getHours();
  const endHour = new Date(endMs).getHours();
  const spansNight = rawHours >= 8 && rawHours <= 14 && (startHour >= 19 || endHour <= 9);

  let rateMode: 'hourly' | 'daily' | 'overnight' = 'hourly';
  let parkingCharge = rawHours * space.hourlyRate;

  if (rawHours >= 24) {
    const fullDays = Math.floor(rawHours / 24);
    const remHours = rawHours % 24;
    const dailyTotal = fullDays * space.dailyRate + Math.min(remHours * space.hourlyRate, space.dailyRate);
    if (dailyTotal < parkingCharge) {
      rateMode = 'daily';
      parkingCharge = dailyTotal;
    }
  } else if (spansNight && space.overnightRate < parkingCharge) {
    rateMode = 'overnight';
    parkingCharge = space.overnightRate;
  } else if (space.dailyRate < parkingCharge) {
    rateMode = 'daily';
    parkingCharge = space.dailyRate;
  }

  parkingCharge = Math.round(parkingCharge);
  const platformFee = Math.round(parkingCharge * 0.08);
  const normalizedPromo = (promoCode || '').trim().toUpperCase();
  let discountAmount = 0;
  let promoApplied: string | null = null;

  if (normalizedPromo === 'PARKSY10') {
    discountAmount = Math.round(parkingCharge * 0.1);
    promoApplied = 'PARKSY10';
  } else if (normalizedPromo === 'FIRST50' && parkingCharge >= 150) {
    discountAmount = 50;
    promoApplied = 'FIRST50';
  }

  const taxableBase = Math.max(0, parkingCharge + platformFee - discountAmount);
  const taxAmount = Math.round(taxableBase * 0.12);
  const totalAmount = Math.max(0, taxableBase + taxAmount);

  return {
    durationHours: rawHours,
    rateMode,
    parkingCharge,
    platformFee,
    taxAmount,
    discountAmount,
    totalAmount,
    promoApplied,
  };
}

/**
 * Policy-based cancellation refund calculation.
 */
export function calculateCancellationRefund(
  totalAmount: number,
  startIso: string,
  freeCancellationHoursBefore = 2,
  nowMs: number = Date.now()
): {
  eligible: boolean;
  refundAmount: number;
  refundStatus: 'refunded' | 'partially_refunded' | 'cancelled';
  summary: string;
} {
  const startMs = Date.parse(startIso);
  const hoursUntilStart = (startMs - nowMs) / (1000 * 60 * 60);

  if (hoursUntilStart >= freeCancellationHoursBefore) {
    return {
      eligible: true,
      refundAmount: totalAmount,
      refundStatus: 'refunded',
      summary: `Full refund (${totalAmount}) — cancelled more than ${freeCancellationHoursBefore}h before arrival.`,
    };
  }
  if (hoursUntilStart > 0) {
    const partial = Math.round(totalAmount * 0.5);
    return {
      eligible: true,
      refundAmount: partial,
      refundStatus: 'partially_refunded',
      summary: `50% partial refund (${partial}) — cancelled within ${freeCancellationHoursBefore}h of arrival.`,
    };
  }
  return {
    eligible: true,
    refundAmount: 0,
    refundStatus: 'cancelled',
    summary: 'Cancelled after arrival window started — non-refundable per cancellation policy.',
  };
}

export interface ScoredParkingSpace {
  space: ParkingSpace;
  distanceKm: number;
  compatibility: CompatibilityResult;
  availableForWindow: boolean;
}

/**
 * Filters and sorts parking listings based on search parameters, active vehicle, and existing bookings.
 */
export function filterAndSortSpaces(
  spaces: ParkingSpace[],
  filters: SearchFilters,
  vehicle: VehicleSpec | null,
  bookingsByListing: Record<string, { startIso: string; endIso: string; bookingStatus: string }[]> = {}
): ScoredParkingSpace[] {
  const q = filters.queryText.trim().toLowerCase();

  const scored: ScoredParkingSpace[] = spaces.map((space) => {
    const distanceKm = haversineDistanceKm(
      filters.destinationLat,
      filters.destinationLng,
      space.lat,
      space.lng
    );
    const compatibility = checkVehicleCompatibility(vehicle, space);
    const availableForWindow = isSpaceAvailableForWindow(
      space,
      filters.startIso,
      filters.endIso,
      bookingsByListing[space.id] || []
    );
    return { space, distanceKm, compatibility, availableForWindow };
  });

  const filtered = scored.filter(({ space, distanceKm, compatibility, availableForWindow }) => {
    if (distanceKm > filters.radiusKm) return false;
    if (filters.maxHourlyRate !== null && space.hourlyRate > filters.maxHourlyRate) return false;
    if (filters.parkingTypes.length > 0 && !filters.parkingTypes.includes(space.parkingType)) {
      return false;
    }
    if (filters.facilities.length > 0) {
      const hasAll = filters.facilities.every((f) => space.facilities.includes(f));
      if (!hasAll) return false;
    }
    if (filters.minRating > 0 && space.rating < filters.minRating) return false;
    if (filters.onlyVerified && !space.ownerVerified) return false;
    if (filters.onlyAvailableNow && !availableForWindow) return false;
    if (filters.onlyCompatible && !compatibility.compatible) return false;
    if (q) {
      const hay = `${space.title} ${space.address} ${space.neighborhood} ${space.city} ${space.parkingType} ${space.facilities.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    switch (filters.sortBy) {
      case 'nearest':
        return a.distanceKm - b.distanceKm;
      case 'lowest_price':
        return a.space.hourlyRate - b.space.hourlyRate;
      case 'highest_rating':
        return b.space.rating - a.space.rating || b.space.reviewCount - a.space.reviewCount;
      case 'most_reviewed':
        return b.space.reviewCount - a.space.reviewCount;
      case 'recommended':
      default: {
        const scoreA =
          (a.availableForWindow ? 40 : 0) +
          (a.compatibility.compatible ? 25 : 0) +
          (a.space.ownerVerified ? 15 : 0) +
          a.space.rating * 6 -
          a.distanceKm * 4;
        const scoreB =
          (b.availableForWindow ? 40 : 0) +
          (b.compatibility.compatible ? 25 : 0) +
          (b.space.ownerVerified ? 15 : 0) +
          b.space.rating * 6 -
          b.distanceKm * 4;
        return scoreB - scoreA;
      }
    }
  });

  return filtered;
}

/**
 * Generates an RFC 5545 .ics calendar file string for a confirmed booking.
 */
export function buildBookingIcs(booking: {
  id: string;
  listingTitle: string;
  listingAddress: string;
  startIso: string;
  endIso: string;
  vehiclePlate: string;
}): string {
  const fmt = (iso: string) =>
    new Date(iso)
      .toISOString()
      .replace(/[-:]/g, '')
      .replace(/\.\d{3}Z$/, 'Z');
  const safe = (s: string) => s.replace(/[\r\n,;]/g, ' ');
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Parksy//Smart Parking Marketplace//EN',
    'BEGIN:VEVENT',
    `UID:${safe(booking.id)}@parksy.app`,
    `DTSTAMP:${fmt(new Date().toISOString())}`,
    `DTSTART:${fmt(booking.startIso)}`,
    `DTEND:${fmt(booking.endIso)}`,
    `SUMMARY:Parksy Parking - ${safe(booking.listingTitle)}`,
    `LOCATION:${safe(booking.listingAddress)}`,
    `DESCRIPTION:Booking ID: ${safe(booking.id)} | Vehicle: ${safe(booking.vehiclePlate)} | Show QR code from Parksy My QR Codes.`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
}
