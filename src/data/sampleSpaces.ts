import {
  haversineDistanceKm,
  type FacilityKey,
  type ParkingSpace,
  type ParkingType,
  type VehicleType,
} from '../lib/parkingLogic.ts';

export interface ListingReview {
  id: string;
  listingId: string;
  bookingId?: string;
  userId?: string;
  authorName: string;
  rating: number;
  safetyRating: number;
  accuracyRating: number;
  accessRating: number;
  comment: string;
  createdAtIso: string;
}

export interface DestinationPreset {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}

export const DEFAULT_CENTER = { lat: 12.9716, lng: 77.6101 };

export const DESTINATION_PRESETS: DestinationPreset[] = [
  {
    id: 'dest-indiranagar',
    label: 'Indiranagar 100ft Road',
    address: '100 Feet Road, Indiranagar, Bengaluru 560038',
    lat: 12.9784,
    lng: 77.6408,
  },
  {
    id: 'dest-mgroad',
    label: 'MG Road & Trinity',
    address: 'Mahatma Gandhi Road, Craig Park Layout, Bengaluru 560001',
    lat: 12.9756,
    lng: 77.6066,
  },
  {
    id: 'dest-koramangala',
    label: 'Koramangala 4th Block',
    address: '80 Feet Road, Koramangala 4th Block, Bengaluru 560034',
    lat: 12.9352,
    lng: 77.6245,
  },
  {
    id: 'dest-hsr',
    label: 'HSR Layout Sector 2',
    address: '27th Main Road, HSR Layout, Bengaluru 560102',
    lat: 12.9121,
    lng: 77.6446,
  },
];

function makeRelativeIso(daysFromNow: number, hour: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromNow);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

