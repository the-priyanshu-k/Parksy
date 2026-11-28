import type { BookingRecord, PaymentRecord } from '../types/dashboard';

export function formatCurrency(amount: number, currency: string = 'INR'): string {
  const sym =
    currency === 'USD' ? '$' : currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '₹';
  return `${sym}${Math.round(amount).toLocaleString('en-IN')}`;
}

export function formatShortDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatTimeOnly(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function toLocalDateTimeInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function getDefaultBookingWindow(): { startIso: string; endIso: string } {
  const start = new Date();
  start.setMinutes(0, 0, 0);
  start.setHours(start.getHours() + 1);
  const end = new Date(start.getTime() + 3 * 60 * 60 * 1000);
  return {
    startIso: start.toISOString(),
    endIso: end.toISOString(),
  };
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadBookingReceipt(booking: BookingRecord, payment?: PaymentRecord): void {
  const receiptText = [
    '==================================================',
    'PARKSY — PARKING BOOKING RECEIPT',
    'Your Space. Their Spot. A Smarter Way to Park.',
    '==================================================',
    `Booking ID:       ${booking.id}`,
    `Payment ID:       ${booking.paymentId || payment?.id || 'N/A'}`,
    `Payment Status:   ${booking.paymentStatus.toUpperCase()}`,
    `Checkout Mode:    Prototype Checkout`,
    `Payment Method:   ${booking.paymentMethod}`,
    `Issued At:        ${new Date(booking.createdAtIso).toLocaleString()}`,
    '--------------------------------------------------',
    `Parking Space:    ${booking.listingTitle}`,
    `Address:          ${booking.listingAddress}`,
    `Host:             ${booking.ownerName}`,
    `Vehicle:          ${booking.vehicleLabel} (${booking.vehiclePlate})`,
    `Arrival:          ${new Date(booking.startIso).toLocaleString()}`,
    `Departure:        ${new Date(booking.endIso).toLocaleString()}`,
    `Duration:         ${booking.durationHours} hour(s)`,
    '--------------------------------------------------',
    `Parking Charge:   ${formatCurrency(booking.parkingCharge, booking.currency)}`,
    `Platform Fee:     ${formatCurrency(booking.platformFee, booking.currency)}`,
    `Promo Discount:  -${formatCurrency(booking.discountAmount, booking.currency)}`,
    `GST / Taxes:      ${formatCurrency(booking.taxAmount, booking.currency)}`,
    `TOTAL PAID:       ${formatCurrency(booking.totalAmount, booking.currency)}`,
    booking.refundAmount > 0
      ? `REFUND ISSUED:    ${formatCurrency(booking.refundAmount, booking.currency)}`
      : null,
    '--------------------------------------------------',
    'Access Instructions:',
    booking.accessInstructions,
    '==================================================',
  ]
    .filter(Boolean)
    .join('\n');

  downloadTextFile(`Parksy-Receipt-${booking.id}.txt`, receiptText, 'text/plain;charset=utf-8');
}
