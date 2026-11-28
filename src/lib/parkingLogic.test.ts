import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBookingIcs,
  calculateBillingBreakdown,
  calculateCancellationRefund,
  checkVehicleCompatibility,
  doWindowsOverlap,
  filterAndSortSpaces,
  haversineDistanceKm,
  isSpaceAvailableForWindow,
  validateBookingWindow,
  type ParkingSpace,
  type VehicleSpec,
} from './parkingLogic';
import {
  getParkingSpacesForLocation,
  resolveParkingSpaceById,
} from '../data/sampleSpaces';
import {
  buildFallbackRouteGuidance,
  decodeEncodedPolyline,
  formatRouteDuration,
  formatStepDistance,
  getPrototypePaymentDelayMs,
  parseGoogleDurationSeconds,
} from './routeUtils';

const sampleSpace: ParkingSpace = {
  id: 'bay-1',
  ownerId: 'owner-1',
  ownerName: 'Rohan Kulkarni',
  ownerVerified: true,
  ownerResponseTime: 'Usually replies in 10 min',
  title: 'Indiranagar Covered Pergola Bay',
  parkingType: 'Private driveway',
  address: '100 Feet Road, Indiranagar, Bengaluru',
  neighborhood: 'Indiranagar',
  city: 'Bengaluru',
  lat: 12.9784,
  lng: 77.6408,
  hourlyRate: 80,
  dailyRate: 480,
  overnightRate: 300,
  minDurationHours: 1,
  rating: 4.9,
  reviewCount: 42,
  maxLengthMeters: 4.7,
  maxWidthMeters: 2.1,
  maxHeightMeters: 2.0,
  allowedVehicleTypes: ['Hatchback', 'Sedan', 'Motorcycle'],
  facilities: ['Covered', 'CCTV', 'Gated entrance', 'Lighting'],
  photos: ['/src/assets/images/parking_covered_driveway_1795874124991.jpg'],
  accessInstructions: 'Scan QR at smart gate reader.',
  entryExitRules: 'Drive slowly inside residential lane.',
  cancellationPolicy: 'Free cancellation up to 2 hours before arrival.',
  freeCancellationHoursBefore: 2,
  isAvailable: true,
  isSampleListing: true,
  blockedWindows: [
    {
      startIso: '2026-12-01T14:00:00.000Z',
      endIso: '2026-12-01T16:00:00.000Z',
      reason: 'Owner personal use',
    },
  ],
};

const sedan: VehicleSpec = {
  id: 'veh-1',
  nickname: 'Daily City Sedan',
  vehicleType: 'Sedan',
  brand: 'Honda',
  model: 'City',
  plateNumber: 'KA 01 MJ 4821',
  color: 'Silver',
  lengthMeters: 4.5,
  widthMeters: 1.75,
  heightMeters: 1.5,
  isDefault: true,
};

const largeVan: VehicleSpec = {
  id: 'veh-2',
  nickname: 'Tall Utility Van',
  vehicleType: 'Van',
  brand: 'Mercedes',
  model: 'Sprinter',
  plateNumber: 'KA 05 AB 9900',
  color: 'White',
  lengthMeters: 5.9,
  widthMeters: 2.2,
  heightMeters: 2.5,
  isDefault: false,
};

test('checkVehicleCompatibility approves fitting vehicle and rejects oversized/disallowed vehicle', () => {
  const ok = checkVehicleCompatibility(sedan, sampleSpace);
  assert.equal(ok.compatible, true);
  assert.equal(ok.reasons.length, 0);

  const bad = checkVehicleCompatibility(largeVan, sampleSpace);
  assert.equal(bad.compatible, false);
  assert.ok(bad.reasons.length >= 3);
});

test('validateBookingWindow rejects past arrival, inverted range, and under-minimum duration', () => {
  const now = Date.parse('2026-12-01T10:00:00.000Z');
  assert.equal(
    validateBookingWindow('2026-12-01T08:00:00.000Z', '2026-12-01T11:00:00.000Z', 1, now).valid,
    false
  );
  assert.equal(
    validateBookingWindow('2026-12-01T12:00:00.000Z', '2026-12-01T11:00:00.000Z', 1, now).valid,
    false
  );
  assert.equal(
    validateBookingWindow('2026-12-01T12:00:00.000Z', '2026-12-01T12:30:00.000Z', 1, now).valid,
    false
  );
  const valid = validateBookingWindow('2026-12-01T12:00:00.000Z', '2026-12-01T15:00:00.000Z', 1, now);
  assert.equal(valid.valid, true);
  assert.equal(valid.durationHours, 3);
});