export const SAMPLE_PARKING_SPACES: ParkingSpace[] = [
  {
    id: 'bay-indiranagar-pergola',
    ownerId: 'owner-rohan',
    ownerName: 'Rohan Kulkarni',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 10 mins',
    title: 'Cedar Canopy Private Driveway — 100ft Road',
    parkingType: 'Private driveway',
    address: '14th Main, HAL 2nd Stage, Indiranagar, Bengaluru 560038',
    neighborhood: 'Indiranagar',
    city: 'Bengaluru',
    lat: 12.9769,
    lng: 77.6389,
    hourlyRate: 85,
    dailyRate: 520,
    overnightRate: 320,
    minDurationHours: 1,
    rating: 4.9,
    reviewCount: 64,
    maxLengthMeters: 5.1,
    maxWidthMeters: 2.3,
    maxHeightMeters: 2.4,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', 'Gated entrance', 'Lighting', '24/7 access', 'Secure access control'],
    photos: [
      '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
      '/src/assets/images/sedan_garage_entry_1795867266110.jpg',
      '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
    ],
    accessInstructions:
      'Pull up to the matte black sliding gate on 14th Main. Scan your Parksy QR at the side kiosk or tap the intercom button for instant verification.',
    entryExitRules:
      'Please keep speed under 10 km/h on the travertine driveway. Reverse parking recommended for easier exit.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival. 50% refund within 2 hours.',
    freeCancellationHoursBefore: 2,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [
      {
        startIso: makeRelativeIso(1, 14),
        endIso: makeRelativeIso(1, 17),
        reason: 'Owner scheduled reservation',
      },
    ],
  },
  {
    id: 'bay-trinity-ev-basement',
    ownerId: 'owner-ananya',
    ownerName: 'Ananya Deshmukh',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 15 mins',
    title: 'Trinity Enclave Basement Bay A-12 (EV Ready)',
    parkingType: 'Basement parking',
    address: 'Lavelle Enclave Basement B1, Near Trinity Metro, Bengaluru 560008',
    neighborhood: 'MG Road / Trinity',
    city: 'Bengaluru',
    lat: 12.9739,
    lng: 77.6174,
    hourlyRate: 110,
    dailyRate: 680,
    overnightRate: 420,
    minDurationHours: 1,
    rating: 4.8,
    reviewCount: 48,
    maxLengthMeters: 4.9,
    maxWidthMeters: 2.2,
    maxHeightMeters: 2.05,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV'],
    facilities: [
      'Covered',
      'EV charging',
      'CCTV',
      'Security guard',
      'Lighting',
      '24/7 access',
      'Secure access control',
    ],
    photos: [
      '/src/assets/images/parking_basement_ev_1795874124870.jpg',
      '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
    ],
    accessInstructions:
      'Enter Ramp B via Trinity Circle service lane. Show your active Parksy QR to the basement security desk to unlock barrier arm and Bay A-12 EV charger.',
    entryExitRules:
      'Strict 2.05m overhead clearance. No roof boxes or tall vans. Type-2 7.4kW charger included.',
    cancellationPolicy: 'Free cancellation up to 3 hours before arrival.',
    freeCancellationHoursBefore: 3,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [
      {
        startIso: makeRelativeIso(0, 21),
        endIso: makeRelativeIso(0, 23),
        reason: 'Maintenance window',
      },
    ],
  },
  {
    id: 'bay-ulsoor-courtyard',
    ownerId: 'owner-vikram',
    ownerName: 'Vikramaditya Nair',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 20 mins',
    title: 'Heritage Brick Gated Courtyard Bay',
    parkingType: 'Gated residential parking',
    address: 'Kensington Road, Ulsoor Lakefront, Bengaluru 560042',
    neighborhood: 'Ulsoor',
    city: 'Bengaluru',
    lat: 12.9818,
    lng: 77.6212,
    hourlyRate: 70,
    dailyRate: 440,
    overnightRate: 280,
    minDurationHours: 1,
    rating: 4.7,
    reviewCount: 31,
    maxLengthMeters: 4.6,
    maxWidthMeters: 2.0,
    maxHeightMeters: 2.8,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'Motorcycle'],
    facilities: ['Gated entrance', 'CCTV', 'Lighting', 'Secure access control'],
    photos: [
      '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
      '/src/assets/images/sedan_street_start_1795867266050.jpg',
    ],
    accessInstructions:
      'Archway iron gate on Kensington Lane opens automatically once your QR credential is validated on arrival.',
    entryExitRules:
      'Compact archway width (2.0m max) — ideal for hatchbacks, sedans, and motorcycles. Quiet hours after 10 PM.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [],
  },
  {
    id: 'bay-mgroad-deck',
    ownerId: 'owner-priya',
    ownerName: 'Priya Menon',
    ownerVerified: true,
    ownerResponseTime: 'Instant auto-access',
    title: 'Central Plaza Covered Bay — Level 2 Accessible',
    parkingType: 'Commercial parking',
    address: 'Residency Cross Road, Near MG Road Metro, Bengaluru 560025',
    neighborhood: 'MG Road',
    city: 'Bengaluru',
    lat: 12.9712,
    lng: 77.6048,
    hourlyRate: 95,
    dailyRate: 590,
    overnightRate: 360,
    minDurationHours: 1,
    rating: 4.85,
    reviewCount: 92,
    maxLengthMeters: 5.8,
    maxWidthMeters: 2.6,
    maxHeightMeters: 2.6,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Van', 'Motorcycle', 'Other'],
    facilities: [
      'Covered',
      'CCTV',
      'Security guard',
      'Lighting',
      '24/7 access',
      'Accessibility',
      'Secure access control',
    ],
    photos: [
      '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
      '/src/assets/images/parking_basement_ev_1795874124870.jpg',
    ],
    accessInstructions:
      'Scan your Parksy QR code at the Level 2 barrier gate. Follow overhead green lights to Bay C-04 next to the step-free elevator lobby.',
    entryExitRules:
      'Wide accessible bay fits SUVs and vans comfortably. 15-minute exit grace period included.',
    cancellationPolicy: 'Free cancellation up to 1 hour before arrival.',
    freeCancellationHoursBefore: 1,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [],
  },
  {
    id: 'bay-koramangala-garage',
    ownerId: 'owner-kabir',
    ownerName: 'Kabir Sharma',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 12 mins',
    title: 'Koramangala Private Enclosed Garage Bay 07',
    parkingType: 'Garage',
    address: '4th Block, Near Sony World Junction, Koramangala, Bengaluru 560034',
    neighborhood: 'Koramangala',
    city: 'Bengaluru',
    lat: 12.9378,
    lng: 77.6266,
    hourlyRate: 75,
    dailyRate: 460,
    overnightRate: 290,
    minDurationHours: 1,
    rating: 4.92,
    reviewCount: 77,
    maxLengthMeters: 5.0,
    maxWidthMeters: 2.25,
    maxHeightMeters: 2.15,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', 'Gated entrance', 'Lighting', '24/7 access'],
    photos: [
      '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
      '/src/assets/images/sedan_garage_entry_1795867266110.jpg',
      '/src/assets/images/sedan_street_cruise_1795867265753.jpg',
    ],
    accessInstructions:
      'Private roller-door garage next to House #18. Present your QR code to trigger the smart garage opener.',
    entryExitRules:
      'Close roller shutter via exit sensor loop when leaving. No washing or repairs inside garage.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [],
  },
  {
    id: 'bay-domlur-apartment',
    ownerId: 'owner-meera',
    ownerName: 'Meera Krishnan',
    ownerVerified: false,
    ownerResponseTime: 'Replies within 30 mins',
    title: 'Domlur Flyover Apartment Visitor Bay',
    parkingType: 'Apartment parking',
    address: '2nd Stage, Domlur Layout, Bengaluru 560071',
    neighborhood: 'Domlur',
    city: 'Bengaluru',
    lat: 12.9609,
    lng: 77.6387,
    hourlyRate: 55,
    dailyRate: 340,
    overnightRate: 210,
    minDurationHours: 2,
    rating: 4.4,
    reviewCount: 19,
    maxLengthMeters: 4.4,
    maxWidthMeters: 1.95,
    maxHeightMeters: 2.1,
    allowedVehicleTypes: ['Hatchback', 'Motorcycle'],
    facilities: ['Covered', 'Security guard', 'Lighting'],
    photos: [
      '/src/assets/images/sedan_street_cruise_1795867265753.jpg',
      '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
    ],
    accessInstructions:
      'Show your booking QR at the main apartment gate register. Park in Stilt Slot V-03.',
    entryExitRules:
      'Compact stilt slot — hatchbacks and motorcycles only. Minimum 2-hour booking.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [],
  },
  {
    id: 'bay-hsr-open',
    ownerId: 'owner-siddharth',
    ownerName: 'Siddharth Rao',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 15 mins',
    title: 'HSR 27th Main Gated Open Courtyard Lot',
    parkingType: 'Open parking',
    address: '27th Main Road, Sector 2, HSR Layout, Bengaluru 560102',
    neighborhood: 'HSR Layout',
    city: 'Bengaluru',
    lat: 12.9154,
    lng: 77.6419,
    hourlyRate: 50,
    dailyRate: 300,
    overnightRate: 190,
    minDurationHours: 1,
    rating: 4.6,
    reviewCount: 38,
    maxLengthMeters: 6.2,
    maxWidthMeters: 2.7,
    maxHeightMeters: 4.0,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Van', 'Motorcycle', 'Other'],
    facilities: ['Gated entrance', 'CCTV', 'Lighting', '24/7 access', 'Accessibility'],
    photos: [
      '/src/assets/images/sedan_street_start_1795867266050.jpg',
      '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
    ],
    accessInstructions:
      'Open-sky paved lot behind 27th Main commercial row. Scan QR at entry kiosk for boom barrier lift.',
    entryExitRules:
      'No height restrictions — ideal for large SUVs and vans. Please lock vehicle and do not leave valuables visible.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [],
  },
  {
    id: 'bay-lavelle-paused',
    ownerId: 'owner-dev',
    ownerName: 'Devika Sen',
    ownerVerified: true,
    ownerResponseTime: 'Paused by owner',
    title: 'Lavelle Road Private Villa Carport (Temporarily Unavailable)',
    parkingType: 'Private driveway',
    address: 'Walton Road, Off Lavelle Road, Bengaluru 560001',
    neighborhood: 'Lavelle Road',
    city: 'Bengaluru',
    lat: 12.9711,
    lng: 77.5991,
    hourlyRate: 120,
    dailyRate: 720,
    overnightRate: 450,
    minDurationHours: 1,
    rating: 4.95,
    reviewCount: 53,
    maxLengthMeters: 5.2,
    maxWidthMeters: 2.3,
    maxHeightMeters: 2.3,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV'],
    facilities: ['Covered', 'CCTV', 'Gated entrance', 'EV charging', 'Lighting'],
    photos: [
      '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
    ],
    accessInstructions: 'Currently paused by the property owner for private family use.',
    entryExitRules: 'Not accepting reservations until reopened by owner.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    isAvailable: false,
    isSampleListing: true,
    blockedWindows: [],
  },
];

