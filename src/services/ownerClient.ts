import { getSessionBearerToken, type AuthMode } from './parksyClient';
import type { ParkingSpace } from '../lib/parkingLogic';
import type {
  AuthorizedStaffMember,
  AvailabilityPatchPayload,
  CreateListingPayload,
  OwnerBankDetails,
  OwnerBookingRecord,
  OwnerDocumentRecord,
  OwnerMessageRecord,
  OwnerNotificationRecord,
  OwnerParkingListing,
  OwnerPayoutRecord,
  OwnerProfileDetails,
  OwnerReviewRecord,
  OwnerSupportTicket,
  OwnerWorkspaceState,
  QrVerificationResult,
} from '../types/owner';

interface OwnerAuthContext {
  authMode: AuthMode;
  userId: string;
  fullName: string;
  email: string;
  phone?: string;
  photoUrl?: string;
}

function ownerHeaders(ctx: OwnerAuthContext): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const token = getSessionBearerToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  if (ctx.authMode === 'google_firebase') {
    headers['X-Parksy-Firebase-Uid'] = ctx.userId;
    headers['X-Parksy-Firebase-Email'] = ctx.email;
    headers['X-Parksy-Firebase-Name'] = encodeURIComponent(ctx.fullName);
  }
  return headers;
}

async function parseJsonOrThrow<T>(res: Response, fallbackMsg: string): Promise<T> {
  const raw = await res.text();
  const trimmed = raw.trim();
  if (
    res.status === 429 ||
    trimmed.toLowerCase().includes('rate exceeded') ||
    trimmed.toLowerCase().includes('too many requests')
  ) {
    throw new Error('Server is momentarily busy (rate limit). Please wait a few seconds and retry.');
  }
  let data: Record<string, unknown> = {};
  if (trimmed) {
    try {
      data = JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      if (!res.ok) throw new Error(fallbackMsg);
    }
  }
  if (!res.ok) {
    throw new Error(String(data.error || fallbackMsg));
  }
  return data as T;
}

export async function fetchPublicOwnerListings(): Promise<ParkingSpace[]> {
  try {
    const res = await fetch('/api/listings/public');
    if (!res.ok) return [];
    const data = (await res.json()) as { listings?: ParkingSpace[] };
    return Array.isArray(data.listings) ? data.listings : [];
  } catch {
    return [];
  }
}

export async function fetchOwnerWorkspace(ctx: OwnerAuthContext): Promise<OwnerWorkspaceState> {
  const res = await fetch('/api/owner/workspace', {
    method: 'GET',
    headers: ownerHeaders(ctx),
  });
  const data = await parseJsonOrThrow<{ workspace: OwnerWorkspaceState }>(
    res,
    'Unable to load Owner Dashboard.'
  );
  return data.workspace;
}

export async function createOwnerListing(
  ctx: OwnerAuthContext,
  payload: CreateListingPayload
): Promise<{ listing: OwnerParkingListing; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/listings', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to create parking listing.');
}

export async function updateOwnerListing(
  ctx: OwnerAuthContext,
  listingId: string,
  payload: Partial<CreateListingPayload>
): Promise<{ listing: OwnerParkingListing; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/listings/${encodeURIComponent(listingId)}`, {
    method: 'PUT',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to update parking listing.');
}

export async function deleteOwnerListing(
  ctx: OwnerAuthContext,
  listingId: string
): Promise<{ workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/listings/${encodeURIComponent(listingId)}`, {
    method: 'DELETE',
    headers: ownerHeaders(ctx),
  });
  return parseJsonOrThrow(res, 'Unable to delete parking listing.');
}

export async function updateListingAvailability(
  ctx: OwnerAuthContext,
  listingId: string,
  payload: AvailabilityPatchPayload
): Promise<{ listing: OwnerParkingListing; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/listings/${encodeURIComponent(listingId)}/availability`, {
    method: 'PATCH',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to update listing availability.');
}

export async function verifyOwnerQrCode(
  ctx: OwnerAuthContext,
  payload: { qrToken?: string; bookingId?: string; staffId?: string }
): Promise<QrVerificationResult> {
  const res = await fetch('/api/owner/qr/verify', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to verify QR code.');
}

export async function recordOwnerCheckIn(
  ctx: OwnerAuthContext,
  bookingId: string,
  actorName?: string
): Promise<{ booking: OwnerBookingRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/bookings/${encodeURIComponent(bookingId)}/checkin`, {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ actorName }),
  });
  return parseJsonOrThrow(res, 'Unable to record check-in.');
}

export async function recordOwnerCheckOut(
  ctx: OwnerAuthContext,
  bookingId: string,
  actorName?: string
): Promise<{ booking: OwnerBookingRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/bookings/${encodeURIComponent(bookingId)}/checkout`, {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ actorName }),
  });
  return parseJsonOrThrow(res, 'Unable to record check-out.');
}

export async function cancelOwnerBookingByPolicy(
  ctx: OwnerAuthContext,
  bookingId: string,
  reason: string
): Promise<{ booking: OwnerBookingRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/bookings/${encodeURIComponent(bookingId)}/cancel`, {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ reason }),
  });
  return parseJsonOrThrow(res, 'Unable to process booking cancellation.');
}

