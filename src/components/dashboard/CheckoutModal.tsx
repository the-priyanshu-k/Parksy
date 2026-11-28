import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CreditCard,
  Landmark,
  Loader2,
  ShieldCheck,
  Smartphone,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import {
  calculateBillingBreakdown,
  type ParkingSpace,
  type VehicleSpec,
} from '../../lib/parkingLogic';
import { getPrototypePaymentDelayMs } from '../../lib/routeUtils';
import type { BookingRecord, NotificationRecord, PaymentRecord } from '../../types/dashboard';
import { createAndVerifyCheckout, type AuthMode } from '../../services/parksyClient';
import { formatCurrency, formatShortDateTime } from '../../lib/formatters';

interface CheckoutModalProps {
  open: boolean;
  space: ParkingSpace | null;
  vehicle: VehicleSpec | null;
  startIso: string;
  endIso: string;
  currency: string;
  authMode: AuthMode;
  userId: string;
  onClose: () => void;
  onSuccess: (result: {
    booking: BookingRecord;
    payment: PaymentRecord;
    notification: NotificationRecord;
  }) => void;
  onPaymentFailedRecord: (payment: PaymentRecord) => void;
}

const PAYMENT_METHODS = [
  { id: 'UPI', label: 'UPI (GPay / PhonePe / BHIM)', icon: Smartphone },
  { id: 'Debit Card', label: 'Debit Card', icon: CreditCard },
  { id: 'Credit Card', label: 'Credit Card', icon: CreditCard },
  { id: 'Net Banking', label: 'Net Banking', icon: Landmark },
  { id: 'Wallet', label: 'Parksy / Digital Wallet', icon: Wallet },
] as const;

