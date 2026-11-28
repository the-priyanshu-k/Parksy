import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Building,
  CheckCircle2,
  Download,
  Info,
  Wallet,
} from 'lucide-react';
import { formatCurrency, formatShortDateTime } from '../../lib/formatters';
import {
  aggregateRevenueSeries,
  buildEarningsStatementCsv,
  computeOwnerDashboardMetrics,
} from '../../lib/ownerLogic';
import type {
  OwnerBankDetails,
  OwnerBookingRecord,
  OwnerParkingListing,
  OwnerPayoutRecord,
  OwnerTransactionRecord,
} from '../../types/owner';

interface OwnerEarningsViewProps {
  ownerName: string;
  currency: string;
  listings: OwnerParkingListing[];
  bookings: OwnerBookingRecord[];
  transactions: OwnerTransactionRecord[];
  bankDetails: OwnerBankDetails | null;
  payouts: OwnerPayoutRecord[];
  onSaveBankDetails: (payload: {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscOrRouting: string;
    upiId?: string;
    payoutSchedule: 'weekly' | 'biweekly' | 'manual';
  }) => Promise<void>;
  onRequestPayout: (amount: number) => Promise<void>;
}

type ChartRange = 'daily' | 'weekly' | 'monthly' | 'yearly';

export const OwnerEarningsView: React.FC<OwnerEarningsViewProps> = ({
  ownerName,
  currency,
  listings,
  bookings,
  transactions,
  bankDetails,
  payouts,
  onSaveBankDetails,
  onRequestPayout,
}) => {
  const [chartRange, setChartRange] = useState<ChartRange>('monthly');
  const [payoutTab, setPayoutTab] = useState<'all' | 'pending' | 'completed' | 'failed'>('all');

  const [editingBank, setEditingBank] = useState(!bankDetails);
  const [holderName, setHolderName] = useState(bankDetails?.accountHolderName || ownerName);
  const [bankName, setBankName] = useState(bankDetails?.bankName || '');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifscOrRouting, setIfscOrRouting] = useState(bankDetails?.ifscOrRouting || '');
  const [upiId, setUpiId] = useState(bankDetails?.upiId || '');
  const [payoutSchedule, setPayoutSchedule] = useState<'weekly' | 'biweekly' | 'manual'>(
    bankDetails?.payoutSchedule || 'weekly'
  );

  const [payoutAmount, setPayoutAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const metrics = useMemo(
    () => computeOwnerDashboardMetrics(listings, bookings, transactions, payouts),
    [listings, bookings, transactions, payouts]
  );

  const revenueSeries = useMemo(
    () => aggregateRevenueSeries(transactions, chartRange),
    [transactions, chartRange]
  );

  const maxSeriesRev = useMemo(
    () => Math.max(100, ...revenueSeries.map((pt) => pt.revenue)),
    [revenueSeries]
  );

  const earningsBySpace = useMemo(() => {
    const map: Record<string, { title: string; net: number; count: number }> = {};
    for (const l of listings) {
      map[l.id] = { title: l.title, net: 0, count: 0 };
    }
    for (const t of transactions) {
      if (t.status === 'refunded') continue;
      if (!map[t.listingId]) {
        map[t.listingId] = { title: t.listingTitle, net: 0, count: 0 };
      }
      map[t.listingId].net += t.netOwnerEarnings;
      map[t.listingId].count += 1;
    }
    return Object.values(map).sort((a, b) => b.net - a.net);
  }, [listings, transactions]);

  const maxSpaceNet = useMemo(
    () => Math.max(100, ...earningsBySpace.map((s) => s.net)),
    [earningsBySpace]
  );

  const filteredPayouts = useMemo(
    () => (payoutTab === 'all' ? payouts : payouts.filter((p) => p.status === payoutTab)),
    [payouts, payoutTab]
  );

  const handleDownloadCsv = () => {
    const csv = buildEarningsStatementCsv(ownerName, transactions);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `parksy-owner-earnings-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleSaveBank = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await onSaveBankDetails({
        accountHolderName: holderName.trim(),
        bankName: bankName.trim(),
        accountNumber: accountNumber.trim(),
        ifscOrRouting: ifscOrRouting.trim().toUpperCase(),
        upiId: upiId.trim() || undefined,
        payoutSchedule,
      });
      setAccountNumber('');
      setEditingBank(false);
      setFeedback({ type: 'success', text: 'Payout bank details saved and masked for security.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save bank details.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handlePayoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const amt = Number(payoutAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setFeedback({ type: 'error', text: 'Enter a valid payout amount.' });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      await onRequestPayout(amt);
      setPayoutAmount('');
      setFeedback({
        type: 'success',
        text: `Payout request for ${formatCurrency(amt, currency)} logged with status PENDING settlement.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to request payout.',
      });
    } finally {
      setBusy(false);
    }
  };

  const kpis = [
    { label: 'Total Lifetime Earnings', value: formatCurrency(metrics.totalLifetimeEarnings, currency) },
    { label: "Today's Earnings", value: formatCurrency(metrics.todaysEarnings, currency) },
    { label: "This Week's Earnings", value: formatCurrency(metrics.weekEarnings, currency) },
    { label: "This Month's Earnings", value: formatCurrency(metrics.monthEarnings, currency) },
    { label: 'Pending Earnings', value: formatCurrency(metrics.pendingEarnings, currency) },
    { label: 'Available Payout Balance', value: formatCurrency(metrics.availablePayoutBalance, currency), highlight: true },
    { label: 'Total Payouts Received', value: formatCurrency(metrics.totalPayoutsReceived, currency) },
  ];

  return (
    <div className="space-y-6">
      {/* 7 Financial KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-3">
        {kpis.map((kpi) => (
          <div
            key={kpi.label}
            className={`rounded-2xl border p-4 ${
              kpi.highlight
                ? 'bg-[#edf7e6] border-[#cde5bc]'
                : 'bg-white border-[#e4e9e4]'
            }`}
          >
            <div className="text-[11px] font-medium text-[#596a60]">{kpi.label}</div>
            <div className="text-lg font-bold text-[#10291a] mt-1.5 tabular-nums">{kpi.value}</div>
          </div>
        ))}
      </div>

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

      {/* Charts Row: Revenue Trend + Earnings Per Space */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-[#10291a]">Net Revenue &amp; Booking Trends</h2>
              <p className="text-xs text-[#596a60] mt-0.5">
                Calculated after 12% platform commission and refunds.
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-[#d6ded6] bg-[#f6f8f6] p-0.5">
              {(['daily', 'weekly', 'monthly', 'yearly'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setChartRange(r)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    chartRange === r
                      ? 'bg-white text-[#10291a] shadow-xs'
                      : 'text-[#596a60] hover:text-[#10291a]'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          <div className="h-52 flex items-end gap-3 pt-4">
            {revenueSeries.map((pt) => {
              const pct = Math.max(6, Math.round((pt.revenue / maxSeriesRev) * 100));
              return (
                <div key={pt.label} className="flex-1 flex flex-col items-center gap-1.5 min-w-0">
                  <div className="text-[11px] font-semibold text-[#10291a] tabular-nums">
                    {pt.revenue > 0 ? formatCurrency(pt.revenue, currency) : '—'}
                  </div>
                  <div className="w-full bg-[#edf2ed] rounded-t-lg h-36 flex items-end overflow-hidden">
                    <div
                      style={{ height: `${pt.revenue > 0 ? pct : 3}%` }}
                      className="w-full bg-[#4f8a12] rounded-t-lg transition-all"
                      title={`${pt.label}: ${formatCurrency(pt.revenue, currency)} (${pt.bookings} bookings)`}
                    />
                  </div>
                  <div className="text-[11px] text-[#596a60] truncate max-w-full">{pt.label}</div>
                  <div className="text-[10px] text-[#6b7d72] tabular-nums">{pt.bookings} bkgs</div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#10291a]">Earnings by Parking Space</h2>
            <p className="text-xs text-[#596a60] mt-0.5">Net settled + pending revenue per listing.</p>
          </div>
          <div className="space-y-3.5">
            {earningsBySpace.map((sp) => (
              <div key={sp.title} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-[#10291a] truncate">{sp.title}</span>
                  <span className="font-semibold text-[#28530b] tabular-nums shrink-0">
                    {formatCurrency(sp.net, currency)}
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-[#edf2ed] overflow-hidden">
                  <div
                    style={{ width: `${Math.max(4, Math.round((sp.net / maxSpaceNet) * 100))}%` }}
                    className="h-full bg-[#10291a] rounded-full"
                  />
                </div>
                <div className="text-[11px] text-[#596a60] tabular-nums">{sp.count} bookings</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Payout Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Bank Account & Request Payout */}
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Building className="w-4 h-4 text-[#4f8a12]" />
              <h3 className="text-sm font-semibold text-[#10291a]">Bank &amp; Payout Configuration</h3>
            </div>
            {bankDetails && !editingBank && (
              <button
                type="button"
                onClick={() => setEditingBank(true)}
                className="text-xs font-semibold text-[#4f8a12] hover:underline"
              >
                Edit Bank Details
              </button>
            )}
          </div>

          {!editingBank && bankDetails ? (
            <div className="rounded-xl border border-[#edf1ed] bg-[#fafbfa] p-4 space-y-1.5 text-xs">
              <div className="font-semibold text-[#10291a]">{bankDetails.accountHolderName}</div>
              <div className="text-[#596a60]">
                {bankDetails.bankName} · {bankDetails.accountNumberMasked}
              </div>
              <div className="text-[#596a60] tabular-nums">
                IFSC / Routing: {bankDetails.ifscOrRouting}
                {bankDetails.upiId ? ` · UPI: ${bankDetails.upiId}` : ''}
              </div>
              <div className="text-[#596a60] capitalize">
                Schedule: {bankDetails.payoutSchedule} payouts
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleSaveBank(e)} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="bank-holder" className="block text-xs font-medium text-[#3f5147] mb-1">
                    Account Holder Name
                  </label>
                  <input
                    id="bank-holder"
                    required
                    value={holderName}
                    onChange={(e) => setHolderName(e.target.value)}
                    className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                  />
                </div>
                <div>
                  <label htmlFor="bank-name" className="block text-xs font-medium text-[#3f5147] mb-1">
                    Bank Name
                  </label>
                  <input
                    id="bank-name"
                    required
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g., HDFC Bank"
                    className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                  />
                </div>
                <div>
                  <label htmlFor="bank-acc" className="block text-xs font-medium text-[#3f5147] mb-1">
                    Account Number
                  </label>
                  <input
                    id="bank-acc"
                    required
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                    placeholder="Minimum 8 digits"
                    className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                  />
                </div>
                <div>
                  <label htmlFor="bank-ifsc" className="block text-xs font-medium text-[#3f5147] mb-1">
                    IFSC / Routing Code
                  </label>
                  <input
                    id="bank-ifsc"
                    required
                    value={ifscOrRouting}
                    onChange={(e) => setIfscOrRouting(e.target.value)}
                    placeholder="e.g., HDFC0001248"
                    className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                  />
                </div>
                <div>
                  <label htmlFor="bank-upi" className="block text-xs font-medium text-[#3f5147] mb-1">
                    UPI ID (Optional)
                  </label>
                  <input
                    id="bank-upi"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    placeholder="name@okbank"
                    className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                  />
                </div>
                <div>
                  <label htmlFor="bank-schedule" className="block text-xs font-medium text-[#3f5147] mb-1">
                    Payout Schedule
                  </label>
                  <select
                    id="bank-schedule"
                    value={payoutSchedule}
                    onChange={(e) =>
                      setPayoutSchedule(e.target.value as 'weekly' | 'biweekly' | 'manual')
                    }
                    className="w-full rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
                  >
                    <option value="weekly">Weekly</option>
                    <option value="biweekly">Biweekly</option>
                    <option value="manual">Manual On-Demand</option>
                  </select>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={busy}
                  className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28]"
                >
                  Save Bank Details
                </button>
                {bankDetails && (
                  <button
                    type="button"
                    onClick={() => setEditingBank(false)}
                    className="px-3.5 py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#596a60]"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </form>
          )}

          {/* Request Payout Form */}
          <form
            onSubmit={(e) => void handlePayoutSubmit(e)}
            className="pt-4 border-t border-[#edf1ed] space-y-3"
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#10291a]">Request Payout Transfer</span>
              <span className="text-xs font-semibold text-[#28530b] tabular-nums">
                Available: {formatCurrency(metrics.availablePayoutBalance, currency)}
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="number"
                min={1}
                max={Math.max(1, metrics.availablePayoutBalance)}
                value={payoutAmount}
                onChange={(e) => setPayoutAmount(e.target.value)}
                aria-label="Payout request amount"
                placeholder={`Enter amount (max ${metrics.availablePayoutBalance})`}
                className="flex-1 rounded-xl border border-[#d6ded6] px-3.5 py-2 text-xs text-[#10291a]"
              />
              <button
                type="submit"
                disabled={busy || !bankDetails || metrics.availablePayoutBalance <= 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Wallet className="w-3.5 h-3.5" />
                Request Payout
              </button>
            </div>
            <div className="flex items-start gap-2 text-[11px] text-[#596a60]">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#4f8a12]" />
              <span>
                Payout requests are saved as <strong>Pending</strong> in the Parksy ledger. Real bank disbursement requires connecting a configured payout gateway (e.g., Stripe Connect or RazorpayX) in production.
              </span>
            </div>
          </form>
        </div>

        {/* Payout History */}
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#10291a]">Payout History</h3>
            <div className="flex gap-1">
              {(['all', 'pending', 'completed', 'failed'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setPayoutTab(tab)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold capitalize ${
                    payoutTab === tab
                      ? 'bg-[#10291a] text-white'
                      : 'text-[#596a60] hover:bg-[#f4f7f4]'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>
          </div>

          {filteredPayouts.length === 0 ? (
            <p className="text-xs text-[#596a60] py-6 text-center">No payouts in this category.</p>
          ) : (
            <div className="divide-y divide-[#edf1ed]">
              {filteredPayouts.map((p) => (
                <div key={p.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-semibold text-[#10291a] tabular-nums">
                      {p.id} · {formatCurrency(p.amount, p.currency)}
                    </div>
                    <div className="text-[11px] text-[#596a60] truncate">{p.bankSummary}</div>
                    <div className="text-[11px] text-[#6b7d72] tabular-nums">
                      Ref: {p.transactionRef} · {formatShortDateTime(p.requestedAtIso)}
                    </div>
                    {p.note && <div className="text-[11px] text-[#596a60]">{p.note}</div>}
                    {p.failureReason && (
                      <div className="text-[11px] text-[#b42318]">{p.failureReason}</div>
                    )}
                  </div>
                  <span
                    className={`text-[11px] font-semibold uppercase shrink-0 ${
                      p.status === 'completed'
                        ? 'text-[#28530b]'
                        : p.status === 'pending'
                        ? 'text-[#b54708]'
                        : 'text-[#b42318]'
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Transaction History Ledger */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] overflow-hidden">
        <div className="p-5 border-b border-[#edf1ed] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-semibold text-[#10291a]">Transaction History</h3>
            <p className="text-xs text-[#596a60] mt-0.5">
              Itemized breakdown of gross booking payment, 12% platform commission, taxes/fees, refunds, and net owner earnings.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4] whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            Download Earnings Statement (CSV)
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-[#edf1ed] bg-[#fafbfa] text-[11px] font-semibold uppercase tracking-wide text-[#596a60]">
                <th className="py-3 px-4">Transaction / Booking</th>
                <th className="py-3 px-4">Parking Space</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4 text-right">Gross</th>
                <th className="py-3 px-4 text-right">Commission</th>
                <th className="py-3 px-4 text-right">Taxes &amp; Fees</th>
                <th className="py-3 px-4 text-right">Refunds</th>
                <th className="py-3 px-4 text-right">Net Earnings</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#edf1ed] text-xs tabular-nums">
              {transactions.map((t) => (
                <tr key={t.id} className="hover:bg-[#fafdf7]">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-[#10291a]">{t.id}</div>
                    <div className="text-[11px] text-[#596a60]">{t.bookingId}</div>
                  </td>
                  <td className="py-3 px-4 max-w-[180px] truncate text-[#10291a]">{t.listingTitle}</td>
                  <td className="py-3 px-4 whitespace-nowrap text-[#596a60]">
                    {formatShortDateTime(t.bookingDateIso)}
                  </td>
                  <td className="py-3 px-4 text-right font-medium text-[#10291a]">
                    {formatCurrency(t.grossAmount, t.currency)}
                  </td>
                  <td className="py-3 px-4 text-right text-[#b42318]">
                    −{formatCurrency(t.platformCommission, t.currency)}
                  </td>
                  <td className="py-3 px-4 text-right text-[#596a60]">
                    −{formatCurrency(t.taxesAndFees, t.currency)}
                  </td>
                  <td className="py-3 px-4 text-right text-[#b42318]">
                    {t.refundsAndDeductions > 0
                      ? `−${formatCurrency(t.refundsAndDeductions, t.currency)}`
                      : '—'}
                  </td>
                  <td className="py-3 px-4 text-right font-bold text-[#28530b]">
                    {formatCurrency(t.netOwnerEarnings, t.currency)}
                  </td>
                  <td className="py-3 px-4 capitalize font-semibold text-[#3f5147]">
                    {t.status.replace('_', ' ')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
