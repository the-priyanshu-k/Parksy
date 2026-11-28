import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  Flag,
  MessageSquare,
  Navigation,
  Plus,
  QrCode,
  Star,
  XCircle,
} from 'lucide-react';
import { calculateCancellationRefund, type ParkingSpace } from '../../lib/parkingLogic';
import type { BookingRecord, BookingStatus, PaymentRecord } from '../../types/dashboard';
import {
  downloadBookingReceipt,
  formatCurrency,
  formatShortDateTime,
} from '../../lib/formatters';

interface MyBookingsViewProps {
  bookings: BookingRecord[];
  payments: PaymentRecord[];
  spaces: ParkingSpace[];
  onOpenQr: (booking: BookingRecord) => void;
  onNavigateRoute: (booking: BookingRecord) => void;
  onCancelBooking: (booking: BookingRecord) => Promise<void>;
  onExtendBooking: (booking: BookingRecord, extraHours: number) => Promise<void>;
  onMarkBookingLifecycle: (booking: BookingRecord, status: BookingStatus) => Promise<void>;
  onMessageOwner: (booking: BookingRecord) => void;
  onReportIssue: (booking: BookingRecord) => void;
  onSubmitReview: (payload: {
    bookingId: string;
    listingId: string;
    rating: number;
    safetyRating: number;
    accuracyRating: number;
    accessRating: number;
    comment: string;
  }) => Promise<void>;
  onGoFindParking: () => void;
}

const TABS: { id: 'all' | BookingStatus; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'active', label: 'Active' },
  { id: 'completed', label: 'Completed' },
  { id: 'cancelled', label: 'Cancelled' },
];

