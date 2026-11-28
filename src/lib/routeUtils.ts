import { haversineDistanceKm } from './parkingLogic.ts';

export interface LatLngPoint {
  lat: number;
  lng: number;
}

export interface RouteStepItem {
  maneuver: string;
  instruction: string;
  distanceMeters: number;
  durationSeconds: number;
}

export interface ComputedRouteResult {
  distanceMeters: number;
  durationSeconds: number;
  encodedPolyline: string;
  path: LatLngPoint[];
  steps: RouteStepItem[];
  source: 'google_routes_api' | 'fallback_guidance';
  travelMode: 'DRIVE' | 'TWO_WHEELER' | 'WALK';
  notice?: string;
}

/**
 * Returns a realistic prototype payment processing duration strictly between
 * 3000ms (3s) and 5000ms (5s), inclusive.
 */
export function getPrototypePaymentDelayMs(randomValue: number = Math.random()): number {
  const clamped = Number.isFinite(randomValue) ? Math.min(1, Math.max(0, randomValue)) : 0.5;
  return 3000 + Math.round(clamped * 2000);
}

/**
 * Decodes a Google Maps Encoded Polyline Algorithm string into LatLng points.
 * Standard 1e-5 precision encoding returned by Google Routes API v2.
 */
export function decodeEncodedPolyline(encoded: string): LatLngPoint[] {
  if (!encoded || typeof encoded !== 'string') return [];

  const points: LatLngPoint[] = [];
  let index = 0;
  let lat = 0;
  let lng = 0;

  while (index < encoded.length) {
    let shift = 0;
    let result = 0;
    let byte = 0;

    do {
      if (index >= encoded.length) return points;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLat = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lat += deltaLat;

    shift = 0;
    result = 0;

    do {
      if (index >= encoded.length) return points;
      byte = encoded.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20);

    const deltaLng = (result & 1) !== 0 ? ~(result >> 1) : result >> 1;
    lng += deltaLng;

    points.push({ lat: lat / 1e5, lng: lng / 1e5 });
  }

  return points;
}

/**
 * Parses Google Routes API duration strings like "165s" or "1240.5s" into whole seconds.
 */
export function parseGoogleDurationSeconds(durationStr?: string | number | null): number {
  if (typeof durationStr === 'number' && Number.isFinite(durationStr)) {
    return Math.max(0, Math.round(durationStr));
  }
  if (typeof durationStr !== 'string') return 0;
  const match = durationStr.trim().match(/^(\d+(?:\.\d+)?)s$/i);
  if (!match) return 0;
  return Math.max(0, Math.round(Number(match[1])));
}

export function formatRouteDuration(seconds: number): string {
  const safe = Math.max(60, Math.round(seconds));
  const totalMinutes = Math.round(safe / 60);
  if (totalMinutes < 60) {
    return `${totalMinutes} min`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hours} hr ${mins} min` : `${hours} hr`;
}

export function formatStepDistance(meters: number): string {
  if (!Number.isFinite(meters) || meters <= 0) return '10 m';
  if (meters < 1000) {
    return `${Math.max(10, Math.round(meters / 10) * 10)} m`;
  }
  return `${(meters / 1000).toFixed(1)} km`;
}

export function computeCardinalHeading(origin: LatLngPoint, destination: LatLngPoint): string {
  const dLat = destination.lat - origin.lat;
  const dLng = destination.lng - origin.lng;
  const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
  const normalized = (angle + 360) % 360;
  const dirs = ['north', 'northeast', 'east', 'southeast', 'south', 'southwest', 'west', 'northwest'];
  return dirs[Math.round(normalized / 45) % 8];
}

/**
 * Generates clean fallback guidance + smooth curved guidance path when live
 * road routing cannot be computed (e.g. disconnected origin or API restriction).
 */
export function buildFallbackRouteGuidance(params: {
  origin: LatLngPoint;
  destination: LatLngPoint;
  originLabel: string;
  destinationTitle: string;
  destinationAddress: string;
  travelMode: 'DRIVE' | 'TWO_WHEELER' | 'WALK';
  notice?: string;
}): ComputedRouteResult {
  const { origin, destination, originLabel, destinationTitle, destinationAddress, travelMode, notice } =
    params;
  const straightKm = Math.max(
    0.15,
    haversineDistanceKm(origin.lat, origin.lng, destination.lat, destination.lng)
  );
  // Urban road factor (~1.25x straight-line distance)
  const distanceMeters = Math.round(straightKm * 1250);
  const avgSpeedKmh = travelMode === 'WALK' ? 4.8 : travelMode === 'TWO_WHEELER' ? 28 : 24;
  const durationSeconds = Math.max(120, Math.round((distanceMeters / 1000 / avgSpeedKmh) * 3600));
  const heading = computeCardinalHeading(origin, destination);

  // Create a smooth 5-point slightly curved guidance path between origin & destination
  const path: LatLngPoint[] = [];
  const stepsCount = 8;
  const dLat = destination.lat - origin.lat;
  const dLng = destination.lng - origin.lng;
  for (let i = 0; i <= stepsCount; i++) {
    const t = i / stepsCount;
    const arch = Math.sin(t * Math.PI) * 0.08;
    path.push({
      lat: origin.lat + dLat * t - dLng * arch,
      lng: origin.lng + dLng * t + dLat * arch,
    });
  }

  const leg1Meters = Math.round(distanceMeters * 0.25);
  const leg2Meters = Math.round(distanceMeters * 0.55);
  const leg3Meters = Math.max(50, distanceMeters - leg1Meters - leg2Meters);
  const verb = travelMode === 'WALK' ? 'Walk' : travelMode === 'TWO_WHEELER' ? 'Ride' : 'Drive';

  const steps: RouteStepItem[] = [
    {
      maneuver: 'DEPART',
      instruction: `Start from ${originLabel || 'your current location'} and head ${heading} toward main connector road`,
      distanceMeters: leg1Meters,
      durationSeconds: Math.round(durationSeconds * 0.25),
    },
    {
      maneuver: 'STRAIGHT',
      instruction: `${verb} ${heading} continuing toward ${destinationAddress.split(',')[0] || destinationTitle}`,
      distanceMeters: leg2Meters,
      durationSeconds: Math.round(durationSeconds * 0.55),
    },
    {
      maneuver: 'ARRIVE',
      instruction: `Approach ${destinationTitle} (${destinationAddress}) and present your Parksy QR access pass at entry`,
      distanceMeters: leg3Meters,
      durationSeconds: Math.max(60, Math.round(durationSeconds * 0.2)),
    },
  ];

  return {
    distanceMeters,
    durationSeconds,
    encodedPolyline: '',
    path,
    steps,
    source: 'fallback_guidance',
    travelMode,
    notice,
  };
}
