import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AdvancedMarker, Map as GoogleMap, useMap } from '@vis.gl/react-google-maps';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bike,
  Car,
  Clock,
  Compass,
  ExternalLink,
  Flag,
  Footprints,
  Loader2,
  MapPin,
  Navigation,
  RefreshCw,
  Route as RouteIcon,
  Search,
  X,
} from 'lucide-react';
import { DEFAULT_CENTER } from '../../data/sampleSpaces';
import {
  buildFallbackRouteGuidance,
  formatRouteDuration,
  formatStepDistance,
  type ComputedRouteResult,
  type LatLngPoint,
} from '../../lib/routeUtils';

export interface RouteOriginPoint {
  lat: number;
  lng: number;
  address: string;
  label?: string;
}

interface RouteNavigationModalProps {
  open: boolean;
  onClose: () => void;
  origin: RouteOriginPoint | null;
  onUpdateOrigin?: (next: RouteOriginPoint) => void;
  onFetchCurrentLocation?: () => Promise<RouteOriginPoint | null>;
  destination: { lat: number; lng: number; title: string; address: string };
}

type TravelModeOption = 'DRIVE' | 'TWO_WHEELER' | 'WALK';

function RouteMapPolylineOverlay({
  path,
  origin,
  destination,
  isFallback,
}: {
  path: LatLngPoint[];
  origin: LatLngPoint;
  destination: LatLngPoint;
  isFallback: boolean;
}) {
  const map = useMap();
  const polylineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || typeof google === 'undefined' || !google.maps) return;

    if (polylineRef.current) {
      polylineRef.current.setMap(null);
      polylineRef.current = null;
    }

    const activePath = path.length >= 2 ? path : [origin, destination];

    const line = new google.maps.Polyline({
      path: activePath,
      strokeColor: '#10291a',
      strokeOpacity: isFallback ? 0.78 : 0.94,
      strokeWeight: 5,
      geodesic: true,
      icons: isFallback
        ? [
            {
              icon: {
                path: 'M 0,-1 0,1',
                strokeOpacity: 1,
                scale: 3,
                strokeColor: '#c6f35c',
              },
              offset: '0',
              repeat: '16px',
            },
          ]
        : undefined,
    });
    line.setMap(map);
    polylineRef.current = line;

    const bounds = new google.maps.LatLngBounds();
    bounds.extend(origin);
    bounds.extend(destination);
    activePath.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, { top: 48, right: 48, bottom: 48, left: 48 });

    return () => {
      if (polylineRef.current) {
        polylineRef.current.setMap(null);
        polylineRef.current = null;
      }
    };
  }, [map, path, origin, destination, isFallback]);

  return null;
}

function ManeuverIcon({ maneuver }: { maneuver: string }) {
  const upper = (maneuver || '').toUpperCase();
  if (upper.includes('LEFT')) {
    return <ArrowLeft className="w-3.5 h-3.5 text-[#10291a]" />;
  }
  if (upper.includes('RIGHT')) {
    return <ArrowRight className="w-3.5 h-3.5 text-[#10291a]" />;
  }
  if (upper.includes('ARRIVE') || upper.includes('DESTINATION')) {
    return <Flag className="w-3.5 h-3.5 text-[#4f8a12]" />;
  }
  if (upper.includes('DEPART')) {
    return <Compass className="w-3.5 h-3.5 text-blue-600" />;
  }
  return <ArrowUp className="w-3.5 h-3.5 text-[#10291a]" />;
}

