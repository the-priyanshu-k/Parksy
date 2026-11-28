import React, { useEffect, useRef, useState } from 'react';
import {
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useApiIsLoaded,
  useApiLoadingStatus,
  APILoadingStatus,
  useMap,
} from '@vis.gl/react-google-maps';
import { MapPin, Navigation, ShieldCheck, Star } from 'lucide-react';
import type { ScoredParkingSpace } from '../../lib/parkingLogic';

interface ParkingMapCanvasProps {
  center: { lat: number; lng: number };
  destinationLabel: string;
  currentLocation: { lat: number; lng: number } | null;
  spaces: ScoredParkingSpace[];
  selectedId: string | null;
  onSelectSpace: (id: string) => void;
  onOpenDetails: (id: string) => void;
  onMapClickLocation?: (coords: { lat: number; lng: number }) => void;
  heightClass?: string;
}

function CameraController({
  center,
  selectedPos,
}: {
  center: { lat: number; lng: number };
  selectedPos: { lat: number; lng: number } | null;
}) {
  const map = useMap();
  const prevCenterRef = useRef<string>('');
  const prevSelectedRef = useRef<string>('');

  useEffect(() => {
    if (!map) return;
    const centerKey = `${center.lat.toFixed(4)},${center.lng.toFixed(4)}`;
    if (prevCenterRef.current !== centerKey) {
      prevCenterRef.current = centerKey;
      prevSelectedRef.current = '';
      map.panTo(center);
      const currentZoom = map.getZoom();
      if (!currentZoom || currentZoom < 13 || currentZoom > 15) {
        map.setZoom(14);
      }
      return;
    }

    if (selectedPos) {
      const selKey = `${selectedPos.lat.toFixed(4)},${selectedPos.lng.toFixed(4)}`;
      if (prevSelectedRef.current !== selKey) {
        prevSelectedRef.current = selKey;
        map.panTo(selectedPos);
      }
    }
  }, [map, center, selectedPos]);

  return null;
}

