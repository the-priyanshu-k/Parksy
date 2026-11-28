import { doWindowsOverlap, type VehicleType } from './parkingLogic.ts';
import type {
  OwnerBookingRecord,
  OwnerDashboardSection,
  OwnerParkingListing,
  OwnerPayoutRecord,
  OwnerTransactionRecord,
  OwnerVehicleCategory,
  QrVerificationResult,
} from '../types/owner';

export const OWNER_COMMISSION_RATE = 0.12; // 12% Parksy platform commission on parking base charge

export interface OwnerDashboardMetrics {
  totalSpaces: number;
  availableSpaces: number;
  currentlyBookedSpaces: number;
  temporarilyUnavailableSpaces: number;
  todaysBookings: number;
  upcomingBookings: number;
  todaysEarnings: number;
  weekEarnings: number;
  monthEarnings: number;
  totalLifetimeEarnings: number;
  pendingEarnings: number;
  availablePayoutBalance: number;
  pendingPayouts: number;
  totalPayoutsReceived: number;
}

export interface RevenueSeriesPoint {
  label: string;
  revenue: number;
  bookings: number;
}

export interface StaffPermissionSet {
  role: 'owner' | 'authorized_scanner';
  canViewDashboard: boolean;
  canManageSpaces: boolean;
  canManageAvailability: boolean;
  canViewBookings: boolean;
  canScanQrAndCheckInOut: boolean;
  canViewFinancialsAndPayouts: boolean;
  canEditBankDetails: boolean;
  canManageVerificationDocs: boolean;
  canManageTeamAndSecurity: boolean;
  allowedSections: OwnerDashboardSection[];
}

export function mapOwnerCategoriesToVehicleTypes(
  categories: OwnerVehicleCategory[]
): VehicleType[] {
  const set = new Set<VehicleType>();
  for (const cat of categories) {
    if (cat === 'Scooter' || cat === 'Motorcycle') set.add('Motorcycle');
    else if (cat === 'MUV' || cat === 'SUV') set.add('SUV');
    else if (cat === 'Hatchback') set.add('Hatchback');
    else if (cat === 'Sedan') set.add('Sedan');
    else if (cat === 'Van') set.add('Van');
    else set.add('Other');
  }
  return Array.from(set);
}

/**
 * Computes actual owner transaction breakdown from a customer booking.
 * Never returns the full gross customer payment as owner net earnings.
 */
export function calculateOwnerTransaction(
  booking: Pick<
    OwnerBookingRecord,
    | 'id'
    | 'ownerId'
    | 'listingId'
    | 'listingTitle'
    | 'startIso'
    | 'parkingCharge'
    | 'platformFee'
    | 'taxAmount'
    | 'discountAmount'
    | 'totalAmount'
    | 'refundAmount'
    | 'currency'
    | 'bookingStatus'
    | 'paymentStatus'
    | 'createdAtIso'
  >,
  commissionRate: number = OWNER_COMMISSION_RATE
): OwnerTransactionRecord {
  const grossAmount = Math.max(0, Math.round(booking.totalAmount));
  const baseCharge = Math.max(0, Math.round(booking.parkingCharge));
  const refundsAndDeductions = Math.max(0, Math.round(booking.refundAmount || 0));

  const effectiveBase =
    booking.bookingStatus === 'cancelled'
      ? Math.max(0, grossAmount - refundsAndDeductions)
      : Math.max(0, baseCharge - Math.round(booking.discountAmount * 0.5));

  const platformCommission = Math.round(effectiveBase * commissionRate);
  const taxesAndFees =
    booking.bookingStatus === 'cancelled'
      ? Math.max(0, Math.round((grossAmount - refundsAndDeductions) * 0.12))
      : Math.max(0, Math.round(booking.platformFee + booking.taxAmount));

  let netOwnerEarnings = 0;
  if (booking.paymentStatus === 'refunded') {
    netOwnerEarnings = 0;
  } else if (booking.bookingStatus === 'cancelled') {
    netOwnerEarnings = Math.max(0, grossAmount - refundsAndDeductions - platformCommission - taxesAndFees);
  } else {
    netOwnerEarnings = Math.max(0, effectiveBase - platformCommission);
  }

  let status: OwnerTransactionRecord['status'] = 'pending';
  if (booking.paymentStatus === 'refunded') {
    status = 'refunded';
  } else if (booking.paymentStatus === 'partially_refunded') {
    status = 'partially_refunded';
  } else if (booking.bookingStatus === 'completed') {
    status = 'settled';
  } else if (booking.bookingStatus === 'active' || booking.bookingStatus === 'upcoming') {
    status = 'pending';
  }

  return {
    id: `TXN-${booking.id.replace(/^PK-/, '')}`,
    ownerId: booking.ownerId,
    bookingId: booking.id,
    listingId: booking.listingId,
    listingTitle: booking.listingTitle,
    bookingDateIso: booking.startIso,
    grossAmount,
    platformCommission,
    commissionRate,
    taxesAndFees,
    refundsAndDeductions,
    netOwnerEarnings,
    currency: booking.currency || 'INR',
    status,
    createdAtIso: booking.createdAtIso,
  };
}