export const MyBookingsView: React.FC<MyBookingsViewProps> = ({
  bookings,
  payments,
  spaces,
  onOpenQr,
  onNavigateRoute,
  onCancelBooking,
  onExtendBooking,
  onMarkBookingLifecycle,
  onMessageOwner,
  onReportIssue,
  onSubmitReview,
  onGoFindParking,
}) => {
  const [tab, setTab] = useState<'all' | BookingStatus>('all');
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);
  const [extendTargetId, setExtendTargetId] = useState<string | null>(null);
  const [extendHours, setExtendHours] = useState<number>(1);
  const [reviewTarget, setReviewTarget] = useState<BookingRecord | null>(null);
  const [rating, setRating] = useState(5);
  const [safetyRating, setSafetyRating] = useState(5);
  const [accuracyRating, setAccuracyRating] = useState(5);
  const [accessRating, setAccessRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const filtered = useMemo(
    () => (tab === 'all' ? bookings : bookings.filter((b) => b.bookingStatus === tab)),
    [bookings, tab]
  );

  const handleConfirmCancel = async (booking: BookingRecord) => {
    setBusyId(booking.id);
    setFeedback(null);
    try {
      await onCancelBooking(booking);
      setConfirmCancelId(null);
      setFeedback({ type: 'ok', text: `Booking ${booking.id} cancelled according to refund policy.` });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to cancel booking.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmExtend = async (booking: BookingRecord) => {
    setBusyId(booking.id);
    setFeedback(null);
    try {
      await onExtendBooking(booking, extendHours);
      setExtendTargetId(null);
      setFeedback({
        type: 'ok',
        text: `Booking ${booking.id} extended by +${extendHours} hour(s) and QR updated.`,
      });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to extend booking.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget || !reviewComment.trim()) return;
    setBusyId(reviewTarget.id);
    try {
      await onSubmitReview({
        bookingId: reviewTarget.id,
        listingId: reviewTarget.listingId,
        rating,
        safetyRating,
        accuracyRating,
        accessRating,
        comment: reviewComment.trim(),
      });
      setReviewTarget(null);
      setReviewComment('');
      setFeedback({ type: 'ok', text: 'Thank you — your review has been published.' });
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to submit review.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">My Bookings</h1>
          <p className="text-xs text-[#596a60]">
            Manage upcoming, active, completed, and cancelled parking reservations.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 bg-white p-1 rounded-xl border border-[#e4e9e4]">
          {TABS.map((t) => {
            const count =
              t.id === 'all'
                ? bookings.length
                : bookings.filter((b) => b.bookingStatus === t.id).length;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                  tab === t.id
                    ? 'bg-[#10291a] text-white'
                    : 'text-[#4e5f55] hover:bg-[#f4f7f4]'
                }`}
              >
                {t.label} ({count})
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          className={`px-4 py-3 rounded-xl text-xs flex items-center gap-2 border ${
            feedback.type === 'ok'
              ? 'bg-[#edf7e6] border-[#cde6ba] text-[#1f4a07]'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-10 text-center">
          <Calendar className="w-8 h-8 text-[#7d8f83] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#10291a]">No bookings in this view</h3>
          <p className="text-xs text-[#5d6e63] mt-1">
            When you reserve a parking bay, your reservation details and QR pass will appear here.
          </p>
          <button
            type="button"
            onClick={onGoFindParking}
            className="mt-4 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-medium"
          >
            Find Parking
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((booking) => {
            const space = spaces.find((s) => s.id === booking.listingId);
            const payment = payments.find((p) => p.id === booking.paymentId);
            const refundPreview = calculateCancellationRefund(
              booking.totalAmount,
              booking.startIso,
              space?.freeCancellationHoursBefore ?? 2
            );
            const isBusy = busyId === booking.id;

            return (
              <article
                key={booking.id}
                className="bg-white rounded-2xl border border-[#e4e9e4] p-4 sm:p-5 space-y-4"
              >
                <div className="flex flex-col md:flex-row gap-4">
                  <img
                    src={booking.listingPhoto}
                    alt={booking.listingTitle}
                    className="w-full md:w-36 h-28 rounded-xl object-cover border border-[#e4e9e4] shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-semibold text-[#10291a]">{booking.id}</span>
                        <span>·</span>
                        <span
                          className={`font-semibold capitalize ${
                            booking.bookingStatus === 'cancelled'
                              ? 'text-red-700'
                              : booking.bookingStatus === 'completed'
                                ? 'text-[#55665b]'
                                : 'text-[#3b7209]'
                          }`}
                        >
                          {booking.bookingStatus}
                        </span>
                        <span>·</span>
                        <span className="text-[#596a60] capitalize">
                          Payment: {booking.paymentStatus.replace('_', ' ')}
                        </span>
                      </div>
                      <div className="text-base font-mono font-bold text-[#10291a] tabular-nums">
                        {formatCurrency(booking.totalAmount, booking.currency)}
                      </div>
                    </div>

                    <h3 className="text-base font-semibold text-[#10291a]">
                      {booking.listingTitle}
                    </h3>
                    <p className="text-xs text-[#596a60]">{booking.listingAddress}</p>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#314338] pt-1">
                      <span className="inline-flex items-center gap-1.5 font-mono">
                        <Clock className="w-3.5 h-3.5 text-[#4f8a12]" />
                        {formatShortDateTime(booking.startIso)} – {formatShortDateTime(booking.endIso)}{' '}
                        ({booking.durationHours}h)
                      </span>
                      <span>
                        Vehicle: <strong>{booking.vehicleLabel}</strong> ({booking.vehiclePlate})
                      </span>
                      <span>Host: {booking.ownerName}</span>
                    </div>

                    {booking.refundAmount > 0 && (
                      <p className="text-xs text-[#3b7209] font-medium">
                        Refund processed: {formatCurrency(booking.refundAmount, booking.currency)}
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Row */}
                <div className="pt-3 border-t border-[#f0f3f0] flex flex-wrap items-center gap-2">
                  {booking.bookingStatus !== 'cancelled' && (
                    <button
                      type="button"
                      onClick={() => onOpenQr(booking)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#10291a] text-white text-xs font-medium inline-flex items-center gap-1.5 hover:bg-[#1a3e28]"
                    >
                      <QrCode className="w-3.5 h-3.5 text-[#c6f35c]" />
                      View QR Code
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onNavigateRoute(booking)}
                    className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
                  >
                    <Navigation className="w-3.5 h-3.5 text-[#4f8a12]" />
                    Navigate
                  </button>

                  {(booking.bookingStatus === 'upcoming' || booking.bookingStatus === 'active') && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setExtendTargetId(extendTargetId === booking.id ? null : booking.id);
                          setConfirmCancelId(null);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
                      >
                        <Plus className="w-3.5 h-3.5 text-[#4f8a12]" />
                        Extend
                      </button>

                      {booking.bookingStatus === 'upcoming' ? (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onMarkBookingLifecycle(booking, 'active')}
                          className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4]"
                        >
                          Check In
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void onMarkBookingLifecycle(booking, 'completed')}
                          className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4]"
                        >
                          Complete Stay
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setConfirmCancelId(confirmCancelId === booking.id ? null : booking.id);
                          setExtendTargetId(null);
                        }}
                        className="px-3 py-1.5 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel
                      </button>
                    </>
                  )}

                  {booking.bookingStatus === 'completed' && !booking.reviewSubmitted && (
                    <button
                      type="button"
                      onClick={() => setReviewTarget(booking)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#edf7e6] border border-[#cde6ba] text-xs font-semibold text-[#1f4a07] inline-flex items-center gap-1.5 hover:bg-[#e1f2d5]"
                    >
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      Leave Review
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onMessageOwner(booking)}
                    className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
                  >
                    <MessageSquare className="w-3.5 h-3.5 text-[#4f8a12]" />
                    Contact Owner
                  </button>

                  <button
                    type="button"
                    onClick={() => downloadBookingReceipt(booking, payment)}
                    className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5 text-[#4f8a12]" />
                    Receipt
                  </button>

                  <button
                    type="button"
                    onClick={() => onReportIssue(booking)}
                    className="px-3 py-1.5 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#5c6d62] hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report Issue
                  </button>
                </div>

                {/* Inline Extension Drawer */}
                {extendTargetId === booking.id && (
                  <div className="p-3.5 rounded-xl bg-[#f6f8f6] border border-[#dce3dc] flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-[#10291a]">Extend stay by:</span>
                      {[1, 2, 3].map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setExtendHours(h)}
                          className={`px-2.5 py-1 rounded-lg font-mono border ${
                            extendHours === h
                              ? 'bg-[#10291a] text-white border-[#10291a]'
                              : 'bg-white text-[#10291a] border-[#dce3dc]'
                          }`}
                        >
                          +{h}h
                        </button>
                      ))}
                      <span className="text-[#596a60]">
                        (Checks availability &amp; updates QR credential)
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setExtendTargetId(null)}
                        className="px-3 py-1.5 rounded-lg border border-[#dce3dc] bg-white text-[#4c5d53]"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirmExtend(booking)}
                        className="px-3.5 py-1.5 rounded-lg bg-[#10291a] text-white font-medium disabled:opacity-50"
                      >
                        Confirm +{extendHours}h Extension
                      </button>
                    </div>
                  </div>
                )}

                {/* Inline Cancel Policy Confirmation */}
                {confirmCancelId === booking.id && (
                  <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <div className="text-red-900">
                      <div className="font-semibold">Confirm Cancellation Policy</div>
                      <p className="mt-0.5">{refundPreview.summary}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmCancelId(null)}
                        className="px-3 py-1.5 rounded-lg border border-red-200 bg-white text-red-900"
                      >
                        Keep Booking
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleConfirmCancel(booking)}
                        className="px-3.5 py-1.5 rounded-lg bg-red-700 text-white font-medium disabled:opacity-50"
                      >
                        Confirm Cancel
                      </button>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Post-Completion Review Modal */}
      {reviewTarget && (
        <div
          className="fixed inset-0 z-[150] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={(e) => void handleReviewSubmit(e)}
            className="bg-white rounded-2xl border border-[#dce3dc] max-w-md w-full p-5 space-y-4 shadow-2xl"
          >
            <div>
              <h3 className="text-base font-semibold text-[#10291a]">Rate Your Parking Stay</h3>
              <p className="text-xs text-[#596a60] mt-0.5">{reviewTarget.listingTitle}</p>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              {(
                [
                  { label: 'Overall Rating', val: rating, set: setRating },
                  { label: 'Safety', val: safetyRating, set: setSafetyRating },
                  { label: 'Listing Accuracy', val: accuracyRating, set: setAccuracyRating },
                  { label: 'Ease of Access', val: accessRating, set: setAccessRating },
                ] as const
              ).map(({ label, val, set }) => (
                <div key={label}>
                  <label className="font-medium text-[#46574c] block mb-1">{label}</label>
                  <select
                    value={val}
                    onChange={(e) => set(Number(e.target.value))}
                    className="w-full h-9 px-2.5 rounded-lg border border-[#dce3dc] bg-white font-mono"
                  >
                    {[5, 4, 3, 2, 1].map((n) => (
                      <option key={n} value={n}>
                        {n} / 5
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>

            <div>
              <label className="text-xs font-medium text-[#46574c] block mb-1">Your Review</label>
              <textarea
                rows={3}
                required
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="Share how clear the access instructions, bay width, and security felt..."
                className="w-full p-3 rounded-xl border border-[#dce3dc] text-xs text-[#10291a] focus:outline-none focus:border-[#10291a]"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReviewTarget(null)}
                className="px-3.5 py-2 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#4c5d53]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busyId === reviewTarget.id}
                className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold"
              >
                Submit Review
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