export const INITIAL_LISTING_REVIEWS: ListingReview[] = [
  {
    id: 'rev-1',
    listingId: 'bay-indiranagar-pergola',
    authorName: 'Neha Verma',
    rating: 5,
    safetyRating: 5,
    accuracyRating: 5,
    accessRating: 5,
    comment:
      'Spotless shaded driveway right off 100ft Road. The QR gate reader opened immediately and my SUV fit with room to spare.',
    createdAtIso: '2026-11-18T11:30:00.000Z',
  },
  {
    id: 'rev-2',
    listingId: 'bay-indiranagar-pergola',
    authorName: 'Arjun Subramanian',
    rating: 5,
    safetyRating: 5,
    accuracyRating: 5,
    accessRating: 4.8,
    comment:
      'Saved me 25 minutes circling Indiranagar on a Friday evening. Super clear signage and bright warm lights.',
    createdAtIso: '2026-11-12T18:10:00.000Z',
  },
  {
    id: 'rev-3',
    listingId: 'bay-trinity-ev-basement',
    authorName: 'Karan Malhotra',
    rating: 4.8,
    safetyRating: 5,
    accuracyRating: 5,
    accessRating: 4.5,
    comment:
      '7.4kW wallbox worked smoothly for my Nexon EV. Guard at basement entry checked the QR in seconds.',
    createdAtIso: '2026-11-20T09:15:00.000Z',
  },
  {
    id: 'rev-4',
    listingId: 'bay-koramangala-garage',
    authorName: 'Shreya Iyengar',
    rating: 5,
    safetyRating: 5,
    accuracyRating: 5,
    accessRating: 5,
    comment:
      'Full enclosed roller-door garage gives total peace of mind for overnight parking in Koramangala.',
    createdAtIso: '2026-11-15T20:40:00.000Z',
  },
  {
    id: 'rev-5',
    listingId: 'bay-mgroad-deck',
    authorName: 'Ritesh Agarwal',
    rating: 4.9,
    safetyRating: 4.9,
    accuracyRating: 5,
    accessRating: 4.9,
    comment:
      'Wide accessible bay right next to the lift. Easily accommodated our 7-seater SUV without squeezing.',
    createdAtIso: '2026-11-22T14:20:00.000Z',
  },
];

