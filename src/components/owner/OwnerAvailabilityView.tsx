import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  PauseCircle,
  PlayCircle,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { formatShortDateTime } from '../../lib/formatters';
import { validateAvailabilityBlock } from '../../lib/ownerLogic';
import type {
  AvailabilityPatchPayload,
  ListingOperationalStatus,
  OwnerBookingRecord,
  OwnerParkingListing,
} from '../../types/owner';

interface OwnerAvailabilityViewProps {
  listings: OwnerParkingListing[];
  bookings: OwnerBookingRecord[];
  initialListingId?: string | null;
  onUpdateAvailability: (listingId: string, payload: AvailabilityPatchPayload) => Promise<void>;
  onOpenBooking: (booking: OwnerBookingRecord) => void;
}

type CalendarViewMode = 'daily' | 'weekly' | 'monthly' | 'timeslot';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIME_SLOTS = Array.from({ length: 16 }, (_, idx) => idx + 6); // 06:00 -> 21:00

function toLocalDateInputValue(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const OwnerAvailabilityView: React.FC<OwnerAvailabilityViewProps> = ({
  listings,
  bookings,
  initialListingId,
  onUpdateAvailability,
  onOpenBooking,
}) => {
  const [selectedListingId, setSelectedListingId] = useState<string>(
    () => initialListingId || listings[0]?.id || ''
  );
  const [viewMode, setViewMode] = useState<CalendarViewMode>('weekly');
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());

  // Block slot form
  const [blockDate, setBlockDate] = useState<string>(() => {
    const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
    return toLocalDateInputValue(tomorrow);
  });
  const [blockStartTime, setBlockStartTime] = useState('14:00');
  const [blockEndTime, setBlockEndTime] = useState('18:00');
  const [blockReason, setBlockReason] = useState('Personal vehicle use / maintenance');

  // Schedule & buffer local state
  const [openTime, setOpenTime] = useState('06:00');
  const [closeTime, setCloseTime] = useState('23:00');
  const [is24Hours, setIs24Hours] = useState(false);
  const [bufferMinutes, setBufferMinutes] = useState(15);

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (initialListingId && listings.some((l) => l.id === initialListingId)) {
      setSelectedListingId(initialListingId);
    } else if (!listings.some((l) => l.id === selectedListingId) && listings[0]) {
      setSelectedListingId(listings[0].id);
    }
  }, [initialListingId, listings, selectedListingId]);

  const activeListing = useMemo(
    () => listings.find((l) => l.id === selectedListingId) || listings[0] || null,
    [listings, selectedListingId]
  );

  useEffect(() => {
    if (!activeListing) return;
    setOpenTime(activeListing.availabilitySchedule?.openTime || '06:00');
    setCloseTime(activeListing.availabilitySchedule?.closeTime || '23:00');
    setIs24Hours(Boolean(activeListing.availabilitySchedule?.is24Hours));
    setBufferMinutes(activeListing.bufferMinutes ?? 15);
  }, [activeListing]);

  const listingBookings = useMemo(() => {
    if (!activeListing) return [];
    return bookings
      .filter((b) => b.listingId === activeListing.id && b.bookingStatus !== 'cancelled')
      .sort((a, b) => Date.parse(a.startIso) - Date.parse(b.startIso));
  }, [activeListing, bookings]);

  const upcomingListingBookings = useMemo(
    () => listingBookings.filter((b) => b.bookingStatus === 'upcoming' || b.bookingStatus === 'active'),
    [listingBookings]
  );

  const getSlotStatus = (
    slotStartMs: number,
    slotEndMs: number
  ): { state: 'available' | 'booked' | 'blocked' | 'unavailable'; label: string; booking?: OwnerBookingRecord } => {
    if (!activeListing) return { state: 'unavailable', label: 'Unavailable' };
    const dayOfWeek = new Date(slotStartMs).getDay();

    const matchingBooking = listingBookings.find((b) => {
      const bs = Date.parse(b.startIso);
      const be = Date.parse(b.endIso);
      return bs < slotEndMs && slotStartMs < be;
    });
    if (matchingBooking) {
      return {
        state: 'booked',
        label: `${matchingBooking.customerName} (${matchingBooking.vehiclePlate})`,
        booking: matchingBooking,
      };
    }

    const matchingBlock = (activeListing.blockedWindows || []).find((w) => {
      const ws = Date.parse(w.startIso);
      const we = Date.parse(w.endIso);
      return ws < slotEndMs && slotStartMs < we;
    });
    if (matchingBlock) {
      return { state: 'blocked', label: matchingBlock.reason || 'Blocked by owner' };
    }

    if (
      activeListing.operationalStatus !== 'available' ||
      (activeListing.recurringUnavailableDays || []).includes(dayOfWeek)
    ) {
      return { state: 'unavailable', label: 'Unavailable' };
    }

    return { state: 'available', label: 'Available' };
  };

  const handleStatusChange = async (status: ListingOperationalStatus) => {
    if (!activeListing) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onUpdateAvailability(activeListing.id, { operationalStatus: status });
      setFeedback({
        type: 'success',
        text: `Space status updated to ${status.toUpperCase()}.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to change status.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleToggleRecurringDay = async (dayIdx: number) => {
    if (!activeListing) return;
    const current = activeListing.recurringUnavailableDays || [];
    const next = current.includes(dayIdx)
      ? current.filter((d) => d !== dayIdx)
      : [...current, dayIdx].sort((a, b) => a - b);
    setBusy(true);
    setFeedback(null);
    try {
      await onUpdateAvailability(activeListing.id, { recurringUnavailableDays: next });
      setFeedback({
        type: 'success',
        text: `Recurring unavailability updated (${WEEKDAYS[dayIdx]} ${
          next.includes(dayIdx) ? 'marked unavailable' : 'restored'
        }).`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to update recurring days.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeListing) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onUpdateAvailability(activeListing.id, {
        bufferMinutes,
        availabilitySchedule: {
          daysOfWeek: WEEKDAYS.map((_, i) => i).filter(
            (i) => !(activeListing.recurringUnavailableDays || []).includes(i)
          ),
          openTime: is24Hours ? '00:00' : openTime,
          closeTime: is24Hours ? '23:59' : closeTime,
          is24Hours,
        },
      });
      setFeedback({
        type: 'success',
        text: 'Operating hours and buffer time saved.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save schedule.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddBlockWindow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeListing) return;
    setFeedback(null);

    const startIso = new Date(`${blockDate}T${blockStartTime}:00`).toISOString();
    const endIso = new Date(`${blockDate}T${blockEndTime}:00`).toISOString();

    const check = validateAvailabilityBlock(activeListing.id, startIso, endIso, bookings);
    if (!check.allowed) {
      setFeedback({
        type: 'error',
        text: check.reason || 'Selected time slot conflicts with an existing booking.',
      });
      return;
    }

    setBusy(true);
    try {
      await onUpdateAvailability(activeListing.id, {
        addBlockedWindow: {
          startIso,
          endIso,
          reason: blockReason.trim() || 'Blocked by owner',
        },
      });
      setFeedback({
        type: 'success',
        text: `Blocked ${blockDate} from ${blockStartTime} to ${blockEndTime}. Customers cannot book this window.`,
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to block time slot.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleRemoveBlockedWindow = async (idx: number) => {
    if (!activeListing) return;
    setBusy(true);
    setFeedback(null);
    try {
      await onUpdateAvailability(activeListing.id, { removeBlockedWindowIndex: idx });
      setFeedback({
        type: 'success',
        text: 'Blocked period removed and availability restored.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to restore blocked slot.',
      });
    } finally {
      setBusy(false);
    }
  };

  const shiftAnchorDate = (delta: number) => {
    setAnchorDate((prev) => {
      const next = new Date(prev);
      if (viewMode === 'daily' || viewMode === 'timeslot') next.setDate(next.getDate() + delta);
      else if (viewMode === 'weekly') next.setDate(next.getDate() + delta * 7);
      else next.setMonth(next.getMonth() + delta);
      return next;
    });
  };

  const weekDates = useMemo(() => {
    const start = new Date(anchorDate);
    start.setHours(0, 0, 0, 0);
    const day = start.getDay();
    start.setDate(start.getDate() - day);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  const monthDates = useMemo(() => {
    const first = new Date(anchorDate.getFullYear(), anchorDate.getMonth(), 1);
    const startOffset = first.getDay();
    const gridStart = new Date(first);
    gridStart.setDate(first.getDate() - startOffset);
    return Array.from({ length: 35 }, (_, i) => {
      const d = new Date(gridStart);
      d.setDate(gridStart.getDate() + i);
      return d;
    });
  }, [anchorDate]);

  if (!activeListing) {
    return (
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-8 text-center">
        <Calendar className="w-8 h-8 text-[#6b7d72] mx-auto mb-3" />
        <h2 className="text-base font-semibold text-[#10291a]">No Parking Spaces Yet</h2>
        <p className="text-sm text-[#596a60] mt-1">
          Add your first parking space in My Parking Spaces to manage availability schedules and blocked slots.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Space Selector & Quick Status Controls */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="space-y-1 flex-1 min-w-0">
          <label htmlFor="availability-space-select" className="block text-xs font-semibold uppercase tracking-wide text-[#596a60]">
            Select Parking Space
          </label>
          <select
            id="availability-space-select"
            value={activeListing.id}
            onChange={(e) => {
              setSelectedListingId(e.target.value);
              setFeedback(null);
            }}
            className="w-full max-w-md rounded-xl border border-[#d6ded6] bg-white px-3.5 py-2 text-sm font-medium text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
          >
            {listings.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title} — {l.locality || l.city} ({l.operationalStatus.toUpperCase()})
              </option>
            ))}
          </select>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStatusChange('available')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              activeListing.operationalStatus === 'available'
                ? 'bg-[#4f8a12] text-white'
                : 'border border-[#d6ded6] text-[#10291a] hover:bg-[#f4f7f4]'
            }`}
          >
            <PlayCircle className="w-4 h-4" />
            Available
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStatusChange('unavailable')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              activeListing.operationalStatus === 'unavailable'
                ? 'bg-[#b42318] text-white'
                : 'border border-[#d6ded6] text-[#10291a] hover:bg-[#f4f7f4]'
            }`}
          >
            <ShieldAlert className="w-4 h-4" />
            Unavailable
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void handleStatusChange('paused')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition ${
              activeListing.operationalStatus === 'paused'
                ? 'bg-[#10291a] text-white'
                : 'border border-[#d6ded6] text-[#10291a] hover:bg-[#f4f7f4]'
            }`}
          >
            <PauseCircle className="w-4 h-4" />
            Paused
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-start gap-2.5 ${
            feedback.type === 'error'
              ? 'bg-[#fef3f2] border-[#fecdca] text-[#b42318]'
              : 'bg-[#edf7e6] border-[#c8e4b6] text-[#28530b]'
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

      {/* Calendar Section */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#10291a]">Availability Calendar</h2>
            <p className="text-xs text-[#596a60] mt-0.5">
              View live bookings, owner-blocked slots, and open periods. Confirmed bookings cannot be overwritten.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-[#d6ded6] bg-[#f6f8f6] p-0.5">
              {(
                [
                  { id: 'daily', label: 'Daily' },
                  { id: 'weekly', label: 'Weekly' },
                  { id: 'monthly', label: 'Monthly' },
                  { id: 'timeslot', label: 'Time Slots' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setViewMode(mode.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition ${
                    viewMode === mode.id
                      ? 'bg-white text-[#10291a] shadow-xs'
                      : 'text-[#596a60] hover:text-[#10291a]'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
            <div className="inline-flex items-center gap-1">
              <button
                type="button"
                aria-label="Previous period"
                onClick={() => shiftAnchorDate(-1)}
                className="p-2 rounded-lg border border-[#d6ded6] hover:bg-[#f4f7f4] text-[#10291a]"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setAnchorDate(new Date())}
                className="px-2.5 py-1.5 rounded-lg border border-[#d6ded6] hover:bg-[#f4f7f4] text-xs font-medium text-[#10291a]"
              >
                Today
              </button>
              <button
                type="button"
                aria-label="Next period"
                onClick={() => shiftAnchorDate(1)}
                className="p-2 rounded-lg border border-[#d6ded6] hover:bg-[#f4f7f4] text-[#10291a]"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-4 text-xs text-[#596a60] border-y border-[#edf1ed] py-2.5">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#edf7e6] border border-[#9fd07c]" />
            Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#10291a]" />
            Booked (Confirmed)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#fef3f2] border border-[#fecdca]" />
            Blocked by Owner
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-xs bg-[#eef2ef] border border-[#d6ded6]" />
            Unavailable / Paused
          </span>
          <span className="ml-auto font-semibold text-[#10291a]">
            {viewMode === 'monthly'
              ? anchorDate.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
              : viewMode === 'weekly'
              ? `${weekDates[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} – ${weekDates[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
              : anchorDate.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric', year: 'numeric' })}
          </span>
        </div>

        {/* Weekly Grid */}
        {viewMode === 'weekly' && (
          <div className="overflow-x-auto">
            <div className="min-w-[680px] grid grid-cols-7 gap-2">
              {weekDates.map((d) => {
                const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime();
                const dayEnd = dayStart + 24 * 60 * 60 * 1000;
                const dayBookings = listingBookings.filter(
                  (b) => Date.parse(b.startIso) < dayEnd && Date.parse(b.endIso) > dayStart
                );
                const dayBlocks = (activeListing.blockedWindows || []).filter(
                  (w) => Date.parse(w.startIso) < dayEnd && Date.parse(w.endIso) > dayStart
                );
                const isRecurringOff = (activeListing.recurringUnavailableDays || []).includes(d.getDay());
                const isToday = toLocalDateInputValue(d) === toLocalDateInputValue(new Date());

                return (
                  <div
                    key={d.toISOString()}
                    className={`rounded-xl border p-3 min-h-[148px] flex flex-col gap-2 ${
                      isToday ? 'border-[#4f8a12] bg-[#fafdf7]' : 'border-[#e4e9e4] bg-white'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-[#10291a]">{WEEKDAYS[d.getDay()]}</span>
                      <span className="text-[#596a60] tabular-nums">{d.getDate()}</span>
                    </div>
                    {isRecurringOff || activeListing.operationalStatus !== 'available' ? (
                      <div className="text-[11px] font-medium text-[#596a60] bg-[#eef2ef] rounded-lg px-2 py-1.5">
                        {isRecurringOff ? 'Recurring Off' : activeListing.operationalStatus}
                      </div>
                    ) : (
                      <div className="text-[11px] font-medium text-[#28530b] bg-[#edf7e6] rounded-lg px-2 py-1">
                        Open {is24Hours ? '24h' : `${openTime}–${closeTime}`}
                      </div>
                    )}
                    {dayBookings.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => onOpenBooking(b)}
                        className="text-left text-[11px] font-medium bg-[#10291a] text-white rounded-lg px-2 py-1.5 hover:bg-[#1b4029] transition"
                      >
                        <div className="truncate font-semibold">{b.customerName}</div>
                        <div className="text-[10px] text-[#c6f35c] tabular-nums">
                          {new Date(b.startIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}–
                          {new Date(b.endIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      </button>
                    ))}
                    {dayBlocks.map((w, idx) => (
                      <div
                        key={`${w.startIso}-${idx}`}
                        className="text-[11px] bg-[#fef3f2] border border-[#fecdca] text-[#b42318] rounded-lg px-2 py-1"
                      >
                        <div className="font-semibold truncate">Blocked</div>
                        <div className="text-[10px] truncate">{w.reason}</div>
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Monthly Grid */}
        {viewMode === 'monthly' && (
          <div className="space-y-2">
            <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-[#596a60]">
              {WEEKDAYS.map((w) => (
                <div key={w} className="py-1">
                  {w}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {monthDates.map((d) => {
                const inMonth = d.getMonth() === anchorDate.getMonth();
                const dayStart = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0).getTime();
                const dayEnd = dayStart + 24 * 60 * 60 * 1000;
                const bookingCount = listingBookings.filter(
                  (b) => Date.parse(b.startIso) < dayEnd && Date.parse(b.endIso) > dayStart
                ).length;
                const blockCount = (activeListing.blockedWindows || []).filter(
                  (w) => Date.parse(w.startIso) < dayEnd && Date.parse(w.endIso) > dayStart
                ).length;
                const isOff =
                  activeListing.operationalStatus !== 'available' ||
                  (activeListing.recurringUnavailableDays || []).includes(d.getDay());

                return (
                  <button
                    key={d.toISOString()}
                    type="button"
                    onClick={() => {
                      setAnchorDate(d);
                      setBlockDate(toLocalDateInputValue(d));
                      setViewMode('daily');
                    }}
                    className={`rounded-xl border p-2 text-left min-h-[68px] transition hover:border-[#4f8a12] ${
                      inMonth ? 'bg-white border-[#e4e9e4]' : 'bg-[#f8faf8] border-[#edf1ed] opacity-60'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[#10291a] tabular-nums">{d.getDate()}</div>
                    <div className="mt-1 space-y-0.5 text-[10px]">
                      {bookingCount > 0 && (
                        <div className="text-[#10291a] font-semibold">{bookingCount} booked</div>
                      )}
                      {blockCount > 0 && (
                        <div className="text-[#b42318] font-medium">{blockCount} blocked</div>
                      )}
                      {bookingCount === 0 && blockCount === 0 && (
                        <div className={isOff ? 'text-[#6b7d72]' : 'text-[#28530b]'}>
                          {isOff ? 'Unavailable' : 'Open'}
                        </div>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Daily & Time-Slot Hourly Breakdown */}
        {(viewMode === 'daily' || viewMode === 'timeslot') && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {TIME_SLOTS.map((hour) => {
              const slotStart = new Date(
                anchorDate.getFullYear(),
                anchorDate.getMonth(),
                anchorDate.getDate(),
                hour,
                0,
                0
              ).getTime();
              const slotEnd = slotStart + 60 * 60 * 1000;
              const info = getSlotStatus(slotStart, slotEnd);
              const hourLabel = `${String(hour).padStart(2, '0')}:00 – ${String(hour + 1).padStart(2, '0')}:00`;

              return (
                <div
                  key={hour}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-1.5 ${
                    info.state === 'booked'
                      ? 'bg-[#10291a] border-[#10291a] text-white'
                      : info.state === 'blocked'
                      ? 'bg-[#fef3f2] border-[#fecdca] text-[#b42318]'
                      : info.state === 'unavailable'
                      ? 'bg-[#f4f7f4] border-[#d6ded6] text-[#596a60]'
                      : 'bg-[#fafdf7] border-[#cde5bc] text-[#10291a]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold tabular-nums">{hourLabel}</span>
                    <span className="text-[10px] font-semibold uppercase tracking-wide">
                      {info.state}
                    </span>
                  </div>
                  <div className="text-xs truncate opacity-90">{info.label}</div>
                  {info.booking && (
                    <button
                      type="button"
                      onClick={() => onOpenBooking(info.booking!)}
                      className="text-left text-[11px] font-semibold text-[#c6f35c] hover:underline"
                    >
                      View Booking {info.booking.id}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Controls Grid: Block Slot + Recurring & Schedule + Active Blocks & Reservations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Block Date / Time Slot */}
        <form
          onSubmit={(e) => void handleAddBlockWindow(e)}
          className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4"
        >
          <div>
            <h3 className="text-sm font-semibold text-[#10291a]">Block Specific Date or Time Slot</h3>
            <p className="text-xs text-[#596a60] mt-0.5">
              Prevent new bookings during personal use or maintenance. Overlaps with confirmed bookings are automatically rejected.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="block-date" className="block text-xs font-medium text-[#3f5147] mb-1">
                Date
              </label>
              <input
                id="block-date"
                type="date"
                required
                value={blockDate}
                onChange={(e) => setBlockDate(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="block-start" className="block text-xs font-medium text-[#3f5147] mb-1">
                Start Time
              </label>
              <input
                id="block-start"
                type="time"
                required
                value={blockStartTime}
                onChange={(e) => setBlockStartTime(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="block-end" className="block text-xs font-medium text-[#3f5147] mb-1">
                End Time
              </label>
              <input
                id="block-end"
                type="time"
                required
                value={blockEndTime}
                onChange={(e) => setBlockEndTime(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label htmlFor="block-reason" className="block text-xs font-medium text-[#3f5147] mb-1">
              Reason (Internal note)
            </label>
            <input
              id="block-reason"
              type="text"
              value={blockReason}
              onChange={(e) => setBlockReason(e.target.value)}
              placeholder="e.g., Personal guest parking or floor cleaning"
              className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] disabled:opacity-60"
          >
            <Plus className="w-4 h-4" />
            Block Time Slot
          </button>

          {/* Existing Blocked Periods */}
          <div className="pt-3 border-t border-[#edf1ed] space-y-2">
            <h4 className="text-xs font-semibold text-[#10291a]">
              Active Blocked Periods ({activeListing.blockedWindows?.length || 0})
            </h4>
            {(activeListing.blockedWindows || []).length === 0 ? (
              <p className="text-xs text-[#596a60]">No custom blocked time slots right now.</p>
            ) : (
              <div className="space-y-2">
                {activeListing.blockedWindows.map((w, idx) => (
                  <div
                    key={`${w.startIso}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#edf1ed] bg-[#fafbfa] px-3 py-2.5"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#10291a] tabular-nums">
                        {formatShortDateTime(w.startIso)} – {formatShortDateTime(w.endIso)}
                      </div>
                      <div className="text-[11px] text-[#596a60] truncate">{w.reason}</div>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleRemoveBlockedWindow(idx)}
                      aria-label={`Restore blocked slot ${idx + 1}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#d6ded6] text-[11px] font-semibold text-[#10291a] hover:bg-white shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5 text-[#b42318]" />
                      Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </form>

        {/* Operating Hours, Buffer Time & Recurring Unavailable Days */}
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleSaveSchedule(e)}
            className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4"
          >
            <div>
              <h3 className="text-sm font-semibold text-[#10291a]">Operating Schedule &amp; Buffer Time</h3>
              <p className="text-xs text-[#596a60] mt-0.5">
                Configure daily access hours, recurring unavailable days, and turnaround buffer between vehicles.
              </p>
            </div>

            <div>
              <span className="block text-xs font-medium text-[#3f5147] mb-2">
                Recurring Unavailable Days (click to toggle)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {WEEKDAYS.map((day, idx) => {
                  const isOff = (activeListing.recurringUnavailableDays || []).includes(idx);
                  return (
                    <button
                      key={day}
                      type="button"
                      disabled={busy}
                      onClick={() => void handleToggleRecurringDay(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        isOff
                          ? 'bg-[#fef3f2] border-[#fecdca] text-[#b42318]'
                          : 'bg-[#edf7e6] border-[#cde5bc] text-[#28530b]'
                      }`}
                    >
                      {day} · {isOff ? 'Off' : 'Open'}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                id="schedule-24h"
                type="checkbox"
                checked={is24Hours}
                onChange={(e) => setIs24Hours(e.target.checked)}
                className="rounded border-[#d6ded6] accent-[#4f8a12]"
              />
              <label htmlFor="schedule-24h" className="text-xs font-medium text-[#10291a]">
                Open 24 hours on active days
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label htmlFor="open-time" className="block text-xs font-medium text-[#3f5147] mb-1">
                  Open From
                </label>
                <input
                  id="open-time"
                  type="time"
                  disabled={is24Hours}
                  value={openTime}
                  onChange={(e) => setOpenTime(e.target.value)}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] disabled:bg-[#f4f7f4]"
                />
              </div>
              <div>
                <label htmlFor="close-time" className="block text-xs font-medium text-[#3f5147] mb-1">
                  Close At
                </label>
                <input
                  id="close-time"
                  type="time"
                  disabled={is24Hours}
                  value={closeTime}
                  onChange={(e) => setCloseTime(e.target.value)}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] disabled:bg-[#f4f7f4]"
                />
              </div>
              <div>
                <label htmlFor="buffer-mins" className="block text-xs font-medium text-[#3f5147] mb-1">
                  Buffer Time
                </label>
                <select
                  id="buffer-mins"
                  value={bufferMinutes}
                  onChange={(e) => setBufferMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] bg-white"
                >
                  <option value={0}>0 minutes</option>
                  <option value={15}>15 minutes</option>
                  <option value={30}>30 minutes</option>
                  <option value={45}>45 minutes</option>
                  <option value={60}>60 minutes</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-60"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Save Schedule &amp; Buffer
            </button>
          </form>

          {/* Upcoming Reservations on Selected Space */}
          <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#10291a]">
                Upcoming &amp; Active Reservations ({upcomingListingBookings.length})
              </h3>
              <Clock className="w-4 h-4 text-[#596a60]" />
            </div>
            {upcomingListingBookings.length === 0 ? (
              <p className="text-xs text-[#596a60]">No active or upcoming bookings on this space yet.</p>
            ) : (
              <div className="divide-y divide-[#edf1ed]">
                {upcomingListingBookings.map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#10291a]">
                        {b.customerName} · <span className="tabular-nums">{b.vehiclePlate}</span>
                      </div>
                      <div className="text-[11px] text-[#596a60] tabular-nums">
                        {formatShortDateTime(b.startIso)} – {formatShortDateTime(b.endIso)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenBooking(b)}
                      className="px-2.5 py-1.5 rounded-lg border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4] shrink-0"
                    >
                      Inspect
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
