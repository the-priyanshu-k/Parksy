import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_COMMISSION_RATE,
  aggregateRevenueSeries,
  buildEarningsStatementCsv,
  calculateOwnerTransaction,
  computeOwnerDashboardMetrics,
  evaluateQrScanEligibility,
  getStaffPermissions,
  mapOwnerCategoriesToVehicleTypes,
  validateAvailabilityBlock,
  validateListingDeletion,
} from './ownerLogic';
import type { OwnerBookingRecord, OwnerParkingListing, OwnerPayoutRecord } from '../types/owner';

function makeBooking(overrides: Partial<OwnerBookingRecord> = {}): OwnerBookingRecord {
  const startIso = new Date('2026-11-28T10:00:00.000Z').toISOString();
  const endIso = new Date('2026-11-28T13:00:00.000Z').toISOString();
  return {
    id: 'PK-501001',
    userId: 'usr-cust-1',
    ownerId: 'usr-owner-1',
    customerName: 'Aarav Mehta',
    customerEmail: 'aarav@example.com',
    customerPhoneMasked: '+91 98*** **410',
    listingId: 'own-bay-1',
    listingTitle: 'Indiranagar Private Pergola Bay',
    listingPhoto: '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
    listingAddress: '14th Main, Indiranagar, Bengaluru',
    listingLat: 12.9769,
    listingLng: 77.6389,
    ownerName: 'Rohan Kulkarni',
    vehicleId: 'veh-1',
    vehicleLabel: 'Honda City ZX',
    vehiclePlate: 'KA 01 MJ 4821',
    vehicleType: 'Sedan',
    startIso,
    endIso,
    durationHours: 3,
    parkingCharge: 300,
    platformFee: 24,
    taxAmount: 39,
    discountAmount: 0,
    totalAmount: 363,
    currency: 'INR',
    bookingStatus: 'completed',
    paymentStatus: 'successful',
    paymentId: 'PAY-1001',
    paymentMethod: 'UPI',
    qrToken: 'PKQR1.PK-501001.1795870000.abcdef12.sig',
    qrStatus: 'valid',
    accessInstructions: 'Scan at gate.',
    cancellationDeadlineIso: '2026-11-28T08:00:00.000Z',
    refundAmount: 0,
    reviewSubmitted: false,
    statusHistory: [],
    createdAtIso: startIso,
    updatedAtIso: startIso,
    ...overrides,
  };
}

function makeListing(overrides: Partial<OwnerParkingListing> = {}): OwnerParkingListing {
  return {
    id: 'own-bay-1',
    ownerId: 'usr-owner-1',
    ownerName: 'Rohan Kulkarni',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 15 mins',
    title: 'Indiranagar Private Pergola Bay',
    description: 'Shaded residential bay',
    parkingType: 'Private driveway',
    country: 'India',
    state: 'Karnataka',
    city: 'Bengaluru',
    locality: 'Indiranagar',
    neighborhood: 'Indiranagar',
    address: '14th Main, Indiranagar, Bengaluru',
    postalCode: '560038',
    lat: 12.9769,
    lng: 77.6389,
    hourlyRate: 100,
    dailyRate: 600,
    overnightRate: 350,
    minDurationHours: 1,
    maxDurationHours: 48,
    additionalFee: 0,
    rating: 4.9,
    reviewCount: 12,
    maxLengthMeters: 5.2,
    maxWidthMeters: 2.3,
    maxHeightMeters: 2.4,
    maxVehicleSize: 'Large SUV',
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    ownerVehicleCategories: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', 'Gated entrance'],
    extraFacilities: [],
    photos: ['/src/assets/images/parking_covered_driveway_1795874124991.jpg'],
    accessInstructions: 'Scan at gate',
    exitInstructions: 'Reverse slowly',
    entryExitRules: 'No horn',
    vehicleRestrictions: 'No heavy trucks',
    operatingHours: '24/7',
    accessRestrictions: 'Confirmed bookings only',
    specialInstructions: '',
    cancellationPolicy: 'Free up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    isAvailable: true,
    isSampleListing: false,
    blockedWindows: [],
    operationalStatus: 'available',
    verificationStatus: 'verified',
    recurringUnavailableDays: [],
    bufferMinutes: 15,
    availabilitySchedule: {
      daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
      openTime: '00:00',
      closeTime: '23:59',
      is24Hours: true,
    },
    verificationDocs: [],
    createdAtIso: '2026-11-01T00:00:00.000Z',
    updatedAtIso: '2026-11-01T00:00:00.000Z',
    ...overrides,
  };
}