// ── Deterministic Location-Aware Parking Generator (14+ spots at any location) ──

interface DynamicSpotTemplate {
  titleSuffix: string;
  streetHint: string;
  ownerId: string;
  ownerName: string;
  ownerVerified: boolean;
  ownerResponseTime: string;
  parkingType: ParkingType;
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
  radiusMeters: number;
  bearingDeg: number;
}

const DYNAMIC_SPOT_TEMPLATES: DynamicSpotTemplate[] = [
  {
    titleSuffix: 'Cedar Canopy Private Driveway',
    streetHint: '1st Cross Lane',
    ownerId: 'owner-dyn-01',
    ownerName: 'Rohan Kulkarni',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 10 mins',
    parkingType: 'Private driveway',
    hourlyRate: 75,
    dailyRate: 460,
    overnightRate: 290,
    minDurationHours: 1,
    rating: 4.9,
    reviewCount: 62,
    maxLengthMeters: 5.1,
    maxWidthMeters: 2.3,
    maxHeightMeters: 2.4,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', 'Gated entrance', 'Lighting', '24/7 access'],
    photos: [
      '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
      '/src/assets/images/sedan_garage_entry_1795867266110.jpg',
    ],
    accessInstructions:
      'Pull up to the matte black sliding gate and scan your Parksy QR code at the side kiosk for automatic gate entry.',
    entryExitRules: 'Maintain speed under 10 km/h inside the residential driveway.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 260,
    bearingDeg: 20,
  },
  {
    titleSuffix: 'EV Ready Basement Bay B1',
    streetHint: 'Central Plaza Approach',
    ownerId: 'owner-dyn-02',
    ownerName: 'Ananya Deshmukh',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 15 mins',
    parkingType: 'Basement parking',
    hourlyRate: 95,
    dailyRate: 590,
    overnightRate: 360,
    minDurationHours: 1,
    rating: 4.85,
    reviewCount: 51,
    maxLengthMeters: 5.0,
    maxWidthMeters: 2.25,
    maxHeightMeters: 2.1,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'EV charging', 'CCTV', 'Security guard', 'Lighting', '24/7 access'],
    photos: [
      '/src/assets/images/parking_basement_ev_1795874124870.jpg',
      '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
    ],
    accessInstructions:
      'Enter via Ramp B and present your Parksy QR pass to the basement security desk for barrier unlock and 7.4kW EV bay access.',
    entryExitRules: '2.1m overhead clearance. Type-2 AC charging cable included.',
    cancellationPolicy: 'Free cancellation up to 3 hours before arrival.',
    freeCancellationHoursBefore: 3,
    radiusMeters: 340,
    bearingDeg: 82,
  },
  {
    titleSuffix: 'Heritage Gated Courtyard Bay',
    streetHint: 'Parkview Road',
    ownerId: 'owner-dyn-03',
    ownerName: 'Vikramaditya Nair',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 15 mins',
    parkingType: 'Gated residential parking',
    hourlyRate: 65,
    dailyRate: 410,
    overnightRate: 260,
    minDurationHours: 1,
    rating: 4.75,
    reviewCount: 38,
    maxLengthMeters: 4.9,
    maxWidthMeters: 2.15,
    maxHeightMeters: 2.8,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Gated entrance', 'CCTV', 'Lighting', 'Secure access control'],
    photos: [
      '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
      '/src/assets/images/sedan_street_start_1795867266050.jpg',
    ],
    accessInstructions:
      'Scan your active QR credential at the front iron archway reader to trigger the automated sliding gate.',
    entryExitRules: 'Please park inside painted Bay #2 and respect quiet hours after 10 PM.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 310,
    bearingDeg: 145,
  },
  {
    titleSuffix: 'Central Deck Covered Accessible Bay',
    streetHint: 'Main Avenue Level 2',
    ownerId: 'owner-dyn-04',
    ownerName: 'Priya Menon',
    ownerVerified: true,
    ownerResponseTime: 'Instant auto-access',
    parkingType: 'Commercial parking',
    hourlyRate: 90,
    dailyRate: 560,
    overnightRate: 340,
    minDurationHours: 1,
    rating: 4.88,
    reviewCount: 89,
    maxLengthMeters: 5.8,
    maxWidthMeters: 2.6,
    maxHeightMeters: 2.6,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Van', 'Motorcycle', 'Other'],
    facilities: [
      'Covered',
      'CCTV',
      'Security guard',
      'Lighting',
      '24/7 access',
      'Accessibility',
      'Secure access control',
    ],
    photos: [
      '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
      '/src/assets/images/parking_basement_ev_1795874124870.jpg',
    ],
    accessInstructions:
      'Scan QR at Level 2 boom barrier and follow green overhead bay indicators to Wide Bay C-04 near the step-free elevator.',
    entryExitRules: 'Fits SUVs and vans comfortably. Includes 15-minute exit grace period.',
    cancellationPolicy: 'Free cancellation up to 1 hour before arrival.',
    freeCancellationHoursBefore: 1,
    radiusMeters: 390,
    bearingDeg: 205,
  },
  {
    titleSuffix: 'Private Enclosed Roller-Door Garage',
    streetHint: '3rd Main Residential Lane',
    ownerId: 'owner-dyn-05',
    ownerName: 'Kabir Sharma',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 12 mins',
    parkingType: 'Garage',
    hourlyRate: 80,
    dailyRate: 490,
    overnightRate: 310,
    minDurationHours: 1,
    rating: 4.92,
    reviewCount: 74,
    maxLengthMeters: 5.0,
    maxWidthMeters: 2.25,
    maxHeightMeters: 2.2,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', 'Gated entrance', 'Lighting', '24/7 access'],
    photos: [
      '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
      '/src/assets/images/sedan_garage_entry_1795867266110.jpg',
    ],
    accessInstructions:
      'Enclosed garage bay beside Gate #18. Scan your Parksy QR code on the wall panel to raise the roller shutter.',
    entryExitRules: 'Roller door auto-closes 45 seconds after exit. No vehicle washing inside.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 360,
    bearingDeg: 268,
  },
  {
    titleSuffix: 'Shaded Apartment Stilt Bay V-05',
    streetHint: 'Residency Enclave',
    ownerId: 'owner-dyn-06',
    ownerName: 'Meera Krishnan',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 20 mins',
    parkingType: 'Apartment parking',
    hourlyRate: 55,
    dailyRate: 350,
    overnightRate: 220,
    minDurationHours: 1,
    rating: 4.65,
    reviewCount: 41,
    maxLengthMeters: 4.85,
    maxWidthMeters: 2.15,
    maxHeightMeters: 2.15,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'Security guard', 'Lighting', 'Gated entrance'],
    photos: [
      '/src/assets/images/sedan_street_cruise_1795867265753.jpg',
      '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
    ],
    accessInstructions:
      'Show your booking QR at the main apartment security cabin and proceed straight to shaded Stilt Bay V-05.',
    entryExitRules: 'Follow directional arrows inside the stilt floor.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 420,
    bearingDeg: 325,
  },
  {
    titleSuffix: 'Open Gated Courtyard Lot (SUV & Van)',
    streetHint: 'South Market Link Road',
    ownerId: 'owner-dyn-07',
    ownerName: 'Siddharth Rao',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 15 mins',
    parkingType: 'Open parking',
    hourlyRate: 50,
    dailyRate: 310,
    overnightRate: 195,
    minDurationHours: 1,
    rating: 4.6,
    reviewCount: 45,
    maxLengthMeters: 6.2,
    maxWidthMeters: 2.7,
    maxHeightMeters: 4.0,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Van', 'Motorcycle', 'Other'],
    facilities: ['Gated entrance', 'CCTV', 'Lighting', '24/7 access', 'Accessibility'],
    photos: [
      '/src/assets/images/sedan_street_start_1795867266050.jpg',
      '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
    ],
    accessInstructions:
      'Paved open-sky gated lot with boom barrier. Scan your Parksy QR at the automated entry bollard.',
    entryExitRules: 'No height restrictions — ideal for large SUVs, roof carriers, and vans.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 590,
    bearingDeg: 52,
  },
  {
    titleSuffix: 'Executive Tower Covered Bay A-09',
    streetHint: 'Business District Annex',
    ownerId: 'owner-dyn-08',
    ownerName: 'Arvind Subramanian',
    ownerVerified: true,
    ownerResponseTime: 'Instant auto-access',
    parkingType: 'Commercial parking',
    hourlyRate: 105,
    dailyRate: 640,
    overnightRate: 390,
    minDurationHours: 1,
    rating: 4.91,
    reviewCount: 108,
    maxLengthMeters: 5.4,
    maxWidthMeters: 2.4,
    maxHeightMeters: 2.35,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Van', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', 'Security guard', 'EV charging', '24/7 access', 'Lighting'],
    photos: [
      '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
      '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
    ],
    accessInstructions:
      'Enter through East Gate barcode reader using your Parksy QR pass. Bay A-09 is 20m ahead on the right.',
    entryExitRules: '24/7 patrolled multi-level deck with dedicated CCTV per aisle.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 640,
    bearingDeg: 114,
  },
  {
    titleSuffix: 'Oakwood Villa Shaded Carport',
    streetHint: 'Garden Terrace Street',
    ownerId: 'owner-dyn-09',
    ownerName: 'Nandini Bhat',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 10 mins',
    parkingType: 'Private driveway',
    hourlyRate: 85,
    dailyRate: 510,
    overnightRate: 320,
    minDurationHours: 1,
    rating: 4.94,
    reviewCount: 57,
    maxLengthMeters: 5.2,
    maxWidthMeters: 2.35,
    maxHeightMeters: 2.5,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'Gated entrance', 'CCTV', 'Lighting', 'Secure access control'],
    photos: [
      '/src/assets/images/parking_covered_driveway_1795874124991.jpg',
      '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
    ],
    accessInstructions:
      'Private paved carport behind wooden perimeter gate. Tap your QR pass on the smart lock scanner.',
    entryExitRules: 'Reverse-in parking preferred for quick street exit.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 690,
    bearingDeg: 174,
  },
  {
    titleSuffix: 'Metro-Link Smart Barrier Bay M-14',
    streetHint: 'Station Approach Road',
    ownerId: 'owner-dyn-10',
    ownerName: 'Pranav Joshi',
    ownerVerified: true,
    ownerResponseTime: 'Instant auto-access',
    parkingType: 'Basement parking',
    hourlyRate: 70,
    dailyRate: 430,
    overnightRate: 270,
    minDurationHours: 1,
    rating: 4.78,
    reviewCount: 83,
    maxLengthMeters: 5.0,
    maxWidthMeters: 2.2,
    maxHeightMeters: 2.15,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', '24/7 access', 'Lighting', 'Secure access control'],
    photos: [
      '/src/assets/images/parking_basement_ev_1795874124870.jpg',
      '/src/assets/images/sedan_garage_entry_1795867266110.jpg',
    ],
    accessInstructions:
      'Automated barrier lane right off Station Approach Road. Scan Parksy QR at kiosk to lift arm.',
    entryExitRules: 'Brightly lit commuter basement with direct footpath to transit stops.',
    cancellationPolicy: 'Free cancellation up to 1 hour before arrival.',
    freeCancellationHoursBefore: 1,
    radiusMeters: 740,
    bearingDeg: 236,
  },
  {
    titleSuffix: 'Greenway Residence Guarded Bay',
    streetHint: '5th Cross Avenue',
    ownerId: 'owner-dyn-11',
    ownerName: 'Shruti Deshpande',
    ownerVerified: false,
    ownerResponseTime: 'Replies within 25 mins',
    parkingType: 'Gated residential parking',
    hourlyRate: 60,
    dailyRate: 370,
    overnightRate: 235,
    minDurationHours: 1,
    rating: 4.55,
    reviewCount: 24,
    maxLengthMeters: 4.9,
    maxWidthMeters: 2.15,
    maxHeightMeters: 2.4,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle'],
    facilities: ['Gated entrance', 'Security guard', 'Lighting'],
    photos: [
      '/src/assets/images/parking_gated_courtyard_1795874126492.jpg',
      '/src/assets/images/sedan_street_cruise_1795867265753.jpg',
    ],
    accessInstructions:
      'Present your Parksy booking QR to the residential security guard at Gate 1 for Bay G-03.',
    entryExitRules: 'Quiet residential block; no honking inside premises.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 780,
    bearingDeg: 296,
  },
  {
    titleSuffix: 'Compact City Hatchback & Bike Stilt',
    streetHint: 'Arcade Lane',
    ownerId: 'owner-dyn-12',
    ownerName: 'Deepak Verma',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 15 mins',
    parkingType: 'Apartment parking',
    hourlyRate: 50,
    dailyRate: 300,
    overnightRate: 190,
    minDurationHours: 1,
    rating: 4.62,
    reviewCount: 33,
    maxLengthMeters: 4.65,
    maxWidthMeters: 2.05,
    maxHeightMeters: 2.1,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'Motorcycle'],
    facilities: ['Covered', 'CCTV', 'Lighting', 'Security guard'],
    photos: [
      '/src/assets/images/sedan_street_cruise_1795867265753.jpg',
      '/src/assets/images/sedan_garage_entry_1795867266110.jpg',
    ],
    accessInstructions:
      'Enter Arcade Heights basement gate and display QR pass to security attendant for Bay S-11.',
    entryExitRules: 'Compact stilt bay — ideal for hatchbacks, compact sedans, and two-wheelers.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 830,
    bearingDeg: 356,
  },
  {
    titleSuffix: 'Civic Plaza EV & Fast-Access Garage',
    streetHint: 'East Boulevard',
    ownerId: 'owner-dyn-13',
    ownerName: 'Karan Malhotra',
    ownerVerified: true,
    ownerResponseTime: 'Instant auto-access',
    parkingType: 'Garage',
    hourlyRate: 115,
    dailyRate: 690,
    overnightRate: 410,
    minDurationHours: 1,
    rating: 4.95,
    reviewCount: 96,
    maxLengthMeters: 5.3,
    maxWidthMeters: 2.35,
    maxHeightMeters: 2.3,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Van', 'Motorcycle'],
    facilities: ['Covered', 'EV charging', 'CCTV', 'Gated entrance', '24/7 access', 'Lighting'],
    photos: [
      '/src/assets/images/sedan_garage_parked_1795867266750.jpg',
      '/src/assets/images/parking_basement_ev_1795874124870.jpg',
    ],
    accessInstructions:
      'Private twin-bay garage off East Boulevard. Scan your Parksy QR at the illuminated entry terminal.',
    entryExitRules: 'Includes 11kW EV charger and motion-activated CCTV coverage.',
    cancellationPolicy: 'Free cancellation up to 3 hours before arrival.',
    freeCancellationHoursBefore: 3,
    radiusMeters: 1120,
    bearingDeg: 95,
  },
  {
    titleSuffix: 'Westside Park Courtyard Long-Stay Bay',
    streetHint: 'West Circle Road',
    ownerId: 'owner-dyn-14',
    ownerName: 'Aarti Kulkarni',
    ownerVerified: true,
    ownerResponseTime: 'Replies within 12 mins',
    parkingType: 'Open parking',
    hourlyRate: 60,
    dailyRate: 360,
    overnightRate: 230,
    minDurationHours: 1,
    rating: 4.72,
    reviewCount: 49,
    maxLengthMeters: 6.0,
    maxWidthMeters: 2.6,
    maxHeightMeters: 3.8,
    allowedVehicleTypes: ['Hatchback', 'Sedan', 'SUV', 'Van', 'Motorcycle', 'Other'],
    facilities: ['Gated entrance', 'CCTV', 'Lighting', '24/7 access', 'Accessibility'],
    photos: [
      '/src/assets/images/sedan_street_start_1795867266050.jpg',
      '/src/assets/images/parking_commercial_covered_1795874126597.jpg',
    ],
    accessInstructions:
      'Drive through West Circle gated lot entrance and scan your QR credential at the exit/entry reader.',
    entryExitRules: 'Great for full-day or overnight parking with wide turning radius.',
    cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
    freeCancellationHoursBefore: 2,
    radiusMeters: 1280,
    bearingDeg: 275,
  },
];

