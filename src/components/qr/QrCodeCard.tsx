import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Download, Navigation, Printer, ShieldCheck, X } from 'lucide-react';
import type { BookingRecord } from '../../types/dashboard';
import { verifyQrOnServer } from '../../services/parksyClient';

interface QrPassModalProps {
  booking: BookingRecord | null;
  onClose: () => void;
  onNavigate?: (booking: BookingRecord) => void;
}

export const QrPassModal: React.FC<QrPassModalProps> = ({ booking, onClose, onNavigate }) => {
  const [dataUrl, setDataUrl] = useState<string>('');
  const [verifyState, setVerifyState] = useState<{
    checked: boolean;
    valid: boolean;
    reason: string;
  } | null>(null);

  useEffect(() => {
    if (!booking) return;
    setVerifyState(null);
    // QR encodes ONLY the opaque signed booking credential token — zero PII
    void QRCode.toDataURL(booking.qrToken, {
      width: 320,
      margin: 2,
      color: { dark: '#10291a', light: '#ffffff' },
      errorCorrectionLevel: 'M',
    }).then(setDataUrl);
  }, [booking]);

  if (!booking) return null;

  const handleDownload = () => {
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `Parksy-QR-${booking.id}.png`;
    link.click();
  };

  const handleVerifyServer = async () => {
    try {
      const res = await verifyQrOnServer(booking.qrToken);
      setVerifyState({ checked: true, valid: Boolean(res.valid), reason: res.reason });
    } catch {
      setVerifyState({
        checked: true,
        valid: false,
        reason: 'Could not reach verification server.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={`QR Access Pass for ${booking.id}`}
    >
      <div className="bg-white rounded-2xl border border-[#dce3dc] max-w-md w-full overflow-hidden shadow-2xl">
        <div className="px-5 py-4 border-b border-[#e8ede8] flex items-center justify-between">
          <div>
            <p className="text-xs font-mono text-[#4f8a12] font-medium">PARKSY ACCESS PASS</p>
            <h3 className="text-base font-semibold text-[#10291a]">{booking.id}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR pass"
            className="w-8 h-8 rounded-lg border border-[#e4e9e4] flex items-center justify-center text-[#4b5b51] hover:bg-[#f4f7f4]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center">
          <div className="p-3 bg-white border border-[#dce3dc] rounded-2xl shadow-sm">
            {dataUrl ? (
              <img
                src={dataUrl}
                alt={`Scannable QR code for booking ${booking.id}`}
                className="w-56 h-56 block"
              />
            ) : (
              <div className="w-56 h-56 flex items-center justify-center text-xs text-[#64756a]">
                Generating QR...
              </div>
            )}
          </div>

          <div className="mt-3 text-xs text-[#54655b] flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-[#4f8a12]" />
            <span>Encodes signed opaque token only · No personal details stored in QR</span>
          </div>

          <div className="mt-4 w-full text-left border-t border-[#ebf0eb] pt-4 space-y-2 text-xs">
            <div className="flex justify-between gap-3">
              <span className="text-[#66766c]">Parking Space</span>
              <span className="font-medium text-[#10291a] text-right">{booking.listingTitle}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#66766c]">Vehicle Plate</span>
              <span className="font-mono font-semibold text-[#10291a]">{booking.vehiclePlate}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#66766c]">Validity Window</span>
              <span className="font-mono text-[#10291a] text-right">
                {new Date(booking.startIso).toLocaleString([], {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}{' '}
                –{' '}
                {new Date(booking.endIso).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#66766c]">QR Status</span>
              <span
                className={`font-semibold capitalize ${
                  booking.qrStatus === 'valid'
                    ? 'text-[#3f7a0b]'
                    : booking.qrStatus === 'revoked'
                      ? 'text-red-700'
                      : 'text-[#5b6a60]'
                }`}
              >
                {booking.qrStatus}
              </span>
            </div>
            <div className="pt-2 border-t border-[#f0f3f0]">
              <div className="text-[#66766c] mb-1">Access Instructions</div>
              <p className="text-[#26382d] leading-relaxed">{booking.accessInstructions}</p>
            </div>
          </div>

          {verifyState && (
            <div
              className={`mt-3 w-full px-3 py-2 rounded-xl text-xs text-left flex items-start gap-2 ${
                verifyState.valid
                  ? 'bg-[#edf7e6] text-[#224b08]'
                  : 'bg-red-50 text-red-800'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{verifyState.reason}</span>
            </div>
          )}

          <div className="mt-5 w-full grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleDownload}
              className="py-2 px-3 rounded-xl bg-[#10291a] text-white text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#1a3e28]"
            >
              <Download className="w-3.5 h-3.5" />
              Download QR
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="py-2 px-3 rounded-xl border border-[#dce3dc] text-[#10291a] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#f4f7f4]"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Pass
            </button>
            <button
              type="button"
              onClick={() => void handleVerifyServer()}
              className="py-2 px-3 rounded-xl border border-[#dce3dc] text-[#10291a] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#f4f7f4]"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-[#4f8a12]" />
              Verify Credential
            </button>
            {onNavigate && (
              <button
                type="button"
                onClick={() => onNavigate(booking)}
                className="py-2 px-3 rounded-xl border border-[#dce3dc] text-[#10291a] text-xs font-medium inline-flex items-center justify-center gap-1.5 hover:bg-[#f4f7f4]"
              >
                <Navigation className="w-3.5 h-3.5 text-[#4f8a12]" />
                Follow Route
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