const PROCESSING_STAGES = [
  'Connecting to Parksy booking desk...',
  'Confirming reserved parking bay...',
  'Authorizing payment...',
  'Generating your scannable QR pass...',
];

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  open,
  space,
  vehicle,
  startIso,
  endIso,
  currency,
  authMode,
  userId,
  onClose,
  onSuccess,
  onPaymentFailedRecord,
}) => {
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState('');
  const [promoMessage, setPromoMessage] = useState<string | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [confirmVehicle, setConfirmVehicle] = useState(true);
  const [confirmRules, setConfirmRules] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [processingStageIdx, setProcessingStageIdx] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attemptCounter, setAttemptCounter] = useState(1);

  const breakdown = useMemo(() => {
    if (!space) return null;
    return calculateBillingBreakdown(space, startIso, endIso, appliedPromo);
  }, [space, startIso, endIso, appliedPromo]);

  useEffect(() => {
    if (!open) {
      setSubmitting(false);
      setProcessingProgress(0);
      setProcessingStageIdx(0);
      setErrorMsg(null);
    }
  }, [open]);

  if (!open || !space || !vehicle || !breakdown) return null;

  const cancellationDeadline = new Date(
    Date.parse(startIso) - space.freeCancellationHoursBefore * 3600 * 1000
  );

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) {
      setAppliedPromo('');
      setPromoMessage(null);
      return;
    }
    const test = calculateBillingBreakdown(space, startIso, endIso, code);
    if (test.promoApplied) {
      setAppliedPromo(test.promoApplied);
      setPromoMessage(
        `Promo ${test.promoApplied} applied — saved ${formatCurrency(test.discountAmount, currency)}.`
      );
    } else {
      setAppliedPromo('');
      setPromoMessage('Invalid code or minimum order not met. Try PARKSY10 or FIRST50.');
    }
  };

  const handlePayNow = async () => {
    if (!confirmVehicle || !confirmRules || submitting) return;
    setErrorMsg(null);
    setSubmitting(true);
    setProcessingProgress(12);
    setProcessingStageIdx(0);

    // Randomized prototype payment delay strictly between 3 and 5 seconds (never > 5s)
    const delayMs = getPrototypePaymentDelayMs();
    const startTs = Date.now();
    const progressTimer = window.setInterval(() => {
      const elapsed = Date.now() - startTs;
      const ratio = Math.min(0.96, elapsed / delayMs);
      setProcessingProgress(Math.max(12, Math.round(ratio * 100)));
      const stageIdx = Math.min(
        PROCESSING_STAGES.length - 1,
        Math.floor(ratio * PROCESSING_STAGES.length)
      );
      setProcessingStageIdx(stageIdx);
    }, 120);

    const idempotencyKey = `idem-${userId.slice(0, 8)}-${space.id}-${Date.parse(startIso)}-${attemptCounter}`;

    try {
      const [res] = await Promise.all([
        createAndVerifyCheckout({
          mode: authMode,
          uid: userId,
          listingId: space.id,
          listingAreaLabel: space.neighborhood,
          vehicle,
          startIso,
          endIso,
          promoCode: appliedPromo,
          paymentMethod,
          idempotencyKey,
        }),
        new Promise<void>((resolve) => {
          window.setTimeout(resolve, delayMs);
        }),
      ]);

      window.clearInterval(progressTimer);
      setProcessingProgress(100);
      setProcessingStageIdx(PROCESSING_STAGES.length - 1);

      if (res.error || !res.booking || !res.payment || !res.notification) {
        if (res.payment) {
          onPaymentFailedRecord(res.payment);
        }
        setErrorMsg(res.error || 'Booking confirmation failed. Please try again.');
        setAttemptCounter((c) => c + 1);
        setSubmitting(false);
        return;
      }

      onSuccess({
        booking: res.booking,
        payment: res.payment,
        notification: res.notification,
      });
    } catch (err) {
      window.clearInterval(progressTimer);
      setErrorMsg(err instanceof Error ? err.message : 'Unable to complete checkout.');
      setAttemptCounter((c) => c + 1);
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[150] bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Booking checkout and payment"
    >
      <div className="bg-white rounded-2xl border border-[#dce3dc] max-w-3xl w-full max-h-[92vh] overflow-y-auto shadow-2xl">
        <div className="sticky top-0 z-10 bg-white px-5 py-4 border-b border-[#e8ede8] flex items-center justify-between">
          <div>
            <p className="text-[11px] font-mono font-semibold text-[#4f8a12] uppercase tracking-wider">
              Parksy Express Checkout
            </p>
            <h2 className="text-lg font-semibold text-[#10291a]">
              {submitting ? 'Processing Your Payment' : 'Review Booking & Pay'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label="Close checkout"
            className="w-8 h-8 rounded-lg border border-[#dce3dc] flex items-center justify-center text-[#45564c] hover:bg-[#f4f7f4] disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {submitting ? (
          <div
            data-testid="payment-processing-view"
            className="p-8 sm:p-12 flex flex-col items-center text-center"
          >
            <div className="relative w-20 h-20 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border-4 border-[#e8efe8]" />
              <div className="absolute inset-0 rounded-full border-4 border-t-[#4f8a12] border-r-[#10291a] border-b-transparent border-l-transparent animate-spin" />
              <ShieldCheck className="w-8 h-8 text-[#10291a]" />
            </div>

            <h3 className="mt-6 text-xl font-semibold text-[#10291a]">
              Processing Payment · {formatCurrency(breakdown.totalAmount, currency)}
            </h3>
            <p className="mt-2 text-sm text-[#4f6256] min-h-[20px]">
              {PROCESSING_STAGES[processingStageIdx]}
            </p>

            <div className="mt-6 w-full max-w-sm">
              <div className="h-2 w-full rounded-full bg-[#ebf0eb] overflow-hidden">
                <div
                  className="h-full bg-[#10291a] rounded-full transition-all duration-150"
                  style={{ width: `${processingProgress}%` }}
                />
              </div>
              <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#627368]">
                <span>{paymentMethod}</span>
                <span>{processingProgress}%</span>
              </div>
            </div>

            <div className="mt-6 w-full max-w-sm rounded-xl bg-[#f6f8f6] border border-[#e4e9e4] p-3.5 text-left text-xs space-y-1.5">
              <div className="flex justify-between gap-2">
                <span className="text-[#627368]">Parking Spot</span>
                <span className="font-medium text-[#10291a] truncate">{space.title}</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-[#627368]">Vehicle</span>
                <span className="font-mono text-[#10291a]">{vehicle.plateNumber}</span>
              </div>
            </div>

            <p className="mt-5 text-[11px] text-[#738479]">
              Please keep this window open — your QR pass &amp; route are almost ready.
            </p>
          </div>
        ) : (
          <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Left: Summary, Payment Methods, Checkboxes */}
            <div className="md:col-span-7 space-y-5">
              {/* Space & Vehicle Summary */}
              <div className="flex gap-3.5 pb-4 border-b border-[#ebf0eb]">
                <img
                  src={space.photos[0]}
                  alt={space.title}
                  className="w-20 h-20 rounded-xl object-cover shrink-0 border border-[#e4e9e4]"
                />
                <div className="min-w-0 text-xs space-y-1">
                  <h3 className="text-sm font-semibold text-[#10291a] leading-snug">{space.title}</h3>
                  <p className="text-[#596a60] truncate">{space.address}</p>
                  <p className="font-mono text-[#10291a]">
                    {formatShortDateTime(startIso)} – {formatShortDateTime(endIso)} (
                    {breakdown.durationHours}h)
                  </p>
                  <p className="text-[#4a5b50]">
                    Vehicle:{' '}
                    <strong className="text-[#10291a]">
                      {vehicle.brand} {vehicle.model}
                    </strong>{' '}
                    · <span className="font-mono">{vehicle.plateNumber}</span>
                  </p>
                </div>
              </div>

              {/* Payment Method Selection */}
              <div>
                <h4 className="text-xs font-semibold text-[#10291a] mb-2.5">
                  Choose Payment Method
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {PAYMENT_METHODS.map(({ id, label, icon: Icon }) => {
                    const active = paymentMethod === id;
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() => setPaymentMethod(id)}
                        className={`px-3.5 py-2.5 rounded-xl border text-left text-xs font-medium flex items-center gap-2.5 transition-colors ${
                          active
                            ? 'border-[#10291a] bg-[#f2f7f0] text-[#10291a]'
                            : 'border-[#e4e9e4] bg-white text-[#48594f] hover:bg-[#fafcfa]'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            active ? 'text-[#4f8a12]' : 'text-[#6c7c72]'
                          }`}
                        />
                        <span className="truncate">{label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cancellation Policy */}
              <div className="p-3.5 rounded-xl bg-[#f6f8f6] border border-[#e6ece6] text-xs space-y-1">
                <div className="font-semibold text-[#10291a]">Cancellation &amp; Refund Policy</div>
                <p className="text-[#4c5d53]">{space.cancellationPolicy}</p>
                <p className="text-[#3b7209] font-mono text-[11px]">
                  Free cancellation deadline: {formatShortDateTime(cancellationDeadline.toISOString())}
                </p>
              </div>

              {/* Required Confirmation Checkboxes */}
              <div className="space-y-2.5 text-xs text-[#2d3e34]">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmVehicle}
                    onChange={(e) => setConfirmVehicle(e.target.checked)}
                    className="mt-0.5 accent-[#10291a]"
                  />
                  <span>
                    I confirm my vehicle plate ({vehicle.plateNumber}) and dimensions match the bay
                    limits.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmRules}
                    onChange={(e) => setConfirmRules(e.target.checked)}
                    className="mt-0.5 accent-[#10291a]"
                  />
                  <span>
                    I accept the parking access instructions, host entry rules, and refund schedule.
                  </span>
                </label>
              </div>

              {errorMsg && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-600" />
                  <div>
                    <div className="font-semibold">Checkout could not be completed</div>
                    <p className="mt-0.5">{errorMsg}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Right: Billing Breakdown & Pay CTA */}
            <div className="md:col-span-5">
              <div className="rounded-2xl border border-[#dce3dc] bg-[#fafcfa] p-5 space-y-4">
                <h4 className="text-sm font-semibold text-[#10291a]">Billing Breakdown</h4>

                {/* Promo Code */}
                <div>
                  <label className="text-[11px] font-medium text-[#5a6b60] block mb-1">
                    Promo Code (try PARKSY10 or FIRST50)
                  </label>
                  <div className="flex gap-1.5">
                    <div className="relative flex-1">
                      <Tag className="w-3.5 h-3.5 text-[#6d7d73] absolute left-2.5 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={promoInput}
                        onChange={(e) => setPromoInput(e.target.value)}
                        placeholder="PARKSY10"
                        className="w-full h-9 pl-8 pr-2.5 rounded-lg border border-[#dce3dc] bg-white text-xs font-mono uppercase text-[#10291a]"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      className="px-3 h-9 rounded-lg border border-[#10291a] text-[#10291a] text-xs font-medium hover:bg-[#10291a] hover:text-white transition-colors"
                    >
                      Apply
                    </button>
                  </div>
                  {promoMessage && (
                    <p
                      className={`mt-1.5 text-[11px] ${
                        appliedPromo ? 'text-[#3b7209] font-medium' : 'text-amber-700'
                      }`}
                    >
                      {promoMessage}
                    </p>
                  )}
                </div>

                <div className="space-y-2 text-xs border-t border-[#e8ede8] pt-3.5">
                  <div className="flex justify-between text-[#4c5d53]">
                    <span>
                      Parking charges ({breakdown.durationHours}h · {breakdown.rateMode})
                    </span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.parkingCharge, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between text-[#4c5d53]">
                    <span>Platform service fee (8%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.platformFee, currency)}
                    </span>
                  </div>
                  {breakdown.discountAmount > 0 && (
                    <div className="flex justify-between text-[#3b7209] font-medium">
                      <span>Discount ({breakdown.promoApplied})</span>
                      <span className="font-mono tabular-nums">
                        -{formatCurrency(breakdown.discountAmount, currency)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#4c5d53]">
                    <span>GST / Taxes (12%)</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.taxAmount, currency)}
                    </span>
                  </div>
                  <div className="flex justify-between pt-3 border-t border-[#e4e9e4] text-base font-semibold text-[#10291a]">
                    <span>Total Payable</span>
                    <span className="font-mono tabular-nums">
                      {formatCurrency(breakdown.totalAmount, currency)}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={submitting || !confirmVehicle || !confirmRules}
                  onClick={() => void handlePayNow()}
                  className="w-full py-3 px-4 rounded-xl bg-[#10291a] text-white text-sm font-semibold hover:bg-[#1a3e28] disabled:opacity-45 disabled:cursor-not-allowed inline-flex items-center justify-center gap-2 transition-colors"
                >
                  {submitting ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Processing Payment...
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-4 h-4 text-[#c6f35c]" />
                      PAY NOW · {formatCurrency(breakdown.totalAmount, currency)}
                    </>
                  )}
                </button>

                <div className="text-[11px] text-[#5c6d62] flex items-start gap-1.5 leading-relaxed">
                  <ShieldCheck className="w-3.5 h-3.5 text-[#4f8a12] shrink-0 mt-0.5" />
                  <span>
                    Prototype instant checkout — no real card or bank account is charged. Your QR
                    pass and turn-by-turn route appear immediately after confirmation.
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