function formatCoordToken(val: number): string {
  const scaled = Math.round(val * 10000);
  return scaled < 0 ? `m${Math.abs(scaled)}` : `${scaled}`;
}

function parseCoordToken(token: string): number | null {
  const isNeg = token.startsWith('m');
  const numStr = isNeg ? token.slice(1) : token;
  if (!/^\d+$/.test(numStr)) return null;
  const num = Number(numStr) / 10000;
  return isNeg ? -num : num;
}

export function encodeDynamicListingId(lat: number, lng: number, slotIndex: number): string {
  const idx = String(slotIndex).padStart(2, '0');
  return `dyn_${formatCoordToken(lat)}_${formatCoordToken(lng)}_${idx}`;
}

function extractAreaPrefix(label?: string, address?: string): { area: string; city: string } {
  const raw = (label || '').trim();
  const cleanLabel =
    raw && !raw.toLowerCase().startsWith('dropped pin') && raw.toLowerCase() !== 'my current location'
      ? raw.split(',')[0].trim()
      : '';
  const addrParts = (address || '')
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  const area = cleanLabel || addrParts[0] || 'Central District';
  const city = addrParts.length >= 2 ? addrParts[addrParts.length - 1] : area;
  return {
    area: area.slice(0, 42),
    city: city.slice(0, 42),
  };
}

