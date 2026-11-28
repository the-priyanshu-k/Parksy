import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import {
  calculateBillingBreakdown,
  calculateCancellationRefund,
  checkVehicleCompatibility,
  isSpaceAvailableForWindow,
  validateBookingWindow,
  type VehicleSpec,
} from './src/lib/parkingLogic';
import {
  DEFAULT_CENTER,
  INITIAL_LISTING_REVIEWS,
  SAMPLE_PARKING_SPACES,
  resolveParkingSpaceById,
  type ListingReview,
} from './src/data/sampleSpaces';
import {
  decodeEncodedPolyline,
  parseGoogleDurationSeconds,
  type RouteStepItem,
} from './src/lib/routeUtils';
import type {
  BookingRecord,
  MessageRecord,
  NotificationRecord,
  PaymentRecord,
  SupportTicketRecord,
  UserProfileRecord,
  WorkspaceState,
} from './src/types/dashboard';
import type { OwnerWorkspaceState } from './src/types/owner';
import {
  findOwnerListingAcrossStore,
  getAllOwnerBookingsForListing,
  registerOwnerRoutes,
  syncCustomerBookingToOwner,
  syncCustomerCancellationToOwner,
  syncCustomerMessageToOwner,
  syncCustomerReviewToOwner,
  type OwnerServerContext,
} from './serverOwnerRoutes';

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const IS_MAIN_MODULE =
  process.argv[1] !== undefined &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

// Ephemeral in-memory fallback signing secrets if env vars aren't configured
const QR_SIGNING_SECRET =
  process.env.QR_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const SESSION_SECRET =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const IS_SERVERLESS = process.env.VERCEL === '1' || !IS_MAIN_MODULE;
const DATA_DIR = IS_SERVERLESS ? '/tmp' : path.resolve(process.cwd(), 'data');
const STORE_PATH = path.resolve(DATA_DIR, 'parksy-store.json');

interface StoredAccount {
  userId: string;
  email: string;
  passwordHash: string;
  passwordSalt: string;
  profile: UserProfileRecord;
}

interface PendingOrder {
  orderId: string;
  idempotencyKey: string;
  userId: string;
  listingId: string;
  listingAreaLabel?: string;
  vehicleId: string;
  startIso: string;
  endIso: string;
  promoCode?: string;
  paymentMethod: string;
  gatewayMode: 'razorpay_test' | 'simulated_test';
  billing: ReturnType<typeof calculateBillingBreakdown>;
  expectedSignature: string;
  createdAtMs: number;
  consumedBookingId?: string;
}

interface PersistedDatabase {
  accounts: Record<string, StoredAccount>;
  workspaces: Record<string, WorkspaceState>;
  ownerWorkspaces: Record<string, OwnerWorkspaceState>;
}

const activeSessions = new Map<string, { userId: string; email: string; createdAtMs: number }>();
const pendingOrders = new Map<string, PendingOrder>();
const idempotencyOrderMap = new Map<string, string>();

function ensureStore(): PersistedDatabase {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (!fs.existsSync(STORE_PATH)) {
    const empty: PersistedDatabase = { accounts: {}, workspaces: {}, ownerWorkspaces: {} };
    fs.writeFileSync(STORE_PATH, JSON.stringify(empty, null, 2), 'utf8');
    return empty;
  }
  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as Partial<PersistedDatabase>;
    return {
      accounts: parsed.accounts || {},
      workspaces: parsed.workspaces || {},
      ownerWorkspaces: parsed.ownerWorkspaces || {},
    };
  } catch {
    return { accounts: {}, workspaces: {}, ownerWorkspaces: {} };
  }
}

let dbState: PersistedDatabase = ensureStore();

