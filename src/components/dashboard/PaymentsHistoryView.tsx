import React, { useMemo, useState } from 'react';
import { CreditCard, Download, Receipt } from 'lucide-react';
import type { BookingRecord, PaymentRecord, PaymentStatus } from '../../types/dashboard';
import {
  downloadBookingReceipt,
  formatCurrency,
  formatShortDateTime,
} from '../../lib/formatters';

interface PaymentsHistoryViewProps {
  payments: PaymentRecord[];
  bookings: BookingRecord[];
  currency: string;
}

export const PaymentsHistoryView: React.FC<PaymentsHistoryViewProps> = ({
  payments,
  bookings,
  currency,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | PaymentStatus>('all');

  const stats = useMemo(() => {
    let totalSpent = 0;
    let totalRefunded = 0;
    let successfulCount = 0;
    let failedCount = 0;
    for (const p of payments) {
      if (p.status === 'successful' || p.status === 'refunded' || p.status === 'partially_refunded') {
        totalSpent += p.amount;
        successfulCount += 1;
      }
      if (p.status === 'failed') failedCount += 1;
      totalRefunded += p.refundAmount || 0;
    }
    return {
      totalSpent,
      netSpent: Math.max(0, totalSpent - totalRefunded),
      totalRefunded,
      successfulCount,
      failedCount,
    };
  }, [payments]);

  const filtered = useMemo(
    () => (statusFilter === 'all' ? payments : payments.filter((p) => p.status === statusFilter)),
    [payments, statusFilter]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">Payments &amp; History</h1>
          <p className="text-xs text-[#596a60]">
            Transparent record of test-mode payments, refunds, and downloadable tax receipts.
          </p>
        </div>

        <select
          aria-label="Filter payments by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | PaymentStatus)}
          className="h-9 px-3 rounded-xl border border-[#dce3dc] bg-white text-xs font-medium text-[#10291a]"
        >
          <option value="all">All Statuses ({payments.length})</option>
          <option value="successful">Successful</option>
          <option value="refunded">Refunded</option>
          <option value="partially_refunded">Partially Refunded</option>
          <option value="failed">Failed Attempts</option>
        </select>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4">
          <div className="text-xs text-[#607166]">Net Parking Spend</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-[#10291a] tabular-nums">
            {formatCurrency(stats.netSpent, currency)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4">
          <div className="text-xs text-[#607166]">Completed Payments</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-[#10291a] tabular-nums">
            {stats.successfulCount}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4">
          <div className="text-xs text-[#607166]">Total Refunded</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-[#3b7209] tabular-nums">
            {formatCurrency(stats.totalRefunded, currency)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4">
          <div className="text-xs text-[#607166]">Failed Attempts</div>
          <div className="mt-1.5 text-2xl font-mono font-bold text-[#5d6e63] tabular-nums">
            {stats.failedCount}
          </div>
        </div>
      </div>

      {/* Transactions Table */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center">
            <CreditCard className="w-8 h-8 text-[#7d8f83] mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-[#10291a]">No payment records yet</h3>
            <p className="text-xs text-[#5d6e63] mt-1">
              Every completed, refunded, or failed checkout attempt is logged here with downloadable
              receipts.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-[#fafcfa] border-b border-[#e8ede8] text-[#5c6d62]">
                  <th className="py-3 px-4 font-medium">Payment / Booking</th>
                  <th className="py-3 px-4 font-medium">Parking Space</th>
                  <th className="py-3 px-4 font-medium">Date</th>
                  <th className="py-3 px-4 font-medium">Method</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Amount</th>
                  <th className="py-3 px-4 font-medium text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#f0f3f0]">
                {filtered.map((p) => {
                  const linkedBooking = bookings.find((b) => b.id === p.bookingId);
                  return (
                    <tr key={p.id} className="hover:bg-[#fafcfa]">
                      <td className="py-3 px-4 font-mono">
                        <div className="font-semibold text-[#10291a]">{p.id}</div>
                        <div className="text-[11px] text-[#66766c]">{p.bookingId}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#10291a] max-w-[220px] truncate">
                          {p.listingTitle}
                        </div>
                        <div className="text-[11px] text-[#6c7c72]">
                          Prototype Checkout
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono text-[#4d5e54] whitespace-nowrap">
                        {formatShortDateTime(p.createdAtIso)}
                      </td>
                      <td className="py-3 px-4 text-[#3b4c41]">{p.method}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-semibold capitalize ${
                            p.status === 'successful'
                              ? 'text-[#3b7209]'
                              : p.status === 'failed'
                                ? 'text-red-700'
                                : 'text-amber-700'
                          }`}
                        >
                          {p.status.replace('_', ' ')}
                        </span>
                        {p.refundAmount > 0 && (
                          <div className="text-[11px] font-mono text-[#3b7209]">
                            Refunded {formatCurrency(p.refundAmount, p.currency)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-[#10291a] tabular-nums whitespace-nowrap">
                        {formatCurrency(p.amount, p.currency)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {linkedBooking ? (
                          <button
                            type="button"
                            onClick={() => downloadBookingReceipt(linkedBooking, p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#dce3dc] text-[#10291a] hover:bg-[#f4f7f4]"
                          >
                            <Download className="w-3 h-3 text-[#4f8a12]" />
                            Receipt
                          </button>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#7f8f85]">
                            <Receipt className="w-3 h-3" />
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
