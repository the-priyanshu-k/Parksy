import crypto from 'node:crypto';
import type express from 'express';
import {
  calculateBillingBreakdown,
  calculateCancellationRefund,
  type FacilityKey,
  type ParkingSpace,
  type ParkingType,
} from './src/lib/parkingLogic.ts';
import {
  OWNER_COMMISSION_RATE,
  calculateOwnerTransaction,
  computeOwnerDashboardMetrics,
  evaluateQrScanEligibility,
  mapOwnerCategoriesToVehicleTypes,
  validateAvailabilityBlock,
  validateListingDeletion,
} from './src/lib/ownerLogic.ts';
import type {
  BookingRecord,
  MessageRecord,
  NotificationRecord,
  UserProfileRecord,
  WorkspaceState,
} from './src/types/dashboard';
import type {
  AuditLogRecord,
  AuthorizedStaffMember,
  CreateListingPayload,
  OwnerActivityItem,
  OwnerBankDetails,
  OwnerBookingRecord,
  OwnerDocumentRecord,
  OwnerMessageRecord,
  OwnerNotificationRecord,
  OwnerParkingListing,
  OwnerPayoutRecord,
  OwnerReviewRecord,
  OwnerSupportTicket,
  OwnerTransactionRecord,
  OwnerVehicleCategory,
  OwnerWorkspaceState,
} from './src/types/owner';
import type { ListingReview } from './src/data/sampleSpaces';

export interface OwnerServerContext {
  getDbState: () => {
    accounts: Record<
      string,
      {
        userId: string;
        email: string;
        passwordHash: string;
        passwordSalt: string;
        profile: UserProfileRecord;
      }
    >;
    workspaces: Record<string, WorkspaceState>;
    ownerWorkspaces: Record<string, OwnerWorkspaceState>;
  };
  saveStore: () => void;
  getSessionFromRequest: (req: express.Request) => { userId: string; email: string } | null;
  signQrCredential: (bookingId: string, expiresAtIso: string) => string;
  verifyQrCredential: (token: string) => {
    valid: boolean;
    bookingId?: string;
    expired?: boolean;
    reason: string;
  };
  hashPassword: (password: string, salt: string) => string;
  verifyPassword: (password: string, salt: string, storedHash: string) => boolean;
}

const ALLOWED_PARKING_TYPES: ParkingType[] = [
  'Private driveway',
  'Garage',
  'Apartment parking',
  'Basement parking',
  'Gated residential parking',
  'Open parking',
  'Commercial parking',
];

const ALLOWED_FACILITIES: FacilityKey[] = [
  'CCTV',
  'Security guard',
  'Gated entrance',
  'Covered',
  'EV charging',
  'Lighting',
  '24/7 access',
  'Secure access control',
  'Accessibility',
];

const ALLOWED_OWNER_VEHICLES: OwnerVehicleCategory[] = [
  'Motorcycle',
  'Scooter',
  'Hatchback',
  'Sedan',
  'SUV',
  'MUV',
  'Van',
  'Other',
];

const SAFE_PHOTO_FALLBACKS = [
  '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
  '/src/assets/images/parking_basement_ev_1795874124870.jpg',
  '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
  '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
  '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
];

function sanitizePhotoUrl(url: string): string | null {
  const trimmed = String(url || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('/src/assets/') || trimmed.startsWith('/assets/')) {
    return trimmed.slice(0, 500);
  }
  if (/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed) && trimmed.length <= 250000) {
    return trimmed;
  }
  if (trimmed.startsWith('https://') && trimmed.length <= 500) {
    return trimmed;
  }
  return null;
}

function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 6) return '+91 98*** **410';
  return `+${digits.slice(0, 2)} ${digits.slice(2, 4)}*** **${digits.slice(-3)}`;
}

function makeHoursFromNow(hoursOffset: number): string {
  const d = new Date(Date.now() + hoursOffset * 3600 * 1000);
  d.setMinutes(0, 0, 0);
  return d.toISOString();
}