/**
 * Computes all real-time Owner Dashboard & Earnings summary KPIs from actual records.
 */
export function computeOwnerDashboardMetrics(
  listings: OwnerParkingListing[],
  bookings: OwnerBookingRecord[],
  transactions: OwnerTransactionRecord[],
  payouts: OwnerPayoutRecord[],
  nowMs: number = Date.now()
): OwnerDashboardMetrics {
  const nowDate = new Date(nowMs);
  const startOfToday = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const endOfToday = startOfToday + 24 * 60 * 60 * 1000;
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const startOfMonth = new Date(nowDate.getFullYear(), nowDate.getMonth(), 1).getTime();

  const activeBookedListingIds = new Set<string>();
  let todaysBookings = 0;
  let upcomingBookings = 0;

  for (const b of bookings) {
    if (b.bookingStatus === 'cancelled') continue;
    const startMs = Date.parse(b.startIso);
    const endMs = Date.parse(b.endIso);
    if (b.bookingStatus === 'active' || (startMs <= nowMs && endMs >= nowMs)) {
      activeBookedListingIds.add(b.listingId);
    }
    if (startMs >= startOfToday && startMs < endOfToday) {
      todaysBookings += 1;
    }
    if (b.bookingStatus === 'upcoming' && endMs > nowMs) {
      upcomingBookings += 1;
    }
  }

  let availableSpaces = 0;
  let temporarilyUnavailableSpaces = 0;
  for (const l of listings) {
    if (l.operationalStatus === 'unavailable' || l.operationalStatus === 'paused' || !l.isAvailable) {
      temporarilyUnavailableSpaces += 1;
    } else if (!activeBookedListingIds.has(l.id)) {
      availableSpaces += 1;
    }
  }

  let todaysEarnings = 0;
  let weekEarnings = 0;
  let monthEarnings = 0;
  let totalLifetimeEarnings = 0;
  let settledEarnings = 0;
  let pendingEarnings = 0;

  for (const t of transactions) {
    if (t.status === 'refunded') continue;
    const ts = Date.parse(t.bookingDateIso || t.createdAtIso);
    totalLifetimeEarnings += t.netOwnerEarnings;
    if (t.status === 'settled' || t.status === 'partially_refunded') {
      settledEarnings += t.netOwnerEarnings;
    } else {
      pendingEarnings += t.netOwnerEarnings;
    }
    if (ts >= startOfToday && ts < endOfToday) {
      todaysEarnings += t.netOwnerEarnings;
    }
    if (ts >= startOfWeek && ts <= endOfToday) {
      weekEarnings += t.netOwnerEarnings;
    }
    if (ts >= startOfMonth && ts <= endOfToday) {
      monthEarnings += t.netOwnerEarnings;
    }
  }

  const totalPayoutsReceived = payouts
    .filter((p) => p.status === 'completed')
    .reduce((sum, p) => sum + p.amount, 0);
  const pendingPayouts = payouts
    .filter((p) => p.status === 'pending')
    .reduce((sum, p) => sum + p.amount, 0);

  const availablePayoutBalance = Math.max(0, settledEarnings - totalPayoutsReceived - pendingPayouts);

  return {
    totalSpaces: listings.length,
    availableSpaces,
    currentlyBookedSpaces: activeBookedListingIds.size,
    temporarilyUnavailableSpaces,
    todaysBookings,
    upcomingBookings,
    todaysEarnings,
    weekEarnings,
    monthEarnings,
    totalLifetimeEarnings,
    pendingEarnings,
    availablePayoutBalance,
    pendingPayouts,
    totalPayoutsReceived,
  };
}

/**
 * Aggregates real owner transactions into Daily (7d), Weekly (6w), Monthly (6m), or Yearly (4y) series.
 */
