import React, { useMemo, useState } from 'react';
import { Clock, Navigation, QrCode, ShieldCheck } from 'lucide-react';
import type { BookingRecord } from '../../types/dashboard';
import { formatShortDateTime } from '../../lib/formatters';

interface MyQrCodesViewProps {
  bookings: BookingRecord[];
  onOpenQr: (booking: BookingRecord) => void;
  onNavigateRoute: (booking: BookingRecord) => void;
  onGoFindParking: () => void;
}

type QrTab = 'upcoming' | 'active' | 'expired' | 'used';

export const MyQrCodesView: React.FC<MyQrCodesViewProps> = ({
  bookings,
  onOpenQr,
  onNavigateRoute,
  onGoFindParking,
}) => {
  const [tab, setTab] = useState<QrTab>('upcoming');

  const categorized = useMemo(() => {
    const now = Date.now();
    const groups: Record<QrTab, BookingRecord[]> = {
      upcoming: [],
      active: [],
      expired: [],
      used: [],
    };
    for (const b of bookings) {
      if (b.qrStatus === 'used' || b.bookingStatus === 'completed') {
        groups.used.push(b);
      } else if (
        b.qrStatus === 'expired' ||
        b.qrStatus === 'revoked' ||
        b.bookingStatus === 'cancelled' ||
        Date.parse(b.endIso) < now
      ) {
        groups.expired.push(b);
      } else if (b.bookingStatus === 'active') {
        groups.active.push(b);
      } else {
        groups.upcoming.push(b);
      }
    }
    return groups;
  }, [bookings]);

  const activeList = categorized[tab];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">My QR Codes</h1>
          <p className="text-xs text-[#596a60]">
            Signed parking entry credentials stored in your Parksy account — always available across
            logouts and devices.
          </p>
        </div>

        <div className="flex flex-wrap gap-1 bg-white p-1 rounded-xl border border-[#e4e9e4]">
          {(
            [
              { id: 'upcoming', label: 'Upcoming' },
              { id: 'active', label: 'Active' },
              { id: 'expired', label: 'Expired / Revoked' },
              { id: 'used', label: 'Used' },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                tab === t.id ? 'bg-[#10291a] text-white' : 'text-[#4e5f55] hover:bg-[#f4f7f4]'
              }`}
            >
              {t.label} ({categorized[t.id].length})
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 py-3 rounded-xl bg-[#f4f8f2] border border-[#dce9d5] text-xs text-[#274814] flex items-center gap-2">
        <ShieldCheck className="w-4 h-4 text-[#4f8a12] shrink-0" />
        <span>
          Privacy-first passes: Each QR code encodes only a server-signed opaque token with zero
          personal phone, email, or payment details.
        </span>
      </div>

      {activeList.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-10 text-center">
          <QrCode className="w-9 h-9 text-[#7c8e82] mx-auto mb-2" />
          <h3 className="text-sm font-semibold text-[#10291a]">No QR passes in this tab</h3>
          <p className="text-xs text-[#5d6e63] mt-1">
            Confirmed bookings automatically issue a verifiable QR access pass saved to your account.
          </p>
          <button
            type="button"
            onClick={onGoFindParking}
            className="mt-4 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-medium"
          >
            Reserve a Parking Spot
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {activeList.map((booking) => (
            <article
              key={booking.id}
              className="bg-white rounded-2xl border border-[#e4e9e4] p-5 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-mono font-semibold text-[#10291a]">{booking.id}</span>
                  <span
                    className={`font-semibold capitalize ${
                      booking.qrStatus === 'valid'
                        ? 'text-[#3b7209]'
                        : booking.qrStatus === 'revoked'
                          ? 'text-red-700'
                          : 'text-[#627368]'
                    }`}
                  >
                    {booking.qrStatus}
                  </span>
                </div>
                <h3 className="text-sm font-semibold text-[#10291a] leading-snug">
                  {booking.listingTitle}
                </h3>
                <p className="text-xs text-[#596a60] line-clamp-2">{booking.listingAddress}</p>
                <div className="pt-1 space-y-1 text-xs text-[#314338]">
                  <div className="font-mono flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#4f8a12]" />
                    {formatShortDateTime(booking.startIso)} – {formatShortDateTime(booking.endIso)}
                  </div>
                  <div className="font-mono text-[#54655b]">
                    {booking.vehicleLabel} · {booking.vehiclePlate}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-3 border-t border-[#f0f3f0]">
                <button
                  type="button"
                  onClick={() => onOpenQr(booking)}
                  className="py-2 px-3 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] inline-flex items-center justify-center gap-1.5"
                >
                  <QrCode className="w-3.5 h-3.5 text-[#c6f35c]" />
                  Open QR
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateRoute(booking)}
                  className="py-2 px-3 rounded-xl border border-[#dce3dc] text-[#10291a] text-xs font-medium hover:bg-[#f4f7f4] inline-flex items-center justify-center gap-1.5"
                >
                  <Navigation className="w-3.5 h-3.5 text-[#4f8a12]" />
                  Navigate
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};
