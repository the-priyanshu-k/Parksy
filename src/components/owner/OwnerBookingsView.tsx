import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Car,
  CheckCircle2,
  Clock,
  LogIn,
  LogOut as LogOutIcon,
  MessageSquare,
  QrCode,
  Search,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { formatCurrency, formatShortDateTime } from '../../lib/formatters';
import { calculateOwnerTransaction } from '../../lib/ownerLogic';
import type { OwnerBookingRecord, OwnerParkingListing } from '../../types/owner';

interface OwnerBookingsViewProps {
  bookings: OwnerBookingRecord[];
  listings: OwnerParkingListing[];
  currency: string;
  initialListingFilter?: string | null;
  initialSelectedBookingId?: string | null;
  isStaffReadOnly?: boolean;
  onCheckIn: (bookingId: string) => Promise<void>;
  onCheckOut: (bookingId: string) => Promise<void>;
  onCancelBooking: (bookingId: string, reason: string) => Promise<void>;
  onReportIssue: (bookingId: string, issue: string) => Promise<void>;
  onVerifyInScanner: (booking: OwnerBookingRecord) => void;
  onContactCustomer: (booking: OwnerBookingRecord) => void;
}

type BookingTab = 'all' | 'upcoming' | 'active' | 'completed' | 'cancelled' | 'refunds';

const STATUS_TEXT: Record<string, string> = {
  upcoming: 'text-[#1e5421]',
  active: 'text-[#4f8a12]',
  completed: 'text-[#3f5147]',
  cancelled: 'text-[#b42318]',
  expired: 'text-[#b54708]',
};