function buildDynamicParkingSpace(
  baseLat: number,
  baseLng: number,
  slotIndex: number,
  label?: string,
  address?: string
): ParkingSpace {
  const tpl = DYNAMIC_SPOT_TEMPLATES[slotIndex % DYNAMIC_SPOT_TEMPLATES.length];
  // Deterministic subtle angle jitter based on location hash so pins look organic per city
  const locHash = Math.abs(Math.round(baseLat * 1000) * 31 + Math.round(baseLng * 1000) * 17);
  const angleRad = (((tpl.bearingDeg + (locHash % 23)) % 360) * Math.PI) / 180;
  const northMeters = Math.cos(angleRad) * tpl.radiusMeters;
  const eastMeters = Math.sin(angleRad) * tpl.radiusMeters;
  const cosLat = Math.max(0.15, Math.cos((baseLat * Math.PI) / 180));
  const lat = Number((baseLat + northMeters / 111320).toFixed(5));
  const lng = Number((baseLng + eastMeters / (111320 * cosLat)).toFixed(5));

  const { area, city } = extractAreaPrefix(label, address);
  const id = encodeDynamicListingId(baseLat, baseLng, slotIndex);

  return {
    id,
    ownerId: tpl.ownerId,
    ownerName: tpl.ownerName,
    ownerVerified: tpl.ownerVerified,
    ownerResponseTime: tpl.ownerResponseTime,
    title: `${area} — ${tpl.titleSuffix}`,
    parkingType: tpl.parkingType,
    address: `${tpl.streetHint}, ${area}${city && city !== area ? `, ${city}` : ''}`,
    neighborhood: area,
    city,
    lat,
    lng,
    hourlyRate: tpl.hourlyRate,
    dailyRate: tpl.dailyRate,
    overnightRate: tpl.overnightRate,
    minDurationHours: tpl.minDurationHours,
    rating: tpl.rating,
    reviewCount: tpl.reviewCount,
    maxLengthMeters: tpl.maxLengthMeters,
    maxWidthMeters: tpl.maxWidthMeters,
    maxHeightMeters: tpl.maxHeightMeters,
    allowedVehicleTypes: [...tpl.allowedVehicleTypes],
    facilities: [...tpl.facilities],
    photos: [...tpl.photos],
    accessInstructions: tpl.accessInstructions,
    entryExitRules: tpl.entryExitRules,
    cancellationPolicy: tpl.cancellationPolicy,
    freeCancellationHoursBefore: tpl.freeCancellationHoursBefore,
    isAvailable: true,
    isSampleListing: true,
    blockedWindows: [],
  };
}

