import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useMapsLibrary } from '@vis.gl/react-google-maps';
import { Loader2, MapPin, Search, X } from 'lucide-react';
import { DESTINATION_PRESETS } from '../../data/sampleSpaces';

interface PlacesSearchInputProps {
  value: string;
  onChangeValue: (val: string) => void;
  onSelectLocation: (loc: { label: string; address: string; lat: number; lng: number }) => void;
  placeholder?: string;
}

export const PlacesSearchInput: React.FC<PlacesSearchInputProps> = ({
  value,
  onChangeValue,
  onSelectLocation,
  placeholder = 'Search any city, area, landmark, or street...',
}) => {
  const placesLib = useMapsLibrary('places');
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [geocoding, setGeocoding] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    if (!placesLib || !open || value.trim().length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const { AutocompleteSessionToken, AutocompleteSuggestion } = placesLib;
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new AutocompleteSessionToken();
        }
        setLoading(true);
        const res = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: value.trim(),
          sessionToken: sessionTokenRef.current,
        });
        if (!cancelled) {
          setSuggestions(res.suggestions || []);
        }
      } catch (err) {
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
        if (!cancelled) setSuggestions([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 240);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, value, open]);

  const handleSelectPrediction = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!suggestion.placePrediction) return;
      setSearchError(null);
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['displayName', 'formattedAddress', 'location'],
        });
        const loc = place.location;
        if (loc) {
          const address = place.formattedAddress || suggestion.placePrediction.text.text;
          const label = place.displayName || suggestion.placePrediction.mainText?.text || address;
          onChangeValue(label);
          onSelectLocation({
            label,
            address,
            lat: loc.lat(),
            lng: loc.lng(),
          });
        }
      } catch (err) {
        const msg = String(err);
        if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('OVER_QUERY_LIMIT') || msg.includes('429')) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
        }
      } finally {
        sessionTokenRef.current = null;
        setSuggestions([]);
        setOpen(false);
      }
    },
    [onChangeValue, onSelectLocation]
  );

  const handleGeocodeSubmit = useCallback(
    async (rawQuery?: string) => {
      const q = (rawQuery ?? value).trim();
      if (q.length < 2) return;
      setSearchError(null);

      // Prefer an active Places prediction if already loaded
      if (suggestions.length > 0 && suggestions[0].placePrediction) {
        await handleSelectPrediction(suggestions[0]);
        return;
      }

      // Check local presets first for instant selection
      const presetMatch = DESTINATION_PRESETS.find(
        (p) =>
          p.label.toLowerCase() === q.toLowerCase() ||
          p.address.toLowerCase() === q.toLowerCase()
      );
      if (presetMatch) {
        onChangeValue(presetMatch.label);
        onSelectLocation(presetMatch);
        setOpen(false);
        return;
      }

      setGeocoding(true);
      try {
        const res = await fetch(`/api/geocode/forward?address=${encodeURIComponent(q)}`);
        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          setSearchError('Search limit reached temporarily. Try selecting a preset or clicking on the map.');
          return;
        }
        const data = (await res.json()) as {
          formattedAddress?: string;
          lat?: number;
          lng?: number;
          error?: string;
        };
        if (res.ok && typeof data.lat === 'number' && typeof data.lng === 'number') {
          const label = q.split(',')[0].trim() || data.formattedAddress || q;
          onChangeValue(label);
          onSelectLocation({
            label,
            address: data.formattedAddress || q,
            lat: data.lat,
            lng: data.lng,
          });
          setOpen(false);
          setSuggestions([]);
        } else {
          setSearchError(data.error || 'Could not locate that address. Try a city or landmark name.');
        }
      } catch {
        setSearchError('Unable to reach location search right now.');
      } finally {
        setGeocoding(false);
      }
    },
    [value, suggestions, handleSelectPrediction, onChangeValue, onSelectLocation]
  );

  const matchingPresets = DESTINATION_PRESETS.filter((p) => {
    const q = value.trim().toLowerCase();
    if (!q) return true;
    return p.label.toLowerCase().includes(q) || p.address.toLowerCase().includes(q);
  });

  const showDirectSearchOption = value.trim().length >= 2;

  return (
    <div ref={containerRef} className="relative flex-1 min-w-[220px]">
      <div className="relative flex items-center">
        <Search className="w-4 h-4 text-[#637469] absolute left-3 pointer-events-none" />
        <input
          type="text"
          value={value}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setSearchError(null);
            onChangeValue(e.target.value);
            setOpen(true);
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void handleGeocodeSubmit();
            }
          }}
          placeholder={placeholder}
          aria-label="Destination location search"
          className="w-full h-10 pl-9 pr-20 rounded-xl border border-[#dce3dc] bg-white text-sm text-[#10291a] placeholder:text-[#7c8c81] focus:outline-none focus:border-[#10291a]"
        />
        <div className="absolute right-2 flex items-center gap-1">
          {value && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => {
                setSearchError(null);
                onChangeValue('');
                setSuggestions([]);
              }}
              className="p-1 text-[#6d7e73] hover:text-[#10291a]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
          <button
            type="button"
            aria-label="Search location on map"
            disabled={geocoding || value.trim().length < 2}
            onClick={() => void handleGeocodeSubmit()}
            className="h-7 px-2.5 rounded-lg bg-[#10291a] text-white text-[11px] font-medium hover:bg-[#1a3e28] disabled:opacity-40 inline-flex items-center gap-1 transition-colors"
          >
            {geocoding ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Go'}
          </button>
        </div>
      </div>

      {searchError && (
        <div className="mt-1 text-[11px] text-amber-700 font-medium">{searchError}</div>
      )}

      {open && (suggestions.length > 0 || matchingPresets.length > 0 || showDirectSearchOption) && (
        <div className="absolute left-0 right-0 top-full mt-1.5 z-40 bg-white border border-[#dce3dc] rounded-xl shadow-lg overflow-hidden max-h-72 overflow-y-auto">
          {loading && (
            <div className="px-3.5 py-2 text-xs text-[#64756a] border-b border-[#edf1ed]">
              Searching Google Places...
            </div>
          )}

          {suggestions.map((sug, idx) => (
            <button
              key={`gmp-${idx}`}
              type="button"
              onClick={() => void handleSelectPrediction(sug)}
              className="w-full px-3.5 py-2.5 text-left hover:bg-[#f5f8f5] flex items-start gap-2.5 border-b border-[#f0f3f0] last:border-b-0"
            >
              <MapPin className="w-4 h-4 text-[#4f8a12] shrink-0 mt-0.5" />
              <div className="min-w-0">
                <div className="text-sm font-medium text-[#10291a] truncate">
                  {sug.placePrediction?.mainText?.text || sug.placePrediction?.text.text}
                </div>
                {sug.placePrediction?.secondaryText?.text && (
                  <div className="text-xs text-[#65756b] truncate">
                    {sug.placePrediction.secondaryText.text}
                  </div>
                )}
              </div>
            </button>
          ))}

          {showDirectSearchOption && (
            <button
              type="button"
              onClick={() => void handleGeocodeSubmit()}
              className="w-full px-3.5 py-2.5 text-left hover:bg-[#edf7e6] flex items-center gap-2.5 border-b border-[#edf1ed] text-xs font-medium text-[#1f4a07]"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Search &ldquo;{value.trim()}&rdquo; &amp; show nearby parking</span>
            </button>
          )}

          {matchingPresets.length > 0 && (
            <div className="bg-[#fafcfa]">
              <div className="px-3.5 py-1.5 text-[11px] font-medium text-[#6c7c71] border-b border-[#edf1ed]">
                Popular Parking Hubs
              </div>
              {matchingPresets.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => {
                    onChangeValue(preset.label);
                    onSelectLocation(preset);
                    setOpen(false);
                  }}
                  className="w-full px-3.5 py-2 text-left hover:bg-[#eff4ef] flex items-start gap-2.5 border-b border-[#f0f3f0] last:border-b-0"
                >
                  <MapPin className="w-3.5 h-3.5 text-[#10291a] shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-[#10291a] truncate">{preset.label}</div>
                    <div className="text-[11px] text-[#66766c] truncate">{preset.address}</div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
