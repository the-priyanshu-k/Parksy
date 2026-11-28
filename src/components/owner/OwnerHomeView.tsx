import React, { useMemo, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Plus,
  QrCode,
  Star,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  aggregateRevenueSeries,
  computeOwnerDashboardMetrics,
} from '../../lib/ownerLogic';
import { formatCurrency, formatShortDateTime } from '../../lib/formatters';
import type {
  OwnerBookingRecord,
  OwnerDashboardSection,
  OwnerWorkspaceState,
} from '../../types/owner';

interface OwnerHomeViewProps {
  workspace: OwnerWorkspaceState;
  onNavigate: (section: OwnerDashboardSection) => void;
  onAddSpace: () => void;
  onOpenBooking: (booking: OwnerBookingRecord) => void;
  onManageSpaceAvailability: (listingId: string) => void;
}

type ChartRange = 'daily' | 'weekly' | 'monthly' | 'yearly';

export const OwnerHomeView: React.FC<OwnerHomeViewProps> = ({
  workspace,
  onNavigate,
  onAddSpace,
  onOpenBooking,
  onManageSpaceAvailability,
}) => {
  const [chartRange, setChartRange] = useState<ChartRange>('daily');
  const currency = workspace.profile.currency;

  const metrics = useMemo(
    () =>
      computeOwnerDashboardMetrics(
        workspace.listings,
        workspace.bookings,
        workspace.transactions,
        workspace.payouts
      ),
    [workspace.listings, workspace.bookings, workspace.transactions, workspace.payouts]
  );

  const revenueSeries = useMemo(
    () => aggregateRevenueSeries(workspace.transactions, chartRange),
    [workspace.transactions, chartRange]
  );

  const periodTotalRevenue = useMemo(
    () => revenueSeries.reduce((sum, pt) => sum + pt.revenue, 0),
    [revenueSeries]
  );

  const periodTotalBookings = useMemo(
    () => revenueSeries.reduce((sum, pt) => sum + pt.bookings, 0),
    [revenueSeries]
  );

  const maxRevenue = useMemo(
    () => Math.max(100, ...revenueSeries.map((pt) => pt.revenue)),
    [revenueSeries]
  );

  const recentBookings = useMemo(() => workspace.bookings.slice(0, 6), [workspace.bookings]);

  const bookingsCountByListing = useMemo(() => {
    const map: Record<string, number> = {};
    for (const b of workspace.bookings) {
      if (b.bookingStatus === 'cancelled') continue;
      map[b.listingId] = (map[b.listingId] || 0) + 1;
    }
    return map;
  }, [workspace.bookings]);

  const kpiCards: {
    label: string;
    value: string;
    subtext: string;
    onClick: () => void;
  }[] = [
    {
      label: 'Total Parking Spaces',
      value: String(metrics.totalSpaces),
      subtext: `${metrics.availableSpaces} available now`,
      onClick: () => onNavigate('spaces'),
    },
    {
      label: 'Available Spaces',
      value: String(metrics.availableSpaces),
      subtext: 'Open for customer search',
      onClick: () => onNavigate('availability'),
    },
    {
      label: 'Currently Booked',
      value: String(metrics.currentlyBookedSpaces),
      subtext: 'Active parked sessions',
      onClick: () => onNavigate('bookings'),
    },
    {
      label: 'Unavailable / Paused',
      value: String(metrics.temporarilyUnavailableSpaces),
      subtext: 'Blocked or hidden bays',
      onClick: () => onNavigate('availability'),
    },
    {
      label: "Today's Bookings",
      value: String(metrics.todaysBookings),
      subtext: 'Scheduled for today',
      onClick: () => onNavigate('bookings'),
    },
    {
      label: 'Upcoming Bookings',
      value: String(metrics.upcomingBookings),
      subtext: 'Confirmed future arrivals',
      onClick: () => onNavigate('bookings'),
    },
    {
      label: "Today's Earnings",
      value: formatCurrency(metrics.todaysEarnings, currency),
      subtext: 'Net after commission',
      onClick: () => onNavigate('earnings'),
    },
    {
      label: 'Total Lifetime Earnings',
      value: formatCurrency(metrics.totalLifetimeEarnings, currency),
      subtext: `Available: ${formatCurrency(metrics.availablePayoutBalance, currency)}`,
      onClick: () => onNavigate('earnings'),
    },
    {
      label: 'Pending Payouts',
      value: formatCurrency(metrics.pendingPayouts, currency),
      subtext: `Received: ${formatCurrency(metrics.totalPayoutsReceived, currency)}`,
      onClick: () => onNavigate('earnings'),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header Welcome & Quick Actions Strip */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-5 border-b border-[#e4e9e4]">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#10291a]">
            Welcome back, {workspace.profile.fullName.split(' ')[0]}
          </h1>
          <p className="text-sm text-[#56685d] mt-1">
            Monitor live occupancy, verify customer arrivals, and track your net Parksy earnings.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onAddSpace}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            Add Parking Space
          </button>
          <button
            type="button"
            onClick={() => onNavigate('scanner')}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3c27] transition-colors whitespace-nowrap shrink-0"
          >
            <QrCode className="w-4 h-4 text-[#c6f35c]" />
            Scan QR Code
          </button>
          <button
            type="button"
            onClick={() => onNavigate('availability')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d9e1d9] bg-white text-[#10291a] text-xs font-medium hover:bg-[#f4f7f4] transition-colors whitespace-nowrap shrink-0"
          >
            <CalendarClock className="w-3.5 h-3.5 text-[#4f8a12]" />
            Manage Availability
          </button>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d9e1d9] bg-white text-[#10291a] text-xs font-medium hover:bg-[#f4f7f4] transition-colors whitespace-nowrap shrink-0"
          >
            <Calendar className="w-3.5 h-3.5 text-[#56685d]" />
            View Bookings
          </button>
          <button
            type="button"
            onClick={() => onNavigate('earnings')}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#d9e1d9] bg-white text-[#10291a] text-xs font-medium hover:bg-[#f4f7f4] transition-colors whitespace-nowrap shrink-0"
          >
            <Wallet className="w-3.5 h-3.5 text-[#56685d]" />
            View Earnings
          </button>
        </div>
      </div>

      {/* 9 Live Summary KPI Cards (3x3 structured grid, single elevation) */}
      <section aria-label="Owner Business Summary" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {kpiCards.map((card) => (
          <button
            key={card.label}
            type="button"
            onClick={card.onClick}
            className="text-left bg-white border border-[#e4e9e4] rounded-xl p-4 hover:border-[#b9c9b9] transition-colors"
          >
            <div className="text-xs font-medium text-[#5c6e63]">{card.label}</div>
            <div className="text-2xl font-bold text-[#10291a] mt-1.5 tabular-nums tracking-tight">
              {card.value}
            </div>
            <div className="text-xs text-[#697b70] mt-1">{card.subtext}</div>
          </button>
        ))}
      </section>

      {/* Section A (Earnings Overview Chart) + Section D (Recent Activity) */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <section className="xl:col-span-2 bg-white border border-[#e4e9e4] rounded-xl p-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#eff3ef]">
            <div>
              <h2 className="text-base font-semibold text-[#10291a]">Earnings Overview</h2>
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#5d6f64] mt-1">
                <span className="font-semibold text-[#10291a] tabular-nums">
                  {formatCurrency(periodTotalRevenue, currency)} net revenue
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{periodTotalBookings} bookings in selected period</span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#3a7109] font-medium">
                  <TrendingUp className="w-3.5 h-3.5" />
                  12% commission deducted
                </span>
              </div>
            </div>

            <div className="inline-flex items-center gap-1 p-1 bg-[#f3f6f3] rounded-lg self-start">
              {(['daily', 'weekly', 'monthly', 'yearly'] as ChartRange[]).map((range) => (
                <button
                  key={range}
                  type="button"
                  onClick={() => setChartRange(range)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                    chartRange === range
                      ? 'bg-white text-[#10291a] shadow-xs'
                      : 'text-[#5b6d62] hover:text-[#10291a]'
                  }`}
                >
                  {range}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive SVG Column Revenue Chart */}
          <div className="pt-6 pb-2">
            <div className="h-56 flex items-end justify-between gap-3 px-2" role="img" aria-label={`Owner ${chartRange} net earnings chart`}>
              {revenueSeries.map((pt) => {
                const pct = Math.max(4, Math.round((pt.revenue / maxRevenue) * 100));
                return (
                  <div key={pt.label} className="flex-1 flex flex-col items-center gap-2 h-full justify-end group">
                    <div className="text-[11px] font-semibold text-[#3f5246] tabular-nums">
                      {pt.revenue > 0 ? formatCurrency(pt.revenue, currency) : '—'}
                    </div>
                    <div className="w-full max-w-[52px] flex-1 flex items-end">
                      <div
                        className={`w-full rounded-t-md transition-colors ${
                          pt.revenue > 0
                            ? 'bg-[#4f8a12] group-hover:bg-[#3a6b0a]'
                            : 'bg-[#e9eee9]'
                        }`}
                        style={{ height: `${pt.revenue > 0 ? pct : 6}%` }}
                        title={`${pt.label}: ${formatCurrency(pt.revenue, currency)} (${pt.bookings} bookings)`}
                      />
                    </div>
                    <div className="text-[11px] text-[#64756b] whitespace-nowrap">{pt.label}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* Recent Activity Feed */}
        <section className="bg-white border border-[#e4e9e4] rounded-xl p-5 flex flex-col">
          <div className="flex items-center justify-between pb-3 border-b border-[#eff3ef]">
            <h2 className="text-base font-semibold text-[#10291a]">Recent Activity</h2>
            <button
              type="button"
              onClick={() => onNavigate('notifications')}
              className="text-xs font-medium text-[#3c730a] hover:underline whitespace-nowrap"
            >
              All alerts
            </button>
          </div>
          <div className="divide-y divide-[#f1f4f1] flex-1 overflow-y-auto max-h-[300px] mt-1">
            {workspace.activity.length === 0 ? (
              <p className="py-8 text-xs text-[#64756b] text-center">No recent operational events yet.</p>
            ) : (
              workspace.activity.slice(0, 8).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.targetSection)}
                  className="w-full text-left py-3 hover:bg-[#fafcfa] transition-colors flex flex-col gap-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#10291a] truncate">
                      {item.title}
                    </span>
                    <span className="text-[11px] text-[#6a7c71] tabular-nums shrink-0">
                      {formatShortDateTime(item.timestampIso)}
                    </span>
                  </div>
                  <p className="text-xs text-[#596b60] line-clamp-2">{item.detail}</p>
                </button>
              ))
            )}
          </div>
        </section>
      </div>

      {/* Section B: Recent Bookings Table */}
      <section className="bg-white border border-[#e4e9e4] rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#eff3ef] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#10291a]">Recent Bookings</h2>
            <p className="text-xs text-[#617368] mt-0.5">
              Click any reservation to inspect details, verify QR, or record check-in/out.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('bookings')}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#3c730a] hover:underline whitespace-nowrap"
          >
            View all bookings
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-[#edf1ed] text-[#5e7065] bg-[#fafcfa]">
                <th className="py-3 px-4 font-medium">Booking ID</th>
                <th className="py-3 px-4 font-medium">Customer</th>
                <th className="py-3 px-4 font-medium">Parking Space</th>
                <th className="py-3 px-4 font-medium">Schedule</th>
                <th className="py-3 px-4 font-medium">Vehicle Plate</th>
                <th className="py-3 px-4 font-medium">Payment</th>
                <th className="py-3 px-4 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f1f4f1]">
              {recentBookings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 px-4 text-center text-[#64756b]">
                    No reservations recorded yet.
                  </td>
                </tr>
              ) : (
                recentBookings.map((b) => (
                  <tr
                    key={b.id}
                    onClick={() => onOpenBooking(b)}
                    className="hover:bg-[#f7faf7] cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-4 font-semibold text-[#10291a] tabular-nums whitespace-nowrap">
                      {b.id}
                    </td>
                    <td className="py-3 px-4 text-[#1e3326] font-medium whitespace-nowrap">
                      {b.customerName}
                    </td>
                    <td className="py-3 px-4 text-[#3b4e42] max-w-[220px] truncate">
                      {b.listingTitle}
                    </td>
                    <td className="py-3 px-4 text-[#4a5d51] tabular-nums whitespace-nowrap">
                      {formatShortDateTime(b.startIso)} – {formatShortDateTime(b.endIso)}
                    </td>
                    <td className="py-3 px-4 font-medium text-[#10291a] tabular-nums whitespace-nowrap">
                      {b.vehiclePlate}
                    </td>
                    <td className="py-3 px-4 capitalize whitespace-nowrap">
                      <span
                        className={
                          b.paymentStatus === 'successful'
                            ? 'text-[#397109] font-medium'
                            : b.paymentStatus === 'refunded'
                              ? 'text-[#6c7d72]'
                              : 'text-amber-700 font-medium'
                        }
                      >
                        {b.paymentStatus.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 capitalize font-semibold whitespace-nowrap">
                      <span
                        className={
                          b.bookingStatus === 'active'
                            ? 'text-[#2f7d12]'
                            : b.bookingStatus === 'upcoming'
                              ? 'text-[#10291a]'
                              : b.bookingStatus === 'cancelled'
                                ? 'text-red-700'
                                : 'text-[#5b6d62]'
                        }
                      >
                        {b.bookingStatus}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Section C: Parking Space Overview */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#10291a]">Parking Space Overview</h2>
          <button
            type="button"
            onClick={() => onNavigate('spaces')}
            className="text-xs font-semibold text-[#3c730a] hover:underline"
          >
            Manage all spaces
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {workspace.listings.map((space) => {
            const totalBookings = bookingsCountByListing[space.id] || 0;
            const statusLabel =
              space.operationalStatus === 'available'
                ? 'Available'
                : space.operationalStatus === 'paused'
                  ? 'Paused'
                  : 'Temporarily Unavailable';
            return (
              <div
                key={space.id}
                className="bg-white border border-[#e4e9e4] rounded-xl overflow-hidden flex flex-col"
              >
                <div className="h-40 bg-[#eef2ee] relative overflow-hidden">
                  <img
                    src={space.photos[0]}
                    alt={space.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-[#5d6f64]">
                      <span
                        className={`font-semibold ${
                          space.operationalStatus === 'available'
                            ? 'text-[#397109]'
                            : space.operationalStatus === 'paused'
                              ? 'text-[#6c7c72]'
                              : 'text-amber-700'
                        }`}
                      >
                        {statusLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Star className="w-3.5 h-3.5 text-amber-500 fill-amber-500" />
                        {space.rating > 0 ? space.rating.toFixed(1) : 'New'}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-[#10291a] mt-1 line-clamp-1">
                      {space.title}
                    </h3>
                    <p className="text-xs text-[#617368] mt-0.5 line-clamp-1">
                      {space.locality}, {space.city}
                    </p>
                    <div className="flex items-center gap-2 text-xs text-[#4b5d52] mt-2.5 tabular-nums">
                      <span className="font-semibold text-[#10291a]">
                        {formatCurrency(space.hourlyRate, currency)}/hr
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{formatCurrency(space.dailyRate, currency)}/day</span>
                      <span aria-hidden="true">·</span>
                      <span>{totalBookings} bookings</span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-[#f0f3f0] flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1 text-[#56685d]">
                      <CheckCircle2
                        className={`w-3.5 h-3.5 ${
                          space.verificationStatus === 'verified'
                            ? 'text-[#4f8a12]'
                            : 'text-amber-600'
                        }`}
                      />
                      {space.verificationStatus === 'verified' ? 'Verified' : 'Pending Review'}
                    </span>
                    <button
                      type="button"
                      onClick={() => onManageSpaceAvailability(space.id)}
                      className="font-semibold text-[#10291a] hover:text-[#4f8a12] transition-colors"
                    >
                      Availability →
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
};