test('doWindowsOverlap and isSpaceAvailableForWindow block conflicts and allow adjacent slots', () => {
  assert.equal(
    doWindowsOverlap(
      '2026-12-01T13:00:00.000Z',
      '2026-12-01T15:00:00.000Z',
      '2026-12-01T14:00:00.000Z',
      '2026-12-01T16:00:00.000Z'
    ),
    true
  );
  assert.equal(
    doWindowsOverlap(
      '2026-12-01T12:00:00.000Z',
      '2026-12-01T14:00:00.000Z',
      '2026-12-01T14:00:00.000Z',
      '2026-12-01T16:00:00.000Z'
    ),
    false
  );
  assert.equal(
    isSpaceAvailableForWindow(sampleSpace, '2026-12-01T14:30:00.000Z', '2026-12-01T15:30:00.000Z'),
    false
  );
  assert.equal(
    isSpaceAvailableForWindow(sampleSpace, '2026-12-01T16:00:00.000Z', '2026-12-01T18:00:00.000Z'),
    true
  );
});

test('calculateBillingBreakdown computes hourly, daily cap, and promo discounts accurately', () => {
  const hourly = calculateBillingBreakdown(
    sampleSpace,
    '2026-12-01T10:00:00.000Z',
    '2026-12-01T13:00:00.000Z',
    'PARKSY10'
  );
  assert.equal(hourly.rateMode, 'hourly');
  assert.equal(hourly.parkingCharge, 240);
  assert.equal(hourly.discountAmount, 24);
  assert.equal(hourly.promoApplied, 'PARKSY10');
  assert.equal(hourly.totalAmount, hourly.parkingCharge + hourly.platformFee - hourly.discountAmount + hourly.taxAmount);

  const daily = calculateBillingBreakdown(
    sampleSpace,
    '2026-12-01T08:00:00.000Z',
    '2026-12-01T20:00:00.000Z'
  );
  assert.equal(daily.rateMode, 'daily');
  assert.equal(daily.parkingCharge, 480);
});

test('calculateCancellationRefund applies full, partial, and zero refund rules', () => {
  const start = '2026-12-01T16:00:00.000Z';
  const full = calculateCancellationRefund(300, start, 2, Date.parse('2026-12-01T12:00:00.000Z'));
  assert.equal(full.refundAmount, 300);
  assert.equal(full.refundStatus, 'refunded');

  const partial = calculateCancellationRefund(300, start, 2, Date.parse('2026-12-01T15:00:00.000Z'));
  assert.equal(partial.refundAmount, 150);
  assert.equal(partial.refundStatus, 'partially_refunded');

  const late = calculateCancellationRefund(300, start, 2, Date.parse('2026-12-01T16:30:00.000Z'));
  assert.equal(late.refundAmount, 0);
});

test('haversineDistanceKm, filterAndSortSpaces, and buildBookingIcs behave deterministically', () => {
  const d = haversineDistanceKm(12.9784, 77.6408, 12.9716, 77.5946);
  assert.ok(d > 4 && d < 6);

  const results = filterAndSortSpaces(
    [sampleSpace],
    {
      destinationLat: 12.9784,
      destinationLng: 77.6408,
      radiusKm: 5,
      startIso: '2026-12-01T16:00:00.000Z',
      endIso: '2026-12-01T18:00:00.000Z',
      maxHourlyRate: 100,
      parkingTypes: ['Private driveway'],
      facilities: ['Covered', 'CCTV'],
      minRating: 4.5,
      onlyVerified: true,
      onlyAvailableNow: true,
      onlyCompatible: true,
      sortBy: 'nearest',
      queryText: 'indiranagar',
    },
    sedan
  );
  assert.equal(results.length, 1);

  const ics = buildBookingIcs({
    id: 'PK-1001',
    listingTitle: sampleSpace.title,
    listingAddress: sampleSpace.address,
    startIso: '2026-12-01T16:00:00.000Z',
    endIso: '2026-12-01T18:00:00.000Z',
    vehiclePlate: sedan.plateNumber,
  });
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /PK-1001@parksy\.app/);
});

