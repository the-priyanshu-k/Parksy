import React, { useMemo, useState } from 'react';
import { Check, Columns3, Heart, ShieldCheck, Star } from 'lucide-react';
import type { ParkingSpace } from '../../lib/parkingLogic';
import { formatCurrency } from '../../lib/formatters';

interface SavedParkingViewProps {
  spaces: ParkingSpace[];
  savedListingIds: string[];
  currency: string;
  onToggleSave: (listingId: string) => void;
  onOpenDetails: (listingId: string) => void;
  onGoFindParking: () => void;
}

export const SavedParkingView: React.FC<SavedParkingViewProps> = ({
  spaces,
  savedListingIds,
  currency,
  onToggleSave,
  onOpenDetails,
  onGoFindParking,
}) => {
  const [compareIds, setCompareIds] = useState<string[]>([]);

  const savedSpaces = useMemo(
    () => spaces.filter((s) => savedListingIds.includes(s.id)),
    [spaces, savedListingIds]
  );

  const comparedSpaces = useMemo(
    () => savedSpaces.filter((s) => compareIds.includes(s.id)),
    [savedSpaces, compareIds]
  );

  const toggleCompare = (id: string) => {
    setCompareIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">Saved Parking</h1>
          <p className="text-xs text-[#596a60]">
            Bookmark favourite spaces and select up to 3 to compare pricing, clearance, and
            security side by side.
          </p>
        </div>
        {compareIds.length > 0 && (
          <button
            type="button"
            onClick={() => setCompareIds([])}
            className="text-xs font-medium text-[#4f8a12] hover:underline"
          >
            Clear comparison ({compareIds.length})
          </button>
        )}
      </div>

      {/* Side-by-side comparison table */}
      {comparedSpaces.length >= 2 && (
        <section className="bg-white rounded-2xl border border-[#10291a]/25 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#e8ede8] flex items-center gap-2 bg-[#fafcfa]">
            <Columns3 className="w-4 h-4 text-[#4f8a12]" />
            <h2 className="text-sm font-semibold text-[#10291a]">
              Side-by-Side Comparison ({comparedSpaces.length} spaces)
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="border-b border-[#edf1ed] text-[#5c6d62]">
                  <th className="py-3 px-4 font-medium w-36">Attribute</th>
                  {comparedSpaces.map((s) => (
                    <th key={s.id} className="py-3 px-4 font-semibold text-[#10291a]">
                      {s.title}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f3f0]">
                <tr>
                  <td className="py-2.5 px-4 text-[#637469]">Hourly / Daily</td>
                  {comparedSpaces.map((s) => (
                    <td key={s.id} className="py-2.5 px-4 font-mono font-semibold text-[#10291a]">
                      {formatCurrency(s.hourlyRate, currency)}/hr ·{' '}
                      {formatCurrency(s.dailyRate, currency)}/day
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#637469]">Availability</td>
                  {comparedSpaces.map((s) => (
                    <td
                      key={s.id}
                      className={`py-2.5 px-4 font-medium ${
                        s.isAvailable ? 'text-[#3b7209]' : 'text-amber-700'
                      }`}
                    >
                      {s.isAvailable ? 'Accepting bookings' : 'Currently unavailable'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#637469]">Clearance (L×W×H)</td>
                  {comparedSpaces.map((s) => (
                    <td key={s.id} className="py-2.5 px-4 font-mono">
                      {s.maxLengthMeters}m × {s.maxWidthMeters}m × {s.maxHeightMeters}m
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#637469]">Owner Status</td>
                  {comparedSpaces.map((s) => (
                    <td key={s.id} className="py-2.5 px-4">
                      {s.ownerVerified ? 'Verified Owner' : 'Verification pending'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#637469]">Rating</td>
                  {comparedSpaces.map((s) => (
                    <td key={s.id} className="py-2.5 px-4 font-mono">
                      ★ {s.rating.toFixed(1)} ({s.reviewCount})
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#637469]">Facilities</td>
                  {comparedSpaces.map((s) => (
                    <td key={s.id} className="py-2.5 px-4 text-[#43544a]">
                      {s.facilities.join(', ')}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2.5 px-4 text-[#637469]">Action</td>
                  {comparedSpaces.map((s) => (
                    <td key={s.id} className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => onOpenDetails(s.id)}
                        className="px-3 py-1.5 rounded-lg bg-[#10291a] text-white font-medium"
                      >
                        View &amp; Book
                      </button>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </section>
      )}

      {savedSpaces.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-10 text-center">
          <Heart className="w-8 h-8 text-[#7d8f83] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#10291a]">No saved parking spaces yet</h3>
          <p className="text-xs text-[#5d6e63] mt-1">
            Tap the heart icon on any listing in Find Parking to save and compare it here.
          </p>
          <button
            type="button"
            onClick={onGoFindParking}
            className="mt-4 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-medium"
          >
            Explore Parking
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {savedSpaces.map((space) => {
            const comparing = compareIds.includes(space.id);
            return (
              <article
                key={space.id}
                className="bg-white rounded-2xl border border-[#e4e9e4] overflow-hidden flex flex-col"
              >
                <div className="relative aspect-[16/10] bg-[#edf1ed]">
                  <img
                    src={space.photos[0]}
                    alt={space.title}
                    className={`w-full h-full object-cover ${!space.isAvailable ? 'grayscale opacity-75' : ''}`}
                  />
                  <button
                    type="button"
                    onClick={() => onToggleSave(space.id)}
                    aria-label="Remove saved parking"
                    className="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/95 flex items-center justify-center shadow"
                  >
                    <Heart className="w-4 h-4 fill-red-600 text-red-600" />
                  </button>
                  {!space.isAvailable && (
                    <div className="absolute bottom-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#10291a]/90 text-white text-[11px] font-medium">
                      Unavailable right now
                    </div>
                  )}
                </div>

                <div className="p-4 flex-1 flex flex-col">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#10291a] leading-snug">
                      {space.title}
                    </h3>
                    <span className="text-sm font-mono font-bold text-[#10291a] shrink-0">
                      {formatCurrency(space.hourlyRate, currency)}/hr
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#596a60] flex flex-wrap items-center gap-1.5">
                    <span>{space.neighborhood}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5 text-[#10291a] font-medium">
                      <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                      {space.rating.toFixed(1)}
                    </span>
                    {space.ownerVerified && (
                      <>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5 text-[#3b7209]">
                          <ShieldCheck className="w-3 h-3" />
                          Verified
                        </span>
                      </>
                    )}
                  </div>

                  <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#f0f3f0]">
                    <button
                      type="button"
                      onClick={() => toggleCompare(space.id)}
                      className={`px-2.5 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center gap-1 ${
                        comparing
                          ? 'border-[#10291a] bg-[#f2f7f0] text-[#10291a]'
                          : 'border-[#dce3dc] text-[#4c5d53] hover:bg-[#f4f7f4]'
                      }`}
                    >
                      {comparing && <Check className="w-3 h-3 text-[#4f8a12]" />}
                      {comparing ? 'Comparing' : 'Compare'}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenDetails(space.id)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#10291a] text-white text-xs font-medium hover:bg-[#1a3e28]"
                    >
                      {space.isAvailable ? 'Book Now' : 'View Details'}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
