export type LocationSource =
  | 'browser_gps'
  | 'client_ip'
  | 'manual'
  | 'fallback';

export interface ResolvedCurrentLocation {
  lat: number;
  lng: number;
  label: string;
  address: string;
  source: LocationSource;
  accuracyMeters?: number;
}

function requestBrowserPosition(
  options: PositionOptions
): Promise<{ lat: number; lng: number; accuracy?: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      () => resolve(null),
      options
    );
  });
}

async function fetchClientBrowserIpLocation(): Promise<{
  lat: number;
  lng: number;
  cityLabel: string;
} | null> {
  // Runs directly in the user's browser so the geolocation provider sees the
  // user's actual public IP (never the cloud backend server's datacenter IP).
  const providers: Array<() => Promise<{ lat: number; lng: number; cityLabel: string } | null>> = [
    async () => {
      const res = await fetch('https://ipwho.is/', { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const d = (await res.json()) as {
        success?: boolean;
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        country?: string;
      };
      if (d.success === false || typeof d.latitude !== 'number' || typeof d.longitude !== 'number') {
        return null;
      }
      return {
        lat: d.latitude,
        lng: d.longitude,
        cityLabel: [d.city, d.region, d.country].filter(Boolean).join(', '),
      };
    },
    async () => {
      const res = await fetch('https://get.geojs.io/v1/ip/geo.json', {
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;
      const d = (await res.json()) as {
        latitude?: string;
        longitude?: string;
        city?: string;
        region?: string;
        country?: string;
      };
      const lat = Number(d.latitude);
      const lng = Number(d.longitude);
      if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
      return {
        lat,
        lng,
        cityLabel: [d.city, d.region, d.country].filter(Boolean).join(', '),
      };
    },
    async () => {
      const res = await fetch('https://ipapi.co/json/', { signal: AbortSignal.timeout(4000) });
      if (!res.ok) return null;
      const d = (await res.json()) as {
        latitude?: number;
        longitude?: number;
        city?: string;
        region?: string;
        country_name?: string;
      };
      if (typeof d.latitude !== 'number' || typeof d.longitude !== 'number') return null;
      return {
        lat: d.latitude,
        lng: d.longitude,
        cityLabel: [d.city, d.region, d.country_name].filter(Boolean).join(', '),
      };
    },
  ];

  for (const runProvider of providers) {
    try {
      const hit = await runProvider();
      if (hit) return hit;
    } catch {
      // Try next browser-origin IP geolocation provider
    }
  }
  return null;
}

/**
 * Resolves the user's current location accurately:
 * 1. Exact Browser GPS (high-accuracy first, then standard GPS)
 * 2. Browser-origin IP geolocation (resolves the USER'S real public IP, never the cloud server IP)
 * 3. Server-side reverse geocoding via /api/location/current (and client-forwarded IP if needed)
 */
export async function detectUserCurrentLocation(): Promise<ResolvedCurrentLocation | null> {
  // Tier 1: Device GPS (high accuracy first, quick standard retry if needed)
  let gps = await requestBrowserPosition({
    enableHighAccuracy: true,
    timeout: 7000,
    maximumAge: 30000,
  });
  if (!gps) {
    gps = await requestBrowserPosition({
      enableHighAccuracy: false,
      timeout: 3500,
      maximumAge: 60000,
    });
  }

  let coords: { lat: number; lng: number } | null = gps ? { lat: gps.lat, lng: gps.lng } : null;
  let source: LocationSource = gps ? 'browser_gps' : 'fallback';
  let hintLabel = '';

  // Tier 2: Browser-origin IP geolocation (sees the user's real IP, NOT the backend server)
  if (!coords) {
    const clientIp = await fetchClientBrowserIpLocation();
    if (clientIp) {
      coords = { lat: clientIp.lat, lng: clientIp.lng };
      source = 'client_ip';
      hintLabel = clientIp.cityLabel;
    }
  }

  // Tier 3: Reverse-geocode resolved coordinates on server (or use client x-forwarded-for if needed)
  try {
    const res = await fetch('/api/location/current', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(
        coords
          ? { lat: coords.lat, lng: coords.lng, source, hintLabel }
          : {}
      ),
    });

    if (res.status === 429) {
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }

    if (res.ok) {
      const data = (await res.json()) as {
        lat?: number;
        lng?: number;
        label?: string;
        address?: string;
        source?: string;
      };
      if (typeof data.lat === 'number' && typeof data.lng === 'number') {
        const finalSource: LocationSource =
          source === 'browser_gps'
            ? 'browser_gps'
            : source === 'client_ip' || data.source === 'ip_geolocation'
              ? 'client_ip'
              : 'fallback';
        return {
          lat: data.lat,
          lng: data.lng,
          label: data.label || hintLabel.split(',')[0]?.trim() || 'My Current Location',
          address: data.address || hintLabel || `${data.lat.toFixed(4)}, ${data.lng.toFixed(4)}`,
          source: finalSource,
          accuracyMeters: gps?.accuracy,
        };
      }
    }
  } catch {
    // Fall through to local coordinates if available
  }

  if (coords) {
    return {
      lat: coords.lat,
      lng: coords.lng,
      label: hintLabel.split(',')[0]?.trim() || 'My Current Location',
      address: hintLabel || `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)}`,
      source,
      accuracyMeters: gps?.accuracy,
    };
  }

  return null;
}

export async function geocodeManualCurrentLocation(
  query: string
): Promise<ResolvedCurrentLocation | null> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return null;
  const res = await fetch(`/api/geocode/forward?address=${encodeURIComponent(trimmed)}`);
  if (res.status === 429) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    return null;
  }
  if (!res.ok) return null;
  const data = (await res.json()) as {
    formattedAddress?: string;
    lat?: number;
    lng?: number;
  };
  if (typeof data.lat !== 'number' || typeof data.lng !== 'number') return null;
  return {
    lat: data.lat,
    lng: data.lng,
    label: trimmed.split(',')[0]?.trim() || data.formattedAddress || trimmed,
    address: data.formattedAddress || trimmed,
    source: 'manual',
  };
}
