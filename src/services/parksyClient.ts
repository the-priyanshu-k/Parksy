import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User as FirebaseUser } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  INITIAL_LISTING_REVIEWS,
  SAMPLE_PARKING_SPACES,
  resolveParkingSpaceById,
  type ListingReview,
} from '../data/sampleSpaces';
import {
  calculateBillingBreakdown,
  calculateCancellationRefund,
  isSpaceAvailableForWindow,
  type VehicleSpec,
} from '../lib/parkingLogic';
import type {
  BookingRecord,
  MessageRecord,
  NotificationRecord,
  PaymentRecord,
  SupportTicketRecord,
  UserProfileRecord,
  WorkspaceState,
} from '../types/dashboard';

export type AuthMode = 'google_firebase' | 'parksy_email';

// In-memory bearer token for Parksy Email accounts (never persisted to localStorage)
let inMemoryBearerToken: string | null = null;

export function setSessionBearerToken(token: string | null): void {
  inMemoryBearerToken = token;
}

export function getSessionBearerToken(): string | null {
  return inMemoryBearerToken;
}

function authHeaders(): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (inMemoryBearerToken) {
    headers.Authorization = `Bearer ${inMemoryBearerToken}`;
  }
  return headers;
}

async function safeFetchJsonWithRetry<T = Record<string, unknown>>(
  url: string,
  init: RequestInit,
  fallbackError: string,
  retries = 2
): Promise<{ ok: boolean; status: number; data: T; error?: string }> {
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const res = await fetch(url, init);
    const rawText = await res.text();
    const trimmed = rawText.trim();
    const isRateLimited =
      res.status === 429 ||
      trimmed.toLowerCase().includes('rate exceeded') ||
      trimmed.toLowerCase().includes('too many requests');

    if (isRateLimited && attempt < retries) {
      await new Promise((r) => window.setTimeout(r, 1100 * (attempt + 1)));
      continue;
    }

    let parsed: Record<string, unknown> = {};
    if (trimmed) {
      try {
        parsed = JSON.parse(trimmed) as Record<string, unknown>;
      } catch {
        if (isRateLimited) {
          return {
            ok: false,
            status: res.status || 429,
            data: {} as T,
            error:
              'Server is momentarily busy due to high request rate. Please wait 2–3 seconds and try again.',
          };
        }
        return {
          ok: false,
          status: res.status,
          data: {} as T,
          error: fallbackError,
        };
      }
    }

    if (!res.ok) {
      const msg =
        typeof parsed.error === 'string' && parsed.error
          ? parsed.error
          : isRateLimited
          ? 'Server is momentarily busy due to high request rate. Please wait 2–3 seconds and try again.'
          : fallbackError;
      return { ok: false, status: res.status, data: parsed as T, error: msg };
    }

    return { ok: true, status: res.status, data: parsed as T };
  }

  return {
    ok: false,
    status: 429,
    data: {} as T,
    error: 'Server is momentarily busy. Please wait a few seconds and try again.',
  };
}

function tsToIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as Timestamp).toDate().toISOString();
  }
  return new Date().toISOString();
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rand}`;
}

export async function apiLoginEmail(params: {
  email: string;
  password: string;
  roleMode: 'user' | 'owner';
}): Promise<{ token: string; workspace: WorkspaceState }> {
  const res = await safeFetchJsonWithRetry<{ token: string; workspace: WorkspaceState }>(
    '/api/auth/login',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
    'Unable to log in.'
  );
  if (!res.ok) throw new Error(res.error || 'Unable to log in.');
  setSessionBearerToken(res.data.token);
  return res.data;
}

export async function apiRegisterEmail(params: {
  fullName: string;
  email: string;
  phone: string;
  password: string;
  roleMode: 'user' | 'owner';
}): Promise<{ token: string; workspace: WorkspaceState }> {
  const res = await safeFetchJsonWithRetry<{ token: string; workspace: WorkspaceState }>(
    '/api/auth/register',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(params),
    },
    'Unable to register account.'
  );
  if (!res.ok) throw new Error(res.error || 'Unable to register account.');
  setSessionBearerToken(res.data.token);
  return res.data;
}

export async function apiLogoutEmail(): Promise<void> {
  if (!inMemoryBearerToken) return;
  try {
    await fetch('/api/auth/logout', { method: 'POST', headers: authHeaders() });
  } finally {
    setSessionBearerToken(null);
  }
}

export async function apiFetchEmailWorkspace(): Promise<WorkspaceState | null> {
  if (!inMemoryBearerToken) return null;
  try {
    const res = await safeFetchJsonWithRetry<{ workspace?: WorkspaceState }>(
      '/api/workspace',
      { method: 'GET', headers: authHeaders() },
      'Unable to load workspace.'
    );
    if (!res.ok) return null;
    return res.data.workspace || null;
  } catch {
    return null;
  }
}

export async function signQrOnServer(bookingId: string, endIso: string): Promise<string> {
  const res = await safeFetchJsonWithRetry<{ qrToken?: string }>(
    '/api/qr/sign',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ bookingId, endIso }),
    },
    'Failed to issue signed QR booking credential.'
  );
  if (!res.ok || !res.data.qrToken) {
    throw new Error(res.error || 'Failed to issue signed QR booking credential.');
  }
  return String(res.data.qrToken);
}

export async function verifyQrOnServer(qrToken: string): Promise<{
  valid: boolean;
  reason: string;
  bookingId?: string;
}> {
  const res = await fetch('/api/qr/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ qrToken }),
  });
  return res.json();
}

export async function loadOrBootstrapFirebaseWorkspace(
  fbUser: FirebaseUser,
  preferredRole: 'user' | 'owner' = 'user'
): Promise<WorkspaceState> {
  const uid = fbUser.uid;
  const userDocPath = `users/${uid}`;

  let profile: UserProfileRecord;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (snap.exists()) {
      const d = snap.data();
      profile = {
        userId: uid,
        fullName: String(d.fullName || fbUser.displayName || 'Parksy Driver'),
        email: String(d.email || fbUser.email || ''),
        phone: String(d.phone || ''),
        dateOfBirth: String(d.dateOfBirth || ''),
        photoUrl: String(d.photoUrl || fbUser.photoURL || ''),
        roleMode: d.roleMode === 'owner' ? 'owner' : 'user',
        authProvider: 'google_firebase',
        emailVerified: Boolean(fbUser.emailVerified),
        phoneVerified: Boolean(d.phoneVerified),
        identityStatus:
          d.identityStatus === 'verified' || d.identityStatus === 'pending'
            ? d.identityStatus
            : 'unverified',
        currency: ['INR', 'USD', 'GBP', 'EUR'].includes(d.currency) ? d.currency : 'INR',
        language: String(d.language || 'English (India)'),
        notificationsEnabled: d.notificationsEnabled !== false,
        deletionRequested: Boolean(d.deletionRequested),
        createdAtIso: tsToIso(d.createdAt),
        updatedAtIso: tsToIso(d.updatedAt),
      };
    } else {
      const nowIso = new Date().toISOString();
      await setDoc(doc(db, 'users', uid), {
        userId: uid,
        fullName: (fbUser.displayName || 'Parksy Driver').slice(0, 120),
        email: (fbUser.email || 'driver@parksy.app').slice(0, 160),
        phone: '',
        dateOfBirth: '',
        photoUrl: (fbUser.photoURL || '').slice(0, 500),
        roleMode: preferredRole,
        emailVerified: Boolean(fbUser.emailVerified),
        phoneVerified: false,
        identityStatus: 'unverified',
        currency: 'INR',
        language: 'English (India)',
        notificationsEnabled: true,
        deletionRequested: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      profile = {
        userId: uid,
        fullName: (fbUser.displayName || 'Parksy Driver').slice(0, 120),
        email: (fbUser.email || 'driver@parksy.app').slice(0, 160),
        phone: '',
        dateOfBirth: '',
        photoUrl: (fbUser.photoURL || '').slice(0, 500),
        roleMode: preferredRole,
        authProvider: 'google_firebase',
        emailVerified: Boolean(fbUser.emailVerified),
        phoneVerified: false,
        identityStatus: 'unverified',
        currency: 'INR',
        language: 'English (India)',
        notificationsEnabled: true,
        deletionRequested: false,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, userDocPath);
  }

  const fetchUserCollection = async <T,>(colName: string, mapper: (d: Record<string, unknown>) => T): Promise<T[]> => {
    try {
      const q = query(collection(db, colName), where('userId', '==', uid));
      const snap = await getDocs(q);
      return snap.docs.map((docSnap) => mapper(docSnap.data() as Record<string, unknown>));
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, colName);
    }
  };

  const [vehicles, bookings, payments, favDocs, messages, notifications, tickets] =
    await Promise.all([
      fetchUserCollection<VehicleSpec>('vehicles', (d) => ({
        id: String(d.id),
        nickname: String(d.nickname),
        vehicleType: d.vehicleType as VehicleSpec['vehicleType'],
        brand: String(d.brand),
        model: String(d.model),
        plateNumber: String(d.plateNumber),
        color: String(d.color || 'Silver'),
        lengthMeters: Number(d.lengthMeters || 4.4),
        widthMeters: Number(d.widthMeters || 1.8),
        heightMeters: Number(d.heightMeters || 1.5),
        isDefault: Boolean(d.isDefault),
        photoUrl: String(d.photoUrl || ''),
      })),
      fetchUserCollection<BookingRecord>('bookings', (d) => ({
        id: String(d.id),
        userId: String(d.userId),
        listingId: String(d.listingId),
        listingTitle: String(d.listingTitle),
        listingPhoto: String(d.listingPhoto || SAMPLE_PARKING_SPACES[0].photos[0]),
        listingAddress: String(d.listingAddress || ''),
        listingLat: Number(d.listingLat || 12.9716),
        listingLng: Number(d.listingLng || 77.6101),
        ownerName: String(d.ownerName || 'Host'),
        vehicleId: String(d.vehicleId),
        vehicleLabel: String(d.vehicleLabel || 'Vehicle'),
        vehiclePlate: String(d.vehiclePlate),
        startIso: String(d.startIso),
        endIso: String(d.endIso),
        durationHours: Number(d.durationHours || 1),
        parkingCharge: Number(d.parkingCharge || 0),
        platformFee: Number(d.platformFee || 0),
        taxAmount: Number(d.taxAmount || 0),
        discountAmount: Number(d.discountAmount || 0),
        totalAmount: Number(d.totalAmount || 0),
        currency: String(d.currency || 'INR'),
        bookingStatus: d.bookingStatus as BookingRecord['bookingStatus'],
        paymentStatus: d.paymentStatus as BookingRecord['paymentStatus'],
        paymentId: String(d.paymentId || ''),
        paymentMethod: String(d.paymentMethod || 'UPI'),
        qrToken: String(d.qrToken),
        qrStatus: d.qrStatus as BookingRecord['qrStatus'],
        accessInstructions: String(d.accessInstructions || ''),
        cancellationDeadlineIso: String(d.cancellationDeadlineIso || d.startIso),
        refundAmount: Number(d.refundAmount || 0),
        reviewSubmitted: Boolean(d.reviewSubmitted),
        createdAtIso: tsToIso(d.createdAt),
        updatedAtIso: tsToIso(d.updatedAt),
      })),
      fetchUserCollection<PaymentRecord>('payments', (d) => ({
        id: String(d.id),
        userId: String(d.userId),
        bookingId: String(d.bookingId),
        listingTitle: String(d.listingTitle || 'Parking Space'),
        amount: Number(d.amount || 0),
        currency: String(d.currency || 'INR'),
        method: String(d.method || 'UPI'),
        gatewayMode: d.gatewayMode === 'razorpay_test' ? 'razorpay_test' : 'simulated_test',
        orderId: String(d.orderId || ''),
        status: d.status as PaymentRecord['status'],
        refundAmount: Number(d.refundAmount || 0),
        createdAtIso: tsToIso(d.createdAt),
        updatedAtIso: tsToIso(d.updatedAt),
      })),
      fetchUserCollection<{ id: string; listingId: string }>('favourites', (d) => ({
        id: String(d.id),
        listingId: String(d.listingId),
      })),
      fetchUserCollection<MessageRecord>('messages', (d) => ({
        id: String(d.id),
        userId: String(d.userId),
        threadId: String(d.threadId),
        listingId: String(d.listingId),
        bookingId: d.bookingId ? String(d.bookingId) : undefined,
        ownerName: String(d.ownerName),
        listingTitle: String(d.listingTitle),
        sender: d.sender === 'owner' ? 'owner' : 'user',
        body: String(d.body),
        read: Boolean(d.read),
        createdAtIso: tsToIso(d.createdAt),
      })),
      fetchUserCollection<NotificationRecord>('notifications', (d) => ({
        id: String(d.id),
        userId: String(d.userId),
        category: d.category as NotificationRecord['category'],
        title: String(d.title),
        body: String(d.body),
        targetTab: d.targetTab as NotificationRecord['targetTab'],
        relatedId: d.relatedId ? String(d.relatedId) : undefined,
        read: Boolean(d.read),
        createdAtIso: tsToIso(d.createdAt),
      })),
      fetchUserCollection<SupportTicketRecord>('supportTickets', (d) => ({
        id: String(d.id),
        userId: String(d.userId),
        bookingId: d.bookingId ? String(d.bookingId) : undefined,
        category: d.category as SupportTicketRecord['category'],
        priority: d.priority === 'urgent' ? 'urgent' : 'normal',
        subject: String(d.subject),
        description: String(d.description),
        status: d.status as SupportTicketRecord['status'],
        createdAtIso: tsToIso(d.createdAt),
        updatedAtIso: tsToIso(d.updatedAt),
      })),
    ]);

  // Seed one default vehicle if user has none yet
  if (vehicles.length === 0) {
    const vid = makeId('veh');
    const starter: VehicleSpec = {
      id: vid,
      nickname: 'Primary Sedan',
      vehicleType: 'Sedan',
      brand: 'Honda',
      model: 'City ZX',
      plateNumber: 'KA 01 MJ 4821',
      color: 'Silver',
      lengthMeters: 4.55,
      widthMeters: 1.75,
      heightMeters: 1.49,
      isDefault: true,
      photoUrl: '',
    };
    try {
      await setDoc(doc(db, 'vehicles', vid), {
        ...starter,
        userId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      vehicles.push(starter);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `vehicles/${vid}`);
    }
  }

  bookings.sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
  payments.sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));
  notifications.sort((a, b) => Date.parse(b.createdAtIso) - Date.parse(a.createdAtIso));

  return {
    profile,
    vehicles,
    bookings,
    payments,
    savedListingIds: favDocs.map((f) => f.listingId),
    messages,
    notifications,
    tickets,
    reviews: [...INITIAL_LISTING_REVIEWS],
  };
}

// ── Unified Mutations (Dispatch to Firestore or Express Backend) ───────────
export async function updateProfileMutation(
  mode: AuthMode,
  uid: string,
  patch: Partial<UserProfileRecord>
): Promise<void> {
  if (mode === 'parksy_email') {
    const res = await fetch('/api/workspace/profile', {
      method: 'PUT',
      headers: authHeaders(),
      body: JSON.stringify(patch),
    });
    if (!res.ok) throw new Error((await res.json()).error || 'Failed to update profile.');
    return;
  }

  try {
    const allowed: Record<string, unknown> = { updatedAt: serverTimestamp() };
    if (patch.roleMode !== undefined && Object.keys(patch).length === 1) {
      allowed.roleMode = patch.roleMode;
    } else if (patch.deletionRequested !== undefined && Object.keys(patch).length === 1) {
      allowed.deletionRequested = patch.deletionRequested;
    } else {
      if (patch.fullName !== undefined) allowed.fullName = patch.fullName.slice(0, 120);
      if (patch.phone !== undefined) allowed.phone = patch.phone.slice(0, 32);
      if (patch.dateOfBirth !== undefined) allowed.dateOfBirth = patch.dateOfBirth.slice(0, 20);
      if (patch.photoUrl !== undefined) allowed.photoUrl = patch.photoUrl.slice(0, 500);
      if (patch.currency !== undefined) allowed.currency = patch.currency;
      if (patch.language !== undefined) allowed.language = patch.language.slice(0, 24);
      if (patch.notificationsEnabled !== undefined) {
        allowed.notificationsEnabled = patch.notificationsEnabled;
      }
    }
    await updateDoc(doc(db, 'users', uid), allowed);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function saveVehicleMutation(
  mode: AuthMode,
  uid: string,
  vehicle: Omit<VehicleSpec, 'id'> & { id?: string },
  existingVehicles: VehicleSpec[]
): Promise<VehicleSpec[]> {
  if (mode === 'parksy_email') {
    const isEdit = Boolean(vehicle.id);
    const res = await fetch(
      isEdit ? `/api/workspace/vehicles/${vehicle.id}` : '/api/workspace/vehicles',
      {
        method: isEdit ? 'PUT' : 'POST',
        headers: authHeaders(),
        body: JSON.stringify(vehicle),
      }
    );
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to save vehicle.');
    return data.vehicles;
  }

  const id = vehicle.id || makeId('veh');
  const next: VehicleSpec = {
    id,
    nickname: vehicle.nickname.slice(0, 80),
    vehicleType: vehicle.vehicleType,
    brand: vehicle.brand.slice(0, 60),
    model: vehicle.model.slice(0, 60),
    plateNumber: vehicle.plateNumber.toUpperCase().slice(0, 24),
    color: (vehicle.color || 'Silver').slice(0, 40),
    lengthMeters: vehicle.lengthMeters,
    widthMeters: vehicle.widthMeters,
    heightMeters: vehicle.heightMeters,
    isDefault: vehicle.isDefault || existingVehicles.length === 0,
    photoUrl: (vehicle.photoUrl || '').slice(0, 500),
  };

  try {
    if (next.isDefault) {
      for (const old of existingVehicles) {
        if (old.id !== id && old.isDefault) {
          await updateDoc(doc(db, 'vehicles', old.id), {
            isDefault: false,
            updatedAt: serverTimestamp(),
          });
        }
      }
    }
    if (vehicle.id) {
      await updateDoc(doc(db, 'vehicles', id), {
        nickname: next.nickname,
        vehicleType: next.vehicleType,
        brand: next.brand,
        model: next.model,
        plateNumber: next.plateNumber,
        color: next.color,
        lengthMeters: next.lengthMeters,
        widthMeters: next.widthMeters,
        heightMeters: next.heightMeters,
        isDefault: next.isDefault,
        photoUrl: next.photoUrl,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'vehicles', id), {
        ...next,
        userId: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, vehicle.id ? OperationType.UPDATE : OperationType.CREATE, `vehicles/${id}`);
  }

  const updatedList = existingVehicles
    .map((v) => (next.isDefault ? { ...v, isDefault: false } : v))
    .filter((v) => v.id !== id);
  return [next, ...updatedList];
}

export async function deleteVehicleMutation(
  mode: AuthMode,
  vehicleId: string,
  existingVehicles: VehicleSpec[]
): Promise<VehicleSpec[]> {
  if (mode === 'parksy_email') {
    const res = await fetch(`/api/workspace/vehicles/${vehicleId}`, {
      method: 'DELETE',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to delete vehicle.');
    return data.vehicles;
  }
  try {
    await deleteDoc(doc(db, 'vehicles', vehicleId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `vehicles/${vehicleId}`);
  }
  const rest = existingVehicles.filter((v) => v.id !== vehicleId);
  if (rest.length > 0 && !rest.some((v) => v.isDefault)) {
    rest[0] = { ...rest[0], isDefault: true };
    try {
      await updateDoc(doc(db, 'vehicles', rest[0].id), {
        isDefault: true,
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `vehicles/${rest[0].id}`);
    }
  }
  return rest;
}

export async function createAndVerifyCheckout(params: {
  mode: AuthMode;
  uid: string;
  listingId: string;
  listingAreaLabel?: string;
  vehicle: VehicleSpec;
  startIso: string;
  endIso: string;
  promoCode: string;
  paymentMethod: string;
  idempotencyKey: string;
  simulateFailure?: boolean;
}): Promise<{
  booking?: BookingRecord;
  payment?: PaymentRecord;
  notification?: NotificationRecord;
  error?: string;
}> {
  // 1. Server creates authoritative order + atomic slot check
  const orderRes = await safeFetchJsonWithRetry<{
    orderId?: string;
    testSignatureHint?: string;
    error?: string;
  }>(
    '/api/payments/create-order',
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        firebaseUid: params.mode === 'google_firebase' ? params.uid : undefined,
        listingId: params.listingId,
        listingAreaLabel: params.listingAreaLabel,
        vehicle: params.vehicle,
        startIso: params.startIso,
        endIso: params.endIso,
        promoCode: params.promoCode,
        paymentMethod: params.paymentMethod,
        idempotencyKey: params.idempotencyKey,
      }),
    },
    'Unable to create payment order.'
  );
  if (!orderRes.ok || !orderRes.data.orderId) {
    return { error: orderRes.error || 'Unable to create payment order.' };
  }
  const orderData = orderRes.data;

  // 2. Server verifies signature & issues signed opaque QR token
  const verifyRes = await safeFetchJsonWithRetry<{
    verified?: boolean;
    booking?: BookingRecord;
    payment?: PaymentRecord;
    notification?: NotificationRecord;
    error?: string;
  }>(
    '/api/payments/verify',
    {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({
        firebaseUid: params.mode === 'google_firebase' ? params.uid : undefined,
        orderId: orderData.orderId,
        signature: orderData.testSignatureHint,
        simulateFailure: params.simulateFailure,
        vehicle: params.vehicle,
      }),
    },
    'Payment verification failed.'
  );
  const verifyData = verifyRes.data;
  if (!verifyRes.ok || !verifyData.verified) {
    if (params.mode === 'google_firebase' && verifyData.payment) {
      const p: PaymentRecord = verifyData.payment;
      try {
        await setDoc(doc(db, 'payments', p.id), {
          id: p.id,
          userId: params.uid,
          bookingId: p.bookingId,
          listingTitle: p.listingTitle,
          amount: p.amount,
          currency: p.currency,
          method: p.method,
          gatewayMode: p.gatewayMode,
          orderId: p.orderId,
          status: p.status,
          refundAmount: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `payments/${p.id}`);
      }
    }
    return {
      payment: verifyData.payment,
      error: verifyRes.error || verifyData.error || 'Payment verification failed.',
    };
  }

  const booking = verifyData.booking as BookingRecord;
  const payment = verifyData.payment as PaymentRecord;
  const notification = verifyData.notification as NotificationRecord;

  // 3. Persist to Firestore for Google Firebase users so QR & Booking survive logout & other devices!
  if (params.mode === 'google_firebase') {
    try {
      await setDoc(doc(db, 'bookings', booking.id), {
        id: booking.id,
        userId: params.uid,
        listingId: booking.listingId,
        listingTitle: booking.listingTitle.slice(0, 140),
        listingPhoto: booking.listingPhoto.slice(0, 500),
        listingAddress: booking.listingAddress.slice(0, 240),
        listingLat: booking.listingLat,
        listingLng: booking.listingLng,
        ownerName: booking.ownerName.slice(0, 100),
        vehicleId: booking.vehicleId,
        vehicleLabel: booking.vehicleLabel.slice(0, 120),
        vehiclePlate: booking.vehiclePlate.slice(0, 24),
        startIso: booking.startIso,
        endIso: booking.endIso,
        durationHours: booking.durationHours,
        parkingCharge: booking.parkingCharge,
        platformFee: booking.platformFee,
        taxAmount: booking.taxAmount,
        discountAmount: booking.discountAmount,
        totalAmount: booking.totalAmount,
        currency: booking.currency,
        bookingStatus: booking.bookingStatus,
        paymentStatus: booking.paymentStatus,
        paymentId: booking.paymentId,
        paymentMethod: booking.paymentMethod.slice(0, 60),
        qrToken: booking.qrToken,
        qrStatus: booking.qrStatus,
        accessInstructions: booking.accessInstructions.slice(0, 600),
        cancellationDeadlineIso: booking.cancellationDeadlineIso,
        refundAmount: 0,
        reviewSubmitted: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'payments', payment.id), {
        id: payment.id,
        userId: params.uid,
        bookingId: payment.bookingId,
        listingTitle: payment.listingTitle.slice(0, 140),
        amount: payment.amount,
        currency: payment.currency,
        method: payment.method.slice(0, 60),
        gatewayMode: payment.gatewayMode,
        orderId: payment.orderId,
        status: payment.status,
        refundAmount: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await setDoc(doc(db, 'notifications', notification.id), {
        id: notification.id,
        userId: params.uid,
        category: notification.category,
        title: notification.title.slice(0, 140),
        body: notification.body.slice(0, 500),
        targetTab: notification.targetTab,
        relatedId: notification.relatedId || booking.id,
        read: false,
        createdAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `bookings/${booking.id}`);
    }
  }

  return { booking, payment, notification };
}

export async function cancelBookingMutation(
  mode: AuthMode,
  uid: string,
  booking: BookingRecord
): Promise<{ booking: BookingRecord; refundSummary: string; notification: NotificationRecord }> {
  if (mode === 'parksy_email') {
    const res = await fetch(`/api/workspace/bookings/${booking.id}/cancel`, {
      method: 'POST',
      headers: authHeaders(),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to cancel booking.');
    return {
      booking: data.booking,
      refundSummary: data.refund.summary,
      notification: data.notification,
    };
  }

  const space = resolveParkingSpaceById(booking.listingId, booking.listingAddress);
  const refund = calculateCancellationRefund(
    booking.totalAmount,
    booking.startIso,
    space?.freeCancellationHoursBefore ?? 2
  );
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'bookings', booking.id), {
      bookingStatus: 'cancelled',
      paymentStatus: refund.refundStatus,
      qrStatus: 'revoked',
      refundAmount: refund.refundAmount,
      updatedAt: serverTimestamp(),
    });
    if (booking.paymentId) {
      await updateDoc(doc(db, 'payments', booking.paymentId), {
        status: refund.refundStatus,
        refundAmount: refund.refundAmount,
        updatedAt: serverTimestamp(),
      });
    }
    const notiId = makeId('noti');
    const notification: NotificationRecord = {
      id: notiId,
      userId: uid,
      category: 'payment',
      title: 'Booking Cancelled & Refund Processed',
      body: `${booking.id}: ${refund.summary}`,
      targetTab: 'payments',
      relatedId: booking.id,
      read: false,
      createdAtIso: nowIso,
    };
    await setDoc(doc(db, 'notifications', notiId), {
      id: notiId,
      userId: uid,
      category: notification.category,
      title: notification.title,
      body: notification.body,
      targetTab: notification.targetTab,
      relatedId: notification.relatedId,
      read: false,
      createdAt: serverTimestamp(),
    });

    return {
      booking: {
        ...booking,
        bookingStatus: 'cancelled',
        paymentStatus: refund.refundStatus,
        qrStatus: 'revoked',
        refundAmount: refund.refundAmount,
        updatedAtIso: nowIso,
      },
      refundSummary: refund.summary,
      notification,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function extendBookingMutation(
  mode: AuthMode,
  uid: string,
  booking: BookingRecord,
  extraHours: number,
  allUserBookings: BookingRecord[]
): Promise<{ booking: BookingRecord; extraCost: number; payment?: PaymentRecord }> {
  if (mode === 'parksy_email') {
    const res = await fetch(`/api/workspace/bookings/${booking.id}/extend`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ extraHours }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Extension unavailable.');
    return { booking: data.booking, extraCost: data.extraCost };
  }

  const space = resolveParkingSpaceById(booking.listingId, booking.listingAddress);
  if (!space) throw new Error('Parking listing not found.');
  const newEndIso = new Date(Date.parse(booking.endIso) + extraHours * 3600 * 1000).toISOString();
  const others = allUserBookings.filter(
    (b) => b.listingId === booking.listingId && b.id !== booking.id && b.bookingStatus !== 'cancelled'
  );
  if (!isSpaceAvailableForWindow(space, booking.endIso, newEndIso, others)) {
    throw new Error(`Extension unavailable — bay is reserved or blocked during the extra ${extraHours}h window.`);
  }
  const billing = calculateBillingBreakdown(space, booking.startIso, newEndIso);
  const extraCost = Math.max(0, billing.totalAmount - booking.totalAmount);
  const newQr = await signQrOnServer(booking.id, newEndIso);
  const nowIso = new Date().toISOString();

  try {
    await updateDoc(doc(db, 'bookings', booking.id), {
      endIso: newEndIso,
      durationHours: billing.durationHours,
      parkingCharge: billing.parkingCharge,
      platformFee: billing.platformFee,
      taxAmount: billing.taxAmount,
      totalAmount: billing.totalAmount,
      qrToken: newQr,
      updatedAt: serverTimestamp(),
    });
    let payment: PaymentRecord | undefined;
    if (extraCost > 0) {
      const pid = makeId('PAY').toUpperCase();
      payment = {
        id: pid,
        userId: uid,
        bookingId: booking.id,
        listingTitle: `${booking.listingTitle} (+${extraHours}h extension)`,
        amount: extraCost,
        currency: booking.currency,
        method: booking.paymentMethod,
        gatewayMode: 'simulated_test',
        orderId: makeId('order'),
        status: 'successful',
        refundAmount: 0,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      await setDoc(doc(db, 'payments', pid), {
        ...payment,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      booking: {
        ...booking,
        endIso: newEndIso,
        durationHours: billing.durationHours,
        parkingCharge: billing.parkingCharge,
        platformFee: billing.platformFee,
        taxAmount: billing.taxAmount,
        totalAmount: billing.totalAmount,
        qrToken: newQr,
        updatedAtIso: nowIso,
      },
      extraCost,
      payment,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function updateBookingStatusMutation(
  mode: AuthMode,
  booking: BookingRecord,
  targetStatus: BookingRecord['bookingStatus']
): Promise<BookingRecord> {
  const action = targetStatus === 'active' ? 'checkin' : 'checkout';
  if (mode === 'parksy_email') {
    const res = await fetch(`/api/workspace/bookings/${booking.id}/status`, {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to update booking status.');
    return data.booking;
  }

  const nextQrStatus = targetStatus === 'completed' ? 'used' : 'valid';
  const nowIso = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'bookings', booking.id), {
      bookingStatus: targetStatus,
      qrStatus: nextQrStatus,
      updatedAt: serverTimestamp(),
    });
    return {
      ...booking,
      bookingStatus: targetStatus,
      qrStatus: nextQrStatus,
      updatedAtIso: nowIso,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `bookings/${booking.id}`);
  }
}

export async function toggleSavedListingMutation(
  mode: AuthMode,
  uid: string,
  listingId: string,
  currentlySaved: boolean
): Promise<boolean> {
  if (mode === 'parksy_email') {
    const res = await fetch(`/api/workspace/favourites/${listingId}`, {
      method: currentlySaved ? 'DELETE' : 'POST',
      headers: authHeaders(),
    });
    if (!res.ok) throw new Error('Unable to update saved parking.');
    return !currentlySaved;
  }

  const favId = `${uid}_${listingId}`.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
  try {
    if (currentlySaved) {
      await deleteDoc(doc(db, 'favourites', favId));
    } else {
      await setDoc(doc(db, 'favourites', favId), {
        id: favId,
        userId: uid,
        listingId,
        createdAt: serverTimestamp(),
      });
    }
    return !currentlySaved;
  } catch (err) {
    handleFirestoreError(
      err,
      currentlySaved ? OperationType.DELETE : OperationType.CREATE,
      `favourites/${favId}`
    );
  }
}

export async function sendMessageMutation(
  mode: AuthMode,
  uid: string,
  params: { listingId: string; bookingId?: string; body: string }
): Promise<MessageRecord> {
  if (mode === 'parksy_email') {
    const res = await fetch('/api/workspace/messages', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(params),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to send message.');
    return data.message;
  }

  const space = resolveParkingSpaceById(params.listingId);
  const id = makeId('msg');
  const nowIso = new Date().toISOString();
  const msg: MessageRecord = {
    id,
    userId: uid,
    threadId: `thread-${params.listingId}`,
    listingId: params.listingId,
    bookingId: params.bookingId,
    ownerName: space?.ownerName || 'Parking Owner',
    listingTitle: space?.title || 'Parking Bay',
    sender: 'user',
    body: params.body.slice(0, 1000),
    read: true,
    createdAtIso: nowIso,
  };
  try {
    const payload: Record<string, unknown> = {
      id: msg.id,
      userId: uid,
      threadId: msg.threadId,
      listingId: msg.listingId,
      ownerName: msg.ownerName,
      listingTitle: msg.listingTitle,
      sender: 'user',
      body: msg.body,
      read: true,
      createdAt: serverTimestamp(),
    };
    if (msg.bookingId) payload.bookingId = msg.bookingId;
    await setDoc(doc(db, 'messages', id), payload);
    return msg;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `messages/${id}`);
  }
}

export async function markNotificationsReadMutation(
  mode: AuthMode,
  notifications: NotificationRecord[],
  targetId?: string
): Promise<void> {
  if (mode === 'parksy_email') {
    await fetch('/api/workspace/notifications/read', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify({ id: targetId || null }),
    });
    return;
  }

  const toMark = notifications.filter((n) => !n.read && (!targetId || n.id === targetId));
  for (const n of toMark) {
    try {
      await updateDoc(doc(db, 'notifications', n.id), { read: true });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `notifications/${n.id}`);
    }
  }
}

export async function createSupportTicketMutation(
  mode: AuthMode,
  uid: string,
  payload: {
    bookingId?: string;
    category: SupportTicketRecord['category'];
    priority: 'normal' | 'urgent';
    subject: string;
    description: string;
  }
): Promise<SupportTicketRecord> {
  if (mode === 'parksy_email') {
    const res = await fetch('/api/workspace/tickets', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to submit support ticket.');
    return data.ticket;
  }

  const id = `TKT-${Math.floor(10000 + Math.random() * 89999)}`;
  const nowIso = new Date().toISOString();
  const ticket: SupportTicketRecord = {
    id,
    userId: uid,
    bookingId: payload.bookingId,
    category: payload.category,
    priority: payload.priority,
    subject: payload.subject.slice(0, 160),
    description: payload.description.slice(0, 1500),
    status: 'open',
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
  try {
    const docData: Record<string, unknown> = {
      id,
      userId: uid,
      category: ticket.category,
      priority: ticket.priority,
      subject: ticket.subject,
      description: ticket.description,
      status: 'open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (ticket.bookingId) docData.bookingId = ticket.bookingId;
    await setDoc(doc(db, 'supportTickets', id), docData);
    return ticket;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `supportTickets/${id}`);
  }
}

export async function submitReviewMutation(
  mode: AuthMode,
  uid: string,
  authorName: string,
  payload: {
    bookingId: string;
    listingId: string;
    rating: number;
    safetyRating: number;
    accuracyRating: number;
    accessRating: number;
    comment: string;
  }
): Promise<ListingReview> {
  if (mode === 'parksy_email') {
    const res = await fetch('/api/workspace/reviews', {
      method: 'POST',
      headers: authHeaders(),
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Unable to submit review.');
    return data.review;
  }

  const id = makeId('rev');
  const nowIso = new Date().toISOString();
  const review: ListingReview = {
    id,
    listingId: payload.listingId,
    bookingId: payload.bookingId,
    userId: uid,
    authorName,
    rating: payload.rating,
    safetyRating: payload.safetyRating,
    accuracyRating: payload.accuracyRating,
    accessRating: payload.accessRating,
    comment: payload.comment.slice(0, 800),
    createdAtIso: nowIso,
  };
  try {
    await setDoc(doc(db, 'reviews', id), {
      id,
      userId: uid,
      authorName: authorName.slice(0, 100),
      listingId: payload.listingId,
      bookingId: payload.bookingId,
      rating: payload.rating,
      safetyRating: payload.safetyRating,
      accuracyRating: payload.accuracyRating,
      accessRating: payload.accessRating,
      comment: review.comment,
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'bookings', payload.bookingId), {
      reviewSubmitted: true,
      updatedAt: serverTimestamp(),
    });
    return review;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `reviews/${id}`);
  }
}
