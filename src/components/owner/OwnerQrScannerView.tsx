import React, { useCallback, useEffect, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  LogIn,
  LogOut as LogOutIcon,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { formatShortDateTime } from '../../lib/formatters';
import type { OwnerBookingRecord, QrVerificationResult } from '../../types/owner';

interface OwnerQrScannerViewProps {
  bookings: OwnerBookingRecord[];
  prefillBooking?: OwnerBookingRecord | null;
  onVerifyQr: (payload: { qrToken?: string; bookingId?: string }) => Promise<QrVerificationResult>;
  onCheckIn: (bookingId: string) => Promise<void>;
  onCheckOut: (bookingId: string) => Promise<void>;
  onClearPrefill?: () => void;
}

const ERROR_HEADINGS: Record<QrVerificationResult['code'], string> = {
  valid: 'Verified Parking Pass',
  invalid_qr: 'Invalid or Tampered QR Code',
  expired_qr: 'Expired QR Pass',
  already_used: 'QR Pass Already Used',
  cancelled_booking: 'Cancelled Booking — Entry Denied',
  unpaid_booking: 'Payment Not Verified',
  wrong_location: 'Wrong Parking Location',
  not_yet_valid: 'Booking Not Yet Valid',
  outside_window: 'Outside Booking Time Window',
};

export const OwnerQrScannerView: React.FC<OwnerQrScannerViewProps> = ({
  bookings,
  prefillBooking,
  onVerifyQr,
  onCheckIn,
  onCheckOut,
  onClearPrefill,
}) => {
  const [cameraActive, setCameraActive] = useState(false);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [manualInput, setManualInput] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [acting, setActing] = useState(false);
  const [result, setResult] = useState<QrVerificationResult | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastDecodedRef = useRef<string>('');

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const runVerification = useCallback(
    async (input: string) => {
      const trimmed = input.trim();
      if (!trimmed) return;
      setVerifying(true);
      setActionToast(null);
      try {
        const isToken = trimmed.startsWith('PKQR1.') || trimmed.includes('.');
        const res = await onVerifyQr(
          isToken ? { qrToken: trimmed } : { bookingId: trimmed }
        );
        setResult(res);
      } catch (err) {
        setResult({
          valid: false,
          code: 'invalid_qr',
          message: err instanceof Error ? err.message : 'Unable to verify QR credential.',
        });
      } finally {
        setVerifying(false);
      }
    },
    [onVerifyQr]
  );

  const startCamera = useCallback(
    async (mode: 'environment' | 'user') => {
      stopCamera();
      setCameraError(null);
      lastDecodedRef.current = '';

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this browser context. Use manual Booking ID / QR Token verification on the right.'
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: mode } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        setCameraActive(true);

        const scanFrame = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;
          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (code && code.data && code.data !== lastDecodedRef.current) {
                lastDecodedRef.current = code.data;
                setManualInput(code.data);
                void runVerification(code.data);
                stopCamera();
                return;
              }
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        const msg =
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Camera permission was denied. Enable camera access in browser settings or verify using the manual Booking ID / QR Token field.'
            : 'No camera device detected or camera is in use by another app. Use manual Booking ID / QR Token lookup instead.';
        setCameraError(msg);
        stopCamera();
      }
    },
    [runVerification, stopCamera]
  );

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (prefillBooking) {
      const tokenOrId = prefillBooking.qrToken || prefillBooking.id;
      setManualInput(tokenOrId);
      void runVerification(tokenOrId);
      onClearPrefill?.();
    }
  }, [prefillBooking, runVerification, onClearPrefill]);

  const handleConfirmCheckIn = async () => {
    if (!result?.booking) return;
    setActing(true);
    setActionToast(null);
    try {
      await onCheckIn(result.booking.id);
      setActionToast(`Check-in authorized and recorded for ${result.booking.id}.`);
      const refreshed = await onVerifyQr({ bookingId: result.booking.id });
      setResult(refreshed);
    } catch (err) {
      setActionToast(err instanceof Error ? err.message : 'Unable to complete check-in.');
    } finally {
      setActing(false);
    }
  };

  const handleConfirmCheckOut = async () => {
    if (!result?.booking) return;
    setActing(true);
    setActionToast(null);
    try {
      await onCheckOut(result.booking.id);
      setActionToast(`Check-out completed for ${result.booking.id}. Booking marked completed.`);
      const refreshed = await onVerifyQr({ bookingId: result.booking.id });
      setResult(refreshed);
    } catch (err) {
      setActionToast(err instanceof Error ? err.message : 'Unable to complete check-out.');
    } finally {
      setActing(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Honest Access Control Notice */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#4f8a12] shrink-0 mt-0.5" />
        <div className="text-xs text-[#3f5147] leading-relaxed">
          <span className="font-semibold text-[#10291a]">Server-Verified QR Check-In &amp; Check-Out:</span>{' '}
          Every Parksy QR pass is cryptographically signed and checked against live booking, payment, location ownership, and time-window rules. Scanning verifies and records entry authorization in Parksy; physical gate opening remains manual unless integrated with local gate hardware.
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Left: Live Camera QR Scanner */}
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-semibold text-[#10291a]">Live Camera QR Scanner</h2>
              <p className="text-xs text-[#596a60] mt-0.5">
                Point your device camera at the customer&apos;s Parksy QR pass.
              </p>
            </div>
            <QrCode className="w-5 h-5 text-[#4f8a12]" />
          </div>

          <div className="relative aspect-[4/3] rounded-2xl overflow-hidden bg-[#10291a] border border-[#1d3e2a] flex items-center justify-center">
            <video
              ref={videoRef}
              playsInline
              muted
              className={`w-full h-full object-cover ${cameraActive ? 'block' : 'hidden'}`}
            />
            <canvas ref={canvasRef} className="hidden" />

            {!cameraActive && (
              <div className="text-center p-6 space-y-2">
                <Camera className="w-10 h-10 text-[#c6f35c] mx-auto opacity-80" />
                <p className="text-sm font-semibold text-white">Camera Ready</p>
                <p className="text-xs text-[#c5d6cb] max-w-xs mx-auto">
                  Start the camera to scan a customer&apos;s QR code, or verify a booking token manually.
                </p>
              </div>
            )}

            {cameraActive && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="w-52 h-52 rounded-2xl border-2 border-[#c6f35c]" />
              </div>
            )}
          </div>

          {cameraError && (
            <div role="alert" className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs text-[#b42318] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{cameraError}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {!cameraActive ? (
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d]"
              >
                <Camera className="w-4 h-4" />
                Start Camera
              </button>
            ) : (
              <button
                type="button"
                onClick={stopCamera}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#b42318] text-white text-xs font-semibold hover:bg-[#912018]"
              >
                <CameraOff className="w-4 h-4" />
                Stop Camera
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                const next = facingMode === 'environment' ? 'user' : 'environment';
                setFacingMode(next);
                if (cameraActive) void startCamera(next);
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4]"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Switch Camera ({facingMode === 'environment' ? 'Rear' : 'Front'})
            </button>
          </div>
        </div>

        {/* Right: Manual Verification & Verification Result */}
        <div className="space-y-5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runVerification(manualInput);
            }}
            className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3.5"
          >
            <div>
              <h2 className="text-base font-semibold text-[#10291a]">Manual Booking ID / QR Token Lookup</h2>
              <p className="text-xs text-[#596a60] mt-0.5">
                Paste a signed QR token (<code className="text-[11px]">PKQR1...</code>) or enter a Booking ID (e.g., <code className="text-[11px]">PK-9042</code>).
              </p>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                aria-label="Booking ID or QR Token"
                placeholder="Enter Booking ID or signed PKQR1 token..."
                className="flex-1 rounded-xl border border-[#d6ded6] px-3.5 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
              />
              <button
                type="submit"
                disabled={verifying || !manualInput.trim()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Search className="w-3.5 h-3.5" />
                {verifying ? 'Verifying...' : 'Verify'}
              </button>
            </div>

            {/* Quick lookup of owner's active/upcoming bookings */}
            <div className="pt-2 border-t border-[#edf1ed] space-y-2">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-[#596a60]">
                Quick Verify From Your Bookings
              </div>
              <div className="flex flex-wrap gap-1.5">
                {bookings.slice(0, 5).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      const val = b.qrToken || b.id;
                      setManualInput(val);
                      void runVerification(val);
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#d6ded6] text-[11px] font-medium text-[#10291a] hover:bg-[#f4f7f4] tabular-nums"
                  >
                    {b.id} ({b.bookingStatus})
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    const fake = 'PKQR1.eyJ0YW1wZXJlZCI6dHJ1ZX0.invalidsignature000';
                    setManualInput(fake);
                    void runVerification(fake);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#fecdca] text-[11px] font-medium text-[#b42318] hover:bg-[#fef3f2]"
                >
                  Test Tampered QR
                </button>
              </div>
            </div>
          </form>

          {/* Verification Outcome Card */}
          {result && (
            <div
              role="region"
              aria-label="QR verification outcome"
              className={`rounded-2xl border p-5 space-y-4 ${
                result.valid
                  ? 'bg-[#edf7e6] border-[#9fd07c]'
                  : 'bg-[#fef3f2] border-[#fecdca]'
              }`}
            >
              <div className="flex items-start gap-3">
                {result.valid ? (
                  <CheckCircle2 className="w-6 h-6 text-[#28530b] shrink-0 mt-0.5" />
                ) : (
                  <XCircle className="w-6 h-6 text-[#b42318] shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <h3
                    className={`text-sm font-bold ${
                      result.valid ? 'text-[#1c3d08]' : 'text-[#912018]'
                    }`}
                  >
                    {ERROR_HEADINGS[result.code]}
                  </h3>
                  <p
                    className={`text-xs leading-relaxed ${
                      result.valid ? 'text-[#28530b]' : 'text-[#b42318]'
                    }`}
                  >
                    {result.message}
                  </p>
                </div>
              </div>

              {result.booking && (
                <div className="rounded-xl bg-white border border-[#e4e9e4] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <div className="text-[#596a60]">Customer</div>
                    <div className="font-semibold text-[#10291a]">{result.booking.customerName}</div>
                  </div>
                  <div>
                    <div className="text-[#596a60]">Booking ID</div>
                    <div className="font-semibold text-[#10291a] tabular-nums">{result.booking.id}</div>
                  </div>
                  <div>
                    <div className="text-[#596a60]">Parking Space</div>
                    <div className="font-semibold text-[#10291a]">{result.booking.listingTitle}</div>
                  </div>
                  <div>
                    <div className="text-[#596a60]">Vehicle Plate &amp; Type</div>
                    <div className="font-semibold text-[#10291a] tabular-nums">
                      {result.booking.vehiclePlate} · {result.booking.vehicleType}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#596a60]">Reserved Schedule</div>
                    <div className="font-medium text-[#10291a] tabular-nums">
                      {formatShortDateTime(result.booking.startIso)} –{' '}
                      {formatShortDateTime(result.booking.endIso)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#596a60]">Payment &amp; Session Status</div>
                    <div className="font-semibold text-[#10291a] capitalize">
                      {result.booking.paymentStatus.replace('_', ' ')} · {result.booking.bookingStatus}
                    </div>
                  </div>
                </div>
              )}

              {actionToast && (
                <div className="rounded-xl bg-white border border-[#cde5bc] px-3.5 py-2.5 text-xs font-semibold text-[#28530b]">
                  {actionToast}
                </div>
              )}

              {result.valid && result.booking && (
                <div className="flex flex-wrap gap-2">
                  {result.booking.bookingStatus === 'upcoming' && (
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void handleConfirmCheckIn()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] disabled:opacity-60"
                    >
                      <LogIn className="w-4 h-4" />
                      {acting ? 'Recording...' : 'Confirm Check-In'}
                    </button>
                  )}
                  {result.booking.bookingStatus === 'active' && (
                    <button
                      type="button"
                      disabled={acting}
                      onClick={() => void handleConfirmCheckOut()}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-60"
                    >
                      <LogOutIcon className="w-4 h-4" />
                      {acting ? 'Recording...' : 'Confirm Check-Out'}
                    </button>
                  )}
                </div>
              )}

              {!result.valid && (
                <div className="flex items-center gap-2 text-[11px] font-medium text-[#7a271a]">
                  <ShieldAlert className="w-4 h-4 shrink-0" />
                  <span>
                    Entry denied (error code: <code className="font-mono">{result.code}</code>). Ask the customer to present a valid active Parksy pass.
                  </span>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
