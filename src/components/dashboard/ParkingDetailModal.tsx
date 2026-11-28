import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  MapPin,
  MessageSquare,
  Ruler,
  ShieldCheck,
  Star,
  X,
} from 'lucide-react';
import {
  calculateBillingBreakdown,
  checkVehicleCompatibility,
  isSpaceAvailableForWindow,
  validateBookingWindow,
  type ParkingSpace,
  type VehicleSpec,
} from '../../lib/parkingLogic';
import type { ListingReview } from '../../data/sampleSpaces';
import type { BookingRecord } from '../../types/dashboard';
import {
  formatCurrency,
  formatShortDateTime,
  toLocalDateTimeInputValue,
} from '../../lib/formatters';

interface ParkingDetailModalProps {
  space: ParkingSpace | null;
  distanceKm: number | null;
  currency: string;
  vehicles: VehicleSpec[];
  selectedVehicleId: string;
  onSelectVehicle: (id: string) => void;
  startIso: string;
  endIso: string;
  onChangeWindow: (startIso: string, endIso: string) => void;
  existingBookings: BookingRecord[];
  reviews: ListingReview[];
  isSaved: boolean;
  onToggleSave: (listingId: string) => void;
  onMessageOwner: (space: ParkingSpace) => void;
  onProceedToCheckout: (space: ParkingSpace) => void;
  onClose: () => void;
}