export function aggregateRevenueSeries(
  transactions: OwnerTransactionRecord[],
  range: 'daily' | 'weekly' | 'monthly' | 'yearly',
  nowMs: number = Date.now()
): RevenueSeriesPoint[] {
  const now = new Date(nowMs);
  const validTxns = transactions.filter((t) => t.status !== 'refunded');

  if (range === 'daily') {
    const buckets: RevenueSeriesPoint[] = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const start = d.getTime();
      const end = start + 86400000;
      const label = d.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
      const matching = validTxns.filter((t) => {
        const ts = Date.parse(t.bookingDateIso || t.createdAtIso);
        return ts >= start && ts < end;
      });
      buckets.push({
        label,
        revenue: matching.reduce((s, t) => s + t.netOwnerEarnings, 0),
        bookings: matching.length,
      });
    }
    return buckets;
  }

  if (range === 'weekly') {
    const buckets: RevenueSeriesPoint[] = [];
    for (let w = 5; w >= 0; w -= 1) {
      const end = new Date(now.getFullYear(), now.getMonth(), now.getDate() - w * 7 + 1).getTime();
      const start = end - 7 * 86400000;
      const startDate = new Date(start);
      const label = `Wk ${startDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`;
      const matching = validTxns.filter((t) => {
        const ts = Date.parse(t.bookingDateIso || t.createdAtIso);
        return ts >= start && ts < end;
      });
      buckets.push({
        label,
        revenue: matching.reduce((s, t) => s + t.netOwnerEarnings, 0),
        bookings: matching.length,
      });
    }
    return buckets;
  }

  if (range === 'monthly') {
    const buckets: RevenueSeriesPoint[] = [];
    for (let m = 5; m >= 0; m -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
      const next = new Date(now.getFullYear(), now.getMonth() - m + 1, 1);
      const label = d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
      const matching = validTxns.filter((t) => {
        const ts = Date.parse(t.bookingDateIso || t.createdAtIso);
        return ts >= d.getTime() && ts < next.getTime();
      });
      buckets.push({
        label,
        revenue: matching.reduce((s, t) => s + t.netOwnerEarnings, 0),
        bookings: matching.length,
      });
    }
    return buckets;
  }

  // yearly (last 4 years)
  const buckets: RevenueSeriesPoint[] = [];
  for (let y = 3; y >= 0; y -= 1) {
    const yr = now.getFullYear() - y;
    const start = new Date(yr, 0, 1).getTime();
    const end = new Date(yr + 1, 0, 1).getTime();
    const matching = validTxns.filter((t) => {
      const ts = Date.parse(t.bookingDateIso || t.createdAtIso);
      return ts >= start && ts < end;
    });
    buckets.push({
      label: String(yr),
      revenue: matching.reduce((s, t) => s + t.netOwnerEarnings, 0),
      bookings: matching.length,
    });
  }
  return buckets;
}

/**
 * Checks whether deleting a listing is permitted (blocked if upcoming or active confirmed bookings exist).
 */
export function validateListingDeletion(
  listingId: string,
  bookings: Pick<OwnerBookingRecord, 'id' | 'listingId' | 'bookingStatus'>[]
): { allowed: boolean; conflictingCount: number; reason?: string } {
  const conflicts = bookings.filter(
    (b) =>
      b.listingId === listingId &&
      (b.bookingStatus === 'upcoming' || b.bookingStatus === 'active')
  );
  if (conflicts.length > 0) {
    return {
      allowed: false,
      conflictingCount: conflicts.length,
      reason: `Cannot delete this parking space because it has ${conflicts.length} active or upcoming confirmed booking${conflicts.length > 1 ? 's' : ''}. Pause the listing to stop new reservations or contact support to process policy-compliant cancellations.`,
    };
  }
  return { allowed: true, conflictingCount: 0 };
}

/**
 * Checks whether adding an owner-blocked slot conflicts with an existing confirmed booking.
 */
export function validateAvailabilityBlock(
  listingId: string,
  blockStartIso: string,
  blockEndIso: string,
  bookings: Pick<OwnerBookingRecord, 'id' | 'listingId' | 'startIso' | 'endIso' | 'bookingStatus'>[]
): { allowed: boolean; conflictingBookingId?: string; reason?: string } {
  const s = Date.parse(blockStartIso);
  const e = Date.parse(blockEndIso);
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) {
    return { allowed: false, reason: 'Block end time must be after start time.' };
  }
  for (const b of bookings) {
    if (b.listingId !== listingId) continue;
    if (b.bookingStatus === 'cancelled' || b.bookingStatus === 'completed') continue;
    if (doWindowsOverlap(blockStartIso, blockEndIso, b.startIso, b.endIso)) {
      return {
        allowed: false,
        conflictingBookingId: b.id,
        reason: `This slot overlaps confirmed booking ${b.id}. Existing reservations cannot be silently cancelled — honour the booking or process a policy cancellation first.`,
      };
    }
  }
  return { allowed: true };
}

/**
 * Pure QR eligibility evaluation used by backend verification route & unit tests.
 */