export const ParkingMapCanvas: React.FC<ParkingMapCanvasProps> = ({
  center,
  destinationLabel,
  currentLocation,
  spaces,
  selectedId,
  onSelectSpace,
  onOpenDetails,
  onMapClickLocation,
  heightClass = 'h-[480px]',
}) => {
  const isLoaded = useApiIsLoaded();
  const status = useApiLoadingStatus();
  const [infoSpaceId, setInfoSpaceId] = useState<string | null>(null);

  const selectedEntry = spaces.find((s) => s.space.id === selectedId) || null;
  const infoEntry = spaces.find((s) => s.space.id === infoSpaceId) || null;
  const mapsKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined;

  if (!mapsKey || status === APILoadingStatus.FAILED || status === APILoadingStatus.AUTH_FAILURE) {
    return (
      <div
        className={`${heightClass} w-full rounded-2xl border border-[#e4e9e4] bg-[#eef2ee] flex flex-col items-center justify-center p-6 text-center`}
      >
        <MapPin className="w-8 h-8 text-[#4f8a12] mb-2" />
        <h4 className="text-sm font-semibold text-[#10291a]">
          Google Maps is unavailable right now
        </h4>
        <p className="mt-1 text-xs text-[#54645a] max-w-sm">
          {!mapsKey
            ? 'Google Maps Platform API key is not configured for this environment. You can still browse all parking spaces in List View.'
            : 'Map tiles could not load due to an authentication or network error. List View remains fully available.'}
        </p>
      </div>
    );
  }

  return (
    <div
      className={`${heightClass} w-full rounded-2xl overflow-hidden border border-[#e4e9e4] bg-[#eef2ee] relative`}
    >
      {!isLoaded && (
        <div className="absolute inset-0 z-10 flex items-center justify-center bg-[#f4f7f4]/90 text-xs font-medium text-[#46574c]">
          Loading Google Maps...
        </div>
      )}
      <GoogleMap
        defaultCenter={center}
        defaultZoom={14}
        mapId="DEMO_MAP_ID"
        gestureHandling="greedy"
        streetViewControl={false}
        mapTypeControl={false}
        fullscreenControl
        internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        style={{ width: '100%', height: '100%' }}
        onClick={(ev) => {
          setInfoSpaceId(null);
          if (onMapClickLocation && ev.detail?.latLng) {
            onMapClickLocation({
              lat: ev.detail.latLng.lat,
              lng: ev.detail.latLng.lng,
            });
          }
        }}
      >
        <CameraController
          center={center}
          selectedPos={
            selectedEntry
              ? { lat: selectedEntry.space.lat, lng: selectedEntry.space.lng }
              : null
          }
        />

        {/* Destination Pin */}
        <AdvancedMarker position={center} zIndex={25} title={`Destination: ${destinationLabel}`}>
          <div className="flex flex-col items-center -translate-y-1">
            <div className="px-2 py-0.5 rounded bg-[#10291a] text-white text-[10px] font-medium shadow-md whitespace-nowrap mb-1">
              Destination
            </div>
            <div className="w-3.5 h-3.5 rounded-full bg-[#10291a] border-2 border-[#c6f35c] shadow" />
          </div>
        </AdvancedMarker>

        {/* Current Location Marker */}
        {currentLocation && (
          <AdvancedMarker position={currentLocation} zIndex={28} title="Your current location">
            <div className="flex items-center gap-1 px-2 py-1 rounded-full bg-blue-600 text-white text-[10px] font-semibold shadow-md border-2 border-white">
              <Navigation className="w-3 h-3" />
              <span>You</span>
            </div>
          </AdvancedMarker>
        )}

        {/* Parking Location Pin Symbols (no price pills cluttering the map) */}
        {spaces.map(({ space, availableForWindow, compatibility }) => {
          const isSelected = space.id === selectedId || space.id === infoSpaceId;
          const isBlocked = !availableForWindow || !compatibility.compatible;
          const pinFill = isSelected ? '#10291a' : isBlocked ? '#8c9891' : '#2f7a14';
          const innerFill = isSelected ? '#c6f35c' : '#ffffff';

          return (
            <AdvancedMarker
              key={space.id}
              position={{ lat: space.lat, lng: space.lng }}
              zIndex={isSelected ? 40 : isBlocked ? 8 : 15}
              onClick={() => {
                onSelectSpace(space.id);
                setInfoSpaceId(space.id);
              }}
            >
              <button
                type="button"
                data-testid="parking-map-pin"
                aria-label={`Parking spot: ${space.title}`}
                title={`${space.title} · ₹${space.hourlyRate}/hr`}
                className={`group relative flex items-center justify-center bg-transparent border-0 p-0 cursor-pointer transition-transform duration-150 focus:outline-none ${
                  isSelected ? 'scale-125' : 'hover:scale-115'
                }`}
              >
                <svg
                  width="30"
                  height="38"
                  viewBox="0 0 30 38"
                  fill="none"
                  xmlns="http://www.w3.org/2000/svg"
                  className="drop-shadow-[0_3px_5px_rgba(16,41,26,0.34)]"
                  aria-hidden="true"
                >
                  <path
                    d="M15 1.5C7.82 1.5 2 7.32 2 14.5C2 23.6 13.08 34.45 14.32 35.62C14.7 35.98 15.3 35.98 15.68 35.62C16.92 34.45 28 23.6 28 14.5C28 7.32 22.18 1.5 15 1.5Z"
                    fill={pinFill}
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                  <circle cx="15" cy="14" r="5" fill={innerFill} />
                </svg>
              </button>
            </AdvancedMarker>
          );
        })}

        {infoEntry && (
          <InfoWindow
            position={{ lat: infoEntry.space.lat, lng: infoEntry.space.lng }}
            pixelOffset={[0, -38]}
            onCloseClick={() => setInfoSpaceId(null)}
          >
            <div className="w-60 p-0.5 text-left font-sans">
              <img
                src={infoEntry.space.photos[0]}
                alt={infoEntry.space.title}
                referrerPolicy="no-referrer"
                className="w-full h-28 object-cover rounded-lg mb-2"
              />
              <div className="flex items-start justify-between gap-2">
                <h5 className="text-xs font-semibold text-[#10291a] leading-snug">
                  {infoEntry.space.title}
                </h5>
                <span className="text-xs font-mono font-semibold text-[#10291a] shrink-0">
                  ₹{infoEntry.space.hourlyRate}/hr
                </span>
              </div>
              <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#55645b]">
                <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                <span>{infoEntry.space.rating.toFixed(1)}</span>
                <span>·</span>
                <span>{infoEntry.distanceKm.toFixed(1)} km</span>
                {infoEntry.space.ownerVerified && (
                  <>
                    <span>·</span>
                    <ShieldCheck className="w-3 h-3 text-[#4f8a12]" />
                  </>
                )}
              </div>
              {!infoEntry.availableForWindow && (
                <p className="mt-1 text-[11px] text-amber-700 font-medium">
                  Unavailable for selected window
                </p>
              )}
              {!infoEntry.compatibility.compatible && (
                <p className="mt-1 text-[11px] text-red-700 font-medium">
                  Incompatible with selected vehicle
                </p>
              )}
              <button
                type="button"
                onClick={() => onOpenDetails(infoEntry.space.id)}
                className="mt-2.5 w-full py-1.5 px-3 rounded-lg bg-[#10291a] text-white text-xs font-medium hover:bg-[#1c402a] transition-colors"
              >
                View Details &amp; Book
              </button>
            </div>
          </InfoWindow>
        )}
      </GoogleMap>
    </div>
  );
};