export const OwnerBookingsView: React.FC<OwnerBookingsViewProps> = ({
  bookings,
  listings,
  currency,
  initialListingFilter,
  initialSelectedBookingId,
  isStaffReadOnly = false,
  onCheckIn,
  onCheckOut,
  onCancelBooking,
  onReportIssue,
  onVerifyInScanner,
  onContactCustomer,
}) => {
  const [activeTab, setActiveTab] = useState<BookingTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [listingFilter, setListingFilter] = useState<string>(initialListingFilter || 'all');
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    initialSelectedBookingId || null
  );

  const [showCancelForm, setShowCancelForm] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [showIssueForm, setShowIssueForm] = useState(false);
  const [issueNote, setIssueNote] = useState('');
  const [busyAction, setBusyAction] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (initialListingFilter) setListingFilter(initialListingFilter);
  }, [initialListingFilter]);

  useEffect(() => {
    if (initialSelectedBookingId) setSelectedBookingId(initialSelectedBookingId);
  }, [initialSelectedBookingId]);

  const selectedBooking = useMemo(
    () => bookings.find((b) => b.id === selectedBookingId) || null,
    [bookings, selectedBookingId]
  );

  const tabCounts = useMemo(
    () => ({
      all: bookings.length,
      upcoming: bookings.filter((b) => b.bookingStatus === 'upcoming').length,
      active: bookings.filter((b) => b.bookingStatus === 'active').length,
      completed: bookings.filter((b) => b.bookingStatus === 'completed').length,
      cancelled: bookings.filter((b) => b.bookingStatus === 'cancelled').length,
      refunds: bookings.filter(
        (b) =>
          b.paymentStatus === 'refunded' ||
          b.paymentStatus === 'partially_refunded' ||
          (b.refundAmount || 0) > 0
      ).length,
    }),
    [bookings]
  );

  const filteredBookings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return bookings.filter((b) => {
      if (listingFilter !== 'all' && b.listingId !== listingFilter) return false;
      if (activeTab === 'upcoming' && b.bookingStatus !== 'upcoming') return false;
      if (activeTab === 'active' && b.bookingStatus !== 'active') return false;
      if (activeTab === 'completed' && b.bookingStatus !== 'completed') return false;
      if (activeTab === 'cancelled' && b.bookingStatus !== 'cancelled') return false;
      if (
        activeTab === 'refunds' &&
        b.paymentStatus !== 'refunded' &&
        b.paymentStatus !== 'partially_refunded' &&
        !(b.refundAmount && b.refundAmount > 0)
      ) {
        return false;
      }
      if (q) {
        const hay = `${b.id} ${b.customerName} ${b.listingTitle} ${b.vehiclePlate} ${b.vehicleLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bookings, activeTab, listingFilter, searchQuery]);

  const handleAction = async (fn: () => Promise<void>, successMessage: string) => {
    setBusyAction(true);
    setFeedback(null);
    try {
      await fn();
      setFeedback({ type: 'success', text: successMessage });
      setShowCancelForm(false);
      setCancelReason('');
      setShowIssueForm(false);
      setIssueNote('');
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Action failed.',
      });
    } finally {
      setBusyAction(false);
    }
  };

  const selectedTxn = useMemo(
    () => (selectedBooking ? calculateOwnerTransaction(selectedBooking) : null),
    [selectedBooking]
  );

  return (
    <div className="space-y-5">
      {/* Tabs & Filters */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#edf1ed] pb-3">
          {(
            [
              { id: 'all', label: 'All Bookings' },
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'active', label: 'Active' },
              { id: 'completed', label: 'Completed' },
              { id: 'cancelled', label: 'Cancelled' },
              { id: 'refunds', label: 'Refunds' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition ${
                activeTab === tab.id
                  ? 'bg-[#10291a] text-white'
                  : 'text-[#596a60] hover:bg-[#f4f7f4] hover:text-[#10291a]'
              }`}
            >
              {tab.label} ({tabCounts[tab.id]})
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-[#6b7d72] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by booking ID, customer name, vehicle plate, or parking space..."
              aria-label="Search bookings"
              className="w-full rounded-xl border border-[#d6ded6] pl-10 pr-3.5 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
            />
          </div>
          <select
            aria-label="Filter by parking space"
            value={listingFilter}
            onChange={(e) => setListingFilter(e.target.value)}
            className="rounded-xl border border-[#d6ded6] bg-white px-3.5 py-2 text-xs font-medium text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
          >
            <option value="all">All Parking Spaces</option>
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Bookings Table */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] overflow-hidden">
        {filteredBookings.length === 0 ? (
          <div className="p-10 text-center">
            <p className="text-sm font-semibold text-[#10291a]">No matching bookings found</p>
            <p className="text-xs text-[#596a60] mt-1">
              Try adjusting the booking status tab, space filter, or search text.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-[#edf1ed] bg-[#fafbfa] text-[11px] font-semibold uppercase tracking-wide text-[#596a60]">
                  <th className="py-3 px-4">Booking ID</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Parking Space</th>
                  <th className="py-3 px-4">Vehicle</th>
                  <th className="py-3 px-4">Schedule</th>
                  <th className="py-3 px-4">Gross / Payment</th>
                  <th className="py-3 px-4">QR &amp; Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#edf1ed] text-xs">
                {filteredBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-[#fafdf7] transition">
                    <td className="py-3.5 px-4 font-semibold text-[#10291a] tabular-nums whitespace-nowrap">
                      {b.id}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="font-semibold text-[#10291a]">{b.customerName}</div>
                      <div className="text-[11px] text-[#596a60]">{b.customerPhoneMasked}</div>
                    </td>
                    <td className="py-3.5 px-4 max-w-[200px]">
                      <div className="font-medium text-[#10291a] truncate">{b.listingTitle}</div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#10291a] tabular-nums">{b.vehiclePlate}</div>
                      <div className="text-[11px] text-[#596a60]">
                        {b.vehicleType} · {b.vehicleLabel}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap tabular-nums text-[#3f5147]">
                      <div>{formatShortDateTime(b.startIso)}</div>
                      <div className="text-[11px] text-[#6b7d72]">
                        to {formatShortDateTime(b.endIso)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-semibold text-[#10291a] tabular-nums">
                        {formatCurrency(b.totalAmount, currency)}
                      </div>
                      <div className="text-[11px] text-[#596a60] capitalize">
                        {b.paymentStatus.replace('_', ' ')}
                        {b.refundAmount ? ` · Refund ${formatCurrency(b.refundAmount, currency)}` : ''}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className={`font-semibold capitalize ${STATUS_TEXT[b.bookingStatus] || 'text-[#10291a]'}`}>
                        {b.bookingStatus}
                      </div>
                      <div className="text-[11px] text-[#596a60] uppercase">QR {b.qrStatus}</div>
                    </td>
                    <td className="py-3.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedBookingId(b.id);
                          setFeedback(null);
                          setShowCancelForm(false);
                          setShowIssueForm(false);
                        }}
                        className="px-3 py-1.5 rounded-lg border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4]"
                      >
                        Details
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Booking Details Modal */}
      {selectedBooking && selectedTxn && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Booking details for ${selectedBooking.id}`}
          className="fixed inset-0 z-50 bg-black/45 flex items-center justify-center p-4 overflow-y-auto"
        >
          <div className="bg-white rounded-2xl border border-[#e4e9e4] max-w-2xl w-full max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="sticky top-0 bg-white border-b border-[#edf1ed] px-6 py-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#10291a] tabular-nums">
                  Booking {selectedBooking.id}
                </h3>
                <p className="text-xs text-[#596a60] mt-0.5">
                  {selectedBooking.listingTitle} ·{' '}
                  <span className="capitalize font-semibold">{selectedBooking.bookingStatus}</span>
                </p>
              </div>
              <button
                type="button"
                aria-label="Close booking details"
                onClick={() => setSelectedBookingId(null)}
                className="p-2 rounded-lg hover:bg-[#f4f7f4] text-[#596a60]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-6 space-y-5">
              {feedback && (
                <div
                  role={feedback.type === 'error' ? 'alert' : 'status'}
                  className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-start gap-2 ${
                    feedback.type === 'error'
                      ? 'bg-[#fef3f2] border-[#fecdca] text-[#b42318]'
                      : 'bg-[#edf7e6] border-[#cde5bc] text-[#28530b]'
                  }`}
                >
                  {feedback.type === 'error' ? (
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* Customer & Vehicle Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-[#edf1ed] bg-[#fafbfa] p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#10291a]">
                    <User className="w-3.5 h-3.5 text-[#4f8a12]" />
                    Customer Details
                  </div>
                  <div className="text-sm font-semibold text-[#10291a]">{selectedBooking.customerName}</div>
                  <div className="text-xs text-[#596a60]">{selectedBooking.customerEmail}</div>
                  <div className="text-xs text-[#596a60]">{selectedBooking.customerPhoneMasked}</div>
                </div>

                <div className="rounded-xl border border-[#edf1ed] bg-[#fafbfa] p-4 space-y-1.5">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-[#10291a]">
                    <Car className="w-3.5 h-3.5 text-[#4f8a12]" />
                    Vehicle Details
                  </div>
                  <div className="text-sm font-semibold text-[#10291a] tabular-nums">
                    {selectedBooking.vehiclePlate}
                  </div>
                  <div className="text-xs text-[#596a60]">
                    {selectedBooking.vehicleLabel} · {selectedBooking.vehicleType}
                  </div>
                  <div className="text-xs text-[#596a60]">
                    QR Verification Status:{' '}
                    <span className="font-semibold uppercase text-[#10291a]">
                      {selectedBooking.qrStatus}
                    </span>
                  </div>
                </div>
              </div>

              {/* Schedule & Check-in/Check-out */}
              <div className="rounded-xl border border-[#edf1ed] p-4 space-y-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#10291a]">
                  <Clock className="w-3.5 h-3.5 text-[#4f8a12]" />
                  Reservation Window &amp; Access Log
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[#596a60]">Reserved Window:</span>
                    <div className="font-semibold text-[#10291a] tabular-nums mt-0.5">
                      {formatShortDateTime(selectedBooking.startIso)} –{' '}
                      {formatShortDateTime(selectedBooking.endIso)}
                    </div>
                  </div>
                  <div>
                    <span className="text-[#596a60]">Check-In / Check-Out:</span>
                    <div className="font-medium text-[#10291a] tabular-nums mt-0.5">
                      {selectedBooking.checkInAtIso
                        ? `In: ${formatShortDateTime(selectedBooking.checkInAtIso)} (${selectedBooking.checkedInBy || 'Owner'})`
                        : 'Not checked in yet'}
                      {selectedBooking.checkOutAtIso
                        ? ` · Out: ${formatShortDateTime(selectedBooking.checkOutAtIso)}`
                        : ''}
                    </div>
                  </div>
                </div>
              </div>

              {/* Payment & Commission Breakdown (hidden from restricted scanner staff) */}
              {!isStaffReadOnly && (
                <div className="rounded-xl border border-[#edf1ed] p-4 space-y-2 text-xs">
                  <div className="font-semibold text-[#10291a]">Payment &amp; Owner Earnings Breakdown</div>
                  <div className="flex justify-between text-[#596a60]">
                    <span>Customer Gross Payment ({selectedBooking.paymentStatus.replace('_', ' ')})</span>
                    <span className="font-semibold text-[#10291a] tabular-nums">
                      {formatCurrency(selectedTxn.grossAmount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#596a60]">
                    <span>Parksy Platform Commission (12%)</span>
                    <span className="tabular-nums text-[#b42318]">
                      −{formatCurrency(selectedTxn.platformCommission, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#596a60]">
                    <span>Taxes &amp; Platform Fees</span>
                    <span className="tabular-nums">−{formatCurrency(selectedTxn.taxesAndFees, currency)}</span>
                  </div>
                  {selectedTxn.refundsAndDeductions > 0 && (
                    <div className="flex justify-between text-[#b42318]">
                      <span>Refunds / Deductions</span>
                      <span className="tabular-nums">
                        −{formatCurrency(selectedTxn.refundsAndDeductions, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between pt-2 border-t border-[#edf1ed] text-sm font-semibold text-[#10291a]">
                    <span>Net Owner Earnings</span>
                    <span className="text-[#28530b] tabular-nums">
                      {formatCurrency(selectedTxn.netOwnerEarnings, currency)}
                    </span>
                  </div>
                </div>
              )}

              {/* Status Timeline */}
              {selectedBooking.statusHistory && selectedBooking.statusHistory.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#10291a]">Audit Timeline</div>
                  <div className="space-y-2 border-l border-[#d6ded6] pl-3.5">
                    {selectedBooking.statusHistory.map((h, i) => (
                      <div key={`${h.timestampIso}-${i}`} className="text-xs">
                        <div className="font-semibold text-[#10291a] capitalize">
                          {h.status.replace('_', ' ')} ·{' '}
                          <span className="font-normal text-[#596a60] tabular-nums">
                            {formatShortDateTime(h.timestampIso)}
                          </span>
                        </div>
                        <div className="text-[#596a60]">
                          {h.note} — <span className="font-medium">{h.actor}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="pt-3 border-t border-[#edf1ed] flex flex-wrap gap-2">
                {selectedBooking.bookingStatus === 'upcoming' && (
                  <>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() => onVerifyInScanner(selectedBooking)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d]"
                    >
                      <QrCode className="w-3.5 h-3.5" />
                      Verify QR Code
                    </button>
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void handleAction(
                          () => onCheckIn(selectedBooking.id),
                          `Check-in recorded for ${selectedBooking.id}.`
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28]"
                    >
                      <LogIn className="w-3.5 h-3.5" />
                      Record Check-In
                    </button>
                  </>
                )}

                {selectedBooking.bookingStatus === 'active' && (
                  <button
                    type="button"
                    disabled={busyAction}
                    onClick={() =>
                      void handleAction(
                        () => onCheckOut(selectedBooking.id),
                        `Check-out completed for ${selectedBooking.id}. Earnings moved to settled.`
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d]"
                  >
                    <LogOutIcon className="w-3.5 h-3.5" />
                    Record Check-Out
                  </button>
                )}

                {!isStaffReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedBookingId(null);
                      onContactCustomer(selectedBooking);
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4]"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    Contact Customer
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setShowIssueForm((v) => !v);
                    setShowCancelForm(false);
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4]"
                >
                  <ShieldAlert className="w-3.5 h-3.5 text-[#b54708]" />
                  Report Issue
                </button>

                {!isStaffReadOnly &&
                  (selectedBooking.bookingStatus === 'upcoming' ||
                    selectedBooking.bookingStatus === 'active') && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowCancelForm((v) => !v);
                        setShowIssueForm(false);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#fecdca] text-xs font-semibold text-[#b42318] hover:bg-[#fef3f2]"
                    >
                      Policy Cancellation
                    </button>
                  )}
              </div>

              {showIssueForm && (
                <div className="rounded-xl border border-[#e4e9e4] bg-[#fafbfa] p-4 space-y-2.5">
                  <label htmlFor="booking-issue-note" className="block text-xs font-semibold text-[#10291a]">
                    Describe the booking issue (creates a Parksy support case)
                  </label>
                  <textarea
                    id="booking-issue-note"
                    rows={2}
                    value={issueNote}
                    onChange={(e) => setIssueNote(e.target.value)}
                    placeholder="e.g., Vehicle overstayed reserved window or blocked adjacent bay..."
                    className="w-full rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
                  />
                  <button
                    type="button"
                    disabled={busyAction || issueNote.trim().length < 5}
                    onClick={() =>
                      void handleAction(
                        () => onReportIssue(selectedBooking.id, issueNote.trim()),
                        'Issue recorded and support ticket created.'
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Submit Issue Report
                  </button>
                </div>
              )}

              {showCancelForm && (
                <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-4 space-y-2.5">
                  <div className="text-xs font-semibold text-[#b42318]">
                    Owner-Initiated Policy Cancellation
                  </div>
                  <p className="text-[11px] text-[#7a271a]">
                    Per Parksy policy, owner cancellations issue a 100% refund to the customer, revoke the QR code, and notify both parties. Active checked-in bookings cannot be cancelled remotely.
                  </p>
                  <input
                    type="text"
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    placeholder="Provide required cancellation reason (min 6 characters)..."
                    className="w-full rounded-xl border border-[#fecdca] bg-white px-3 py-2 text-xs text-[#10291a]"
                  />
                  <button
                    type="button"
                    disabled={busyAction || cancelReason.trim().length < 6}
                    onClick={() =>
                      void handleAction(
                        () => onCancelBooking(selectedBooking.id, cancelReason.trim()),
                        `Booking ${selectedBooking.id} cancelled under policy with customer refund recorded.`
                      )
                    }
                    className="px-3.5 py-2 rounded-xl bg-[#b42318] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    Confirm Policy Cancellation
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