export const ParkingDetailModal: React.FC<ParkingDetailModalProps> = ({
  space,
  distanceKm,
  currency,
  vehicles,
  selectedVehicleId,
  onSelectVehicle,
  startIso,
  endIso,
  onChangeWindow,
  existingBookings,
  reviews,
  isSaved,
  onToggleSave,
  onMessageOwner,
  onProceedToCheckout,
  onClose,
}) => {
  const [photoIdx, setPhotoIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const selectedVehicle = useMemo(
    () => vehicles.find((v) => v.id === selectedVehicleId) || vehicles[0] || null,
    [vehicles, selectedVehicleId]
  );

  const spaceReviews = useMemo(
    () => (space ? reviews.filter((r) => r.listingId === space.id) : []),
    [reviews, space]
  );

  const spaceBookings = useMemo(
    () =>
      space
        ? existingBookings.filter(
            (b) => b.listingId === space.id && b.bookingStatus !== 'cancelled'
          )
        : [],
    [existingBookings, space]
  );

  if (!space) return null;

  const activePhoto = space.photos[photoIdx % space.photos.length] || space.photos[0];
  const compatibility = checkVehicleCompatibility(selectedVehicle, space);
  const timeValidation = validateBookingWindow(startIso, endIso, space.minDurationHours);
  const availableForWindow = isSpaceAvailableForWindow(space, startIso, endIso, spaceBookings);
  const previewBilling = timeValidation.valid
    ? calculateBillingBreakdown(space, startIso, endIso)
    : null;

  const canBook =
    Boolean(selectedVehicle) &&
    space.isAvailable &&
    compatibility.compatible &&
    timeValidation.valid &&
    availableForWindow;

  const handleStartChange = (val: string) => {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) {
      onChangeWindow(parsed.toISOString(), endIso);
    }
  };

  const handleEndChange = (val: string) => {
    const parsed = new Date(val);
    if (!Number.isNaN(parsed.getTime())) {
      onChangeWindow(startIso, parsed.toISOString());
    }
  };

  const avgSafety =
    spaceReviews.length > 0
      ? (spaceReviews.reduce((acc, r) => acc + r.safetyRating, 0) / spaceReviews.length).toFixed(1)
      : '—';
  const avgAccuracy =
    spaceReviews.length > 0
      ? (spaceReviews.reduce((acc, r) => acc + r.accuracyRating, 0) / spaceReviews.length).toFixed(
          1
        )
      : '—';
  const avgAccess =
    spaceReviews.length > 0
      ? (spaceReviews.reduce((acc, r) => acc + r.accessRating, 0) / spaceReviews.length).toFixed(1)
      : '—';

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={`Details for ${space.title}`}
    >
      <div className="bg-white rounded-2xl border border-[#dce3dc] max-w-4xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 bg-white/95 backdrop-blur px-5 py-4 border-b border-[#e8ede8] flex items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[#596b60]">
              <span className="font-medium text-[#10291a]">{space.parkingType}</span>
              <span>·</span>
              <span>{space.neighborhood}</span>
              {distanceKm !== null && (
                <>
                  <span>·</span>
                  <span className="font-mono">{distanceKm.toFixed(1)} km from destination</span>
                </>
              )}
              {space.isSampleListing && (
                <>
                  <span>·</span>
                  <span className="text-[#4f8a12] font-medium">Sample Marketplace Listing</span>
                </>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-semibold text-[#10291a] mt-0.5 leading-snug">
              {space.title}
            </h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => onToggleSave(space.id)}
              aria-label={isSaved ? 'Remove from saved parking' : 'Save parking space'}
              className={`h-9 px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                isSaved
                  ? 'border-red-200 bg-red-50 text-red-700'
                  : 'border-[#dce3dc] text-[#10291a] hover:bg-[#f4f7f4]'
              }`}
            >
              <Heart className={`w-3.5 h-3.5 ${isSaved ? 'fill-red-600 text-red-600' : ''}`} />
              {isSaved ? 'Saved' : 'Save'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close parking details"
              className="w-9 h-9 rounded-xl border border-[#dce3dc] flex items-center justify-center text-[#45564c] hover:bg-[#f4f7f4]"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Gallery, Specs, Facilities, Reviews */}
          <div className="lg:col-span-7 space-y-6">
            {/* Photo Gallery */}
            <div>
              <div className="relative rounded-2xl overflow-hidden bg-[#edf1ed] aspect-[16/10] border border-[#e4e9e4]">
                <img
                  src={activePhoto}
                  alt={space.title}
                  onClick={() => setLightboxOpen(true)}
                  className="w-full h-full object-cover cursor-zoom-in"
                />
                {space.photos.length > 1 && (
                  <>
                    <button
                      type="button"
                      aria-label="Previous photo"
                      onClick={() =>
                        setPhotoIdx((i) => (i - 1 + space.photos.length) % space.photos.length)
                      }
                      className="absolute left-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-[#10291a] flex items-center justify-center shadow hover:bg-white"
                    >
                      <ChevronLeft className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next photo"
                      onClick={() => setPhotoIdx((i) => (i + 1) % space.photos.length)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-white/90 text-[#10291a] flex items-center justify-center shadow hover:bg-white"
                    >
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="absolute bottom-3 right-3 px-2.5 py-1 rounded-lg bg-[#10291a]/85 text-white text-[11px] font-medium"
                >
                  Photo {photoIdx + 1} / {space.photos.length} · Expand
                </button>
              </div>
              {space.photos.length > 1 && (
                <div className="mt-2.5 flex gap-2 overflow-x-auto pb-1">
                  {space.photos.map((photo, idx) => (
                    <button
                      key={photo + idx}
                      type="button"
                      onClick={() => setPhotoIdx(idx)}
                      className={`w-20 h-14 rounded-lg overflow-hidden border-2 shrink-0 ${
                        idx === photoIdx ? 'border-[#10291a]' : 'border-transparent opacity-75'
                      }`}
                    >
                      <img src={photo} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Address & Host Row */}
            <div className="border-t border-[#ebf0eb] pt-5 flex flex-wrap items-start justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-start gap-2 text-sm text-[#10291a] font-medium">
                  <MapPin className="w-4 h-4 text-[#4f8a12] shrink-0 mt-0.5" />
                  <span>{space.address}</span>
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-[#596a60] pl-6">
                  <span>Hosted by {space.ownerName}</span>
                  <span>·</span>
                  {space.ownerVerified ? (
                    <span className="inline-flex items-center gap-1 text-[#3b7209] font-medium">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      Verified Property Owner
                    </span>
                  ) : (
                    <span className="text-[#6c7b72]">Verification pending</span>
                  )}
                  <span>·</span>
                  <span>{space.ownerResponseTime}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onMessageOwner(space)}
                className="px-3.5 py-2 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
              >
                <MessageSquare className="w-3.5 h-3.5 text-[#4f8a12]" />
                Message Host
              </button>
            </div>

            {/* Dimensions & Vehicle Clearance */}
            <div className="border-t border-[#ebf0eb] pt-5">
              <h3 className="text-sm font-semibold text-[#10291a] flex items-center gap-2">
                <Ruler className="w-4 h-4 text-[#4f8a12]" />
                Bay Dimensions &amp; Supported Vehicles
              </h3>
              <div className="mt-3 grid grid-cols-3 gap-3 text-center">
                <div className="py-2.5 px-3 rounded-xl bg-[#f6f8f6] border border-[#e7ece7]">
                  <div className="text-[11px] text-[#637469]">Max Length</div>
                  <div className="text-sm font-mono font-semibold text-[#10291a] mt-0.5">
                    {space.maxLengthMeters.toFixed(1)} m
                  </div>
                </div>
                <div className="py-2.5 px-3 rounded-xl bg-[#f6f8f6] border border-[#e7ece7]">
                  <div className="text-[11px] text-[#637469]">Max Width</div>
                  <div className="text-sm font-mono font-semibold text-[#10291a] mt-0.5">
                    {space.maxWidthMeters.toFixed(1)} m
                  </div>
                </div>
                <div className="py-2.5 px-3 rounded-xl bg-[#f6f8f6] border border-[#e7ece7]">
                  <div className="text-[11px] text-[#637469]">Clearance Height</div>
                  <div className="text-sm font-mono font-semibold text-[#10291a] mt-0.5">
                    {space.maxHeightMeters.toFixed(2)} m
                  </div>
                </div>
              </div>
              <p className="mt-2.5 text-xs text-[#55665b]">
                Allowed vehicle classes: {space.allowedVehicleTypes.join(' · ')}
              </p>
            </div>

            {/* Facilities & Rules */}
            <div className="border-t border-[#ebf0eb] pt-5 space-y-4">
              <div>
                <h3 className="text-sm font-semibold text-[#10291a]">Facilities &amp; Security</h3>
                <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs text-[#26382d]">
                  {space.facilities.map((fac) => (
                    <div key={fac} className="flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#4f8a12] shrink-0" />
                      <span>{fac}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div>
                  <h4 className="font-semibold text-[#10291a] mb-1">Access Instructions</h4>
                  <p className="text-[#4c5d53] leading-relaxed">{space.accessInstructions}</p>
                </div>
                <div>
                  <h4 className="font-semibold text-[#10291a] mb-1">Entry / Exit &amp; Cancellation</h4>
                  <p className="text-[#4c5d53] leading-relaxed">{space.entryExitRules}</p>
                  <p className="text-[#3b7209] font-medium mt-1.5">{space.cancellationPolicy}</p>
                </div>
              </div>
            </div>

            {/* Availability Schedule */}
            <div className="border-t border-[#ebf0eb] pt-5">
              <h3 className="text-sm font-semibold text-[#10291a] flex items-center gap-2">
                <Calendar className="w-4 h-4 text-[#4f8a12]" />
                Availability Calendar &amp; Blocked Windows
              </h3>
              {!space.isAvailable ? (
                <p className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3.5 py-2.5">
                  This parking space is currently paused by the owner and cannot be booked right now.
                </p>
              ) : space.blockedWindows.length === 0 && spaceBookings.length === 0 ? (
                <p className="mt-2 text-xs text-[#3b7209]">
                  No owner blocks or active overlapping reservations currently scheduled.
                </p>
              ) : (
                <div className="mt-2.5 space-y-1.5 text-xs">
                  {space.blockedWindows.map((blk, i) => (
                    <div
                      key={`blk-${i}`}
                      className="flex items-center justify-between py-2 px-3 rounded-lg bg-[#f6f8f6] text-[#45564c]"
                    >
                      <span className="font-mono">
                        {formatShortDateTime(blk.startIso)} – {formatShortDateTime(blk.endIso)}
                      </span>
                      <span className="text-amber-700 font-medium">{blk.reason || 'Unavailable'}</span>
                    </div>
                  ))}
                  {spaceBookings.map((bk) => (
                    <div
                      key={bk.id}
                      className="flex items-center justify-between py-2 px-3 rounded-lg bg-[#f6f8f6] text-[#45564c]"
                    >
                      <span className="font-mono">
                        {formatShortDateTime(bk.startIso)} – {formatShortDateTime(bk.endIso)}
                      </span>
                      <span className="text-[#10291a] font-medium">Reserved ({bk.id})</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Reviews */}
            <div className="border-t border-[#ebf0eb] pt-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-semibold text-[#10291a] flex items-center gap-1.5">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  {space.rating.toFixed(1)} · {space.reviewCount} reviews
                </h3>
                {spaceReviews.length > 0 && (
                  <div className="text-xs text-[#596a60] font-mono">
                    Safety {avgSafety} · Accuracy {avgAccuracy} · Access {avgAccess}
                  </div>
                )}
              </div>
              <div className="mt-3 space-y-3">
                {spaceReviews.length === 0 ? (
                  <p className="text-xs text-[#64756a]">
                    No written reviews yet for this space. Complete a booking to leave the first review.
                  </p>
                ) : (
                  spaceReviews.map((rev) => (
                    <div key={rev.id} className="pb-3 border-b border-[#f0f3f0] last:border-b-0">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-[#10291a]">{rev.authorName}</span>
                        <span className="font-mono text-[#596a60]">
                          ★ {rev.rating.toFixed(1)} ·{' '}
                          {new Date(rev.createdAtIso).toLocaleDateString()}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-[#43544a] leading-relaxed">{rev.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Live Booking & Compatibility Guard Card */}
          <div className="lg:col-span-5">
            <div className="sticky top-20 rounded-2xl border border-[#dce3dc] bg-[#fafcfa] p-5 space-y-4">
              {/* Pricing Grid */}
              <div className="flex items-baseline justify-between border-b border-[#e8ede8] pb-4">
                <div>
                  <span className="text-2xl font-mono font-bold text-[#10291a] tabular-nums">
                    {formatCurrency(space.hourlyRate, currency)}
                  </span>
                  <span className="text-xs text-[#607166]"> / hour</span>
                </div>
                <div className="text-right text-[11px] text-[#596a60] font-mono">
                  <div>Daily {formatCurrency(space.dailyRate, currency)}</div>
                  <div>Overnight {formatCurrency(space.overnightRate, currency)}</div>
                </div>
              </div>

              {/* Vehicle Selector & Compatibility Guard */}
              <div>
                <label className="text-xs font-semibold text-[#10291a] flex items-center gap-1.5 mb-1.5">
                  <Car className="w-3.5 h-3.5 text-[#4f8a12]" />
                  Select Vehicle for Compatibility Check
                </label>
                {vehicles.length === 0 ? (
                  <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                    Add a vehicle in My Vehicles before booking.
                  </div>
                ) : (
                  <select
                    value={selectedVehicle?.id || ''}
                    onChange={(e) => onSelectVehicle(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#dce3dc] bg-white text-xs text-[#10291a] focus:outline-none focus:border-[#10291a]"
                  >
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.nickname} ({v.vehicleType} · {v.plateNumber} · {v.lengthMeters}×
                        {v.widthMeters}×{v.heightMeters}m)
                      </option>
                    ))}
                  </select>
                )}

                {selectedVehicle && (
                  <div
                    className={`mt-2 p-2.5 rounded-xl text-xs flex items-start gap-2 ${
                      compatibility.compatible
                        ? 'bg-[#edf7e6] text-[#224b08]'
                        : 'bg-red-50 text-red-800 border border-red-200'
                    }`}
                  >
                    {compatibility.compatible ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#4f8a12]" />
                        <span>
                          Compatible with {selectedVehicle.brand} {selectedVehicle.model} (
                          {selectedVehicle.lengthMeters}m × {selectedVehicle.widthMeters}m ×{' '}
                          {selectedVehicle.heightMeters}m).
                        </span>
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                        <div className="space-y-1">
                          <div className="font-semibold">Vehicle Incompatible — Booking Blocked</div>
                          {compatibility.reasons.map((reason, idx) => (
                            <p key={idx}>{reason}</p>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                )}
              </div>

              {/* Date & Time Window */}
              <div className="space-y-2.5">
                <div>
                  <label className="text-xs font-medium text-[#47584e] block mb-1">
                    Arrival Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInputValue(new Date(startIso))}
                    onChange={(e) => handleStartChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#dce3dc] bg-white text-xs font-mono text-[#10291a]"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-[#47584e] block mb-1">
                    Departure Date &amp; Time
                  </label>
                  <input
                    type="datetime-local"
                    value={toLocalDateTimeInputValue(new Date(endIso))}
                    onChange={(e) => handleEndChange(e.target.value)}
                    className="w-full h-10 px-3 rounded-xl border border-[#dce3dc] bg-white text-xs font-mono text-[#10291a]"
                  />
                </div>

                {!timeValidation.valid && (
                  <p className="text-xs text-red-700 font-medium">{timeValidation.error}</p>
                )}
                {timeValidation.valid && !availableForWindow && (
                  <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
                    This time window overlaps a blocked or already-reserved slot. Adjust arrival or
                    departure time.
                  </p>
                )}
              </div>

              {/* Live Price Estimate */}
              {previewBilling && (
                <div className="border-t border-[#e8ede8] pt-3.5 space-y-1.5 text-xs">
                  <div className="flex justify-between text-[#4c5d53]">
                    <span>
                      Parking ({previewBilling.durationHours}h · {previewBilling.rateMode} rate)
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBilling.parkingCharge, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#4c5d53]">
                    <span>Platform fee (8%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBilling.platformFee, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#4c5d53]">
                    <span>Taxes (12% GST)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBilling.taxAmount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-2 border-t border-[#e8ede8] text-sm font-semibold text-[#10291a]">
                    <span>Estimated Total</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(previewBilling.totalAmount, currency)}
                    </span>
                  </div>
                </div>
              )}

              <button
                type="button"
                disabled={!canBook}
                onClick={() => onProceedToCheckout(space)}
                className="w-full py-3 px-4 rounded-xl bg-[#10291a] text-white text-sm font-semibold hover:bg-[#1a3e28] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
              >
                {!space.isAvailable
                  ? 'Currently Unavailable'
                  : !compatibility.compatible
                    ? 'Incompatible Vehicle'
                    : !availableForWindow
                      ? 'Slot Unavailable'
                      : 'Book This Parking'}
              </button>

              <p className="text-[11px] text-[#637469] text-center flex items-center justify-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-[#4f8a12]" />
                Min stay {space.minDurationHours}h · Promo codes applied at checkout
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Photo Lightbox */}
      {lightboxOpen && (
        <div
          className="fixed inset-0 z-[160] bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxOpen(false)}
        >
          <button
            type="button"
            aria-label="Close lightbox"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-5 right-5 w-10 h-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={activePhoto}
            alt={space.title}
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[85vh] rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