export const RouteNavigationModal: React.FC<RouteNavigationModalProps> = ({
  open,
  onClose,
  origin,
  onUpdateOrigin,
  onFetchCurrentLocation,
  destination,
}) => {
  const [travelMode, setTravelMode] = useState<TravelModeOption>('DRIVE');
  const [routeData, setRouteData] = useState<ComputedRouteResult | null>(null);
  const [loadingRoute, setLoadingRoute] = useState(false);
  const [detectingOrigin, setDetectingOrigin] = useState(false);
  const [editingStart, setEditingStart] = useState(false);
  const [startQuery, setStartQuery] = useState('');
  const [startSearchBusy, setStartSearchBusy] = useState(false);
  const [startSearchError, setStartSearchError] = useState<string | null>(null);
  const autoDetectedRef = useRef(false);

  const effectiveOrigin: RouteOriginPoint = origin || {
    lat: DEFAULT_CENTER.lat,
    lng: DEFAULT_CENTER.lng,
    label: 'Central Bengaluru',
    address: 'MG Road, Central Bengaluru, Karnataka, India',
  };

  // Automatically fetch current location when modal opens if not resolved yet
  useEffect(() => {
    if (!open) {
      autoDetectedRef.current = false;
      setEditingStart(false);
      setStartSearchError(null);
      return;
    }
    if (!origin && onFetchCurrentLocation && !autoDetectedRef.current) {
      autoDetectedRef.current = true;
      setDetectingOrigin(true);
      void onFetchCurrentLocation().finally(() => setDetectingOrigin(false));
    }
  }, [open, origin, onFetchCurrentLocation]);

  const computeRoute = useCallback(async () => {
    if (!open) return;
    setLoadingRoute(true);
    try {
      const res = await fetch('/api/routes/compute', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: effectiveOrigin.lat, lng: effectiveOrigin.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          travelMode,
        }),
      });

      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setRouteData(
          buildFallbackRouteGuidance({
            origin: { lat: effectiveOrigin.lat, lng: effectiveOrigin.lng },
            destination: { lat: destination.lat, lng: destination.lng },
            originLabel: effectiveOrigin.address,
            destinationTitle: destination.title,
            destinationAddress: destination.address,
            travelMode,
            notice: 'Showing estimated route guidance (live Google Routes quota temporarily reached).',
          })
        );
        return;
      }

      const data = await res.json();
      if (
        data.source === 'google_routes_api' &&
        Array.isArray(data.path) &&
        data.path.length >= 2
      ) {
        const steps =
          Array.isArray(data.steps) && data.steps.length > 0
            ? data.steps
            : buildFallbackRouteGuidance({
                origin: { lat: effectiveOrigin.lat, lng: effectiveOrigin.lng },
                destination: { lat: destination.lat, lng: destination.lng },
                originLabel: effectiveOrigin.address,
                destinationTitle: destination.title,
                destinationAddress: destination.address,
                travelMode,
              }).steps;
        setRouteData({
          source: 'google_routes_api',
          travelMode,
          distanceMeters: Number(data.distanceMeters || 0),
          durationSeconds: Number(data.durationSeconds || 60),
          encodedPolyline: String(data.encodedPolyline || ''),
          path: data.path,
          steps,
        });
      } else {
        setRouteData(
          buildFallbackRouteGuidance({
            origin: { lat: effectiveOrigin.lat, lng: effectiveOrigin.lng },
            destination: { lat: destination.lat, lng: destination.lng },
            originLabel: effectiveOrigin.address,
            destinationTitle: destination.title,
            destinationAddress: destination.address,
            travelMode,
            notice:
              'Showing direct route guidance from your detected location. Use "Change Start" if you want to plan from a different starting point.',
          })
        );
      }
    } catch {
      setRouteData(
        buildFallbackRouteGuidance({
          origin: { lat: effectiveOrigin.lat, lng: effectiveOrigin.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          originLabel: effectiveOrigin.address,
          destinationTitle: destination.title,
          destinationAddress: destination.address,
          travelMode,
          notice: 'Showing estimated route guidance. Tap "Open in Google Maps" for live GPS turn-by-turn.',
        })
      );
    } finally {
      setLoadingRoute(false);
    }
  }, [
    open,
    effectiveOrigin.lat,
    effectiveOrigin.lng,
    effectiveOrigin.address,
    destination.lat,
    destination.lng,
    destination.title,
    destination.address,
    travelMode,
  ]);

  useEffect(() => {
    if (!open) return;
    void computeRoute();
  }, [open, computeRoute]);

  const handleRefreshCurrentLocation = async () => {
    if (!onFetchCurrentLocation || detectingOrigin) return;
    setDetectingOrigin(true);
    setStartSearchError(null);
    try {
      await onFetchCurrentLocation();
    } finally {
      setDetectingOrigin(false);
    }
  };

  const handleCustomStartSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = startQuery.trim();
    if (q.length < 2 || !onUpdateOrigin) return;
    setStartSearchBusy(true);
    setStartSearchError(null);
    try {
      const res = await fetch(`/api/geocode/forward?address=${encodeURIComponent(q)}`);
      if (res.status === 429) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        setStartSearchError('Geocoding quota exceeded. Try again shortly.');
        return;
      }
      if (!res.ok) {
        setStartSearchError('Could not find that starting place. Try adding a city name.');
        return;
      }
      const data = await res.json();
      if (typeof data.lat === 'number' && typeof data.lng === 'number') {
        onUpdateOrigin({
          lat: data.lat,
          lng: data.lng,
          label: q.split(',')[0].trim(),
          address: data.formattedAddress || q,
        });
        setEditingStart(false);
        setStartQuery('');
      }
    } catch {
      setStartSearchError('Unable to look up starting location right now.');
    } finally {
      setStartSearchBusy(false);
    }
  };

  if (!open) return null;

  const googleMapsMode =
    travelMode === 'WALK' ? 'walking' : travelMode === 'TWO_WHEELER' ? 'two-wheeler' : 'driving';
  const externalDirectionsUrl = `https://www.google.com/maps/dir/?api=1&origin=${effectiveOrigin.lat},${effectiveOrigin.lng}&destination=${destination.lat},${destination.lng}&travelmode=${googleMapsMode}`;

  return (
    <div
      className="fixed inset-0 z-[160] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Route directions to ${destination.title}`}
    >
      <div className="bg-white rounded-2xl border border-[#dce3dc] max-w-5xl w-full max-h-[94vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-[#e8ede8] flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <p className="text-[11px] font-mono font-semibold text-[#4f8a12] uppercase tracking-wider">
              Follow Route to Parking Spot
            </p>
            <h3 className="text-base sm:text-lg font-semibold text-[#10291a] truncate">
              Directions to {destination.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close route navigation"
            className="w-8 h-8 rounded-lg border border-[#e4e9e4] flex items-center justify-center text-[#4b5b51] hover:bg-[#f4f7f4] shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* From -> To Bar + Travel Mode Switcher */}
        <div className="px-5 py-3.5 bg-[#f7faf7] border-b border-[#e8ede8] space-y-3 shrink-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {/* From: Current Location */}
            <div className="rounded-xl bg-white border border-[#dce3dc] p-3 flex items-start justify-between gap-2">
              <div className="flex items-start gap-2.5 min-w-0">
                <div className="w-7 h-7 rounded-lg bg-blue-50 border border-blue-200 flex items-center justify-center shrink-0 mt-0.5">
                  <Compass className="w-3.5 h-3.5 text-blue-600" />
                </div>
                <div className="min-w-0">
                  <div className="text-[10px] font-mono font-semibold uppercase text-blue-700">
                    From · Your Current Location
                  </div>
                  <div
                    data-testid="route-origin-address"
                    className="text-xs font-medium text-[#10291a] mt-0.5 leading-snug"
                  >
                    {detectingOrigin ? 'Detecting your current location...' : effectiveOrigin.address}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {onFetchCurrentLocation && (
                  <button
                    type="button"
                    onClick={() => void handleRefreshCurrentLocation()}
                    disabled={detectingOrigin}
                    title="Refresh current location"
                    aria-label="Refresh current location"
                    className="h-7 px-2 rounded-lg border border-[#dce3dc] text-[11px] font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1"
                  >
                    {detectingOrigin ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <RefreshCw className="w-3 h-3 text-[#4f8a12]" />
                    )}
                    GPS
                  </button>
                )}
                {onUpdateOrigin && (
                  <button
                    type="button"
                    onClick={() => setEditingStart((v) => !v)}
                    className="h-7 px-2 rounded-lg border border-[#dce3dc] text-[11px] font-medium text-[#4a5c51] hover:bg-[#f4f7f4]"
                  >
                    Change
                  </button>
                )}
              </div>
            </div>

            {/* To: Designated Parking Spot */}
            <div className="rounded-xl bg-white border border-[#dce3dc] p-3 flex items-start gap-2.5">
              <div className="w-7 h-7 rounded-lg bg-[#edf7e6] border border-[#cde6ba] flex items-center justify-center shrink-0 mt-0.5">
                <MapPin className="w-3.5 h-3.5 text-[#3b7209]" />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] font-mono font-semibold uppercase text-[#3b7209]">
                  To · Designated Parking Spot
                </div>
                <div
                  data-testid="route-destination-title"
                  className="text-xs font-semibold text-[#10291a] mt-0.5 truncate"
                >
                  {destination.title}
                </div>
                <div className="text-[11px] text-[#5c6d62] truncate">{destination.address}</div>
              </div>
            </div>
          </div>

          {editingStart && (
            <form onSubmit={(e) => void handleCustomStartSubmit(e)} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-[#6b7b71] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={startQuery}
                  onChange={(e) => setStartQuery(e.target.value)}
                  placeholder="Enter starting address, landmark, or area..."
                  className="w-full h-9 pl-8 pr-3 rounded-lg border border-[#dce3dc] bg-white text-xs text-[#10291a] focus:outline-none focus:border-[#10291a]"
                />
              </div>
              <button
                type="submit"
                disabled={startSearchBusy}
                className="h-9 px-3.5 rounded-lg bg-[#10291a] text-white text-xs font-medium hover:bg-[#1a3e28] disabled:opacity-50"
              >
                {startSearchBusy ? 'Finding...' : 'Set Start'}
              </button>
            </form>
          )}
          {startSearchError && <p className="text-[11px] text-amber-800">{startSearchError}</p>}

          {/* Travel Mode & Summary Row */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex rounded-xl bg-white border border-[#dce3dc] p-0.5">
              {(
                [
                  { id: 'DRIVE' as TravelModeOption, label: 'Drive', icon: Car },
                  { id: 'TWO_WHEELER' as TravelModeOption, label: 'Two-Wheeler', icon: Bike },
                  { id: 'WALK' as TravelModeOption, label: 'Walk', icon: Footprints },
                ] as const
              ).map(({ id, label, icon: Icon }) => {
                const active = travelMode === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTravelMode(id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                      active
                        ? 'bg-[#10291a] text-white'
                        : 'text-[#4d5e54] hover:text-[#10291a]'
                    }`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${active ? 'text-[#c6f35c]' : ''}`} />
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 text-xs text-[#10291a]">
              {loadingRoute ? (
                <span className="inline-flex items-center gap-1.5 text-[#5b6c61]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#4f8a12]" />
                  Calculating best route...
                </span>
              ) : routeData ? (
                <>
                  <span
                    data-testid="route-total-distance"
                    className="inline-flex items-center gap-1.5 font-mono font-semibold bg-white border border-[#dce3dc] px-2.5 py-1 rounded-lg"
                  >
                    <RouteIcon className="w-3.5 h-3.5 text-[#4f8a12]" />
                    {formatStepDistance(routeData.distanceMeters)}
                  </span>
                  <span
                    data-testid="route-total-duration"
                    className="inline-flex items-center gap-1.5 font-mono font-semibold bg-[#edf7e6] border border-[#cde6ba] text-[#1f4a07] px-2.5 py-1 rounded-lg"
                  >
                    <Clock className="w-3.5 h-3.5 text-[#3b7209]" />
                    {formatRouteDuration(routeData.durationSeconds)}
                  </span>
                </>
              ) : null}
            </div>
          </div>
        </div>

        {/* Split Body: Map + Step-by-Step Route Guide */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden">
          {/* Interactive Google Map */}
          <div className="lg:col-span-7 h-[300px] lg:h-[430px] bg-[#eef2ee] relative">
            <GoogleMap
              defaultCenter={{ lat: destination.lat, lng: destination.lng }}
              defaultZoom={13}
              mapId="DEMO_MAP_ID"
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              style={{ width: '100%', height: '100%' }}
            >
              <RouteMapPolylineOverlay
                path={routeData?.path || []}
                origin={{ lat: effectiveOrigin.lat, lng: effectiveOrigin.lng }}
                destination={{ lat: destination.lat, lng: destination.lng }}
                isFallback={routeData?.source === 'fallback_guidance'}
              />
              <AdvancedMarker
                position={{ lat: effectiveOrigin.lat, lng: effectiveOrigin.lng }}
                title={`Start: ${effectiveOrigin.address}`}
                zIndex={25}
              >
                <div className="px-2.5 py-1 rounded-full bg-blue-600 text-white text-[10px] font-semibold border-2 border-white shadow-md">
                  You (Start)
                </div>
              </AdvancedMarker>
              <AdvancedMarker
                position={{ lat: destination.lat, lng: destination.lng }}
                title={destination.title}
                zIndex={30}
              >
                <div className="px-2.5 py-1 rounded-full bg-[#10291a] text-[#c6f35c] text-[10px] font-semibold border-2 border-white shadow-md">
                  Parking Bay
                </div>
              </AdvancedMarker>
            </GoogleMap>
          </div>

          {/* Step-by-Step Turn-by-Turn Instructions */}
          <div className="lg:col-span-5 border-t lg:border-t-0 lg:border-l border-[#e8ede8] flex flex-col lg:h-[430px] bg-white">
            <div className="px-4 py-3 border-b border-[#f0f3f0] flex items-center justify-between shrink-0">
              <h4 className="text-xs font-semibold text-[#10291a] uppercase tracking-wide">
                Step-by-Step Directions
              </h4>
              <span className="text-[11px] font-mono text-[#627368]">
                {routeData?.steps.length || 0} steps
              </span>
            </div>

            {routeData?.notice && (
              <div className="mx-4 mt-3 px-3 py-2 rounded-lg bg-[#f6f8f6] border border-[#e4e9e4] text-[11px] text-[#54655b]">
                {routeData.notice}
              </div>
            )}

            <ol
              data-testid="route-steps-list"
              className="flex-1 overflow-y-auto p-4 space-y-2.5"
            >
              {loadingRoute && !routeData ? (
                <li className="py-10 text-center text-xs text-[#64756a] flex flex-col items-center gap-2">
                  <Loader2 className="w-5 h-5 animate-spin text-[#4f8a12]" />
                  Loading turn-by-turn route directions...
                </li>
              ) : (
                (routeData?.steps || []).map((step, idx) => (
                  <li
                    key={`${idx}-${step.maneuver}`}
                    className="flex items-start gap-3 p-2.5 rounded-xl border border-[#edf1ed] bg-[#fafcfa]"
                  >
                    <div className="w-7 h-7 rounded-lg bg-white border border-[#dce3dc] flex items-center justify-center shrink-0 mt-0.5">
                      <ManeuverIcon maneuver={step.maneuver} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-xs font-medium text-[#10291a] leading-snug">
                        <span className="font-mono text-[10px] text-[#6a7a70] mr-1.5">
                          {idx + 1}.
                        </span>
                        {step.instruction}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-[11px] font-mono text-[#5c6d62]">
                        <span>{formatStepDistance(step.distanceMeters)}</span>
                        {step.durationSeconds > 0 && (
                          <>
                            <span>·</span>
                            <span>{formatRouteDuration(step.durationSeconds)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </li>
                ))
              )}
            </ol>
          </div>
        </div>

        {/* Footer Bar */}
        <div className="px-5 py-3.5 border-t border-[#e8ede8] bg-[#fafcfa] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-[#54655b]">
            {routeData?.source === 'google_routes_api'
              ? 'Live turn-by-turn route powered by Google Routes API'
              : 'Route preview ready — launch Google Maps for voice-guided GPS navigation'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-white"
            >
              Done
            </button>
            <a
              href={externalDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] transition-colors"
            >
              <Navigation className="w-3.5 h-3.5 text-[#c6f35c]" />
              Open in Google Maps
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