function makeDaysAgo(daysAgo: number, hour: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

export function createInitialOwnerWorkspace(
  ownerId: string,
  seed: { fullName: string; email: string; phone?: string; photoUrl?: string },
  signQrCredential: (bookingId: string, expiresAtIso: string) => string
): OwnerWorkspaceState {
  const nowIso = new Date().toISOString();
  const shortOwnerTag = ownerId.replace(/[^a-zA-Z0-9]/g, '').slice(-6) || 'host01';

  const listing1Id = `own-${shortOwnerTag}-indiranagar`;
  const listing2Id = `own-${shortOwnerTag}-trinity-ev`;
  const listing3Id = `own-${shortOwnerTag}-koramangala`;

  const listings: OwnerParkingListing[] = [
    {
      id: listing1Id,
      ownerId,
      ownerName: seed.fullName,
      ownerVerified: true,
      ownerResponseTime: 'Replies within 10 mins',
      title: 'Cedar Pergola Private Driveway — 12th Main',
      description:
        'Shaded residential travertine driveway with automatic sliding gate, warm overhead LED illumination, and wide SUV turning clearance just off 100ft Road.',
      parkingType: 'Private driveway',
      country: 'India',
      state: 'Karnataka',
      city: 'Bengaluru',
      locality: 'Indiranagar',
      neighborhood: 'Indiranagar',
      address: '12th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
      postalCode: '560038',
      lat: 12.9762,
      lng: 77.6401,
      hourlyRate: 90,
      dailyRate: 540,
      overnightRate: 340,
      minDurationHours: 1,
      maxDurationHours: 72,
      additionalFee: 0,
      rating: 4.9,
      reviewCount: 24,
      maxLengthMeters: 5.2,
      maxWidthMeters: 2.35,
      maxHeightMeters: 2.45,
      maxVehicleSize: 'Large SUV',
      allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
      ownerVehicleCategories: ['Motorcycle', 'Scooter', 'Hatchback', 'Sedan', 'SUV'],
      facilities: ['Covered', 'CCTV', 'Gated entrance', 'Lighting', '24/7 access', 'Secure access control'],
      extraFacilities: ['Rainwater drainage'],
      photos: [
        '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
        '/src/assets/images/sedan_garage_entry_1795867266110.jpg',
      ],
      accessInstructions:
        'Arrive at Gate #14 on 12th Main. Present your Parksy QR code to the host or gate scanner for entry.',
      exitInstructions: 'Reverse slowly onto 12th Main; exit sensor releases gate automatically.',
      entryExitRules: 'Keep speed below 10 km/h. No honking after 10 PM.',
      vehicleRestrictions: 'No commercial trucks or trailers above 2.45m height.',
      operatingHours: '24/7 Open Access',
      accessRestrictions: 'Verified bookings only',
      specialInstructions: 'Bay 1 is on the left beneath the cedar canopy.',
      cancellationPolicy: 'Free cancellation up to 2 hours before arrival. 50% refund within 2 hours.',
      freeCancellationHoursBefore: 2,
      isAvailable: true,
      isSampleListing: false,
      blockedWindows: [
        {
          startIso: makeHoursFromNow(28),
          endIso: makeHoursFromNow(32),
          reason: 'Family guest arrival',
        },
      ],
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
      verificationDocs: [
        {
          id: `doc-${shortOwnerTag}-1`,
          category: 'property_ownership',
          title: 'Indiranagar Property Tax & Khata Proof',
          fileName: 'indiranagar_khata_proof.pdf',
          mimeType: 'application/pdf',
          sizeLabel: '420 KB',
          uploadedAtIso: makeDaysAgo(25, 10),
          status: 'verified',
          listingId: listing1Id,
        },
      ],
      createdAtIso: makeDaysAgo(28, 9),
      updatedAtIso: nowIso,
    },
    {
      id: listing2Id,
      ownerId,
      ownerName: seed.fullName,
      ownerVerified: true,
      ownerResponseTime: 'Replies within 15 mins',
      title: 'Trinity Enclave Covered EV Basement Bay B-08',
      description:
        '24/7 guarded basement bay with dedicated 7.4kW Type-2 AC EV wallbox charger, CCTV aisle coverage, and direct elevator access to MG Road.',
      parkingType: 'Basement parking',
      country: 'India',
      state: 'Karnataka',
      city: 'Bengaluru',
      locality: 'MG Road / Trinity',
      neighborhood: 'MG Road / Trinity',
      address: 'Trinity Enclave Basement B1, Off MG Road, Bengaluru 560008',
      postalCode: '560008',
      lat: 12.9746,
      lng: 77.6188,
      hourlyRate: 115,
      dailyRate: 680,
      overnightRate: 420,
      minDurationHours: 1,
      maxDurationHours: 48,
      additionalFee: 25,
      rating: 4.85,
      reviewCount: 19,
      maxLengthMeters: 5.0,
      maxWidthMeters: 2.25,
      maxHeightMeters: 2.1,
      maxVehicleSize: 'Standard',
      allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV'],
      ownerVehicleCategories: ['Hatchback', 'Sedan', 'SUV', 'MUV'],
      facilities: ['Covered', 'EV charging', 'CCTV', 'Security guard', 'Lighting', '24/7 access'],
      extraFacilities: ['7.4kW Type-2 Charger'],
      photos: [
        '/src/assets/images/parking_basement_ev_1795874124870.jpg',
        '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
      ],
      accessInstructions:
        'Enter Ramp B and show your Parksy QR at the security cabin to unlock Bay B-08.',
      exitInstructions: 'Notify guard on exit and check out via Parksy QR.',
      entryExitRules: '2.1m strict basement overhead clearance. Park strictly inside painted yellow box.',
      vehicleRestrictions: 'No roof boxes or tall vans over 2.1m.',
      operatingHours: '24/7 Guarded Basement',
      accessRestrictions: 'QR check-in mandatory at ramp',
      specialInstructions: 'EV wallbox RFID card is held by basement attendant.',
      cancellationPolicy: 'Free cancellation up to 3 hours before arrival.',
      freeCancellationHoursBefore: 3,
      isAvailable: true,
      isSampleListing: false,
      blockedWindows: [],
      operationalStatus: 'available',
      verificationStatus: 'verified',
      recurringUnavailableDays: [],
      bufferMinutes: 15,
      availabilitySchedule: {
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        openTime: '06:00',
        closeTime: '23:00',
        is24Hours: true,
      },
      verificationDocs: [
        {
          id: `doc-${shortOwnerTag}-2`,
          category: 'authorization',
          title: 'RWA Resident Bay Sub-Lease NOC',
          fileName: 'trinity_rwa_noc.pdf',
          mimeType: 'application/pdf',
          sizeLabel: '310 KB',
          uploadedAtIso: makeDaysAgo(20, 14),
          status: 'verified',
          listingId: listing2Id,
        },
      ],
      createdAtIso: makeDaysAgo(22, 11),
      updatedAtIso: nowIso,
    },
    {
      id: listing3Id,
      ownerId,
      ownerName: seed.fullName,
      ownerVerified: true,
      ownerResponseTime: 'Replies within 20 mins',
      title: 'Koramangala 4th Block Enclosed Roller-Door Garage',
      description:
        'Weather-protected private single-car garage with motion-lit interior, CCTV camera, and quiet residential lane access.',
      parkingType: 'Garage',
      country: 'India',
      state: 'Karnataka',
      city: 'Bengaluru',
      locality: 'Koramangala',
      neighborhood: 'Koramangala',
      address: '80ft Road Cross, 4th Block, Koramangala, Bengaluru 560034',
      postalCode: '560034',
      lat: 12.9369,
      lng: 77.6272,
      hourlyRate: 80,
      dailyRate: 480,
      overnightRate: 300,
      minDurationHours: 1,
      maxDurationHours: 96,
      additionalFee: 0,
      rating: 4.7,
      reviewCount: 7,
      maxLengthMeters: 4.9,
      maxWidthMeters: 2.2,
      maxHeightMeters: 2.15,
      maxVehicleSize: 'Standard',
      allowedVehicleTypes: ['Hatchback', 'Sedan', 'Motorcycle'],
      ownerVehicleCategories: ['Motorcycle', 'Hatchback', 'Sedan'],
      facilities: ['Covered', 'CCTV', 'Gated entrance', 'Lighting'],
      extraFacilities: ['Enclosed shutter'],
      photos: [
        '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
        '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
      ],
      accessInstructions: 'Scan Parksy QR with host to raise the electric roller door.',
      exitInstructions: 'Confirm shutter closure before departing.',
      entryExitRules: 'No vehicle servicing or washing inside the garage.',
      vehicleRestrictions: 'Hatchbacks, sedans, and two-wheelers only.',
      operatingHours: '06:00 AM – 11:30 PM',
      accessRestrictions: 'Advance booking required',
      specialInstructions: 'Currently paused for floor waterproofing.',
      cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
      freeCancellationHoursBefore: 2,
      isAvailable: false,
      isSampleListing: false,
      blockedWindows: [],
      operationalStatus: 'paused',
      verificationStatus: 'pending_review',
      verificationNote: 'Awaiting routine document check before going live in customer search.',
      recurringUnavailableDays: [0],
      bufferMinutes: 30,
      availabilitySchedule: {
        daysOfWeek: [1, 2, 3, 4, 5, 6],
        openTime: '06:00',
        closeTime: '23:30',
        is24Hours: false,
      },
      verificationDocs: [
        {
          id: `doc-${shortOwnerTag}-3`,
          category: 'property_ownership',
          title: 'Koramangala Garage Allotment Deed',
          fileName: 'koramangala_allotment.pdf',
          mimeType: 'application/pdf',
          sizeLabel: '512 KB',
          uploadedAtIso: makeDaysAgo(3, 16),
          status: 'pending_review',
          listingId: listing3Id,
        },
      ],
      createdAtIso: makeDaysAgo(4, 15),
      updatedAtIso: nowIso,
    },
  ];

  // Create realistic bookings with real cryptographically signed QR tokens
  // 1) Ready-to-check-in booking (starts 15 mins from now -> valid immediately in QR scanner!)
  const bCheckinId = `PK-${Math.floor(510000 + Math.random() * 80000)}`;
  const bCheckinStart = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const bCheckinEnd = new Date(Date.now() + 3.25 * 3600 * 1000).toISOString();
  const bCheckinBill = calculateBillingBreakdown(listings[0], bCheckinStart, bCheckinEnd);

  // 2) Active (already checked in) booking on Bay 2
  const bActiveId = `PK-${Math.floor(610000 + Math.random() * 80000)}`;
  const bActiveStart = new Date(Date.now() - 45 * 60 * 1000).toISOString();
  const bActiveEnd = new Date(Date.now() + 2.25 * 3600 * 1000).toISOString();
  const bActiveBill = calculateBillingBreakdown(listings[1], bActiveStart, bActiveEnd);

  // 3) Future upcoming booking tomorrow
  const bUpcomingId = `PK-${Math.floor(710000 + Math.random() * 80000)}`;
  const bUpcomingStart = makeHoursFromNow(20);
  const bUpcomingEnd = makeHoursFromNow(24);
  const bUpcomingBill = calculateBillingBreakdown(listings[0], bUpcomingStart, bUpcomingEnd);

  // 4) Completed booking 1 day ago
  const bComp1Id = `PK-${Math.floor(810000 + Math.random() * 40000)}`;
  const bComp1Start = makeDaysAgo(1, 10);
  const bComp1End = makeDaysAgo(1, 15);
  const bComp1Bill = calculateBillingBreakdown(listings[0], bComp1Start, bComp1End);

  // 5) Completed booking 4 days ago
  const bComp2Id = `PK-${Math.floor(850000 + Math.random() * 40000)}`;
  const bComp2Start = makeDaysAgo(4, 9);
  const bComp2End = makeDaysAgo(4, 17);
  const bComp2Bill = calculateBillingBreakdown(listings[1], bComp2Start, bComp2End);

  // 6) Completed booking 16 days ago (gives weekly/monthly chart spread)
  const bComp3Id = `PK-${Math.floor(890000 + Math.random() * 40000)}`;
  const bComp3Start = makeDaysAgo(16, 11);
  const bComp3End = makeDaysAgo(16, 19);
  const bComp3Bill = calculateBillingBreakdown(listings[0], bComp3Start, bComp3End);

  // 7) Cancelled booking (refunded)
  const bCancId = `PK-${Math.floor(930000 + Math.random() * 40000)}`;
  const bCancStart = makeDaysAgo(2, 14);
  const bCancEnd = makeDaysAgo(2, 17);
  const bCancBill = calculateBillingBreakdown(listings[1], bCancStart, bCancEnd);

  const bookings: OwnerBookingRecord[] = [
    {
      id: bCheckinId,
      userId: 'cust-seed-neha',
      ownerId,
      customerName: 'Neha Verma',
      customerEmail: 'neha.verma@example.com',
      customerPhoneMasked: '+91 98*** **214',
      listingId: listings[0].id,
      listingTitle: listings[0].title,
      listingPhoto: listings[0].photos[0],
      listingAddress: listings[0].address,
      listingLat: listings[0].lat,
      listingLng: listings[0].lng,
      ownerName: seed.fullName,
      vehicleId: 'veh-neha-1',
      vehicleLabel: 'Hyundai Creta SX',
      vehiclePlate: 'KA 03 NQ 7419',
      vehicleType: 'SUV',
      startIso: bCheckinStart,
      endIso: bCheckinEnd,
      durationHours: bCheckinBill.durationHours,
      parkingCharge: bCheckinBill.parkingCharge,
      platformFee: bCheckinBill.platformFee,
      taxAmount: bCheckinBill.taxAmount,
      discountAmount: 0,
      totalAmount: bCheckinBill.totalAmount,
      currency: 'INR',
      bookingStatus: 'upcoming',
      paymentStatus: 'successful',
      paymentId: `PAY-${shortOwnerTag.toUpperCase()}01`,
      paymentMethod: 'UPI',
      qrToken: signQrCredential(bCheckinId, bCheckinEnd),
      qrStatus: 'valid',
      accessInstructions: listings[0].accessInstructions,
      cancellationDeadlineIso: new Date(Date.parse(bCheckinStart) - 2 * 3600 * 1000).toISOString(),
      refundAmount: 0,
      reviewSubmitted: false,
      customerInstructions: 'Arriving in white Creta SUV — will show Parksy QR at Gate #14.',
      statusHistory: [
        {
          status: 'upcoming',
          timestampIso: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
          actor: 'Parksy Checkout',
          note: 'Booking confirmed and payment verified.',
        },
      ],
      createdAtIso: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      updatedAtIso: nowIso,
    },
    {
      id: bActiveId,
      userId: 'cust-seed-karan',
      ownerId,
      customerName: 'Karan Malhotra',
      customerEmail: 'karan.m@example.com',
      customerPhoneMasked: '+91 97*** **882',
      listingId: listings[1].id,
      listingTitle: listings[1].title,
      listingPhoto: listings[1].photos[0],
      listingAddress: listings[1].address,
      listingLat: listings[1].lat,
      listingLng: listings[1].lng,
      ownerName: seed.fullName,
      vehicleId: 'veh-karan-1',
      vehicleLabel: 'Tata Nexon EV Max',
      vehiclePlate: 'KA 01 EV 2094',
      vehicleType: 'SUV',
      startIso: bActiveStart,
      endIso: bActiveEnd,
      durationHours: bActiveBill.durationHours,
      parkingCharge: bActiveBill.parkingCharge,
      platformFee: bActiveBill.platformFee,
      taxAmount: bActiveBill.taxAmount,
      discountAmount: 0,
      totalAmount: bActiveBill.totalAmount,
      currency: 'INR',
      bookingStatus: 'active',
      paymentStatus: 'successful',
      paymentId: `PAY-${shortOwnerTag.toUpperCase()}02`,
      paymentMethod: 'Credit Card',
      qrToken: signQrCredential(bActiveId, bActiveEnd),
      qrStatus: 'valid',
      accessInstructions: listings[1].accessInstructions,
      cancellationDeadlineIso: new Date(Date.parse(bActiveStart) - 3 * 3600 * 1000).toISOString(),
      refundAmount: 0,
      reviewSubmitted: false,
      customerInstructions: 'Using 7.4kW charger during my 3-hour meeting near MG Road.',
      checkInAtIso: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
      checkedInBy: seed.fullName,
      statusHistory: [
        {
          status: 'upcoming',
          timestampIso: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
          actor: 'Parksy Checkout',
          note: 'Booking confirmed and payment verified.',
        },
        {
          status: 'checked_in',
          timestampIso: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
          actor: seed.fullName,
          note: 'QR verified and vehicle checked into Bay B-08.',
        },
      ],
      createdAtIso: new Date(Date.now() - 5 * 3600 * 1000).toISOString(),
      updatedAtIso: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    },
    {
      id: bUpcomingId,
      userId: 'cust-seed-arjun',
      ownerId,
      customerName: 'Arjun Subramanian',
      customerEmail: 'arjun.sub@example.com',
      customerPhoneMasked: '+91 99*** **501',
      listingId: listings[0].id,
      listingTitle: listings[0].title,
      listingPhoto: listings[0].photos[0],
      listingAddress: listings[0].address,
      listingLat: listings[0].lat,
      listingLng: listings[0].lng,
      ownerName: seed.fullName,
      vehicleId: 'veh-arjun-1',
      vehicleLabel: 'Honda City ZX',
      vehiclePlate: 'KA 05 ML 6120',
      vehicleType: 'Sedan',
      startIso: bUpcomingStart,
      endIso: bUpcomingEnd,
      durationHours: bUpcomingBill.durationHours,
      parkingCharge: bUpcomingBill.parkingCharge,
      platformFee: bUpcomingBill.platformFee,
      taxAmount: bUpcomingBill.taxAmount,
      discountAmount: 0,
      totalAmount: bUpcomingBill.totalAmount,
      currency: 'INR',
      bookingStatus: 'upcoming',
      paymentStatus: 'successful',
      paymentId: `PAY-${shortOwnerTag.toUpperCase()}03`,
      paymentMethod: 'UPI',
      qrToken: signQrCredential(bUpcomingId, bUpcomingEnd),
      qrStatus: 'valid',
      accessInstructions: listings[0].accessInstructions,
      cancellationDeadlineIso: new Date(Date.parse(bUpcomingStart) - 2 * 3600 * 1000).toISOString(),
      refundAmount: 0,
      reviewSubmitted: false,
      statusHistory: [
        {
          status: 'upcoming',
          timestampIso: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
          actor: 'Parksy Checkout',
          note: 'Advance reservation confirmed.',
        },
      ],
      createdAtIso: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
      updatedAtIso: new Date(Date.now() - 90 * 60 * 1000).toISOString(),
    },
    {
      id: bComp1Id,
      userId: 'cust-seed-shreya',
      ownerId,
      customerName: 'Shreya Iyengar',
      customerEmail: 'shreya.i@example.com',
      customerPhoneMasked: '+91 96*** **331',
      listingId: listings[0].id,
      listingTitle: listings[0].title,
      listingPhoto: listings[0].photos[0],
      listingAddress: listings[0].address,
      listingLat: listings[0].lat,
      listingLng: listings[0].lng,
      ownerName: seed.fullName,
      vehicleId: 'veh-shreya-1',
      vehicleLabel: 'Volkswagen Virtus GT',
      vehiclePlate: 'KA 01 ZB 8841',
      vehicleType: 'Sedan',
      startIso: bComp1Start,
      endIso: bComp1End,
      durationHours: bComp1Bill.durationHours,
      parkingCharge: bComp1Bill.parkingCharge,
      platformFee: bComp1Bill.platformFee,
      taxAmount: bComp1Bill.taxAmount,
      discountAmount: 0,
      totalAmount: bComp1Bill.totalAmount,
      currency: 'INR',
      bookingStatus: 'completed',
      paymentStatus: 'successful',
      paymentId: `PAY-${shortOwnerTag.toUpperCase()}04`,
      paymentMethod: 'UPI',
      qrToken: signQrCredential(bComp1Id, bComp1End),
      qrStatus: 'used',
      accessInstructions: listings[0].accessInstructions,
      cancellationDeadlineIso: bComp1Start,
      refundAmount: 0,
      reviewSubmitted: true,
      checkInAtIso: bComp1Start,
      checkOutAtIso: bComp1End,
      checkedInBy: seed.fullName,
      checkedOutBy: seed.fullName,
      statusHistory: [
        { status: 'upcoming', timestampIso: bComp1Start, actor: 'Parksy Checkout', note: 'Booking confirmed.' },
        { status: 'checked_in', timestampIso: bComp1Start, actor: seed.fullName, note: 'Checked in via QR.' },
        { status: 'checked_out', timestampIso: bComp1End, actor: seed.fullName, note: 'Checked out cleanly.' },
      ],
      createdAtIso: bComp1Start,
      updatedAtIso: bComp1End,
    },
    {
      id: bComp2Id,
      userId: 'cust-seed-ritesh',
      ownerId,
      customerName: 'Ritesh Agarwal',
      customerEmail: 'ritesh.a@example.com',
      customerPhoneMasked: '+91 98*** **109',
      listingId: listings[1].id,
      listingTitle: listings[1].title,
      listingPhoto: listings[1].photos[0],
      listingAddress: listings[1].address,
      listingLat: listings[1].lat,
      listingLng: listings[1].lng,
      ownerName: seed.fullName,
      vehicleId: 'veh-ritesh-1',
      vehicleLabel: 'Hyundai Ioniq 5',
      vehiclePlate: 'KA 04 EV 9912',
      vehicleType: 'SUV',
      startIso: bComp2Start,
      endIso: bComp2End,
      durationHours: bComp2Bill.durationHours,
      parkingCharge: bComp2Bill.parkingCharge,
      platformFee: bComp2Bill.platformFee,
      taxAmount: bComp2Bill.taxAmount,
      discountAmount: 0,
      totalAmount: bComp2Bill.totalAmount,
      currency: 'INR',
      bookingStatus: 'completed',
      paymentStatus: 'successful',
      paymentId: `PAY-${shortOwnerTag.toUpperCase()}05`,
      paymentMethod: 'Debit Card',
      qrToken: signQrCredential(bComp2Id, bComp2End),
      qrStatus: 'used',
      accessInstructions: listings[1].accessInstructions,
      cancellationDeadlineIso: bComp2Start,
      refundAmount: 0,
      reviewSubmitted: true,
      checkInAtIso: bComp2Start,
      checkOutAtIso: bComp2End,
      checkedInBy: seed.fullName,
      checkedOutBy: seed.fullName,
      statusHistory: [
        { status: 'upcoming', timestampIso: bComp2Start, actor: 'Parksy Checkout', note: 'Booking confirmed.' },
        { status: 'checked_in', timestampIso: bComp2Start, actor: seed.fullName, note: 'Checked in.' },
        { status: 'checked_out', timestampIso: bComp2End, actor: seed.fullName, note: 'Session completed.' },
      ],
      createdAtIso: bComp2Start,
      updatedAtIso: bComp2End,
    },
    {
      id: bComp3Id,
      userId: 'cust-seed-meera',
      ownerId,
      customerName: 'Meera Nair',
      customerEmail: 'meera.n@example.com',
      customerPhoneMasked: '+91 94*** **670',
      listingId: listings[0].id,
      listingTitle: listings[0].title,
      listingPhoto: listings[0].photos[0],
      listingAddress: listings[0].address,
      listingLat: listings[0].lat,
      listingLng: listings[0].lng,
      ownerName: seed.fullName,
      vehicleId: 'veh-meera-1',
      vehicleLabel: 'Maruti Baleno Alpha',
      vehiclePlate: 'KA 02 HB 3320',
      vehicleType: 'Hatchback',
      startIso: bComp3Start,
      endIso: bComp3End,
      durationHours: bComp3Bill.durationHours,
      parkingCharge: bComp3Bill.parkingCharge,
      platformFee: bComp3Bill.platformFee,
      taxAmount: bComp3Bill.taxAmount,
      discountAmount: 0,
      totalAmount: bComp3Bill.totalAmount,
      currency: 'INR',
      bookingStatus: 'completed',
      paymentStatus: 'successful',
      paymentId: `PAY-${shortOwnerTag.toUpperCase()}06`,
      paymentMethod: 'UPI',
      qrToken: signQrCredential(bComp3Id, bComp3End),
      qrStatus: 'used',
      accessInstructions: listings[0].accessInstructions,
      cancellationDeadlineIso: bComp3Start,
      refundAmount: 0,
      reviewSubmitted: false,
      checkInAtIso: bComp3Start,
      checkOutAtIso: bComp3End,
      checkedInBy: seed.fullName,
      checkedOutBy: seed.fullName,
      statusHistory: [
        { status: 'checked_out', timestampIso: bComp3End, actor: seed.fullName, note: 'Completed.' },
      ],
      createdAtIso: bComp3Start,
      updatedAtIso: bComp3End,
    },
    {
      id: bCancId,
      userId: 'cust-seed-rohit',
      ownerId,
      customerName: 'Rohit Deshpande',
      customerEmail: 'rohit.d@example.com',
      customerPhoneMasked: '+91 95*** **712',
      listingId: listings[1].id,
      listingTitle: listings[1].title,
      listingPhoto: listings[1].photos[0],
      listingAddress: listings[1].address,
      listingLat: listings[1].lat,
      listingLng: listings[1].lng,
      ownerName: seed.fullName,
      vehicleId: 'veh-rohit-1',
      vehicleLabel: 'Skoda Slavia',
      vehiclePlate: 'KA 01 RT 5521',
      vehicleType: 'Sedan',
      startIso: bCancStart,
      endIso: bCancEnd,
      durationHours: bCancBill.durationHours,
      parkingCharge: bCancBill.parkingCharge,
      platformFee: bCancBill.platformFee,
      taxAmount: bCancBill.taxAmount,
      discountAmount: 0,
      totalAmount: bCancBill.totalAmount,
      currency: 'INR',
      bookingStatus: 'cancelled',
      paymentStatus: 'refunded',
      paymentId: `PAY-${shortOwnerTag.toUpperCase()}07`,
      paymentMethod: 'UPI',
      qrToken: signQrCredential(bCancId, bCancEnd),
      qrStatus: 'revoked',
      accessInstructions: listings[1].accessInstructions,
      cancellationDeadlineIso: bCancStart,
      refundAmount: bCancBill.totalAmount,
      reviewSubmitted: false,
      statusHistory: [
        {
          status: 'cancelled',
          timestampIso: makeDaysAgo(2, 9),
          actor: 'Customer',
          note: 'Cancelled more than 3h before arrival — full policy refund issued.',
        },
      ],
      createdAtIso: makeDaysAgo(3, 18),
      updatedAtIso: makeDaysAgo(2, 9),
    },
  ];

  const transactions = bookings.map((b) => calculateOwnerTransaction(b, OWNER_COMMISSION_RATE));

  const payouts: OwnerPayoutRecord[] = [
    {
      id: `PO-${shortOwnerTag.toUpperCase()}01`,
      ownerId,
      amount: 450,
      currency: 'INR',
      status: 'completed',
      bankSummary: 'HDFC Bank •••• 4829',
      transactionRef: 'UTR202611150048192',
      requestedAtIso: makeDaysAgo(12, 10),
      processedAtIso: makeDaysAgo(11, 15),
      note: 'Weekly automatic settlement',
    },
  ];

  const reviews: OwnerReviewRecord[] = [
    {
      id: `orev-${shortOwnerTag}-1`,
      listingId: listings[0].id,
      listingTitle: listings[0].title,
      bookingId: bComp1Id,
      customerName: 'Shreya Iyengar',
      rating: 5,
      safetyRating: 5,
      accuracyRating: 5,
      accessRating: 5,
      comment:
        'Clean shaded pergola driveway right off 12th Main. QR verification at the gate took less than 10 seconds and my sedan had plenty of clearance.',
      createdAtIso: makeDaysAgo(1, 17),
    },
    {
      id: `orev-${shortOwnerTag}-2`,
      listingId: listings[1].id,
      listingTitle: listings[1].title,
      bookingId: bComp2Id,
      customerName: 'Ritesh Agarwal',
      rating: 4.8,
      safetyRating: 5,
      accuracyRating: 5,
      accessRating: 4.5,
      comment:
        '7.4kW EV wallbox worked reliably throughout the workday and the basement guard was very helpful.',
      createdAtIso: makeDaysAgo(4, 19),
      ownerReply: 'Thank you Ritesh! Glad the EV charger and basement security made your visit effortless.',
      ownerRepliedAtIso: makeDaysAgo(4, 21),
    },
  ];

  const messages: OwnerMessageRecord[] = [
    {
      id: `omsg-${shortOwnerTag}-1`,
      ownerId,
      threadId: `othread-${bCheckinId}`,
      customerId: 'cust-seed-neha',
      customerName: 'Neha Verma',
      listingId: listings[0].id,
      listingTitle: listings[0].title,
      bookingId: bCheckinId,
      sender: 'customer',
      body: 'Hi! Reaching 12th Main in about 15 minutes in a white Creta SUV. Should I pull straight up to Gate #14?',
      read: false,
      createdAtIso: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    },
    {
      id: `omsg-${shortOwnerTag}-2`,
      ownerId,
      threadId: `othread-${bActiveId}`,
      customerId: 'cust-seed-karan',
      customerName: 'Karan Malhotra',
      listingId: listings[1].id,
      listingTitle: listings[1].title,
      bookingId: bActiveId,
      sender: 'customer',
      body: 'Checked into Bay B-08 and plugged in the Type-2 charger. Thanks for the smooth entry!',
      read: true,
      createdAtIso: new Date(Date.now() - 35 * 60 * 1000).toISOString(),
    },
  ];

  const notifications: OwnerNotificationRecord[] = [
    {
      id: `onoti-${shortOwnerTag}-1`,
      ownerId,
      category: 'arrival',
      title: 'Upcoming Customer Arrival in 15 mins',
      body: `Neha Verma (${bCheckinId}, KA 03 NQ 7419) is scheduled at ${listings[0].title}. Open QR Scanner to verify on arrival.`,
      targetSection: 'scanner',
      relatedId: bCheckinId,
      read: false,
      createdAtIso: new Date(Date.now() - 15 * 60 * 1000).toISOString(),
    },
    {
      id: `onoti-${shortOwnerTag}-2`,
      ownerId,
      category: 'message',
      title: 'New Message from Neha Verma',
      body: 'Hi! Reaching 12th Main in about 15 minutes in a white Creta SUV...',
      targetSection: 'messages',
      relatedId: `othread-${bCheckinId}`,
      read: false,
      createdAtIso: new Date(Date.now() - 18 * 60 * 1000).toISOString(),
    },
    {
      id: `onoti-${shortOwnerTag}-3`,
      ownerId,
      category: 'checkin_checkout',
      title: 'Customer Checked In — Bay B-08',
      body: `Karan Malhotra (${bActiveId}) checked in and is actively parked.`,
      targetSection: 'bookings',
      relatedId: bActiveId,
      read: true,
      createdAtIso: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    },
    {
      id: `onoti-${shortOwnerTag}-4`,
      ownerId,
      category: 'review',
      title: 'New 5-Star Customer Review',
      body: `Shreya Iyengar left a 5.0 rating for ${listings[0].title}.`,
      targetSection: 'reviews',
      relatedId: `orev-${shortOwnerTag}-1`,
      read: true,
      createdAtIso: makeDaysAgo(1, 17),
    },
    {
      id: `onoti-${shortOwnerTag}-5`,
      ownerId,
      category: 'verification',
      title: 'Koramangala Garage Pending Review',
      body: 'Your ownership allotment deed is queued for verification before public listing.',
      targetSection: 'verification',
      relatedId: listing3Id,
      read: true,
      createdAtIso: makeDaysAgo(3, 16),
    },
  ];

  const verificationDocs: OwnerDocumentRecord[] = [
    {
      id: `odoc-${shortOwnerTag}-id`,
      category: 'identity',
      title: 'Government Photo ID (Aadhaar / PAN)',
      fileName: 'owner_kyc_id_verified.pdf',
      mimeType: 'application/pdf',
      sizeLabel: '285 KB',
      uploadedAtIso: makeDaysAgo(26, 11),
      status: 'verified',
    },
    ...listings.flatMap((l) => l.verificationDocs),
  ];

  const staff: AuthorizedStaffMember[] = [
    {
      id: `stf-${shortOwnerTag}-1`,
      ownerId,
      fullName: 'Suresh Gowda',
      email: 'suresh.attendant@parksy-host.local',
      phone: '+91 98450 22190',
      role: 'authorized_scanner',
      assignedListingIds: [listing1Id, listing2Id],
      status: 'active',
      totalScans: 14,
      lastActiveIso: new Date(Date.now() - 3 * 3600 * 1000).toISOString(),
      createdAtIso: makeDaysAgo(18, 9),
    },
  ];

  const activity: OwnerActivityItem[] = [
    {
      id: `act-${shortOwnerTag}-1`,
      type: 'new_booking',
      title: `New booking ${bCheckinId}`,
      detail: `Neha Verma reserved ${listings[0].title} (${bCheckinBill.durationHours}h · ₹${bCheckinBill.totalAmount})`,
      timestampIso: new Date(Date.now() - 2 * 3600 * 1000).toISOString(),
      targetSection: 'bookings',
      relatedId: bCheckinId,
    },
    {
      id: `act-${shortOwnerTag}-2`,
      type: 'qr_checkin',
      title: `QR Check-In recorded (${bActiveId})`,
      detail: `Karan Malhotra checked into ${listings[1].title} by ${seed.fullName}`,
      timestampIso: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
      targetSection: 'bookings',
      relatedId: bActiveId,
    },
    {
      id: `act-${shortOwnerTag}-3`,
      type: 'qr_checkout',
      title: `Session Completed (${bComp1Id})`,
      detail: `Shreya Iyengar checked out · Net earnings ₹${calculateOwnerTransaction(bookings[3]).netOwnerEarnings} settled`,
      timestampIso: bComp1End,
      targetSection: 'earnings',
      relatedId: bComp1Id,
    },
    {
      id: `act-${shortOwnerTag}-4`,
      type: 'cancellation',
      title: `Booking Cancelled (${bCancId})`,
      detail: `Rohit Deshpande cancelled before deadline — full refund processed`,
      timestampIso: makeDaysAgo(2, 9),
      targetSection: 'bookings',
      relatedId: bCancId,
    },
    {
      id: `act-${shortOwnerTag}-5`,
      type: 'payout',
      title: 'Payout Completed (₹450)',
      detail: 'Transferred to HDFC Bank •••• 4829 · Ref UTR202611150048192',
      timestampIso: makeDaysAgo(11, 15),
      targetSection: 'earnings',
    },
  ];

  const auditLogs: AuditLogRecord[] = [
    {
      id: `aud-${shortOwnerTag}-1`,
      ownerId,
      actor: seed.fullName,
      actorRole: 'owner',
      action: 'QR_CHECK_IN',
      targetId: bActiveId,
      detail: `Verified QR credential and checked in vehicle ${bookings[1].vehiclePlate} at ${listings[1].title}.`,
      timestampIso: new Date(Date.now() - 40 * 60 * 1000).toISOString(),
    },
  ];

  return {
    profile: {
      userId: ownerId,
      fullName: seed.fullName,
      email: seed.email,
      phone: seed.phone || '+91 98450 88210',
      photoUrl: seed.photoUrl || '',
      address: '12th Main, HAL 2nd Stage, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      businessName: `${seed.fullName.split(' ')[0]}'s Urban Spaces`,
      verificationStatus: 'pending_review',
      verificationNote: 'Identity verified; Koramangala property allotment is currently under review.',
      currency: 'INR',
      language: 'English (India)',
      notificationPrefs: {
        newBookings: true,
        cancellations: true,
        qrCheckIns: true,
        payoutUpdates: true,
        customerMessages: true,
        reviewAlerts: true,
      },
      privacyPrefs: {
        maskPhoneInMessages: true,
        shareExactGateCodeOnlyAfterPayment: true,
      },
      createdAtIso: makeDaysAgo(28, 9),
      updatedAtIso: nowIso,
    },
    listings,
    bookings,
    transactions,
    bankDetails: {
      accountHolderName: seed.fullName,
      bankName: 'HDFC Bank',
      accountNumberMasked: '••••••••4829',
      accountNumberLast4: '4829',
      ifscOrRouting: 'HDFC0000184',
      upiId: `${seed.fullName.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 14) || 'owner'}@okhdfcbank`,
      payoutSchedule: 'weekly',
      updatedAtIso: makeDaysAgo(15, 11),
    },
    payouts,
    reviews,
    messages,
    notifications,
    verificationDocs,
    staff,
    tickets: [],
    activity,
    auditLogs,
  };
}

export function findOwnerListingAcrossStore(
  ctx: OwnerServerContext,
  listingId: string
): { ownerId: string; ownerWs: OwnerWorkspaceState; listing: OwnerParkingListing } | null {
  const state = ctx.getDbState();
  for (const [ownerId, ownerWs] of Object.entries(state.ownerWorkspaces)) {
    const listing = ownerWs.listings.find((l) => l.id === listingId);
    if (listing) {
      return { ownerId, ownerWs, listing };
    }
  }
  return null;
}

export function getPublicOwnerListingsFromStore(ctx: OwnerServerContext): ParkingSpace[] {
  const state = ctx.getDbState();
  const out: ParkingSpace[] = [];
  for (const ownerWs of Object.values(state.ownerWorkspaces)) {
    for (const l of ownerWs.listings) {
      if (l.verificationStatus !== 'verified') continue;
      if (l.operationalStatus === 'paused') continue;
      out.push({
        ...l,
        isAvailable: l.operationalStatus === 'available' && l.isAvailable,
      });
    }
  }
  return out;
}

export function getAllOwnerBookingsForListing(
  ctx: OwnerServerContext,
  listingId: string
): OwnerBookingRecord[] {
  const match = findOwnerListingAcrossStore(ctx, listingId);
  if (!match) return [];
  return match.ownerWs.bookings.filter(
    (b) => b.listingId === listingId && b.bookingStatus !== 'cancelled'
  );
}

/**
 * Synchronizes a confirmed customer booking into the owning host's dashboard immediately.
 */
export function syncCustomerBookingToOwner(
  ctx: OwnerServerContext,
  booking: BookingRecord,
  customerInfo: { fullName: string; email: string; phone?: string; vehicleType?: string }
): void {
  const match = findOwnerListingAcrossStore(ctx, booking.listingId);
  if (!match) return;
  const { ownerId, ownerWs } = match;
  if (ownerWs.bookings.some((b) => b.id === booking.id)) return;

  const ownerBooking: OwnerBookingRecord = {
    ...booking,
    ownerId,
    customerName: customerInfo.fullName || 'Parksy Customer',
    customerEmail: customerInfo.email || 'customer@parksy.app',
    customerPhoneMasked: maskPhone(customerInfo.phone || ''),
    vehicleType: (customerInfo.vehicleType as OwnerBookingRecord['vehicleType']) || 'Sedan',
    statusHistory: [
      {
        status: booking.bookingStatus,
        timestampIso: booking.createdAtIso,
        actor: 'Parksy Checkout',
        note: `Customer booking confirmed (${booking.paymentMethod}).`,
      },
    ],
  };

  ownerWs.bookings.unshift(ownerBooking);
  ownerWs.transactions.unshift(calculateOwnerTransaction(ownerBooking, OWNER_COMMISSION_RATE));
  ownerWs.notifications.unshift({
    id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
    ownerId,
    category: 'booking',
    title: `New Booking Confirmed (${booking.id})`,
    body: `${ownerBooking.customerName} booked ${booking.listingTitle} (${booking.vehiclePlate}) for ${booking.durationHours}h.`,
    targetSection: 'bookings',
    relatedId: booking.id,
    read: false,
    createdAtIso: booking.createdAtIso,
  });
  ownerWs.activity.unshift({
    id: `act-${crypto.randomBytes(4).toString('hex')}`,
    type: 'new_booking',
    title: `New booking ${booking.id}`,
    detail: `${ownerBooking.customerName} · ${booking.listingTitle} · ₹${booking.totalAmount}`,
    timestampIso: booking.createdAtIso,
    targetSection: 'bookings',
    relatedId: booking.id,
  });
  ctx.saveStore();
}

export function syncCustomerCancellationToOwner(
  ctx: OwnerServerContext,
  booking: BookingRecord
): void {
  const match = findOwnerListingAcrossStore(ctx, booking.listingId);
  if (!match) return;
  const { ownerId, ownerWs } = match;
  const target = ownerWs.bookings.find((b) => b.id === booking.id);
  if (!target) return;

  const nowIso = new Date().toISOString();
  target.bookingStatus = 'cancelled';
  target.paymentStatus = booking.paymentStatus;
  target.qrStatus = 'revoked';
  target.refundAmount = booking.refundAmount;
  target.updatedAtIso = nowIso;
  target.statusHistory.push({
    status: 'cancelled',
    timestampIso: nowIso,
    actor: target.customerName,
    note: `Cancelled by customer (refund ₹${booking.refundAmount}).`,
  });

  const txnIdx = ownerWs.transactions.findIndex((t) => t.bookingId === booking.id);
  const updatedTxn = calculateOwnerTransaction(target, OWNER_COMMISSION_RATE);
  if (txnIdx >= 0) ownerWs.transactions[txnIdx] = updatedTxn;

  ownerWs.notifications.unshift({
    id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
    ownerId,
    category: 'cancellation',
    title: `Booking Cancelled (${booking.id})`,
    body: `${target.customerName} cancelled their reservation at ${booking.listingTitle}.`,
    targetSection: 'bookings',
    relatedId: booking.id,
    read: false,
    createdAtIso: nowIso,
  });
  ownerWs.activity.unshift({
    id: `act-${crypto.randomBytes(4).toString('hex')}`,
    type: 'cancellation',
    title: `Booking cancelled (${booking.id})`,
    detail: `${target.customerName} cancelled · Refund ₹${booking.refundAmount}`,
    timestampIso: nowIso,
    targetSection: 'bookings',
    relatedId: booking.id,
  });
  ctx.saveStore();
}

export function syncCustomerMessageToOwner(
  ctx: OwnerServerContext,
  msg: MessageRecord,
  customerName: string
): void {
  const match = findOwnerListingAcrossStore(ctx, msg.listingId);
  if (!match) return;
  const { ownerId, ownerWs } = match;
  const threadId = msg.bookingId ? `othread-${msg.bookingId}` : `othread-${msg.listingId}-${msg.userId}`;
  ownerWs.messages.push({
    id: msg.id,
    ownerId,
    threadId,
    customerId: msg.userId,
    customerName,
    listingId: msg.listingId,
    listingTitle: msg.listingTitle,
    bookingId: msg.bookingId,
    sender: 'customer',
    body: msg.body,
    read: false,
    createdAtIso: msg.createdAtIso,
  });
  ownerWs.notifications.unshift({
    id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
    ownerId,
    category: 'message',
    title: `New Message from ${customerName}`,
    body: msg.body.slice(0, 140),
    targetSection: 'messages',
    relatedId: threadId,
    read: false,
    createdAtIso: msg.createdAtIso,
  });
  ctx.saveStore();
}

export function syncCustomerReviewToOwner(
  ctx: OwnerServerContext,
  review: ListingReview
): void {
  const match = findOwnerListingAcrossStore(ctx, review.listingId);
  if (!match) return;
  const { ownerId, ownerWs, listing } = match;
  ownerWs.reviews.unshift({
    id: review.id,
    listingId: review.listingId,
    listingTitle: listing.title,
    bookingId: review.bookingId || '',
    customerName: review.authorName,
    rating: review.rating,
    safetyRating: review.safetyRating,
    accuracyRating: review.accuracyRating,
    accessRating: review.accessRating,
    comment: review.comment,
    createdAtIso: review.createdAtIso,
  });
  const totalCount = ownerWs.reviews.filter((r) => r.listingId === listing.id).length;
  const avg =
    ownerWs.reviews
      .filter((r) => r.listingId === listing.id)
      .reduce((sum, r) => sum + r.rating, 0) / Math.max(1, totalCount);
  listing.rating = Math.round(avg * 100) / 100;
  listing.reviewCount = Math.max(listing.reviewCount, totalCount);
  ownerWs.notifications.unshift({
    id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
    ownerId,
    category: 'review',
    title: `New ${review.rating.toFixed(1)}★ Review from ${review.authorName}`,
    body: review.comment.slice(0, 140),
    targetSection: 'reviews',
    relatedId: review.id,
    read: false,
    createdAtIso: review.createdAtIso,
  });
  ctx.saveStore();
}

function syncOwnerBookingStatusToCustomer(
  ctx: OwnerServerContext,
  ownerBooking: OwnerBookingRecord,
  notiTitle: string,
  notiBody: string
): void {
  const state = ctx.getDbState();
  const custWs = state.workspaces[ownerBooking.userId];
  if (!custWs) return;
  const custBooking = custWs.bookings.find((b) => b.id === ownerBooking.id);
  if (custBooking) {
    custBooking.bookingStatus = ownerBooking.bookingStatus;
    custBooking.qrStatus = ownerBooking.qrStatus;
    custBooking.paymentStatus = ownerBooking.paymentStatus;
    custBooking.refundAmount = ownerBooking.refundAmount;
    custBooking.updatedAtIso = ownerBooking.updatedAtIso;
  }
  const custNoti: NotificationRecord = {
    id: `noti-${crypto.randomBytes(4).toString('hex')}`,
    userId: ownerBooking.userId,
    category: 'booking',
    title: notiTitle,
    body: notiBody,
    targetTab: 'bookings',
    relatedId: ownerBooking.id,
    read: false,
    createdAtIso: ownerBooking.updatedAtIso,
  };
  custWs.notifications.unshift(custNoti);
}

export function registerOwnerRoutes(app: express.Express, ctx: OwnerServerContext): void {
  function requireOwnerAuth(
    req: express.Request,
    res: express.Response
  ): { ownerId: string; ownerWs: OwnerWorkspaceState; email: string } | null {
    const state = ctx.getDbState();
    const session = ctx.getSessionFromRequest(req);

    let ownerId = session?.userId || '';
    let email = session?.email || '';
    let fullName = '';
    let phone = '';
    let photoUrl = '';

    if (!ownerId) {
      const fbUid = String(req.headers['x-parksy-firebase-uid'] || '').trim();
      const fbEmail = String(req.headers['x-parksy-firebase-email'] || '').trim();
      const fbNameRaw = String(req.headers['x-parksy-firebase-name'] || '').trim();
      if (fbUid && /^[a-zA-Z0-9_-]{6,128}$/.test(fbUid)) {
        ownerId = fbUid;
        email = fbEmail || 'owner@parksy.app';
        try {
          fullName = decodeURIComponent(fbNameRaw);
        } catch {
          fullName = fbNameRaw;
        }
      }
    }

    if (!ownerId) {
      res.status(401).json({ error: 'Owner authentication required. Please sign in again.' });
      return null;
    }

    if (!state.ownerWorkspaces[ownerId]) {
      const userWs = state.workspaces[ownerId];
      const seedName = fullName || userWs?.profile.fullName || 'Parksy Host';
      const seedEmail = email || userWs?.profile.email || 'owner@parksy.app';
      phone = userWs?.profile.phone || '';
      photoUrl = userWs?.profile.photoUrl || '';
      state.ownerWorkspaces[ownerId] = createInitialOwnerWorkspace(
        ownerId,
        { fullName: seedName, email: seedEmail, phone, photoUrl },
        ctx.signQrCredential
      );
      ctx.saveStore();
    }

    return {
      ownerId,
      ownerWs: state.ownerWorkspaces[ownerId],
      email: state.ownerWorkspaces[ownerId].profile.email,
    };
  }

  function appendAudit(
    ownerWs: OwnerWorkspaceState,
    actor: string,
    actorRole: AuditLogRecord['actorRole'],
    action: string,
    detail: string,
    targetId?: string
  ): void {
    ownerWs.auditLogs.unshift({
      id: `aud-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: ownerWs.profile.userId,
      actor,
      actorRole,
      action,
      targetId,
      detail,
      timestampIso: new Date().toISOString(),
    });
    if (ownerWs.auditLogs.length > 100) {
      ownerWs.auditLogs.length = 100;
    }
  }

  // ── Public Owner Listings Feed (Consumed by Customer Find Parking) ──────
  app.get('/api/listings/public', (_req, res) => {
    res.json({ listings: getPublicOwnerListingsFromStore(ctx) });
  });

  // ── Owner Workspace Snapshot ────────────────────────────────────────────
  app.get('/api/owner/workspace', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    res.json({ workspace: auth.ownerWs });
  });

  // ── Create Parking Space Listing (10-Step Wizard Submission) ────────────
  app.post('/api/owner/listings', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const body = (req.body || {}) as Partial<CreateListingPayload>;

    const title = String(body.title || '').trim().slice(0, 140);
    const address = String(body.address || '').trim().slice(0, 240);
    if (title.length < 3) {
      res.status(400).json({ error: 'Parking space name must be at least 3 characters.' });
      return;
    }
    if (address.length < 5) {
      res.status(400).json({ error: 'Full parking address is required.' });
      return;
    }

    const hourlyRate = Math.max(10, Math.min(50000, Number(body.hourlyRate) || 80));
    const dailyRate = Math.max(hourlyRate, Math.min(500000, Number(body.dailyRate) || hourlyRate * 6));
    const overnightRate = Math.max(10, Math.min(500000, Number(body.overnightRate) || hourlyRate * 4));
    const lat = Number.isFinite(Number(body.lat)) ? Math.max(-90, Math.min(90, Number(body.lat))) : 12.9716;
    const lng = Number.isFinite(Number(body.lng)) ? Math.max(-180, Math.min(180, Number(body.lng))) : 77.6101;

    const ownerVehicleCategories = (Array.isArray(body.ownerVehicleCategories) ? body.ownerVehicleCategories : ['Hatchback', 'Sedan'])
      .filter((v): v is OwnerVehicleCategory => ALLOWED_OWNER_VEHICLES.includes(v as OwnerVehicleCategory));
    const finalCategories: OwnerVehicleCategory[] =
      ownerVehicleCategories.length > 0 ? ownerVehicleCategories : ['Hatchback', 'Sedan'];

    const facilities = (Array.isArray(body.facilities) ? body.facilities : ['CCTV', 'Lighting'])
      .filter((f): f is FacilityKey => ALLOWED_FACILITIES.includes(f as FacilityKey));

    const photos = (Array.isArray(body.photos) ? body.photos : [])
      .map((p) => sanitizePhotoUrl(String(p)))
      .filter((p): p is string => Boolean(p))
      .slice(0, 8);
    if (photos.length === 0) {
      photos.push(SAFE_PHOTO_FALLBACKS[auth.ownerWs.listings.length % SAFE_PHOTO_FALLBACKS.length]);
    }

    const nowIso = new Date().toISOString();
    const id = `own-${crypto.randomBytes(5).toString('hex')}`;
    const parkingType = ALLOWED_PARKING_TYPES.includes(body.parkingType as ParkingType)
      ? (body.parkingType as ParkingType)
      : 'Private driveway';

    const submittedDocs: OwnerDocumentRecord[] = (Array.isArray(body.verificationDocs) ? body.verificationDocs : [])
      .slice(0, 5)
      .map((d) => ({
        id: `doc-${crypto.randomBytes(4).toString('hex')}`,
        category: d.category || 'property_ownership',
        title: String(d.title || 'Ownership / Authorization Proof').slice(0, 120),
        fileName: String(d.fileName || 'document.pdf').slice(0, 140),
        mimeType: String(d.mimeType || 'application/pdf').slice(0, 80),
        sizeLabel: String(d.sizeLabel || '250 KB').slice(0, 32),
        uploadedAtIso: nowIso,
        status: 'pending_review',
        listingId: id,
      }));

    const listing: OwnerParkingListing = {
      id,
      ownerId: auth.ownerId,
      ownerName: auth.ownerWs.profile.fullName,
      ownerVerified: false, // Pending admin approval — never publicly bookable until approved
      ownerResponseTime: 'Replies within 15 mins',
      title,
      description: String(body.description || '').trim().slice(0, 1200) || 'Private owner-managed parking bay.',
      parkingType,
      country: String(body.country || 'India').trim().slice(0, 60),
      state: String(body.state || 'Karnataka').trim().slice(0, 60),
      city: String(body.city || 'Bengaluru').trim().slice(0, 80),
      locality: String(body.locality || 'Central').trim().slice(0, 100),
      neighborhood: String(body.locality || body.city || 'Central').trim().slice(0, 100),
      address,
      postalCode: String(body.postalCode || '').trim().slice(0, 20),
      lat,
      lng,
      hourlyRate,
      dailyRate,
      overnightRate,
      minDurationHours: Math.max(1, Math.min(24, Number(body.minDurationHours) || 1)),
      maxDurationHours: Math.max(1, Math.min(720, Number(body.maxDurationHours) || 72)),
      additionalFee: Math.max(0, Math.min(5000, Number(body.additionalFee) || 0)),
      rating: 0,
      reviewCount: 0,
      maxLengthMeters: Math.max(2, Math.min(15, Number(body.maxLengthMeters) || 5.0)),
      maxWidthMeters: Math.max(1, Math.min(6, Number(body.maxWidthMeters) || 2.3)),
      maxHeightMeters: Math.max(1.5, Math.min(6, Number(body.maxHeightMeters) || 2.4)),
      maxVehicleSize:
        body.maxVehicleSize && ['Compact', 'Standard', 'Large SUV', 'Van / Oversized'].includes(body.maxVehicleSize)
          ? body.maxVehicleSize
          : 'Standard',
      allowedVehicleTypes: mapOwnerCategoriesToVehicleTypes(finalCategories),
      ownerVehicleCategories: finalCategories,
      facilities,
      extraFacilities: Array.isArray(body.extraFacilities)
        ? body.extraFacilities.map((s) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 8)
        : [],
      photos,
      accessInstructions:
        String(body.accessInstructions || '').trim().slice(0, 600) ||
        'Present your Parksy booking QR code at entry for verification.',
      exitInstructions:
        String(body.exitInstructions || '').trim().slice(0, 600) ||
        'Complete check-out with host or attendant before exiting.',
      entryExitRules:
        String(body.vehicleRestrictions || '').trim().slice(0, 600) ||
        'Park cleanly inside marked bay lines.',
      vehicleRestrictions: String(body.vehicleRestrictions || '').trim().slice(0, 400),
      operatingHours: String(body.operatingHours || '24/7 Open Access').trim().slice(0, 100),
      accessRestrictions: String(body.accessRestrictions || 'Confirmed Parksy bookings only').trim().slice(0, 300),
      specialInstructions: String(body.specialInstructions || '').trim().slice(0, 500),
      cancellationPolicy:
        String(body.cancellationPolicy || 'Free cancellation up to 2 hours before arrival.').trim().slice(0, 300),
      freeCancellationHoursBefore: Math.max(0, Math.min(48, Number(body.freeCancellationHoursBefore ?? 2))),
      isAvailable: true,
      isSampleListing: false,
      blockedWindows: [],
      operationalStatus: 'available',
      verificationStatus: 'pending_review',
      verificationNote: 'Submitted for Parksy verification. Will appear in customer search once approved.',
      recurringUnavailableDays: [],
      bufferMinutes: 15,
      availabilitySchedule: {
        daysOfWeek: [0, 1, 2, 3, 4, 5, 6],
        openTime: '00:00',
        closeTime: '23:59',
        is24Hours: true,
      },
      verificationDocs: submittedDocs,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    auth.ownerWs.listings.unshift(listing);
    if (submittedDocs.length > 0) {
      auth.ownerWs.verificationDocs.unshift(...submittedDocs);
    }
    auth.ownerWs.notifications.unshift({
      id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: auth.ownerId,
      category: 'verification',
      title: 'Listing Submitted for Review',
      body: `"${listing.title}" is now Pending Review. It will go live in customer search after approval.`,
      targetSection: 'spaces',
      relatedId: listing.id,
      read: false,
      createdAtIso: nowIso,
    });
    auth.ownerWs.activity.unshift({
      id: `act-${crypto.randomBytes(4).toString('hex')}`,
      type: 'listing',
      title: 'New parking space submitted',
      detail: `${listing.title} (${listing.city}) — Pending Review`,
      timestampIso: nowIso,
      targetSection: 'spaces',
      relatedId: listing.id,
    });
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'LISTING_CREATED', `Created listing "${listing.title}".`, listing.id);
    ctx.saveStore();
    res.status(201).json({ listing, workspace: auth.ownerWs });
  });

  // ── Edit Existing Parking Space Listing ─────────────────────────────────
  app.put('/api/owner/listings/:id', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const listing = auth.ownerWs.listings.find((l) => l.id === req.params.id);
    if (!listing || listing.ownerId !== auth.ownerId) {
      res.status(404).json({ error: 'Parking space not found in your account.' });
      return;
    }

    const body = (req.body || {}) as Partial<CreateListingPayload>;
    const hasConfirmedBookings = auth.ownerWs.bookings.some(
      (b) => b.listingId === listing.id && (b.bookingStatus === 'upcoming' || b.bookingStatus === 'active')
    );

    // Prevent shrinking bay dimensions if active/upcoming confirmed bookings exist
    if (hasConfirmedBookings) {
      if (
        (typeof body.maxLengthMeters === 'number' && body.maxLengthMeters < listing.maxLengthMeters) ||
        (typeof body.maxWidthMeters === 'number' && body.maxWidthMeters < listing.maxWidthMeters) ||
        (typeof body.maxHeightMeters === 'number' && body.maxHeightMeters < listing.maxHeightMeters)
      ) {
        res.status(409).json({
          error:
            'Cannot reduce bay dimensions while active or upcoming confirmed bookings exist. Existing reservations must be honoured first.',
        });
        return;
      }
    }

    if (typeof body.title === 'string' && body.title.trim().length >= 3) listing.title = body.title.trim().slice(0, 140);
    if (typeof body.description === 'string') listing.description = body.description.trim().slice(0, 1200);
    if (body.parkingType && ALLOWED_PARKING_TYPES.includes(body.parkingType)) listing.parkingType = body.parkingType;
    if (typeof body.country === 'string') listing.country = body.country.trim().slice(0, 60);
    if (typeof body.state === 'string') listing.state = body.state.trim().slice(0, 60);
    if (typeof body.city === 'string') listing.city = body.city.trim().slice(0, 80);
    if (typeof body.locality === 'string') {
      listing.locality = body.locality.trim().slice(0, 100);
      listing.neighborhood = listing.locality;
    }
    if (typeof body.address === 'string' && body.address.trim().length >= 5) {
      listing.address = body.address.trim().slice(0, 240);
    }
    if (typeof body.postalCode === 'string') listing.postalCode = body.postalCode.trim().slice(0, 20);
    if (Number.isFinite(Number(body.lat))) listing.lat = Math.max(-90, Math.min(90, Number(body.lat)));
    if (Number.isFinite(Number(body.lng))) listing.lng = Math.max(-180, Math.min(180, Number(body.lng)));

    if (Array.isArray(body.photos)) {
      const sanitized = body.photos
        .map((p) => sanitizePhotoUrl(String(p)))
        .filter((p): p is string => Boolean(p))
        .slice(0, 8);
      if (sanitized.length > 0) listing.photos = sanitized;
    }

    if (Number.isFinite(Number(body.maxLengthMeters))) listing.maxLengthMeters = Math.max(2, Math.min(15, Number(body.maxLengthMeters)));
    if (Number.isFinite(Number(body.maxWidthMeters))) listing.maxWidthMeters = Math.max(1, Math.min(6, Number(body.maxWidthMeters)));
    if (Number.isFinite(Number(body.maxHeightMeters))) listing.maxHeightMeters = Math.max(1.5, Math.min(6, Number(body.maxHeightMeters)));
    if (body.maxVehicleSize) listing.maxVehicleSize = body.maxVehicleSize;

    if (Array.isArray(body.ownerVehicleCategories) && body.ownerVehicleCategories.length > 0) {
      const cats = body.ownerVehicleCategories.filter((c): c is OwnerVehicleCategory =>
        ALLOWED_OWNER_VEHICLES.includes(c)
      );
      if (cats.length > 0) {
        listing.ownerVehicleCategories = cats;
        listing.allowedVehicleTypes = mapOwnerCategoriesToVehicleTypes(cats);
      }
    }
    if (Array.isArray(body.facilities)) {
      listing.facilities = body.facilities.filter((f): f is FacilityKey => ALLOWED_FACILITIES.includes(f));
    }
    if (Array.isArray(body.extraFacilities)) {
      listing.extraFacilities = body.extraFacilities.map((s) => String(s).trim().slice(0, 60)).filter(Boolean).slice(0, 8);
    }
    if (Number.isFinite(Number(body.hourlyRate))) listing.hourlyRate = Math.max(10, Math.min(50000, Number(body.hourlyRate)));
    if (Number.isFinite(Number(body.dailyRate))) listing.dailyRate = Math.max(listing.hourlyRate, Math.min(500000, Number(body.dailyRate)));
    if (Number.isFinite(Number(body.overnightRate))) listing.overnightRate = Math.max(10, Math.min(500000, Number(body.overnightRate)));
    if (Number.isFinite(Number(body.minDurationHours))) listing.minDurationHours = Math.max(1, Math.min(24, Number(body.minDurationHours)));
    if (Number.isFinite(Number(body.maxDurationHours))) listing.maxDurationHours = Math.max(1, Math.min(720, Number(body.maxDurationHours)));
    if (Number.isFinite(Number(body.additionalFee))) listing.additionalFee = Math.max(0, Math.min(5000, Number(body.additionalFee)));

    if (typeof body.accessInstructions === 'string') listing.accessInstructions = body.accessInstructions.trim().slice(0, 600);
    if (typeof body.exitInstructions === 'string') listing.exitInstructions = body.exitInstructions.trim().slice(0, 600);
    if (typeof body.vehicleRestrictions === 'string') {
      listing.vehicleRestrictions = body.vehicleRestrictions.trim().slice(0, 400);
      listing.entryExitRules = listing.vehicleRestrictions || listing.entryExitRules;
    }
    if (typeof body.operatingHours === 'string') listing.operatingHours = body.operatingHours.trim().slice(0, 100);
    if (typeof body.accessRestrictions === 'string') listing.accessRestrictions = body.accessRestrictions.trim().slice(0, 300);
    if (typeof body.specialInstructions === 'string') listing.specialInstructions = body.specialInstructions.trim().slice(0, 500);
    if (typeof body.cancellationPolicy === 'string') listing.cancellationPolicy = body.cancellationPolicy.trim().slice(0, 300);
    if (Number.isFinite(Number(body.freeCancellationHoursBefore))) {
      listing.freeCancellationHoursBefore = Math.max(0, Math.min(48, Number(body.freeCancellationHoursBefore)));
    }

    listing.updatedAtIso = new Date().toISOString();
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'LISTING_UPDATED', `Updated listing "${listing.title}".`, listing.id);
    ctx.saveStore();
    res.json({ listing, workspace: auth.ownerWs });
  });

  // ── Delete Listing (Guarded Against Active/Upcoming Confirmed Bookings) ──
  app.delete('/api/owner/listings/:id', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const listing = auth.ownerWs.listings.find((l) => l.id === req.params.id);
    if (!listing || listing.ownerId !== auth.ownerId) {
      res.status(404).json({ error: 'Parking space not found.' });
      return;
    }

    const check = validateListingDeletion(listing.id, auth.ownerWs.bookings);
    if (!check.allowed) {
      res.status(409).json({ error: check.reason });
      return;
    }

    auth.ownerWs.listings = auth.ownerWs.listings.filter((l) => l.id !== listing.id);
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'LISTING_DELETED', `Deleted listing "${listing.title}".`, listing.id);
    ctx.saveStore();
    res.json({ workspace: auth.ownerWs });
  });

  // ── Manage Availability (Status, Blocked Slots, Recurring Days, Buffer) ──
  app.patch('/api/owner/listings/:id/availability', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const listing = auth.ownerWs.listings.find((l) => l.id === req.params.id);
    if (!listing || listing.ownerId !== auth.ownerId) {
      res.status(404).json({ error: 'Parking space not found.' });
      return;
    }

    const body = req.body || {};

    if (body.operationalStatus && ['available', 'unavailable', 'paused'].includes(body.operationalStatus)) {
      listing.operationalStatus = body.operationalStatus;
      listing.isAvailable = body.operationalStatus === 'available';
    }

    if (body.addBlockedWindow) {
      const startIso = String(body.addBlockedWindow.startIso || '');
      const endIso = String(body.addBlockedWindow.endIso || '');
      const reason = String(body.addBlockedWindow.reason || 'Owner blocked').trim().slice(0, 120);
      const conflict = validateAvailabilityBlock(listing.id, startIso, endIso, auth.ownerWs.bookings);
      if (!conflict.allowed) {
        res.status(409).json({ error: conflict.reason });
        return;
      }
      listing.blockedWindows.push({ startIso, endIso, reason });
    }

    if (typeof body.removeBlockedWindowIndex === 'number') {
      const idx = body.removeBlockedWindowIndex;
      if (idx >= 0 && idx < listing.blockedWindows.length) {
        listing.blockedWindows.splice(idx, 1);
      }
    }

    if (Array.isArray(body.recurringUnavailableDays)) {
      listing.recurringUnavailableDays = body.recurringUnavailableDays
        .map(Number)
        .filter((d: number) => Number.isInteger(d) && d >= 0 && d <= 6);
    }

    if (typeof body.bufferMinutes === 'number' && Number.isFinite(body.bufferMinutes)) {
      listing.bufferMinutes = Math.max(0, Math.min(120, Math.round(body.bufferMinutes)));
    }

    if (body.availabilitySchedule && typeof body.availabilitySchedule === 'object') {
      listing.availabilitySchedule = {
        daysOfWeek: Array.isArray(body.availabilitySchedule.daysOfWeek)
          ? body.availabilitySchedule.daysOfWeek.map(Number).filter((d: number) => d >= 0 && d <= 6)
          : listing.availabilitySchedule.daysOfWeek,
        openTime: String(body.availabilitySchedule.openTime || '06:00').slice(0, 10),
        closeTime: String(body.availabilitySchedule.closeTime || '23:00').slice(0, 10),
        is24Hours: Boolean(body.availabilitySchedule.is24Hours),
      };
    }

    listing.updatedAtIso = new Date().toISOString();
    appendAudit(
      auth.ownerWs,
      auth.ownerWs.profile.fullName,
      'owner',
      'AVAILABILITY_UPDATED',
      `Updated availability for "${listing.title}" (status: ${listing.operationalStatus}, blocked slots: ${listing.blockedWindows.length}).`,
      listing.id
    );
    ctx.saveStore();
    res.json({ listing, workspace: auth.ownerWs });
  });

  // ── Server-Side QR Verification (Owner & Authorized Staff) ──────────────
  app.post('/api/owner/qr/verify', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;

    const qrToken = String(req.body?.qrToken || '').trim();
    const manualBookingId = String(req.body?.bookingId || '').trim().toUpperCase();
    const staffId = req.body?.staffId ? String(req.body.staffId) : null;

    let allowedListingIds = auth.ownerWs.listings.map((l) => l.id);
    let actorName = auth.ownerWs.profile.fullName;
    let actorRole: AuditLogRecord['actorRole'] = 'owner';

    if (staffId) {
      const staffMember = auth.ownerWs.staff.find((s) => s.id === staffId && s.status === 'active');
      if (!staffMember) {
        res.status(403).json({ error: 'Staff scanner account is suspended or unauthorized.' });
        return;
      }
      allowedListingIds = staffMember.assignedListingIds;
      actorName = staffMember.fullName;
      actorRole = 'authorized_scanner';
    }

    const state = ctx.getDbState();
    const findAnyBookingById = (bookingId: string): OwnerBookingRecord | null => {
      const own = auth.ownerWs.bookings.find((b) => b.id.toUpperCase() === bookingId.toUpperCase());
      if (own) return own;
      // Search other owners' bookings to give accurate "wrong_location" error instead of generic missing
      for (const [oid, ows] of Object.entries(state.ownerWorkspaces)) {
        if (oid === auth.ownerId) continue;
        const other = ows.bookings.find((b) => b.id.toUpperCase() === bookingId.toUpperCase());
        if (other) return other;
      }
      // Also check customer workspaces
      for (const ws of Object.values(state.workspaces)) {
        const custBk = ws.bookings.find((b) => b.id.toUpperCase() === bookingId.toUpperCase());
        if (custBk) {
          return {
            ...custBk,
            ownerId: 'external-owner',
            customerName: ws.profile.fullName,
            customerEmail: ws.profile.email,
            customerPhoneMasked: maskPhone(ws.profile.phone),
            vehicleType: 'Sedan',
            statusHistory: [],
          };
        }
      }
      return null;
    };

    if (qrToken) {
      const cryptoCheck = ctx.verifyQrCredential(qrToken);
      const booking = cryptoCheck.bookingId ? findAnyBookingById(cryptoCheck.bookingId) : null;
      const result = evaluateQrScanEligibility({
        signatureValid: cryptoCheck.valid || Boolean(cryptoCheck.expired),
        booking,
        ownerListingIds: allowedListingIds,
      });
      if (staffId) {
        const st = auth.ownerWs.staff.find((s) => s.id === staffId);
        if (st) {
          st.totalScans += 1;
          st.lastActiveIso = new Date().toISOString();
        }
      }
      appendAudit(
        auth.ownerWs,
        actorName,
        actorRole,
        'QR_VERIFY_ATTEMPT',
        `Result: ${result.code} (${result.booking?.id || 'unknown'})`,
        result.booking?.id
      );
      ctx.saveStore();
      res.json(result);
      return;
    }

    if (manualBookingId) {
      const booking = findAnyBookingById(manualBookingId);
      const result = evaluateQrScanEligibility({
        signatureValid: Boolean(booking),
        booking,
        ownerListingIds: allowedListingIds,
      });
      appendAudit(
        auth.ownerWs,
        actorName,
        actorRole,
        'MANUAL_BOOKING_LOOKUP',
        `Manual lookup ${manualBookingId}: ${result.code}`,
        booking?.id
      );
      ctx.saveStore();
      res.json(result);
      return;
    }

    res.status(400).json({ error: 'Provide a scanned QR token or a Booking ID.' });
  });

  // ── Record Check-In ─────────────────────────────────────────────────────
  app.post('/api/owner/bookings/:id/checkin', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const booking = auth.ownerWs.bookings.find((b) => b.id === req.params.id);
    if (!booking || booking.ownerId !== auth.ownerId) {
      res.status(404).json({ error: 'Booking not found for your parking spaces.' });
      return;
    }
    if (booking.bookingStatus === 'cancelled') {
      res.status(400).json({ error: 'Cannot check in a cancelled booking.' });
      return;
    }
    if (booking.bookingStatus === 'completed' || booking.qrStatus === 'used') {
      res.status(400).json({ error: 'This booking has already been completed and closed.' });
      return;
    }
    if (booking.paymentStatus !== 'successful') {
      res.status(400).json({ error: 'Payment must be verified before recording check-in.' });
      return;
    }

    const actor = String(req.body?.actorName || auth.ownerWs.profile.fullName).trim().slice(0, 100);
    const nowIso = new Date().toISOString();
    booking.bookingStatus = 'active';
    booking.checkInAtIso = nowIso;
    booking.checkedInBy = actor;
    booking.updatedAtIso = nowIso;
    booking.statusHistory.push({
      status: 'checked_in',
      timestampIso: nowIso,
      actor,
      note: `Customer checked in at ${booking.listingTitle}.`,
    });

    auth.ownerWs.notifications.unshift({
      id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: auth.ownerId,
      category: 'checkin_checkout',
      title: `Check-In Recorded (${booking.id})`,
      body: `${booking.customerName} (${booking.vehiclePlate}) checked in by ${actor}.`,
      targetSection: 'bookings',
      relatedId: booking.id,
      read: false,
      createdAtIso: nowIso,
    });
    auth.ownerWs.activity.unshift({
      id: `act-${crypto.randomBytes(4).toString('hex')}`,
      type: 'qr_checkin',
      title: `QR Check-In (${booking.id})`,
      detail: `${booking.customerName} (${booking.vehiclePlate}) · Verified by ${actor}`,
      timestampIso: nowIso,
      targetSection: 'bookings',
      relatedId: booking.id,
    });

    appendAudit(auth.ownerWs, actor, actor === auth.ownerWs.profile.fullName ? 'owner' : 'authorized_scanner', 'BOOKING_CHECK_IN', `Recorded check-in for ${booking.id}.`, booking.id);
    syncOwnerBookingStatusToCustomer(
      ctx,
      booking,
      `Checked In at ${booking.listingTitle}`,
      `Your Parksy QR for booking ${booking.id} was verified by ${actor}. Have a great stay!`
    );
    ctx.saveStore();
    res.json({ booking, workspace: auth.ownerWs });
  });

  // ── Record Check-Out ────────────────────────────────────────────────────
  app.post('/api/owner/bookings/:id/checkout', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const booking = auth.ownerWs.bookings.find((b) => b.id === req.params.id);
    if (!booking || booking.ownerId !== auth.ownerId) {
      res.status(404).json({ error: 'Booking not found for your parking spaces.' });
      return;
    }
    if (booking.bookingStatus === 'cancelled') {
      res.status(400).json({ error: 'Cannot check out a cancelled booking.' });
      return;
    }
    if (booking.bookingStatus === 'completed') {
      res.status(400).json({ error: 'Booking is already marked completed.' });
      return;
    }

    const actor = String(req.body?.actorName || auth.ownerWs.profile.fullName).trim().slice(0, 100);
    const nowIso = new Date().toISOString();
    booking.bookingStatus = 'completed';
    booking.qrStatus = 'used';
    booking.checkOutAtIso = nowIso;
    booking.checkedOutBy = actor;
    if (!booking.checkInAtIso) booking.checkInAtIso = booking.startIso;
    booking.updatedAtIso = nowIso;
    booking.statusHistory.push({
      status: 'checked_out',
      timestampIso: nowIso,
      actor,
      note: 'Customer checked out. QR access closed and booking marked Completed.',
    });

    // Settle transaction into owner available payout balance
    const updatedTxn = calculateOwnerTransaction(booking, OWNER_COMMISSION_RATE);
    const txnIdx = auth.ownerWs.transactions.findIndex((t) => t.bookingId === booking.id);
    if (txnIdx >= 0) auth.ownerWs.transactions[txnIdx] = updatedTxn;
    else auth.ownerWs.transactions.unshift(updatedTxn);

    auth.ownerWs.notifications.unshift({
      id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: auth.ownerId,
      category: 'checkin_checkout',
      title: `Check-Out Completed (${booking.id})`,
      body: `${booking.customerName} checked out. Net earnings ₹${updatedTxn.netOwnerEarnings} moved to Available Balance.`,
      targetSection: 'earnings',
      relatedId: booking.id,
      read: false,
      createdAtIso: nowIso,
    });
    auth.ownerWs.activity.unshift({
      id: `act-${crypto.randomBytes(4).toString('hex')}`,
      type: 'qr_checkout',
      title: `Session Completed (${booking.id})`,
      detail: `${booking.customerName} checked out · Net ₹${updatedTxn.netOwnerEarnings} settled`,
      timestampIso: nowIso,
      targetSection: 'earnings',
      relatedId: booking.id,
    });

    appendAudit(auth.ownerWs, actor, actor === auth.ownerWs.profile.fullName ? 'owner' : 'authorized_scanner', 'BOOKING_CHECK_OUT', `Recorded check-out for ${booking.id}. Net settled: ₹${updatedTxn.netOwnerEarnings}.`, booking.id);
    syncOwnerBookingStatusToCustomer(
      ctx,
      booking,
      `Parking Session Completed (${booking.id})`,
      `You have been checked out of ${booking.listingTitle}. You can now leave a review from My Bookings.`
    );
    ctx.saveStore();
    res.json({ booking, workspace: auth.ownerWs });
  });

  // ── Policy-Gated Booking Cancellation ───────────────────────────────────
  app.post('/api/owner/bookings/:id/cancel', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const booking = auth.ownerWs.bookings.find((b) => b.id === req.params.id);
    if (!booking || booking.ownerId !== auth.ownerId) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.bookingStatus !== 'upcoming') {
      res.status(400).json({
        error:
          'Active or completed bookings cannot be cancelled arbitrarily. Use Report Issue to open a support dispute if needed.',
      });
      return;
    }
    const reason = String(req.body?.reason || '').trim().slice(0, 300);
    if (reason.length < 8) {
      res.status(400).json({ error: 'Please provide a valid policy reason (at least 8 characters).' });
      return;
    }

    const nowIso = new Date().toISOString();
    const refund = calculateCancellationRefund(booking.totalAmount, booking.startIso, 0);
    // Owner-initiated permitted cancellation always issues full customer refund per platform rules
    booking.bookingStatus = 'cancelled';
    booking.qrStatus = 'revoked';
    booking.paymentStatus = 'refunded';
    booking.refundAmount = booking.totalAmount || refund.refundAmount;
    booking.updatedAtIso = nowIso;
    booking.statusHistory.push({
      status: 'cancelled',
      timestampIso: nowIso,
      actor: auth.ownerWs.profile.fullName,
      note: `Permitted owner cancellation: ${reason}. Full refund (₹${booking.refundAmount}) initiated for customer.`,
    });

    const txnIdx = auth.ownerWs.transactions.findIndex((t) => t.bookingId === booking.id);
    if (txnIdx >= 0) {
      auth.ownerWs.transactions[txnIdx] = calculateOwnerTransaction(booking, OWNER_COMMISSION_RATE);
    }

    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'BOOKING_CANCELLED', `Cancelled ${booking.id}: ${reason}`, booking.id);
    syncOwnerBookingStatusToCustomer(
      ctx,
      booking,
      `Booking Cancelled & Full Refund Initiated (${booking.id})`,
      `Host cancelled reservation due to: "${reason}". Full refund of ₹${booking.refundAmount} has been issued.`
    );
    ctx.saveStore();
    res.json({ booking, workspace: auth.ownerWs });
  });

  // ── Report Booking Issue ────────────────────────────────────────────────
  app.post('/api/owner/bookings/:id/issue', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const booking = auth.ownerWs.bookings.find((b) => b.id === req.params.id);
    if (!booking || booking.ownerId !== auth.ownerId) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const issue = String(req.body?.issue || '').trim().slice(0, 800);
    if (issue.length < 5) {
      res.status(400).json({ error: 'Please describe the booking issue clearly.' });
      return;
    }
    const nowIso = new Date().toISOString();
    booking.issueReported = issue;
    booking.statusHistory.push({
      status: 'issue_reported',
      timestampIso: nowIso,
      actor: auth.ownerWs.profile.fullName,
      note: issue,
    });
    const ticket: OwnerSupportTicket = {
      id: `OTKT-${Math.floor(10000 + Math.random() * 89999)}`,
      ownerId: auth.ownerId,
      bookingId: booking.id,
      listingId: booking.listingId,
      category: 'booking_dispute',
      priority: 'urgent',
      subject: `Booking Issue — ${booking.id} (${booking.vehiclePlate})`,
      description: issue,
      status: 'open',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    auth.ownerWs.tickets.unshift(ticket);
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'BOOKING_ISSUE_REPORTED', issue, booking.id);
    ctx.saveStore();
    res.status(201).json({ ticket, workspace: auth.ownerWs });
  });

  // ── Payout Bank Details & Payout Request ────────────────────────────────
  app.put('/api/owner/payouts/bank', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const accountHolderName = String(req.body?.accountHolderName || '').trim().slice(0, 120);
    const bankName = String(req.body?.bankName || '').trim().slice(0, 100);
    const rawAcc = String(req.body?.accountNumber || '').replace(/\s+/g, '');
    const ifscOrRouting = String(req.body?.ifscOrRouting || '').trim().toUpperCase().slice(0, 24);
    const upiId = String(req.body?.upiId || '').trim().slice(0, 80);
    const payoutSchedule = ['weekly', 'biweekly', 'manual'].includes(req.body?.payoutSchedule)
      ? req.body.payoutSchedule
      : 'weekly';

    if (accountHolderName.length < 2 || bankName.length < 2 || ifscOrRouting.length < 4) {
      res.status(400).json({ error: 'Account holder name, bank name, and IFSC/routing code are required.' });
      return;
    }

    const last4 = rawAcc.length >= 4 ? rawAcc.slice(-4) : auth.ownerWs.bankDetails?.accountNumberLast4 || '0000';
    const bankDetails: OwnerBankDetails = {
      accountHolderName,
      bankName,
      accountNumberMasked: `••••••••${last4}`,
      accountNumberLast4: last4,
      ifscOrRouting,
      upiId: upiId || undefined,
      payoutSchedule,
      updatedAtIso: new Date().toISOString(),
    };
    auth.ownerWs.bankDetails = bankDetails;
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'BANK_DETAILS_UPDATED', `Updated payout bank to ${bankName} ••••${last4}.`);
    ctx.saveStore();
    res.json({ bankDetails, workspace: auth.ownerWs });
  });

  app.post('/api/owner/payouts/request', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    if (!auth.ownerWs.bankDetails) {
      res.status(400).json({ error: 'Add your bank payout details before requesting a payout.' });
      return;
    }
    const metrics = computeOwnerDashboardMetrics(
      auth.ownerWs.listings,
      auth.ownerWs.bookings,
      auth.ownerWs.transactions,
      auth.ownerWs.payouts
    );
    const requestedAmount = Math.round(Number(req.body?.amount) || 0);
    if (requestedAmount <= 0 || requestedAmount > metrics.availablePayoutBalance) {
      res.status(400).json({
        error: `Requested amount must be between ₹1 and your Available Payout Balance (₹${metrics.availablePayoutBalance}).`,
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const payout: OwnerPayoutRecord = {
      id: `PO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
      ownerId: auth.ownerId,
      amount: requestedAmount,
      currency: auth.ownerWs.profile.currency,
      status: 'pending', // Honest status — never fabricates an instant external bank transfer
      bankSummary: `${auth.ownerWs.bankDetails.bankName} •••• ${auth.ownerWs.bankDetails.accountNumberLast4}`,
      transactionRef: `REQ-${Date.now().toString().slice(-8)}`,
      requestedAtIso: nowIso,
      note: 'Queued for bank settlement via configured payout gateway.',
    };
    auth.ownerWs.payouts.unshift(payout);
    auth.ownerWs.notifications.unshift({
      id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: auth.ownerId,
      category: 'payout',
      title: `Payout Request Queued (₹${requestedAmount})`,
      body: `Reference ${payout.transactionRef} to ${payout.bankSummary} is pending gateway settlement.`,
      targetSection: 'earnings',
      relatedId: payout.id,
      read: false,
      createdAtIso: nowIso,
    });
    auth.ownerWs.activity.unshift({
      id: `act-${crypto.randomBytes(4).toString('hex')}`,
      type: 'payout',
      title: `Payout Requested (₹${requestedAmount})`,
      detail: `${payout.bankSummary} · Pending settlement`,
      timestampIso: nowIso,
      targetSection: 'earnings',
      relatedId: payout.id,
    });
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'PAYOUT_REQUESTED', `Requested payout of ₹${requestedAmount} (${payout.id}).`, payout.id);
    ctx.saveStore();
    res.status(201).json({ payout, workspace: auth.ownerWs });
  });

  // ── Reviews & Ratings (Reply & Report Only — Never Edit Ratings) ────────
  app.post('/api/owner/reviews/:id/reply', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const review = auth.ownerWs.reviews.find((r) => r.id === req.params.id);
    if (!review) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    const reply = String(req.body?.reply || '').trim().slice(0, 800);
    if (reply.length < 3) {
      res.status(400).json({ error: 'Please write a response of at least 3 characters.' });
      return;
    }
    review.ownerReply = reply;
    review.ownerRepliedAtIso = new Date().toISOString();
    ctx.saveStore();
    res.json({ review, workspace: auth.ownerWs });
  });

  app.post('/api/owner/reviews/:id/report', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const review = auth.ownerWs.reviews.find((r) => r.id === req.params.id);
    if (!review) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    const reason = String(req.body?.reason || '').trim().slice(0, 400);
    if (reason.length < 5) {
      res.status(400).json({ error: 'Provide a reason for reporting this review.' });
      return;
    }
    review.reportedForModeration = true;
    review.reportReason = reason;
    ctx.saveStore();
    res.json({ review, workspace: auth.ownerWs });
  });

  // ── Owner Messages (Synced to Customer Workspace) ───────────────────────
  app.post('/api/owner/messages', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const threadId = String(req.body?.threadId || '').trim();
    const body = String(req.body?.body || '').trim().slice(0, 1000);
    if (!threadId || !body) {
      res.status(400).json({ error: 'Thread and message text are required.' });
      return;
    }
    const existing = auth.ownerWs.messages.find((m) => m.threadId === threadId);
    if (!existing) {
      res.status(404).json({ error: 'Conversation thread not found.' });
      return;
    }

    const nowIso = new Date().toISOString();
    // Mark incoming messages in this thread read
    auth.ownerWs.messages.forEach((m) => {
      if (m.threadId === threadId) m.read = true;
    });

    const msg: OwnerMessageRecord = {
      id: `omsg-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: auth.ownerId,
      threadId,
      customerId: existing.customerId,
      customerName: existing.customerName,
      listingId: existing.listingId,
      listingTitle: existing.listingTitle,
      bookingId: existing.bookingId,
      sender: 'owner',
      body,
      read: true,
      createdAtIso: nowIso,
    };
    auth.ownerWs.messages.push(msg);

    // Sync into customer's workspace messages if customer account exists in store
    const state = ctx.getDbState();
    const custWs = state.workspaces[existing.customerId];
    if (custWs) {
      custWs.messages.push({
        id: msg.id,
        userId: existing.customerId,
        threadId: `thread-${existing.listingId}`,
        listingId: existing.listingId,
        bookingId: existing.bookingId,
        ownerName: auth.ownerWs.profile.fullName,
        listingTitle: existing.listingTitle,
        sender: 'owner',
        body,
        read: false,
        createdAtIso: nowIso,
      });
      custWs.notifications.unshift({
        id: `noti-${crypto.randomBytes(4).toString('hex')}`,
        userId: existing.customerId,
        category: 'message',
        title: `New Message from ${auth.ownerWs.profile.fullName}`,
        body: body.slice(0, 140),
        targetTab: 'messages',
        relatedId: existing.bookingId || existing.listingId,
        read: false,
        createdAtIso: nowIso,
      });
    }

    ctx.saveStore();
    res.status(201).json({ message: msg, workspace: auth.ownerWs });
  });

  app.post('/api/owner/messages/:id/report', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const target = auth.ownerWs.messages.find((m) => m.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Message not found.' });
      return;
    }
    target.reported = true;
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'MESSAGE_REPORTED', `Reported message ${target.id}: ${String(req.body?.reason || 'Suspicious content').slice(0, 200)}`, target.id);
    ctx.saveStore();
    res.json({ workspace: auth.ownerWs });
  });

  // ── Owner Notifications ─────────────────────────────────────────────────
  app.post('/api/owner/notifications/read', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const targetId = req.body?.id ? String(req.body.id) : null;
    auth.ownerWs.notifications.forEach((n) => {
      if (!targetId || n.id === targetId) n.read = true;
    });
    ctx.saveStore();
    res.json({ notifications: auth.ownerWs.notifications, workspace: auth.ownerWs });
  });

  // ── Owner Verification Document Submission ──────────────────────────────
  app.post('/api/owner/verification/documents', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const title = String(req.body?.title || '').trim().slice(0, 120);
    const fileName = String(req.body?.fileName || '').trim().slice(0, 140);
    if (title.length < 3 || !fileName) {
      res.status(400).json({ error: 'Document title and file are required.' });
      return;
    }
    const category = ['identity', 'property_ownership', 'authorization', 'listing_proof', 'other'].includes(
      req.body?.category
    )
      ? req.body.category
      : 'other';

    const nowIso = new Date().toISOString();
    const docRecord: OwnerDocumentRecord = {
      id: `odoc-${crypto.randomBytes(4).toString('hex')}`,
      category,
      title,
      fileName,
      mimeType: String(req.body?.mimeType || 'application/pdf').slice(0, 80),
      sizeLabel: String(req.body?.sizeLabel || '320 KB').slice(0, 32),
      uploadedAtIso: nowIso,
      status: 'pending_review', // Always starts as Pending Review until admin approval
      listingId: req.body?.listingId ? String(req.body.listingId) : undefined,
    };

    auth.ownerWs.verificationDocs.unshift(docRecord);
    if (auth.ownerWs.profile.verificationStatus !== 'verified') {
      auth.ownerWs.profile.verificationStatus = 'pending_review';
      auth.ownerWs.profile.verificationNote =
        'Your documents have been received and are queued for Parksy Trust & Safety review.';
    }
    auth.ownerWs.notifications.unshift({
      id: `onoti-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: auth.ownerId,
      category: 'verification',
      title: 'Verification Document Submitted',
      body: `"${docRecord.title}" (${docRecord.fileName}) is now Pending Review.`,
      targetSection: 'verification',
      relatedId: docRecord.id,
      read: false,
      createdAtIso: nowIso,
    });
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'VERIFICATION_DOC_SUBMITTED', `Submitted "${docRecord.title}" (${docRecord.fileName}).`, docRecord.id);
    ctx.saveStore();
    res.status(201).json({ document: docRecord, workspace: auth.ownerWs });
  });

  // ── Owner Profile & Password ────────────────────────────────────────────
  app.put('/api/owner/profile', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const p = auth.ownerWs.profile;
    const body = req.body || {};

    if (typeof body.fullName === 'string' && body.fullName.trim().length >= 2) {
      p.fullName = body.fullName.trim().slice(0, 120);
      // Keep ownerName synchronized across listings and shared user profile
      auth.ownerWs.listings.forEach((l) => {
        l.ownerName = p.fullName;
      });
      const userWs = ctx.getDbState().workspaces[auth.ownerId];
      if (userWs) userWs.profile.fullName = p.fullName;
    }
    if (typeof body.phone === 'string') p.phone = body.phone.trim().slice(0, 32);
    if (typeof body.photoUrl === 'string') {
      const safe = sanitizePhotoUrl(body.photoUrl);
      p.photoUrl = safe || '';
    }
    if (typeof body.address === 'string') p.address = body.address.trim().slice(0, 240);
    if (typeof body.city === 'string') p.city = body.city.trim().slice(0, 80);
    if (typeof body.state === 'string') p.state = body.state.trim().slice(0, 80);
    if (typeof body.postalCode === 'string') p.postalCode = body.postalCode.trim().slice(0, 20);
    if (typeof body.businessName === 'string') p.businessName = body.businessName.trim().slice(0, 120);
    if (['INR', 'USD', 'GBP', 'EUR'].includes(body.currency)) p.currency = body.currency;
    if (typeof body.language === 'string' && body.language.trim()) p.language = body.language.trim().slice(0, 40);
    if (body.notificationPrefs && typeof body.notificationPrefs === 'object') {
      p.notificationPrefs = { ...p.notificationPrefs, ...body.notificationPrefs };
    }
    if (body.privacyPrefs && typeof body.privacyPrefs === 'object') {
      p.privacyPrefs = { ...p.privacyPrefs, ...body.privacyPrefs };
    }
    p.updatedAtIso = new Date().toISOString();
    ctx.saveStore();
    res.json({ profile: p, workspace: auth.ownerWs });
  });

  app.post('/api/owner/profile/password', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const state = ctx.getDbState();
    const account = Object.values(state.accounts).find((a) => a.userId === auth.ownerId);
    if (!account) {
      res.status(400).json({
        error: 'Password changes are managed by Google Account settings for Google Sign-In accounts.',
      });
      return;
    }
    const currentPassword = String(req.body?.currentPassword || '');
    const newPassword = String(req.body?.newPassword || '');
    if (!ctx.verifyPassword(currentPassword, account.passwordSalt, account.passwordHash)) {
      res.status(401).json({ error: 'Current password is incorrect.' });
      return;
    }
    if (newPassword.length < 6) {
      res.status(400).json({ error: 'New password must be at least 6 characters.' });
      return;
    }
    const newSalt = crypto.randomBytes(16).toString('hex');
    account.passwordSalt = newSalt;
    account.passwordHash = ctx.hashPassword(newPassword, newSalt);
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'PASSWORD_CHANGED', 'Updated account password.');
    ctx.saveStore();
    res.json({ ok: true });
  });

  // ── Team Members & Authorized Scanners (RBAC) ───────────────────────────
  app.post('/api/owner/staff', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const fullName = String(req.body?.fullName || '').trim().slice(0, 100);
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 140);
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    if (fullName.length < 2 || !email.includes('@')) {
      res.status(400).json({ error: 'Valid staff name and email address are required.' });
      return;
    }
    const ownedIds = new Set(auth.ownerWs.listings.map((l) => l.id));
    const assigned = (Array.isArray(req.body?.assignedListingIds) ? req.body.assignedListingIds : [])
      .map(String)
      .filter((id: string) => ownedIds.has(id));

    const staffMember: AuthorizedStaffMember = {
      id: `stf-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: auth.ownerId,
      fullName,
      email,
      phone,
      role: 'authorized_scanner',
      assignedListingIds: assigned.length > 0 ? assigned : Array.from(ownedIds),
      status: 'active',
      totalScans: 0,
      createdAtIso: new Date().toISOString(),
    };
    auth.ownerWs.staff.unshift(staffMember);
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'STAFF_ADDED', `Added authorized scanner ${fullName} (${email}).`, staffMember.id);
    ctx.saveStore();
    res.status(201).json({ staff: staffMember, workspace: auth.ownerWs });
  });

  app.patch('/api/owner/staff/:id', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const staff = auth.ownerWs.staff.find((s) => s.id === req.params.id);
    if (!staff) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    if (req.body?.status === 'active' || req.body?.status === 'suspended') {
      staff.status = req.body.status;
    }
    if (Array.isArray(req.body?.assignedListingIds)) {
      const ownedIds = new Set(auth.ownerWs.listings.map((l) => l.id));
      staff.assignedListingIds = req.body.assignedListingIds.map(String).filter((id: string) => ownedIds.has(id));
    }
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'STAFF_UPDATED', `Updated scanner ${staff.fullName} (status: ${staff.status}).`, staff.id);
    ctx.saveStore();
    res.json({ staff, workspace: auth.ownerWs });
  });

  app.delete('/api/owner/staff/:id', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const target = auth.ownerWs.staff.find((s) => s.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Staff member not found.' });
      return;
    }
    auth.ownerWs.staff = auth.ownerWs.staff.filter((s) => s.id !== req.params.id);
    appendAudit(auth.ownerWs, auth.ownerWs.profile.fullName, 'owner', 'STAFF_REMOVED', `Removed authorized scanner ${target.fullName}.`, target.id);
    ctx.saveStore();
    res.json({ workspace: auth.ownerWs });
  });

  // ── Owner Support Tickets & Disputes ────────────────────────────────────
  app.post('/api/owner/tickets', (req, res) => {
    const auth = requireOwnerAuth(req, res);
    if (!auth) return;
    const subject = String(req.body?.subject || '').trim().slice(0, 160);
    const description = String(req.body?.description || '').trim().slice(0, 1500);
    if (subject.length < 3 || description.length < 5) {
      res.status(400).json({ error: 'Provide a clear subject and detailed description.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const ticket: OwnerSupportTicket = {
      id: `OTKT-${Math.floor(10000 + Math.random() * 89999)}`,
      ownerId: auth.ownerId,
      bookingId: req.body?.bookingId ? String(req.body.bookingId) : undefined,
      listingId: req.body?.listingId ? String(req.body.listingId) : undefined,
      category: [
        'booking_dispute',
        'payout_billing',
        'verification_help',
        'customer_complaint',
        'listing_issue',
        'technical_support',
      ].includes(req.body?.category)
        ? req.body.category
        : 'technical_support',
      priority: req.body?.priority === 'urgent' ? 'urgent' : 'normal',
      subject,
      description,
      status: 'open',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    auth.ownerWs.tickets.unshift(ticket);
    ctx.saveStore();
    res.status(201).json({ ticket, workspace: auth.ownerWs });
  });
}