test('calculateOwnerTransaction deducts platform commission and taxes instead of returning gross payment', () => {
  const booking = makeBooking({
    parkingCharge: 300,
    platformFee: 24,
    taxAmount: 39,
    totalAmount: 363,
    bookingStatus: 'completed',
    paymentStatus: 'successful',
  });
  const txn = calculateOwnerTransaction(booking, OWNER_COMMISSION_RATE);
  assert.equal(txn.grossAmount, 363);
  assert.equal(txn.platformCommission, 36); // 12% of 300
  assert.equal(txn.taxesAndFees, 63); // 24 + 39
  assert.equal(txn.netOwnerEarnings, 264); // 300 - 36
  assert.ok(txn.netOwnerEarnings < txn.grossAmount);
  assert.equal(txn.status, 'settled');

  const refunded = calculateOwnerTransaction(
    makeBooking({ bookingStatus: 'cancelled', paymentStatus: 'refunded', refundAmount: 363 })
  );
  assert.equal(refunded.netOwnerEarnings, 0);
  assert.equal(refunded.status, 'refunded');
});

test('computeOwnerDashboardMetrics and aggregateRevenueSeries compute accurate live totals', () => {
  const nowMs = Date.parse('2026-11-28T11:00:00.000Z');
  const listings = [
    makeListing({ id: 'own-bay-1', operationalStatus: 'available', isAvailable: true }),
    makeListing({ id: 'own-bay-2', operationalStatus: 'available', isAvailable: true }),
    makeListing({ id: 'own-bay-3', operationalStatus: 'paused', isAvailable: false }),
  ];
  const bookings = [
    makeBooking({
      id: 'PK-1',
      listingId: 'own-bay-1',
      bookingStatus: 'active',
      startIso: '2026-11-28T10:00:00.000Z',
      endIso: '2026-11-28T13:00:00.000Z',
    }),
    makeBooking({
      id: 'PK-2',
      listingId: 'own-bay-2',
      bookingStatus: 'completed',
      startIso: '2026-11-27T08:00:00.000Z',
      endIso: '2026-11-27T11:00:00.000Z',
    }),
    makeBooking({
      id: 'PK-3',
      listingId: 'own-bay-2',
      bookingStatus: 'upcoming',
      startIso: '2026-11-29T09:00:00.000Z',
      endIso: '2026-11-29T12:00:00.000Z',
    }),
  ];
  const txns = bookings.map((b) => calculateOwnerTransaction(b));
  const payouts: OwnerPayoutRecord[] = [
    {
      id: 'PO-1',
      ownerId: 'usr-owner-1',
      amount: 100,
      currency: 'INR',
      status: 'completed',
      bankSummary: 'HDFC ****4910',
      transactionRef: 'UTR123',
      requestedAtIso: '2026-11-26T00:00:00.000Z',
      processedAtIso: '2026-11-26T04:00:00.000Z',
    },
    {
      id: 'PO-2',
      ownerId: 'usr-owner-1',
      amount: 50,
      currency: 'INR',
      status: 'pending',
      bankSummary: 'HDFC ****4910',
      transactionRef: 'REQ456',
      requestedAtIso: '2026-11-28T09:00:00.000Z',
    },
  ];

  const m = computeOwnerDashboardMetrics(listings, bookings, txns, payouts, nowMs);
  assert.equal(m.totalSpaces, 3);
  assert.equal(m.currentlyBookedSpaces, 1);
  assert.equal(m.availableSpaces, 1);
  assert.equal(m.temporarilyUnavailableSpaces, 1);
  assert.equal(m.upcomingBookings, 1);
  assert.equal(m.totalPayoutsReceived, 100);
  assert.equal(m.pendingPayouts, 50);
  assert.equal(m.availablePayoutBalance, 264 - 100 - 50);

  const daily = aggregateRevenueSeries(txns, 'daily', nowMs);
  assert.equal(daily.length, 7);
  const monthly = aggregateRevenueSeries(txns, 'monthly', nowMs);
  assert.equal(monthly.length, 6);
  const csv = buildEarningsStatementCsv('Rohan', txns);
  assert.ok(csv.includes('Transaction ID') && csv.includes('PK-1'));
});

test('validateListingDeletion and validateAvailabilityBlock protect confirmed bookings', () => {
  const activeBooking = makeBooking({
    id: 'PK-99',
    listingId: 'own-bay-1',
    bookingStatus: 'upcoming',
    startIso: '2026-11-28T14:00:00.000Z',
    endIso: '2026-11-28T17:00:00.000Z',
  });
  const delBlocked = validateListingDeletion('own-bay-1', [activeBooking]);
  assert.equal(delBlocked.allowed, false);
  assert.equal(delBlocked.conflictingCount, 1);

  const delAllowed = validateListingDeletion('own-bay-2', [activeBooking]);
  assert.equal(delAllowed.allowed, true);

  const overlapBlock = validateAvailabilityBlock(
    'own-bay-1',
    '2026-11-28T15:00:00.000Z',
    '2026-11-28T18:00:00.000Z',
    [activeBooking]
  );
  assert.equal(overlapBlock.allowed, false);
  assert.equal(overlapBlock.conflictingBookingId, 'PK-99');

  const safeBlock = validateAvailabilityBlock(
    'own-bay-1',
    '2026-11-28T18:00:00.000Z',
    '2026-11-28T20:00:00.000Z',
    [activeBooking]
  );
  assert.equal(safeBlock.allowed, true);
});