export function evaluateQrScanEligibility(params: {
  signatureValid: boolean;
  booking: OwnerBookingRecord | null;
  ownerListingIds: string[];
  nowMs?: number;
  earlyGraceMinutes?: number;
  lateGraceMinutes?: number;
}): QrVerificationResult {
  const {
    signatureValid,
    booking,
    ownerListingIds,
    nowMs = Date.now(),
    earlyGraceMinutes = 45,
    lateGraceMinutes = 15,
  } = params;

  if (!signatureValid) {
    return {
      valid: false,
      code: 'invalid_qr',
      message: 'Invalid QR credential — cryptographic verification failed. Do not grant entry.',
    };
  }

  if (!booking) {
    return {
      valid: false,
      code: 'invalid_qr',
      message: 'Booking record not found for this QR code.',
    };
  }

  if (!ownerListingIds.includes(booking.listingId)) {
    return {
      valid: false,
      code: 'wrong_location',
      message: `Wrong parking location — this booking belongs to "${booking.listingTitle}", which is not assigned to your account.`,
      booking,
    };
  }

  if (booking.bookingStatus === 'cancelled' || booking.qrStatus === 'revoked') {
    return {
      valid: false,
      code: 'cancelled_booking',
      message: `Booking ${booking.id} was cancelled and its QR pass has been revoked.`,
      booking,
    };
  }

  if (booking.paymentStatus !== 'successful') {
    return {
      valid: false,
      code: 'unpaid_booking',
      message: `Payment is not verified (${booking.paymentStatus}). Entry cannot be authorized until payment succeeds.`,
      booking,
    };
  }

  if (booking.qrStatus === 'used' || booking.bookingStatus === 'completed') {
    return {
      valid: false,
      code: 'already_used',
      message: `This QR credential has already been used and closed (completed booking ${booking.id}).`,
      booking,
    };
  }

  const startMs = Date.parse(booking.startIso);
  const endMs = Date.parse(booking.endIso);
  if (booking.qrStatus === 'expired' || nowMs > endMs + lateGraceMinutes * 60 * 1000) {
    return {
      valid: false,
      code: 'expired_qr',
      message: `QR pass expired after departure window (${new Date(endMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}).`,
      booking,
    };
  }

  if (nowMs < startMs - earlyGraceMinutes * 60 * 1000) {
    return {
      valid: false,
      code: 'not_yet_valid',
      message: `Booking not yet valid — check-in opens ${earlyGraceMinutes} minutes before arrival (${new Date(startMs).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}).`,
      booking,
    };
  }

  return {
    valid: true,
    code: 'valid',
    message:
      booking.bookingStatus === 'active'
        ? 'Valid active session — vehicle is currently checked in and ready for check-out.'
        : 'Valid booking verified — ready to authorize check-in.',
    booking,
  };
}

/**
 * Role-based permission matrix for Owner vs Authorized Staff Scanner.
 */
export function getStaffPermissions(role: 'owner' | 'authorized_scanner'): StaffPermissionSet {
  if (role === 'authorized_scanner') {
    return {
      role: 'authorized_scanner',
      canViewDashboard: false,
      canManageSpaces: false,
      canManageAvailability: false,
      canViewBookings: true,
      canScanQrAndCheckInOut: true,
      canViewFinancialsAndPayouts: false,
      canEditBankDetails: false,
      canManageVerificationDocs: false,
      canManageTeamAndSecurity: false,
      allowedSections: ['scanner', 'bookings'],
    };
  }
  return {
    role: 'owner',
    canViewDashboard: true,
    canManageSpaces: true,
    canManageAvailability: true,
    canViewBookings: true,
    canScanQrAndCheckInOut: true,
    canViewFinancialsAndPayouts: true,
    canEditBankDetails: true,
    canManageVerificationDocs: true,
    canManageTeamAndSecurity: true,
    allowedSections: [
      'dashboard',
      'spaces',
      'availability',
      'bookings',
      'scanner',
      'earnings',
      'reviews',
      'messages',
      'notifications',
      'verification',
      'profile',
      'settings',
    ],
  };
}

export function buildEarningsStatementCsv(
  ownerName: string,
  transactions: OwnerTransactionRecord[]
): string {
  const header = [
    'Transaction ID',
    'Booking ID',
    'Parking Space',
    'Booking Date',
    'Gross Payment',
    'Platform Commission',
    'Taxes & Fees',
    'Refunds / Deductions',
    'Net Owner Earnings',
    'Currency',
    'Status',
  ];
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  const rows = transactions.map((t) =>
    [
      t.id,
      t.bookingId,
      t.listingTitle,
      new Date(t.bookingDateIso).toISOString(),
      t.grossAmount,
      t.platformCommission,
      t.taxesAndFees,
      t.refundsAndDeductions,
      t.netOwnerEarnings,
      t.currency,
      t.status,
    ]
      .map(escape)
      .join(',')
  );
  return [`"Parksy Owner Earnings Statement — ${ownerName.replace(/"/g, '""')}"`, header.map(escape).join(','), ...rows].join('\n');
}