test('getParkingSpacesForLocation guarantees at least 14 spots (12+ within 1km) for any searched location and resolves IDs deterministically', () => {
  const cities = [
    { label: 'Indiranagar 100ft Road', address: '100 Feet Road, Indiranagar, Bengaluru', lat: 12.9784, lng: 77.6408 },
    { label: 'Connaught Place', address: 'Connaught Place, New Delhi', lat: 28.6315, lng: 77.2167 },
    { label: 'Bandra West', address: 'Bandra West, Mumbai', lat: 19.0596, lng: 72.8295 },
    { label: 'Times Square', address: 'Manhattan, New York, USA', lat: 40.758, lng: -73.9855 },
  ];

  for (const loc of cities) {
    const spots = getParkingSpacesForLocation(loc, 14);
    const available = spots.filter((s) => s.isAvailable);
    assert.ok(available.length >= 14, `${loc.label} should have >= 14 available spots, got ${available.length}`);

    const within1Km = available.filter(
      (s) => haversineDistanceKm(loc.lat, loc.lng, s.lat, s.lng) <= 1.0
    );
    assert.ok(within1Km.length >= 12, `${loc.label} should have >= 12 spots within 1 km, got ${within1Km.length}`);

    const uniqueIds = new Set(spots.map((s) => s.id));
    assert.equal(uniqueIds.size, spots.length, `${loc.label} should have unique listing IDs`);

    for (const spot of spots) {
      const resolved = resolveParkingSpaceById(spot.id, loc.label);
      assert.ok(resolved, `Should deterministically resolve ${spot.id}`);
      assert.equal(resolved.hourlyRate, spot.hourlyRate);
      assert.equal(resolved.dailyRate, spot.dailyRate);
      assert.match(spot.id, /^[a-zA-Z0-9_-]{3,128}$/);
    }
  }
});

test('getPrototypePaymentDelayMs always stays strictly within 3000ms to 5000ms', () => {
  assert.equal(getPrototypePaymentDelayMs(0), 3000);
  assert.equal(getPrototypePaymentDelayMs(0.5), 4000);
  assert.equal(getPrototypePaymentDelayMs(1), 5000);
  assert.equal(getPrototypePaymentDelayMs(-0.4), 3000);
  assert.equal(getPrototypePaymentDelayMs(2.5), 5000);
  for (let i = 0; i < 25; i++) {
    const ms = getPrototypePaymentDelayMs();
    assert.ok(ms >= 3000 && ms <= 5000, `Expected delay in [3000, 5000], got ${ms}`);
  }
});

test('decodeEncodedPolyline accurately decodes Google Routes API encoded polylines', () => {
  // Official Google sample polyline from Routes API maneuvers documentation
  const points = decodeEncodedPolyline('ipkcFfichVnP@j@BLoFVwM{E?');
  assert.ok(points.length >= 4);
  assert.ok(Math.abs(points[0].lat - 37.42099) < 0.01);
  assert.ok(Math.abs(points[0].lng - -122.08195) < 0.01);
  assert.deepEqual(decodeEncodedPolyline(''), []);
});

test('route duration, distance formatters, and fallback guidance produce valid step-by-step output', () => {
  assert.equal(parseGoogleDurationSeconds('165s'), 165);
  assert.equal(parseGoogleDurationSeconds('42.7s'), 43);
  assert.equal(parseGoogleDurationSeconds(null), 0);

  assert.equal(formatRouteDuration(540), '9 min');
  assert.equal(formatRouteDuration(4500), '1 hr 15 min');
  assert.equal(formatStepDistance(350), '350 m');
  assert.equal(formatStepDistance(2450), '2.5 km');

  const fallback = buildFallbackRouteGuidance({
    origin: { lat: 12.9716, lng: 77.5946 },
    destination: { lat: 12.9784, lng: 77.6408 },
    originLabel: 'MG Road, Bengaluru',
    destinationTitle: 'Indiranagar Pergola Bay',
    destinationAddress: '100 Feet Road, Indiranagar, Bengaluru',
    travelMode: 'DRIVE',
  });
  assert.equal(fallback.source, 'fallback_guidance');
  assert.ok(fallback.distanceMeters > 4000);
  assert.ok(fallback.durationSeconds >= 120);
  assert.ok(fallback.path.length >= 5);
  assert.equal(fallback.steps.length, 3);
  assert.match(fallback.steps[0].instruction, /MG Road, Bengaluru/);
  assert.match(fallback.steps[2].instruction, /Indiranagar Pergola Bay/);
});