test('evaluateQrScanEligibility accurately handles valid and all invalid QR cases', () => {
  const nowMs = Date.parse('2026-11-28T10:15:00.000Z');
  const validBooking = makeBooking({
    bookingStatus: 'upcoming',
    paymentStatus: 'successful',
    qrStatus: 'valid',
    startIso: '2026-11-28T10:00:00.000Z',
    endIso: '2026-11-28T13:00:00.000Z',
  });

  // 1. Valid
  const ok = evaluateQrScanEligibility({
    signatureValid: true,
    booking: validBooking,
    ownerListingIds: ['own-bay-1'],
    nowMs,
  });
  assert.equal(ok.valid, true);
  assert.equal(ok.code, 'valid');

  // 2. Invalid signature
  const badSig = evaluateQrScanEligibility({
    signatureValid: false,
    booking: validBooking,
    ownerListingIds: ['own-bay-1'],
    nowMs,
  });
  assert.equal(badSig.valid, false);
  assert.equal(badSig.code, 'invalid_qr');

  // 3. Wrong location / another owner
  const wrongLoc = evaluateQrScanEligibility({
    signatureValid: true,
    booking: validBooking,
    ownerListingIds: ['own-bay-999'],
    nowMs,
  });
  assert.equal(wrongLoc.valid, false);
  assert.equal(wrongLoc.code, 'wrong_location');

  // 4. Cancelled
  const cancelled = evaluateQrScanEligibility({
    signatureValid: true,
    booking: makeBooking({ bookingStatus: 'cancelled', qrStatus: 'revoked' }),
    ownerListingIds: ['own-bay-1'],
    nowMs,
  });
  assert.equal(cancelled.code, 'cancelled_booking');

  // 5. Unpaid
  const unpaid = evaluateQrScanEligibility({
    signatureValid: true,
    booking: makeBooking({ bookingStatus: 'upcoming', paymentStatus: 'pending' }),
    ownerListingIds: ['own-bay-1'],
    nowMs,
  });
  assert.equal(unpaid.code, 'unpaid_booking');

  // 6. Already used
  const used = evaluateQrScanEligibility({
    signatureValid: true,
    booking: makeBooking({ bookingStatus: 'completed', qrStatus: 'used' }),
    ownerListingIds: ['own-bay-1'],
    nowMs,
  });
  assert.equal(used.code, 'already_used');

  // 7. Expired
  const expired = evaluateQrScanEligibility({
    signatureValid: true,
    booking: validBooking,
    ownerListingIds: ['own-bay-1'],
    nowMs: Date.parse('2026-11-28T14:00:00.000Z'),
  });
  assert.equal(expired.code, 'expired_qr');

  // 8. Not yet valid
  const early = evaluateQrScanEligibility({
    signatureValid: true,
    booking: validBooking,
    ownerListingIds: ['own-bay-1'],
    nowMs: Date.parse('2026-11-28T07:00:00.000Z'),
  });
  assert.equal(early.code, 'not_yet_valid');
});

test('getStaffPermissions restricts authorized scanners from financial, bank, verification, and security settings', () => {
  const ownerPerms = getStaffPermissions('owner');
  const staffPerms = getStaffPermissions('authorized_scanner');

  assert.equal(ownerPerms.canViewFinancialsAndPayouts, true);
  assert.equal(ownerPerms.canEditBankDetails, true);
  assert.equal(ownerPerms.allowedSections.length, 12);

  assert.equal(staffPerms.canScanQrAndCheckInOut, true);
  assert.equal(staffPerms.canViewBookings, true);
  assert.equal(staffPerms.canViewFinancialsAndPayouts, false);
  assert.equal(staffPerms.canEditBankDetails, false);
  assert.equal(staffPerms.canManageVerificationDocs, false);
  assert.equal(staffPerms.canManageTeamAndSecurity, false);
  assert.deepEqual(staffPerms.allowedSections, ['scanner', 'bookings']);

  const mapped = mapOwnerCategoriesToVehicleTypes(['Scooter', 'MUV', 'Sedan']);
  assert.deepEqual(mapped.sort(), ['Motorcycle', 'SUV', 'Sedan']);
});