/**
 * Guarantees at least `minCount` (default 14) parking spaces around ANY coordinates on Earth,
 * with at least 12 within 1 km so every radius option (1km, 3km, 5km, 10km) is richly populated.
 * Preserves nearby curated Bengaluru listings while preventing overlapping pin coordinates.
 */
export function getParkingSpacesForLocation(
  center: { lat: number; lng: number; label?: string; address?: string },
  minCount = 14
): ParkingSpace[] {
  const qLat = Number(center.lat.toFixed(4));
  const qLng = Number(center.lng.toFixed(4));

  // Include nearby curated spaces (within 8 km) first
  const curatedNearby = SAMPLE_PARKING_SPACES.filter(
    (s) => haversineDistanceKm(qLat, qLng, s.lat, s.lng) <= 8
  );

  const result: ParkingSpace[] = [...curatedNearby];
  const targetCount = Math.max(minCount, DYNAMIC_SPOT_TEMPLATES.length);

  for (let i = 0; i < DYNAMIC_SPOT_TEMPLATES.length; i += 1) {
    const candidate = buildDynamicParkingSpace(qLat, qLng, i, center.label, center.address);
    // Avoid stacking a generated marker directly on top of a curated marker (< 150m)
    const overlapsExisting = result.some(
      (existing) => haversineDistanceKm(existing.lat, existing.lng, candidate.lat, candidate.lng) < 0.15
    );
    if (!overlapsExisting) {
      result.push(candidate);
    } else if (result.filter((s) => s.isAvailable).length < targetCount) {
      // Shift slightly outward by +180m along same bearing to keep all 14 spots clean & unstacked
      const shiftedLat = Number((candidate.lat + 0.0016).toFixed(5));
      const shiftedLng = Number((candidate.lng + 0.0016).toFixed(5));
      result.push({ ...candidate, lat: shiftedLat, lng: shiftedLng });
    }
  }

  return result;
}

/**
 * Authoritatively resolves either a static curated listing ID or a deterministic dynamic ID
 * (`dyn_<latE4>_<lngE4>_<slotIndex>`). Used identically on client and server so checkout
 * pricing, extensions, cancellations, and saved spaces never trust client-submitted rates.
 */
export function resolveParkingSpaceById(
  id: string,
  areaLabel?: string
): ParkingSpace | undefined {
  const curated = SAMPLE_PARKING_SPACES.find((s) => s.id === id);
  if (curated) return curated;

  const match = /^dyn_(m?\d+)_(m?\d+)_(\d{2})$/.exec(id);
  if (!match) return undefined;

  const lat = parseCoordToken(match[1]);
  const lng = parseCoordToken(match[2]);
  const slotIndex = Number(match[3]);
  if (
    lat === null ||
    lng === null ||
    lat < -90 ||
    lat > 90 ||
    lng < -180 ||
    lng > 180 ||
    !Number.isInteger(slotIndex) ||
    slotIndex < 0 ||
    slotIndex >= DYNAMIC_SPOT_TEMPLATES.length
  ) {
    return undefined;
  }

  return buildDynamicParkingSpace(lat, lng, slotIndex, areaLabel || 'Local Area', areaLabel || '');
}
