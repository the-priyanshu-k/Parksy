import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import {
  CalendarPlus,
  CheckCircle2,
  Download,
  FileText,
  LayoutDashboard,
  Navigation,
  QrCode,
  ShieldCheck,
} from 'lucide-react';
import { buildBookingIcs } from '../../lib/parkingLogic';
import type { BookingRecord, PaymentRecord } from '../../types/dashboard';
import {
  downloadBookingReceipt,
  downloadTextFile,
  formatCurrency,
  formatShortDateTime,
} from '../../lib/formatters';

interface BookingConfirmationModalProps {
  booking: BookingRecord | null;
  payment: PaymentRecord | null;
  onFollowRoute: (booking: BookingRecord) => void;
  onViewQr: (booking: BookingRecord) => void;
  onViewBookings: () => void;
  onReturnDashboard: () => void;
}

export const BookingConfirmationModal: React.FC<BookingConfirmationModalProps> = ({
  booking,
  payment,
  onFollowRoute,
  onViewQr,
  onViewBookings,
  onReturnDashboard,
}) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  useEffect(() => {
    if (!booking) {
      setQrDataUrl('');
      return;
    }
    let cancelled = false;
    void QRCode.toDataURL(booking.qrToken, {
      width: 260,
      margin: 2,
      color: { dark: '#10291a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    }).then((url) => {
      if (!cancelled) setQrDataUrl(url);
    });
    return () => {
      cancelled = true;
    };
  }, [booking]);

  if (!booking) return null;

  const handleAddToCalendar = () => {
    const ics = buildBookingIcs(booking);
    downloadTextFile(`Parksy-${booking.id}.ics`, ics, 'text/calendar;charset=utf-8');
  };

  const handleDownloadQr = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.href = qrDataUrl;
    link.download = `Parksy-QR-${booking.id}.png`;
    link.click();
  };

  return (
    <div
      className="fixed inset-0 z-[155] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Payment Successful"
    >
      <div className="bg-white rounded-2xl border border-[#dce3dc] max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 sm:p-7 shadow-2xl">
        {/* Payment Successful Header */}
        <div className="text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-[#edf7e6] border border-[#c6f35c] flex items-center justify-center">
            <CheckCircle2 className="w-8 h-8 text-[#4f8a12]" />
          </div>
          <p className="mt-3 text-[11px] font-mono font-semibold text-[#4f8a12] uppercase tracking-wider">
            Booking Confirmed · {booking.id}
          </p>
          <h2 className="mt-1 text-2xl font-semibold text-[#10291a]">Payment Successful!</h2>
          <p className="mt-1 text-xs text-[#596a60]">
            Show this QR pass at the parking entrance and follow the route below to reach your spot.
          </p>
        </div>

        {/* Inline Scannable QR Code + Booking Summary */}
        <div className="mt-5 grid grid-cols-1 sm:grid-cols-12 gap-4 items-center rounded-2xl bg-[#f6f8f6] border border-[#e4e9e4] p-4">
          <div className="sm:col-span-5 flex flex-col items-center">
            <div className="p-2.5 bg-white border border-[#dce3dc] rounded-xl shadow-sm">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt={`Scannable QR access pass for ${booking.id}`}
                  data-testid="confirmation-qr-image"
                  className="w-40 h-40 block"
                />
              ) : (
                <div className="w-40 h-40 flex items-center justify-center text-xs text-[#64756a]">
                  Generating QR...
                </div>
              )}
            </div>
            <span className="mt-2 inline-flex items-center gap-1 text-[10px] text-[#4c5d53]">
              <ShieldCheck className="w-3 h-3 text-[#4f8a12]" />
              Signed Parksy QR Pass
            </span>
          </div>

          <div className="sm:col-span-7 text-left text-xs space-y-2">
            <div>
              <div className="text-[11px] text-[#627368]">Designated Parking Spot</div>
              <div className="font-semibold text-sm text-[#10291a] leading-snug">
                {booking.listingTitle}
              </div>
              <div className="text-[11px] text-[#596a60] mt-0.5">{booking.listingAddress}</div>
            </div>
            <div className="flex justify-between items-baseline gap-3 pt-2 border-t border-[#e4e9e4]">
              <span className="text-[#627368] shrink-0">Schedule</span>
              <span className="font-medium tabular-nums text-[#10291a] text-right leading-snug">
                {formatShortDateTime(booking.startIso)} – {formatShortDateTime(booking.endIso)}
              </span>
            </div>
            <div className="flex justify-between items-baseline gap-3">
              <span className="text-[#627368] shrink-0">Vehicle</span>
              <span className="font-medium tabular-nums text-[#10291a] text-right">
                {booking.vehicleLabel} · <span className="font-semibold">{booking.vehiclePlate}</span>
              </span>
            </div>
            <div className="flex justify-between items-baseline gap-3">
              <span className="text-[#627368] shrink-0">Paid</span>
              <span className="font-bold text-sm tabular-nums text-[#10291a]">
                {formatCurrency(booking.totalAmount, booking.currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Primary Action: Follow Route to Designated Parking Destination */}
        <div className="mt-5 space-y-2.5">
          <button
            type="button"
            onClick={() => onFollowRoute(booking)}
            className="w-full py-3 px-4 rounded-xl bg-[#10291a] text-white text-sm font-semibold hover:bg-[#1a3e28] inline-flex items-center justify-center gap-2 transition-colors shadow-sm"
          >
            <Navigation className="w-4 h-4 text-[#c6f35c]" />
            Follow Route to Parking Spot
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownloadQr}
              className="py-2 px-3 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center justify-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5 text-[#4f8a12]" />
              Download QR Code
            </button>
            <button
              type="button"
              onClick={() => onViewQr(booking)}
              className="py-2 px-3 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center justify-center gap-1.5"
            >
              <QrCode className="w-3.5 h-3.5 text-[#4f8a12]" />
              Open Full QR Pass
            </button>
            <button
              type="button"
              onClick={() => downloadBookingReceipt(booking, payment || undefined)}
              className="py-2 px-3 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center justify-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-[#4f8a12]" />
              Download Receipt
            </button>
            <button
              type="button"
              onClick={handleAddToCalendar}
              className="py-2 px-3 rounded-xl border border-[#dce3dc] text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center justify-center gap-1.5"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-[#4f8a12]" />
              Add to Calendar
            </button>
          </div>

          <div className="flex items-center justify-center gap-4 pt-1 text-xs">
            <button
              type="button"
              onClick={onViewBookings}
              className="text-[#4f8a12] font-medium hover:underline"
            >
              View My Bookings
            </button>
            <span className="text-[#c5d0c7]">·</span>
            <button
              type="button"
              onClick={onReturnDashboard}
              className="text-[#596a60] hover:text-[#10291a] inline-flex items-center gap-1"
            >
              <LayoutDashboard className="w-3.5 h-3.5" />
              Return to Dashboard
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