function saveStore(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(STORE_PATH, JSON.stringify(dbState, null, 2), 'utf8');
}

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function verifyPassword(password: string, salt: string, storedHash: string): boolean {
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(storedHash, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function signQrCredential(bookingId: string, expiresAtIso: string): string {
  const nonce = crypto.randomBytes(8).toString('hex');
  const expSec = Math.floor(Date.parse(expiresAtIso) / 1000);
  const payload = `PKQR1.${bookingId}.${expSec}.${nonce}`;
  const sig = crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(payload)
    .digest('base64url')
    .slice(0, 22);
  return `${payload}.${sig}`;
}

function verifyQrCredential(token: string): {
  valid: boolean;
  bookingId?: string;
  expired?: boolean;
  reason: string;
} {
  const parts = token.split('.');
  if (parts.length !== 5 || parts[0] !== 'PKQR1') {
    return { valid: false, reason: 'Malformed credential token.' };
  }
  const [prefix, bookingId, expStr, nonce, sig] = parts;
  const payload = `${prefix}.${bookingId}.${expStr}.${nonce}`;
  const expectedSig = crypto
    .createHmac('sha256', QR_SIGNING_SECRET)
    .update(payload)
    .digest('base64url')
    .slice(0, 22);
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Cryptographic signature verification failed.' };
  }
  const expSec = Number(expStr);
  if (!Number.isFinite(expSec)) {
    return { valid: false, reason: 'Invalid credential expiry.' };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (nowSec > expSec + 15 * 60) {
    return { valid: false, bookingId, expired: true, reason: 'QR access pass has expired.' };
  }
  return { valid: true, bookingId, expired: false, reason: 'Signature valid and within access window.' };
}

function createInitialWorkspace(profile: UserProfileRecord): WorkspaceState {
  const nowIso = new Date().toISOString();
  const defaultVehicle: VehicleSpec = {
    id: `veh-${crypto.randomBytes(4).toString('hex')}`,
    nickname: 'Primary City Sedan',
    vehicleType: 'Sedan',
    brand: 'Honda',
    model: 'City ZX',
    plateNumber: 'KA 01 MJ 4821',
    color: 'Lunar Silver',
    lengthMeters: 4.55,
    widthMeters: 1.75,
    heightMeters: 1.49,
    isDefault: true,
  };

  // Seed one upcoming sample booking + one completed past booking so Overview, My QR Codes, My Bookings, and Payments feel immediately alive and testable
  const upcomingStart = new Date(Date.now() + 3 * 60 * 60 * 1000);
  upcomingStart.setMinutes(0, 0, 0);
  const upcomingEnd = new Date(upcomingStart.getTime() + 3 * 60 * 60 * 1000);
  const upcomingSpace = SAMPLE_PARKING_SPACES[0];
  const upcomingBilling = calculateBillingBreakdown(
    upcomingSpace,
    upcomingStart.toISOString(),
    upcomingEnd.toISOString()
  );
  const upcomingId = `PK-${Math.floor(100000 + Math.random() * 899999)}`;
  const upcomingPayId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const completedStart = new Date(Date.now() - 48 * 60 * 60 * 1000);
  completedStart.setMinutes(0, 0, 0);
  const completedEnd = new Date(completedStart.getTime() + 4 * 60 * 60 * 1000);
  const completedSpace = SAMPLE_PARKING_SPACES[4];
  const completedBilling = calculateBillingBreakdown(
    completedSpace,
    completedStart.toISOString(),
    completedEnd.toISOString()
  );
  const completedId = `PK-${Math.floor(100000 + Math.random() * 899999)}`;
  const completedPayId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

  const upcomingBooking: BookingRecord = {
    id: upcomingId,
    userId: profile.userId,
    listingId: upcomingSpace.id,
    listingTitle: upcomingSpace.title,
    listingPhoto: upcomingSpace.photos[0],
    listingAddress: upcomingSpace.address,
    listingLat: upcomingSpace.lat,
    listingLng: upcomingSpace.lng,
    ownerName: upcomingSpace.ownerName,
    vehicleId: defaultVehicle.id,
    vehicleLabel: `${defaultVehicle.brand} ${defaultVehicle.model}`,
    vehiclePlate: defaultVehicle.plateNumber,
    startIso: upcomingStart.toISOString(),
    endIso: upcomingEnd.toISOString(),
    durationHours: upcomingBilling.durationHours,
    parkingCharge: upcomingBilling.parkingCharge,
    platformFee: upcomingBilling.platformFee,
    taxAmount: upcomingBilling.taxAmount,
    discountAmount: upcomingBilling.discountAmount,
    totalAmount: upcomingBilling.totalAmount,
    currency: profile.currency,
    bookingStatus: 'upcoming',
    paymentStatus: 'successful',
    paymentId: upcomingPayId,
    paymentMethod: 'UPI',
    qrToken: signQrCredential(upcomingId, upcomingEnd.toISOString()),
    qrStatus: 'valid',
    accessInstructions: upcomingSpace.accessInstructions,
    cancellationDeadlineIso: new Date(
      upcomingStart.getTime() - upcomingSpace.freeCancellationHoursBefore * 3600 * 1000
    ).toISOString(),
    refundAmount: 0,
    reviewSubmitted: false,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };

  const completedBooking: BookingRecord = {
    id: completedId,
    userId: profile.userId,
    listingId: completedSpace.id,
    listingTitle: completedSpace.title,
    listingPhoto: completedSpace.photos[0],
    listingAddress: completedSpace.address,
    listingLat: completedSpace.lat,
    listingLng: completedSpace.lng,
    ownerName: completedSpace.ownerName,
    vehicleId: defaultVehicle.id,
    vehicleLabel: `${defaultVehicle.brand} ${defaultVehicle.model}`,
    vehiclePlate: defaultVehicle.plateNumber,
    startIso: completedStart.toISOString(),
    endIso: completedEnd.toISOString(),
    durationHours: completedBilling.durationHours,
    parkingCharge: completedBilling.parkingCharge,
    platformFee: completedBilling.platformFee,
    taxAmount: completedBilling.taxAmount,
    discountAmount: completedBilling.discountAmount,
    totalAmount: completedBilling.totalAmount,
    currency: profile.currency,
    bookingStatus: 'completed',
    paymentStatus: 'successful',
    paymentId: completedPayId,
    paymentMethod: 'Debit Card',
    qrToken: signQrCredential(completedId, completedEnd.toISOString()),
    qrStatus: 'used',
    accessInstructions: completedSpace.accessInstructions,
    cancellationDeadlineIso: completedStart.toISOString(),
    refundAmount: 0,
    reviewSubmitted: false,
    createdAtIso: completedStart.toISOString(),
    updatedAtIso: completedEnd.toISOString(),
  };

  const payments: PaymentRecord[] = [
    {
      id: upcomingPayId,
      userId: profile.userId,
      bookingId: upcomingId,
      listingTitle: upcomingSpace.title,
      amount: upcomingBilling.totalAmount,
      currency: profile.currency,
      method: 'UPI',
      gatewayMode: 'simulated_test',
      orderId: `order_${crypto.randomBytes(6).toString('hex')}`,
      status: 'successful',
      refundAmount: 0,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    },
    {
      id: completedPayId,
      userId: profile.userId,
      bookingId: completedId,
      listingTitle: completedSpace.title,
      amount: completedBilling.totalAmount,
      currency: profile.currency,
      method: 'Debit Card',
      gatewayMode: 'simulated_test',
      orderId: `order_${crypto.randomBytes(6).toString('hex')}`,
      status: 'successful',
      refundAmount: 0,
      createdAtIso: completedStart.toISOString(),
      updatedAtIso: completedEnd.toISOString(),
    },
  ];

  const messages: MessageRecord[] = [
    {
      id: `msg-${crypto.randomBytes(4).toString('hex')}`,
      userId: profile.userId,
      threadId: `thread-${upcomingSpace.id}`,
      listingId: upcomingSpace.id,
      bookingId: upcomingId,
      ownerName: upcomingSpace.ownerName,
      listingTitle: upcomingSpace.title,
      sender: 'owner',
      body: 'Hi! Your bay on 14th Main is ready for today. Scan your Parksy QR at the side gate keypad when you arrive.',
      read: false,
      createdAtIso: nowIso,
    },
  ];

  const notifications: NotificationRecord[] = [
    {
      id: `noti-${crypto.randomBytes(4).toString('hex')}`,
      userId: profile.userId,
      category: 'qr',
      title: 'QR Access Pass Ready',
      body: `Your QR pass for ${upcomingSpace.title} (${upcomingId}) is saved in My QR Codes.`,
      targetTab: 'qrcodes',
      relatedId: upcomingId,
      read: false,
      createdAtIso: nowIso,
    },
    {
      id: `noti-${crypto.randomBytes(4).toString('hex')}`,
      userId: profile.userId,
      category: 'booking',
      title: 'Upcoming Reservation Reminder',
      body: `Arrival at ${upcomingSpace.title} starts in about 3 hours.`,
      targetTab: 'bookings',
      relatedId: upcomingId,
      read: false,
      createdAtIso: nowIso,
    },
  ];

  return {
    profile,
    vehicles: [defaultVehicle],
    bookings: [upcomingBooking, completedBooking],
    payments,
    savedListingIds: ['bay-trinity-ev-basement', 'bay-lavelle-paused'],
    messages,
    notifications,
    tickets: [],
    reviews: [...INITIAL_LISTING_REVIEWS],
  };
}

function getActiveBookingsForListing(listingId: string, userId?: string): BookingRecord[] {
  const result: BookingRecord[] = [];
  const workspaces = userId
    ? dbState.workspaces[userId]
      ? [dbState.workspaces[userId]]
      : []
    : Object.values(dbState.workspaces);
  for (const ws of workspaces) {
    for (const bk of ws.bookings) {
      if (bk.listingId === listingId && bk.bookingStatus !== 'cancelled') {
        result.push(bk);
      }
    }
  }
  // Always enforce platform-wide atomic slot locking on real Owner-managed listings
  const ownerBookings = getAllOwnerBookingsForListing(ownerServerCtx, listingId);
  for (const ob of ownerBookings) {
    if (!result.some((b) => b.id === ob.id)) {
      result.push(ob);
    }
  }
  return result;
}

const ownerServerCtx: OwnerServerContext = {
  getDbState: () => dbState,
  saveStore,
  getSessionFromRequest: (req) => getSessionFromRequest(req),
  signQrCredential,
  verifyQrCredential,
  hashPassword,
  verifyPassword,
};

function resolveAnyParkingSpaceById(id: string, areaLabel?: string) {
  const ownerMatch = findOwnerListingAcrossStore(ownerServerCtx, id);
  if (ownerMatch) {
    const l = ownerMatch.listing;
    return {
      ...l,
      isAvailable: l.operationalStatus === 'available' && l.isAvailable,
    };
  }
  return resolveParkingSpaceById(id, areaLabel);
}

function issueSessionToken(userId: string, email: string): string {
  const raw = crypto.randomBytes(24).toString('hex');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(`${raw}.${userId}`)
    .digest('hex')
    .slice(0, 16);
  const token = `pks_${raw}_${sig}`;
  activeSessions.set(token, { userId, email, createdAtMs: Date.now() });
  return token;
}

function getSessionFromRequest(req: express.Request): { userId: string; email: string } | null {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;
  const session = activeSessions.get(token);
  if (!session) return null;
  return { userId: session.userId, email: session.email };
}

function requireAuth(
  req: express.Request,
  res: express.Response
): { userId: string; email: string; workspace: WorkspaceState } | null {
  const session = getSessionFromRequest(req);
  if (!session) {
    res.status(401).json({ error: 'Authentication required. Please sign in again.' });
    return null;
  }
  const workspace = dbState.workspaces[session.userId];
  if (!workspace) {
    res.status(404).json({ error: 'User workspace not found.' });
    return null;
  }
  return { ...session, workspace };
}

const app = express();
app.use(express.json({ limit: '6mb' }));

function registerApiRoutes(): void {
  // ── Health / Config Status ──────────────────────────────────────────────
  app.get('/api/config/status', (_req, res) => {
    res.json({
      mapsConfigured: Boolean(process.env.VITE_GOOGLE_MAPS_API_KEY || process.env.GOOGLE_MAPS_SERVER_KEY),
    });
  });

  // ── Auth Routes (Email/Password + Server-Hashed scrypt) ─────────────────
  app.post('/api/auth/register', (req, res) => {
    const fullName = String(req.body?.fullName || '').trim().slice(0, 120);
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    const phone = String(req.body?.phone || '').trim().slice(0, 32);
    const password = String(req.body?.password || '');
    const roleMode = req.body?.roleMode === 'owner' ? 'owner' : 'user';

    if (fullName.length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    if (password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }
    if (dbState.accounts[email]) {
      res.status(409).json({ error: 'An account with this email already exists. Please log in.' });
      return;
    }

    const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
    const salt = crypto.randomBytes(16).toString('hex');
    const passwordHash = hashPassword(password, salt);
    const nowIso = new Date().toISOString();

    const profile: UserProfileRecord = {
      userId,
      fullName,
      email,
      phone,
      dateOfBirth: '',
      photoUrl: '',
      roleMode,
      authProvider: 'parksy_email',
      emailVerified: false,
      phoneVerified: false,
      identityStatus: 'unverified',
      currency: 'INR',
      language: 'English (India)',
      notificationsEnabled: true,
      deletionRequested: false,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    dbState.accounts[email] = { userId, email, passwordHash, passwordSalt: salt, profile };
    dbState.workspaces[userId] = createInitialWorkspace(profile);
    saveStore();

    const token = issueSessionToken(userId, email);
    res.status(201).json({ token, workspace: dbState.workspaces[userId] });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase().slice(0, 160);
    const password = String(req.body?.password || '');
    const roleMode = req.body?.roleMode === 'owner' ? 'owner' : 'user';

    if (!email || !email.includes('@') || password.length < 6) {
      res.status(400).json({ error: 'Enter a valid email address and password (6+ chars).' });
      return;
    }

    let account = dbState.accounts[email];
    if (!account) {
      // Auto-register on first login if this is a brand-new email so first-time visitors aren't blocked,
      // while strictly verifying the scrypt password hash on every subsequent login.
      const userId = `usr_${crypto.randomBytes(8).toString('hex')}`;
      const salt = crypto.randomBytes(16).toString('hex');
      const passwordHash = hashPassword(password, salt);
      const nowIso = new Date().toISOString();
      const derivedName = email
        .split('@')[0]
        .replace(/[._-]+/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase());

      const profile: UserProfileRecord = {
        userId,
        fullName: derivedName || 'Parksy Driver',
        email,
        phone: '',
        dateOfBirth: '',
        photoUrl: '',
        roleMode,
        authProvider: 'parksy_email',
        emailVerified: false,
        phoneVerified: false,
        identityStatus: 'unverified',
        currency: 'INR',
        language: 'English (India)',
        notificationsEnabled: true,
        deletionRequested: false,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      account = { userId, email, passwordHash, passwordSalt: salt, profile };
      dbState.accounts[email] = account;
      dbState.workspaces[userId] = createInitialWorkspace(profile);
      saveStore();
    } else {
      if (!verifyPassword(password, account.passwordSalt, account.passwordHash)) {
        res.status(401).json({ error: 'Incorrect password for this account.' });
        return;
      }
      const ws = dbState.workspaces[account.userId];
      if (ws && ws.profile.roleMode !== roleMode) {
        ws.profile.roleMode = roleMode;
        ws.profile.updatedAtIso = new Date().toISOString();
        saveStore();
      }
    }

    const token = issueSessionToken(account.userId, email);
    res.json({ token, workspace: dbState.workspaces[account.userId] });
  });

  app.post('/api/auth/logout', (req, res) => {
    const authHeader = req.headers.authorization || '';
    if (authHeader.startsWith('Bearer ')) {
      activeSessions.delete(authHeader.slice(7).trim());
    }
    res.json({ ok: true });
  });

  // ── Server-Side Google Geocoding Proxy (Avoids CF1 CORS Trap) ───────────
  app.get('/api/geocode/reverse', async (req, res) => {
    const lat = Number(req.query.lat);
    const lng = Number(req.query.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || lat < -90 || lat > 90 || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Valid lat and lng query parameters are required.' });
      return;
    }

    const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';
    if (!apiKey) {
      res.json({
        formattedAddress: `Current GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source: 'coordinates_fallback',
      });
      return;
    }

    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('latlng', `${lat},${lng}`);
      url.searchParams.set('key', apiKey);
      const upstream = await fetch(url.toString());
      if (upstream.status === 429) {
        res.status(429).json({ error: 'Google Maps Geocoding quota exceeded.', quotaExceeded: true });
        return;
      }
      const data = (await upstream.json()) as {
        status?: string;
        results?: { formatted_address?: string }[];
      };
      if (data.status === 'OVER_QUERY_LIMIT') {
        res.status(429).json({ error: 'Google Maps Geocoding quota exceeded.', quotaExceeded: true });
        return;
      }
      const formatted = data.results?.[0]?.formatted_address;
      res.json({
        formattedAddress: formatted || `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source: formatted ? 'google_geocoding' : 'coordinates_fallback',
      });
    } catch {
      res.json({
        formattedAddress: `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        source: 'coordinates_fallback',
      });
    }
  });

  app.get('/api/geocode/forward', async (req, res) => {
    const address = String(req.query.address || '').trim().slice(0, 200);
    if (address.length < 2) {
      res.status(400).json({ error: 'Address query must be at least 2 characters.' });
      return;
    }
    const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';
    if (!apiKey) {
      res.status(503).json({ error: 'Geocoding API key not configured.' });
      return;
    }
    try {
      const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
      url.searchParams.set('address', address);
      url.searchParams.set('key', apiKey);
      const upstream = await fetch(url.toString());
      if (upstream.status === 429) {
        res.status(429).json({ error: 'Google Maps Geocoding quota exceeded.', quotaExceeded: true });
        return;
      }
      const data = (await upstream.json()) as {
        status?: string;
        results?: {
          formatted_address?: string;
          geometry?: { location?: { lat: number; lng: number } };
        }[];
      };
      if (data.status === 'OVER_QUERY_LIMIT') {
        res.status(429).json({ error: 'Google Maps Geocoding quota exceeded.', quotaExceeded: true });
        return;
      }
      const first = data.results?.[0];
      if (!first?.geometry?.location) {
        res.status(404).json({ error: 'Location not found.' });
        return;
      }
      res.json({
        formattedAddress: first.formatted_address || address,
        lat: first.geometry.location.lat,
        lng: first.geometry.location.lng,
      });
    } catch {
      res.status(502).json({ error: 'Unable to reach Geocoding service.' });
    }
  });

  // ── Server-Side Current Location Reverse-Geocode & Forwarded-Client-IP Resolver ──
  app.post('/api/location/current', async (req, res) => {
    const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';
    const rawLat = req.body?.lat;
    const rawLng = req.body?.lng;
    const clientSource = typeof req.body?.source === 'string' ? req.body.source : '';
    const hintLabel = typeof req.body?.hintLabel === 'string' ? req.body.hintLabel.trim().slice(0, 140) : '';

    let lat: number | null =
      typeof rawLat === 'number' && Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90
        ? rawLat
        : null;
    let lng: number | null =
      typeof rawLng === 'number' && Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180
        ? rawLng
        : null;
    let source: 'browser_gps' | 'client_ip' | 'ip_geolocation' | 'city_fallback' =
      lat !== null && lng !== null
        ? clientSource === 'client_ip'
          ? 'client_ip'
          : 'browser_gps'
        : 'city_fallback';
    let ipCityLabel = hintLabel;

    // Only attempt server-side IP lookup if an explicit public client IP was forwarded
    // (NEVER geolocate the cloud container's own datacenter IP).
    if (lat === null || lng === null) {
      const forwardedHeader = String(
        req.headers['cf-connecting-ip'] ||
          req.headers['x-real-ip'] ||
          req.headers['x-forwarded-for'] ||
          ''
      );
      const clientIp = forwardedHeader.split(',')[0]?.trim() || '';
      const isPublicClientIp =
        Boolean(clientIp) &&
        clientIp !== '::1' &&
        !clientIp.startsWith('127.') &&
        !clientIp.startsWith('10.') &&
        !clientIp.startsWith('192.168.') &&
        !clientIp.startsWith('172.') &&
        !clientIp.startsWith('::ffff:127.');

      if (isPublicClientIp) {
        try {
          const ipRes = await fetch(`https://ipwho.is/${encodeURIComponent(clientIp)}`, {
            signal: AbortSignal.timeout(3500),
          });
          if (ipRes.ok) {
            const ipData = (await ipRes.json()) as {
              success?: boolean;
              latitude?: number;
              longitude?: number;
              city?: string;
              region?: string;
              country?: string;
            };
            if (
              ipData.success !== false &&
              typeof ipData.latitude === 'number' &&
              typeof ipData.longitude === 'number'
            ) {
              lat = ipData.latitude;
              lng = ipData.longitude;
              source = 'ip_geolocation';
              ipCityLabel = [ipData.city, ipData.region, ipData.country].filter(Boolean).join(', ');
            }
          }
        } catch {
          // Proceed to fallback
        }
      }
    }

    // Final deterministic fallback when neither browser GPS, browser IP, nor public client IP is available
    if (lat === null || lng === null) {
      lat = DEFAULT_CENTER.lat;
      lng = DEFAULT_CENTER.lng;
      source = 'city_fallback';
    }

    let formattedAddress =
      ipCityLabel ||
      (source === 'city_fallback'
        ? 'MG Road, Central Bengaluru, Karnataka, India'
        : `Current Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
    let shortLabel =
      ipCityLabel.split(',')[0]?.trim() ||
      (source === 'city_fallback' ? 'MG Road, Bengaluru' : 'My Current Location');

    // Reverse-geocode the resolved user coordinates to a clean street/area address via Google Geocoding API
    if (apiKey) {
      try {
        const url = new URL('https://maps.googleapis.com/maps/api/geocode/json');
        url.searchParams.set('latlng', `${lat},${lng}`);
        url.searchParams.set('key', apiKey);
        const geoRev = await fetch(url.toString(), { signal: AbortSignal.timeout(4000) });
        if (geoRev.status === 429) {
          res.status(429).json({
            error: 'Google Maps Geocoding quota exceeded.',
            quotaExceeded: true,
          });
          return;
        }
        if (geoRev.ok) {
          const revData = (await geoRev.json()) as {
            status?: string;
            results?: {
              formatted_address?: string;
              address_components?: { long_name: string; types: string[] }[];
            }[];
          };
          if (revData.status === 'OVER_QUERY_LIMIT') {
            res.status(429).json({
              error: 'Google Maps Geocoding quota exceeded.',
              quotaExceeded: true,
            });
            return;
          }
          const first = revData.results?.[0];
          if (first?.formatted_address) {
            formattedAddress = first.formatted_address;
            const comps = first.address_components || [];
            const neighborhood =
              comps.find(
                (c) =>
                  c.types.includes('sublocality_level_1') ||
                  c.types.includes('neighborhood') ||
                  c.types.includes('sublocality')
              )?.long_name ||
              comps.find((c) => c.types.includes('locality'))?.long_name;
            const city = comps.find((c) => c.types.includes('locality'))?.long_name;
            if (neighborhood && city && neighborhood !== city) {
              shortLabel = `${neighborhood}, ${city}`;
            } else if (neighborhood || city) {
              shortLabel = neighborhood || city || shortLabel;
            } else {
              shortLabel = formattedAddress.split(',')[0]?.trim() || shortLabel;
            }
          }
        }
      } catch {
        // Keep previously derived address
      }
    }

    res.json({
      lat,
      lng,
      label: shortLabel,
      address: formattedAddress,
      source,
    });
  });

  // ── Server-Side Google Routes API v2 Proxy (Turn-by-Turn Steps + Polyline) ──
  app.post('/api/routes/compute', async (req, res) => {
    const originLat = Number(req.body?.origin?.lat);
    const originLng = Number(req.body?.origin?.lng);
    const destLat = Number(req.body?.destination?.lat);
    const destLng = Number(req.body?.destination?.lng);
    const rawMode = String(req.body?.travelMode || 'DRIVE').toUpperCase();
    const travelMode: 'DRIVE' | 'TWO_WHEELER' | 'WALK' =
      rawMode === 'WALK' || rawMode === 'TWO_WHEELER' ? rawMode : 'DRIVE';

    if (
      !Number.isFinite(originLat) ||
      !Number.isFinite(originLng) ||
      !Number.isFinite(destLat) ||
      !Number.isFinite(destLng)
    ) {
      res.status(400).json({ error: 'Valid origin and destination coordinates are required.' });
      return;
    }

    const apiKey = process.env.GOOGLE_MAPS_SERVER_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';
    if (!apiKey) {
      res.json({
        source: 'fallback_guidance',
        reason: 'Google Maps API key not configured on server.',
      });
      return;
    }

    try {
      const requestBody: Record<string, unknown> = {
        origin: {
          location: { latLng: { latitude: originLat, longitude: originLng } },
        },
        destination: {
          location: { latLng: { latitude: destLat, longitude: destLng } },
        },
        travelMode,
        languageCode: 'en-US',
        units: 'METRIC',
      };
      if (travelMode === 'DRIVE' || travelMode === 'TWO_WHEELER') {
        requestBody.routingPreference = 'TRAFFIC_AWARE';
      }

      const fieldMask = [
        'routes.duration',
        'routes.distanceMeters',
        'routes.polyline.encodedPolyline',
        'routes.viewport',
        'routes.legs.steps.navigationInstruction',
        'routes.legs.steps.distanceMeters',
        'routes.legs.steps.staticDuration',
      ].join(',');

      const upstream = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Goog-Api-Key': apiKey,
          'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
          'X-Goog-FieldMask': fieldMask,
        },
        body: JSON.stringify(requestBody),
        signal: AbortSignal.timeout(8000),
      });

      if (upstream.status === 429) {
        res.status(429).json({
          error: 'Google Routes API quota exceeded.',
          quotaExceeded: true,
        });
        return;
      }

      const data = (await upstream.json()) as {
        routes?: {
          distanceMeters?: number;
          duration?: string;
          polyline?: { encodedPolyline?: string };
          viewport?: unknown;
          legs?: {
            steps?: {
              distanceMeters?: number;
              staticDuration?: string;
              navigationInstruction?: {
                maneuver?: string;
                instructions?: string;
              };
            }[];
          }[];
        }[];
        error?: { message?: string; status?: string };
      };

      if (data.error?.status === 'RESOURCE_EXHAUSTED') {
        res.status(429).json({
          error: 'Google Routes API quota exceeded.',
          quotaExceeded: true,
        });
        return;
      }

      const primary = data.routes?.[0];
      if (!upstream.ok || !primary) {
        res.json({
          source: 'fallback_guidance',
          reason: data.error?.message || 'No drivable road route found between these coordinates.',
        });
        return;
      }

      const encodedPolyline = primary.polyline?.encodedPolyline || '';
      const path = decodeEncodedPolyline(encodedPolyline);
      const rawSteps = primary.legs?.flatMap((leg) => leg.steps || []) || [];
      const steps: RouteStepItem[] = rawSteps
        .map((st) => ({
          maneuver: st.navigationInstruction?.maneuver || 'STRAIGHT',
          instruction: (st.navigationInstruction?.instructions || '').replace(/\s+/g, ' ').trim(),
          distanceMeters: Number(st.distanceMeters || 0),
          durationSeconds: parseGoogleDurationSeconds(st.staticDuration),
        }))
        .filter((st) => st.instruction.length > 0);

      res.json({
        source: 'google_routes_api',
        travelMode,
        distanceMeters: Number(primary.distanceMeters || 0),
        durationSeconds: parseGoogleDurationSeconds(primary.duration),
        encodedPolyline,
        path,
        steps,
      });
    } catch {
      res.json({
        source: 'fallback_guidance',
        reason: 'Live routing service temporarily unreachable.',
      });
    }
  });

  // ── QR Signing & Verification Endpoints (Opaque Token, Zero PII) ────────
  app.post('/api/qr/sign', (req, res) => {
    const bookingId = String(req.body?.bookingId || '').trim();
    const endIso = String(req.body?.endIso || '').trim();
    if (!/^[a-zA-Z0-9_-]{3,128}$/.test(bookingId) || !Number.isFinite(Date.parse(endIso))) {
      res.status(400).json({ error: 'Valid bookingId and endIso are required.' });
      return;
    }
    const qrToken = signQrCredential(bookingId, endIso);
    res.json({ qrToken });
  });

  app.post('/api/qr/verify', (req, res) => {
    const qrToken = String(req.body?.qrToken || '').trim();
    if (!qrToken) {
      res.status(400).json({ valid: false, reason: 'QR token is required.' });
      return;
    }
    const result = verifyQrCredential(qrToken);
    if (!result.valid) {
      res.json(result);
      return;
    }
    // Check revocation/used state if booking exists in server store
    for (const ws of Object.values(dbState.workspaces)) {
      const match = ws.bookings.find((b) => b.id === result.bookingId);
      if (match) {
        if (match.bookingStatus === 'cancelled' || match.qrStatus === 'revoked') {
          res.json({ valid: false, bookingId: match.id, reason: 'Booking cancelled — QR pass revoked.' });
          return;
        }
        if (match.qrStatus === 'used' && match.bookingStatus === 'completed') {
          res.json({ valid: false, bookingId: match.id, reason: 'QR pass already completed.' });
          return;
        }
        res.json({
          valid: true,
          bookingId: match.id,
          qrStatus: match.qrStatus,
          bookingStatus: match.bookingStatus,
          reason: 'Verified active Parksy QR credential.',
        });
        return;
      }
    }
    res.json(result);
  });

  // ── Prototype Checkout Order & Booking Confirmation ────────────────────
  app.post('/api/payments/create-order', async (req, res) => {
    const authCtx = getSessionFromRequest(req);
    const clientUid = authCtx?.userId || String(req.body?.firebaseUid || '').trim();
    if (!clientUid) {
      res.status(401).json({ error: 'Sign in before initiating checkout.' });
      return;
    }

    const listingId = String(req.body?.listingId || '');
    const listingAreaLabel = String(req.body?.listingAreaLabel || '').trim().slice(0, 60) || undefined;
    const vehicle = req.body?.vehicle as VehicleSpec | undefined;
    const startIso = String(req.body?.startIso || '');
    const endIso = String(req.body?.endIso || '');
    const promoCode = String(req.body?.promoCode || '').trim();
    const paymentMethod = String(req.body?.paymentMethod || 'UPI').slice(0, 60);
    const idempotencyKey =
      String(req.body?.idempotencyKey || '').trim() ||
      `idem_${crypto.randomBytes(8).toString('hex')}`;

    const space = resolveAnyParkingSpaceById(listingId, listingAreaLabel);
    if (!space) {
      res.status(404).json({ error: 'Selected parking space not found.' });
      return;
    }

    const timeCheck = validateBookingWindow(startIso, endIso, space.minDurationHours);
    if (!timeCheck.valid) {
      res.status(400).json({ error: timeCheck.error });
      return;
    }

    if (vehicle) {
      const compat = checkVehicleCompatibility(vehicle, space);
      if (!compat.compatible) {
        res.status(400).json({ error: compat.reasons[0] });
        return;
      }
    }

    // Atomic conflict check against existing bookings & blocked windows
    const existingForListing = getActiveBookingsForListing(listingId, clientUid);
    if (!isSpaceAvailableForWindow(space, startIso, endIso, existingForListing)) {
      res.status(409).json({
        error: 'This parking bay is no longer available for the selected time window. Please choose another time or bay.',
      });
      return;
    }

    // Duplicate payment protection via idempotency key
    const existingOrderId = idempotencyOrderMap.get(`${clientUid}:${idempotencyKey}`);
    if (existingOrderId && pendingOrders.has(existingOrderId)) {
      const existingOrder = pendingOrders.get(existingOrderId)!;
      res.json({
        orderId: existingOrder.orderId,
        amount: existingOrder.billing.totalAmount,
        currency: 'INR',
        gatewayMode: existingOrder.gatewayMode,
        billing: existingOrder.billing,
        testSignatureHint: existingOrder.expectedSignature,
      });
      return;
    }

    const billing = calculateBillingBreakdown(space, startIso, endIso, promoCode);
    const orderId = `order_pk_${crypto.randomBytes(6).toString('hex')}`;
    const gatewayMode: 'simulated_test' = 'simulated_test';

    const expectedSignature = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(`${orderId}|${billing.totalAmount}|${clientUid}`)
      .digest('hex');

    const order: PendingOrder = {
      orderId,
      idempotencyKey,
      userId: clientUid,
      listingId,
      listingAreaLabel,
      vehicleId: vehicle?.id || 'veh-default',
      startIso,
      endIso,
      promoCode,
      paymentMethod,
      gatewayMode,
      billing,
      expectedSignature,
      createdAtMs: Date.now(),
    };

    pendingOrders.set(orderId, order);
    idempotencyOrderMap.set(`${clientUid}:${idempotencyKey}`, orderId);

    res.json({
      orderId,
      amount: billing.totalAmount,
      currency: 'INR',
      gatewayMode,
      billing,
      testSignatureHint: expectedSignature,
    });
  });

  app.post('/api/payments/verify', (req, res) => {
    const authCtx = getSessionFromRequest(req);
    const clientUid = authCtx?.userId || String(req.body?.firebaseUid || '').trim();
    const orderId = String(req.body?.orderId || '').trim();
    const signature = String(req.body?.signature || '').trim();
    const simulateFailure = Boolean(req.body?.simulateFailure);
    const vehicle = req.body?.vehicle as VehicleSpec | undefined;

    if (!clientUid || !orderId) {
      res.status(400).json({ error: 'Missing orderId or user authentication.' });
      return;
    }

    const order = pendingOrders.get(orderId);
    if (!order || order.userId !== clientUid) {
      res.status(404).json({ error: 'Payment order not found or belongs to another user.' });
      return;
    }

    // Duplicate protection: if order already consumed, return existing booking cleanly
    if (order.consumedBookingId) {
      const ws = dbState.workspaces[clientUid];
      const existingBooking = ws?.bookings.find((b) => b.id === order.consumedBookingId);
      if (existingBooking) {
        res.json({ verified: true, booking: existingBooking, duplicatePrevented: true });
        return;
      }
    }

    if (simulateFailure) {
      const failedPayId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
      const space = resolveParkingSpaceById(order.listingId, order.listingAreaLabel);
      const nowIso = new Date().toISOString();
      const failedPayment: PaymentRecord = {
        id: failedPayId,
        userId: clientUid,
        bookingId: `FAILED-${orderId.slice(-6).toUpperCase()}`,
        listingTitle: space?.title || 'Parking Space',
        amount: order.billing.totalAmount,
        currency: 'INR',
        method: order.paymentMethod,
        gatewayMode: order.gatewayMode,
        orderId,
        status: 'failed',
        refundAmount: 0,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      if (dbState.workspaces[clientUid]) {
        dbState.workspaces[clientUid].payments.unshift(failedPayment);
        saveStore();
      }
      res.status(402).json({
        verified: false,
        payment: failedPayment,
        error: 'Payment authorization declined in test gateway. You can safely retry without duplicate charges.',
      });
      return;
    }

    // Server-side HMAC signature verification
    const sigA = Buffer.from(signature);
    const sigB = Buffer.from(order.expectedSignature);
    if (sigA.length !== sigB.length || !crypto.timingSafeEqual(sigA, sigB)) {
      res.status(400).json({ verified: false, error: 'Payment signature verification failed on server.' });
      return;
    }

    const space = resolveAnyParkingSpaceById(order.listingId, order.listingAreaLabel);
    if (!space) {
      res.status(404).json({ error: 'Parking space not found.' });
      return;
    }

    // Re-check atomic availability lock right before committing
    const existingForListing = getActiveBookingsForListing(order.listingId, clientUid);
    if (!isSpaceAvailableForWindow(space, order.startIso, order.endIso, existingForListing)) {
      res.status(409).json({
        verified: false,
        error: 'Another reservation claimed this slot just before confirmation. No booking was created.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const bookingId = `PK-${Math.floor(100000 + Math.random() * 899999)}`;
    const paymentId = `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
    const qrToken = signQrCredential(bookingId, order.endIso);
    const startMs = Date.parse(order.startIso);
    const nowMs = Date.now();
    const bookingStatus = startMs <= nowMs ? 'active' : 'upcoming';

    const booking: BookingRecord = {
      id: bookingId,
      userId: clientUid,
      listingId: space.id,
      listingTitle: space.title,
      listingPhoto: space.photos[0],
      listingAddress: space.address,
      listingLat: space.lat,
      listingLng: space.lng,
      ownerName: space.ownerName,
      vehicleId: vehicle?.id || order.vehicleId,
      vehicleLabel: vehicle ? `${vehicle.brand} ${vehicle.model}` : 'Registered Vehicle',
      vehiclePlate: vehicle?.plateNumber || 'UNSPECIFIED',
      startIso: order.startIso,
      endIso: order.endIso,
      durationHours: order.billing.durationHours,
      parkingCharge: order.billing.parkingCharge,
      platformFee: order.billing.platformFee,
      taxAmount: order.billing.taxAmount,
      discountAmount: order.billing.discountAmount,
      totalAmount: order.billing.totalAmount,
      currency: 'INR',
      bookingStatus,
      paymentStatus: 'successful',
      paymentId,
      paymentMethod: order.paymentMethod,
      qrToken,
      qrStatus: 'valid',
      accessInstructions: space.accessInstructions,
      cancellationDeadlineIso: new Date(
        startMs - space.freeCancellationHoursBefore * 3600 * 1000
      ).toISOString(),
      refundAmount: 0,
      reviewSubmitted: false,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    const payment: PaymentRecord = {
      id: paymentId,
      userId: clientUid,
      bookingId,
      listingTitle: space.title,
      amount: order.billing.totalAmount,
      currency: 'INR',
      method: booking.paymentMethod,
      gatewayMode: order.gatewayMode,
      orderId,
      status: 'successful',
      refundAmount: 0,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    const notification: NotificationRecord = {
      id: `noti-${crypto.randomBytes(4).toString('hex')}`,
      userId: clientUid,
      category: 'booking',
      title: 'Booking Confirmed!',
      body: `${space.title} reserved (${bookingId}). Your scannable QR pass is saved in My QR Codes.`,
      targetTab: 'qrcodes',
      relatedId: bookingId,
      read: false,
      createdAtIso: nowIso,
    };

    order.consumedBookingId = bookingId;

    if (dbState.workspaces[clientUid]) {
      dbState.workspaces[clientUid].bookings.unshift(booking);
      dbState.workspaces[clientUid].payments.unshift(payment);
      dbState.workspaces[clientUid].notifications.unshift(notification);
      saveStore();
    }

    const custProfile = dbState.workspaces[clientUid]?.profile;
    syncCustomerBookingToOwner(ownerServerCtx, booking, {
      fullName: custProfile?.fullName || 'Parksy Driver',
      email: custProfile?.email || 'driver@parksy.app',
      phone: custProfile?.phone || '',
      vehicleType: vehicle?.vehicleType || 'Sedan',
    });

    res.json({ verified: true, booking, payment, notification });
  });

  // ── Protected Workspace Routes (Email-Account Persistence) ──────────────
  app.get('/api/workspace', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    res.json({ workspace: ctx.workspace });
  });

  app.put('/api/workspace/profile', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const p = ctx.workspace.profile;
    const body = req.body || {};
    if (typeof body.fullName === 'string' && body.fullName.trim()) {
      p.fullName = body.fullName.trim().slice(0, 120);
    }
    if (typeof body.phone === 'string') p.phone = body.phone.trim().slice(0, 32);
    if (typeof body.dateOfBirth === 'string') p.dateOfBirth = body.dateOfBirth.trim().slice(0, 20);
    if (typeof body.photoUrl === 'string') p.photoUrl = body.photoUrl.trim().slice(0, 500);
    if (['INR', 'USD', 'GBP', 'EUR'].includes(body.currency)) p.currency = body.currency;
    if (typeof body.language === 'string' && body.language.trim()) {
      p.language = body.language.trim().slice(0, 24);
    }
    if (typeof body.notificationsEnabled === 'boolean') {
      p.notificationsEnabled = body.notificationsEnabled;
    }
    if (body.roleMode === 'user' || body.roleMode === 'owner') {
      p.roleMode = body.roleMode;
    }
    if (typeof body.deletionRequested === 'boolean') {
      p.deletionRequested = body.deletionRequested;
    }
    p.updatedAtIso = new Date().toISOString();
    saveStore();
    res.json({ profile: p });
  });

  app.post('/api/workspace/vehicles', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const v = req.body || {};
    const plate = String(v.plateNumber || '').trim().toUpperCase().slice(0, 24);
    if (plate.length < 3) {
      res.status(400).json({ error: 'Valid registration plate number is required.' });
      return;
    }
    const newVeh: VehicleSpec = {
      id: `veh-${crypto.randomBytes(4).toString('hex')}`,
      nickname: String(v.nickname || `${v.brand || ''} ${v.model || ''}`).trim().slice(0, 80) || 'My Vehicle',
      vehicleType: ['Hatchback', 'Sedan', 'SUV', 'Motorcycle', 'Van', 'Other'].includes(v.vehicleType)
        ? v.vehicleType
        : 'Sedan',
      brand: String(v.brand || '').trim().slice(0, 60) || 'Other',
      model: String(v.model || '').trim().slice(0, 60) || 'Standard',
      plateNumber: plate,
      color: String(v.color || '').trim().slice(0, 40) || 'Silver',
      lengthMeters: Math.max(1.5, Math.min(10, Number(v.lengthMeters) || 4.4)),
      widthMeters: Math.max(0.7, Math.min(3.5, Number(v.widthMeters) || 1.8)),
      heightMeters: Math.max(1.0, Math.min(4.5, Number(v.heightMeters) || 1.55)),
      isDefault: Boolean(v.isDefault) || ctx.workspace.vehicles.length === 0,
      photoUrl: typeof v.photoUrl === 'string' ? v.photoUrl.slice(0, 500) : '',
    };
    if (newVeh.isDefault) {
      ctx.workspace.vehicles.forEach((item) => {
        item.isDefault = false;
      });
    }
    ctx.workspace.vehicles.unshift(newVeh);
    saveStore();
    res.status(201).json({ vehicle: newVeh, vehicles: ctx.workspace.vehicles });
  });

  app.put('/api/workspace/vehicles/:id', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const target = ctx.workspace.vehicles.find((item) => item.id === req.params.id);
    if (!target) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    const v = req.body || {};
    if (typeof v.nickname === 'string' && v.nickname.trim()) target.nickname = v.nickname.trim().slice(0, 80);
    if (['Hatchback', 'Sedan', 'SUV', 'Motorcycle', 'Van', 'Other'].includes(v.vehicleType)) {
      target.vehicleType = v.vehicleType;
    }
    if (typeof v.brand === 'string' && v.brand.trim()) target.brand = v.brand.trim().slice(0, 60);
    if (typeof v.model === 'string' && v.model.trim()) target.model = v.model.trim().slice(0, 60);
    if (typeof v.plateNumber === 'string' && v.plateNumber.trim().length >= 3) {
      target.plateNumber = v.plateNumber.trim().toUpperCase().slice(0, 24);
    }
    if (typeof v.color === 'string') target.color = v.color.trim().slice(0, 40);
    if (Number.isFinite(Number(v.lengthMeters))) target.lengthMeters = Number(v.lengthMeters);
    if (Number.isFinite(Number(v.widthMeters))) target.widthMeters = Number(v.widthMeters);
    if (Number.isFinite(Number(v.heightMeters))) target.heightMeters = Number(v.heightMeters);
    if (v.isDefault === true) {
      ctx.workspace.vehicles.forEach((item) => {
        item.isDefault = item.id === target.id;
      });
    }
    saveStore();
    res.json({ vehicle: target, vehicles: ctx.workspace.vehicles });
  });

  app.delete('/api/workspace/vehicles/:id', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    ctx.workspace.vehicles = ctx.workspace.vehicles.filter((item) => item.id !== req.params.id);
    if (ctx.workspace.vehicles.length > 0 && !ctx.workspace.vehicles.some((v) => v.isDefault)) {
      ctx.workspace.vehicles[0].isDefault = true;
    }
    saveStore();
    res.json({ vehicles: ctx.workspace.vehicles });
  });

  app.post('/api/workspace/bookings/:id/cancel', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const booking = ctx.workspace.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.bookingStatus === 'cancelled' || booking.bookingStatus === 'completed') {
      res.status(400).json({ error: 'Booking can no longer be cancelled.' });
      return;
    }
    const space = resolveAnyParkingSpaceById(booking.listingId, booking.listingAddress);
    const refund = calculateCancellationRefund(
      booking.totalAmount,
      booking.startIso,
      space?.freeCancellationHoursBefore ?? 2
    );
    const nowIso = new Date().toISOString();
    booking.bookingStatus = 'cancelled';
    booking.qrStatus = 'revoked';
    booking.paymentStatus = refund.refundStatus;
    booking.refundAmount = refund.refundAmount;
    booking.updatedAtIso = nowIso;

    const payment = ctx.workspace.payments.find((p) => p.bookingId === booking.id);
    if (payment) {
      payment.status = refund.refundStatus;
      payment.refundAmount = refund.refundAmount;
      payment.updatedAtIso = nowIso;
    }

    const notification: NotificationRecord = {
      id: `noti-${crypto.randomBytes(4).toString('hex')}`,
      userId: ctx.userId,
      category: 'payment',
      title: 'Booking Cancelled & Refund Updated',
      body: `${booking.id}: ${refund.summary}`,
      targetTab: 'payments',
      relatedId: booking.id,
      read: false,
      createdAtIso: nowIso,
    };
    ctx.workspace.notifications.unshift(notification);
    saveStore();
    syncCustomerCancellationToOwner(ownerServerCtx, booking);
    res.json({ booking, payment, notification, refund });
  });

  app.post('/api/workspace/bookings/:id/extend', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const booking = ctx.workspace.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.bookingStatus === 'cancelled' || booking.bookingStatus === 'completed') {
      res.status(400).json({ error: 'Only upcoming or active bookings can be extended.' });
      return;
    }
    const extraHours = Math.max(1, Math.min(24, Math.round(Number(req.body?.extraHours) || 1)));
    const space = resolveAnyParkingSpaceById(booking.listingId, booking.listingAddress);
    if (!space) {
      res.status(404).json({ error: 'Listing not found.' });
      return;
    }
    const newEndIso = new Date(Date.parse(booking.endIso) + extraHours * 3600 * 1000).toISOString();
    const otherBookings = getActiveBookingsForListing(booking.listingId, ctx.userId).filter(
      (b) => b.id !== booking.id
    );
    if (!isSpaceAvailableForWindow(space, booking.endIso, newEndIso, otherBookings)) {
      res.status(409).json({
        error: `Unable to extend by ${extraHours}h — the space is already reserved or blocked during that extended window.`,
      });
      return;
    }

    const updatedBilling = calculateBillingBreakdown(space, booking.startIso, newEndIso);
    const extraCost = Math.max(0, updatedBilling.totalAmount - booking.totalAmount);
    const nowIso = new Date().toISOString();

    booking.endIso = newEndIso;
    booking.durationHours = updatedBilling.durationHours;
    booking.parkingCharge = updatedBilling.parkingCharge;
    booking.platformFee = updatedBilling.platformFee;
    booking.taxAmount = updatedBilling.taxAmount;
    booking.totalAmount = updatedBilling.totalAmount;
    booking.qrToken = signQrCredential(booking.id, newEndIso);
    booking.updatedAtIso = nowIso;

    if (extraCost > 0) {
      const extPay: PaymentRecord = {
        id: `PAY-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
        userId: ctx.userId,
        bookingId: booking.id,
        listingTitle: `${booking.listingTitle} (+${extraHours}h extension)`,
        amount: extraCost,
        currency: booking.currency,
        method: booking.paymentMethod,
        gatewayMode: 'simulated_test',
        orderId: `order_ext_${crypto.randomBytes(5).toString('hex')}`,
        status: 'successful',
        refundAmount: 0,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      ctx.workspace.payments.unshift(extPay);
    }

    ctx.workspace.notifications.unshift({
      id: `noti-${crypto.randomBytes(4).toString('hex')}`,
      userId: ctx.userId,
      category: 'qr',
      title: 'Booking Extended & QR Updated',
      body: `${booking.id} extended by +${extraHours}h (₹${extraCost} additional charge). Your QR pass now reflects the new exit time.`,
      targetTab: 'qrcodes',
      relatedId: booking.id,
      read: false,
      createdAtIso: nowIso,
    });

    saveStore();
    res.json({ booking, extraCost, workspace: ctx.workspace });
  });

  app.post('/api/workspace/bookings/:id/status', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const booking = ctx.workspace.bookings.find((b) => b.id === req.params.id);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    const action = String(req.body?.action || '');
    const nowIso = new Date().toISOString();
    if (action === 'checkin' && booking.bookingStatus === 'upcoming') {
      booking.bookingStatus = 'active';
      booking.qrStatus = 'valid';
      booking.updatedAtIso = nowIso;
    } else if (action === 'checkout' && (booking.bookingStatus === 'active' || booking.bookingStatus === 'upcoming')) {
      booking.bookingStatus = 'completed';
      booking.qrStatus = 'used';
      booking.updatedAtIso = nowIso;
    }
    saveStore();
    res.json({ booking });
  });

  app.post('/api/workspace/favourites/:listingId', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const id = req.params.listingId;
    if (!ctx.workspace.savedListingIds.includes(id)) {
      ctx.workspace.savedListingIds.unshift(id);
      saveStore();
    }
    res.json({ savedListingIds: ctx.workspace.savedListingIds });
  });

  app.delete('/api/workspace/favourites/:listingId', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    ctx.workspace.savedListingIds = ctx.workspace.savedListingIds.filter((x) => x !== req.params.listingId);
    saveStore();
    res.json({ savedListingIds: ctx.workspace.savedListingIds });
  });

  app.post('/api/workspace/messages', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const listingId = String(req.body?.listingId || '');
    const bookingId = req.body?.bookingId ? String(req.body.bookingId) : undefined;
    const body = String(req.body?.body || '').trim().slice(0, 1000);
    if (!listingId || !body) {
      res.status(400).json({ error: 'Listing and message body are required.' });
      return;
    }
    const space = resolveAnyParkingSpaceById(listingId);
    const nowIso = new Date().toISOString();
    const msg: MessageRecord = {
      id: `msg-${crypto.randomBytes(4).toString('hex')}`,
      userId: ctx.userId,
      threadId: `thread-${listingId}`,
      listingId,
      bookingId,
      ownerName: space?.ownerName || 'Parking Owner',
      listingTitle: space?.title || 'Parking Bay',
      sender: 'user',
      body,
      read: true,
      createdAtIso: nowIso,
    };
    ctx.workspace.messages.push(msg);
    saveStore();
    syncCustomerMessageToOwner(ownerServerCtx, msg, ctx.workspace.profile.fullName);
    res.status(201).json({ message: msg, messages: ctx.workspace.messages });
  });

  app.post('/api/workspace/messages/read', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const threadId = String(req.body?.threadId || '');
    ctx.workspace.messages.forEach((m) => {
      if (!threadId || m.threadId === threadId) m.read = true;
    });
    saveStore();
    res.json({ messages: ctx.workspace.messages });
  });

  app.post('/api/workspace/notifications/read', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const id = req.body?.id ? String(req.body.id) : null;
    ctx.workspace.notifications.forEach((n) => {
      if (!id || n.id === id) n.read = true;
    });
    saveStore();
    res.json({ notifications: ctx.workspace.notifications });
  });

  app.post('/api/workspace/tickets', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const subject = String(req.body?.subject || '').trim().slice(0, 160);
    const description = String(req.body?.description || '').trim().slice(0, 1500);
    if (subject.length < 3 || description.length < 5) {
      res.status(400).json({ error: 'Please provide a clear subject and issue description.' });
      return;
    }
    const nowIso = new Date().toISOString();
    const ticket: SupportTicketRecord = {
      id: `TKT-${Math.floor(10000 + Math.random() * 89999)}`,
      userId: ctx.userId,
      bookingId: req.body?.bookingId ? String(req.body.bookingId) : undefined,
      category: [
        'access_issue',
        'payment_refund',
        'qr_problem',
        'listing_mismatch',
        'account_help',
        'other',
      ].includes(req.body?.category)
        ? req.body.category
        : 'other',
      priority: req.body?.priority === 'urgent' ? 'urgent' : 'normal',
      subject,
      description,
      status: 'open',
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };
    ctx.workspace.tickets.unshift(ticket);
    ctx.workspace.notifications.unshift({
      id: `noti-${crypto.randomBytes(4).toString('hex')}`,
      userId: ctx.userId,
      category: 'system',
      title: `Support Ticket Logged (${ticket.id})`,
      body: `We received "${ticket.subject}". Our support team will respond shortly.`,
      targetTab: 'support',
      relatedId: ticket.id,
      read: false,
      createdAtIso: nowIso,
    });
    saveStore();
    res.status(201).json({ ticket, tickets: ctx.workspace.tickets });
  });

  app.post('/api/workspace/reviews', (req, res) => {
    const ctx = requireAuth(req, res);
    if (!ctx) return;
    const bookingId = String(req.body?.bookingId || '');
    const comment = String(req.body?.comment || '').trim().slice(0, 800);
    const rating = Math.max(1, Math.min(5, Number(req.body?.rating) || 5));
    const booking = ctx.workspace.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      res.status(404).json({ error: 'Booking not found.' });
      return;
    }
    if (booking.bookingStatus !== 'completed') {
      res.status(400).json({ error: 'Reviews can only be submitted after a booking is completed.' });
      return;
    }
    if (comment.length < 3) {
      res.status(400).json({ error: 'Please write a short review comment.' });
      return;
    }
    const review: ListingReview = {
      id: `rev-${crypto.randomBytes(4).toString('hex')}`,
      listingId: booking.listingId,
      bookingId: booking.id,
      userId: ctx.userId,
      authorName: ctx.workspace.profile.fullName,
      rating,
      safetyRating: Math.max(1, Math.min(5, Number(req.body?.safetyRating) || rating)),
      accuracyRating: Math.max(1, Math.min(5, Number(req.body?.accuracyRating) || rating)),
      accessRating: Math.max(1, Math.min(5, Number(req.body?.accessRating) || rating)),
      comment,
      createdAtIso: new Date().toISOString(),
    };
    ctx.workspace.reviews.unshift(review);
    booking.reviewSubmitted = true;
    booking.updatedAtIso = new Date().toISOString();
    saveStore();
    syncCustomerReviewToOwner(ownerServerCtx, review);
    res.status(201).json({ review, reviews: ctx.workspace.reviews, booking });
  });

  // ── Mount Complete Parksy Owner Dashboard & Public Listings API ─────────
  registerOwnerRoutes(app, ownerServerCtx);
}

registerApiRoutes();

if (IS_MAIN_MODULE && !IS_SERVERLESS) {
  app.use(
    '/src/assets/images',
    express.static(path.resolve(process.cwd(), 'src/assets/images'), {
      maxAge: '7d',
      etag: true,
    })
  );

  if (!IS_PROD) {
    const startDevServer = async () => {
      const { createServer: createViteServer } = await import('vite');
      const vite = await createViteServer({
        server: { middlewareMode: true },
        appType: 'spa',
      });
      app.use(vite.middlewares);
      app.listen(PORT, '0.0.0.0', () => {
        console.log(`Parksy server listening on http://localhost:${PORT}`);
      });
    };
    void startDevServer();
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`Parksy server listening on http://localhost:${PORT}`);
    });
  }
}

export default app;