export async function reportOwnerBookingIssue(
  ctx: OwnerAuthContext,
  bookingId: string,
  issue: string
): Promise<{ workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/bookings/${encodeURIComponent(bookingId)}/issue`, {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ issue }),
  });
  return parseJsonOrThrow(res, 'Unable to report booking issue.');
}

export async function saveOwnerBankDetails(
  ctx: OwnerAuthContext,
  payload: {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscOrRouting: string;
    upiId?: string;
    payoutSchedule: 'weekly' | 'biweekly' | 'manual';
  }
): Promise<{ bankDetails: OwnerBankDetails; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/payouts/bank', {
    method: 'PUT',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to save bank details.');
}

export async function requestOwnerPayout(
  ctx: OwnerAuthContext,
  amount: number
): Promise<{ payout: OwnerPayoutRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/payouts/request', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ amount }),
  });
  return parseJsonOrThrow(res, 'Unable to request payout.');
}

export async function replyToOwnerReview(
  ctx: OwnerAuthContext,
  reviewId: string,
  reply: string
): Promise<{ review: OwnerReviewRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/reviews/${encodeURIComponent(reviewId)}/reply`, {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ reply }),
  });
  return parseJsonOrThrow(res, 'Unable to save review reply.');
}

export async function reportOwnerReview(
  ctx: OwnerAuthContext,
  reviewId: string,
  reason: string
): Promise<{ review: OwnerReviewRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/reviews/${encodeURIComponent(reviewId)}/report`, {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ reason }),
  });
  return parseJsonOrThrow(res, 'Unable to report review.');
}

export async function sendOwnerMessage(
  ctx: OwnerAuthContext,
  payload: { threadId: string; body: string }
): Promise<{ message: OwnerMessageRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/messages', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to send message.');
}

export async function reportOwnerMessage(
  ctx: OwnerAuthContext,
  messageId: string,
  reason: string
): Promise<{ workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/messages/${encodeURIComponent(messageId)}/report`, {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ reason }),
  });
  return parseJsonOrThrow(res, 'Unable to report message.');
}

export async function markOwnerNotificationsRead(
  ctx: OwnerAuthContext,
  notificationId?: string
): Promise<{ notifications: OwnerNotificationRecord[]; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/notifications/read', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ id: notificationId || null }),
  });
  return parseJsonOrThrow(res, 'Unable to update notifications.');
}

export async function submitOwnerVerificationDoc(
  ctx: OwnerAuthContext,
  payload: {
    category: OwnerDocumentRecord['category'];
    title: string;
    fileName: string;
    mimeType: string;
    sizeLabel: string;
    listingId?: string;
  }
): Promise<{ document: OwnerDocumentRecord; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/verification/documents', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to submit verification document.');
}

export async function updateOwnerProfile(
  ctx: OwnerAuthContext,
  patch: Partial<OwnerProfileDetails>
): Promise<{ profile: OwnerProfileDetails; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/profile', {
    method: 'PUT',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res, 'Unable to update owner profile.');
}

export async function changeOwnerPassword(
  ctx: OwnerAuthContext,
  currentPassword: string,
  newPassword: string
): Promise<{ ok: boolean }> {
  const res = await fetch('/api/owner/profile/password', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify({ currentPassword, newPassword }),
  });
  return parseJsonOrThrow(res, 'Unable to change password.');
}

export async function addAuthorizedStaff(
  ctx: OwnerAuthContext,
  payload: { fullName: string; email: string; phone: string; assignedListingIds: string[] }
): Promise<{ staff: AuthorizedStaffMember; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/staff', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to add authorized staff.');
}

export async function updateAuthorizedStaff(
  ctx: OwnerAuthContext,
  staffId: string,
  patch: { status?: 'active' | 'suspended'; assignedListingIds?: string[] }
): Promise<{ staff: AuthorizedStaffMember; workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/staff/${encodeURIComponent(staffId)}`, {
    method: 'PATCH',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(patch),
  });
  return parseJsonOrThrow(res, 'Unable to update staff member.');
}

export async function removeAuthorizedStaff(
  ctx: OwnerAuthContext,
  staffId: string
): Promise<{ workspace: OwnerWorkspaceState }> {
  const res = await fetch(`/api/owner/staff/${encodeURIComponent(staffId)}`, {
    method: 'DELETE',
    headers: ownerHeaders(ctx),
  });
  return parseJsonOrThrow(res, 'Unable to remove staff member.');
}

export async function createOwnerSupportTicket(
  ctx: OwnerAuthContext,
  payload: {
    bookingId?: string;
    listingId?: string;
    category: OwnerSupportTicket['category'];
    priority: 'normal' | 'urgent';
    subject: string;
    description: string;
  }
): Promise<{ ticket: OwnerSupportTicket; workspace: OwnerWorkspaceState }> {
  const res = await fetch('/api/owner/tickets', {
    method: 'POST',
    headers: ownerHeaders(ctx),
    body: JSON.stringify(payload),
  });
  return parseJsonOrThrow(res, 'Unable to submit support ticket.');
}
