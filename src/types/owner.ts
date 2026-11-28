import type { FacilityKey, ParkingSpace, ParkingType, TimeWindowBlock, VehicleType } from '../lib/parkingLogic';
import type { BookingRecord, BookingStatus, PaymentStatus, QrStatus } from './dashboard';

export type OwnerDashboardSection =
  | 'dashboard'
  | 'spaces'
  | 'availability'
  | 'bookings'
  | 'scanner'
  | 'earnings'
  | 'reviews'
  | 'messages'
  | 'notifications'
  | 'verification'
  | 'profile'
  | 'settings';

export type ListingOperationalStatus = 'available' | 'unavailable' | 'paused';

export type VerificationStatus =
  | 'not_submitted'
  | 'pending_review'
  | 'verified'
  | 'rejected'
  | 'additional_info_required';

export type OwnerVehicleCategory =
  | 'Motorcycle'
  | 'Scooter'
  | 'Hatchback'
  | 'Sedan'
  | 'SUV'
  | 'MUV'
  | 'Van'
  | 'Other';

export type OwnerFacilityOption =
  | FacilityKey
  | 'Open parking'
  | 'Wheelchair accessibility'
  | 'Valet assist';

export interface OwnerDocumentRecord {
  id: string;
  category: 'identity' | 'property_ownership' | 'authorization' | 'listing_proof' | 'other';
  title: string;
  fileName: string;
  mimeType: string;
  sizeLabel: string;
  uploadedAtIso: string;
  status: VerificationStatus;
  reviewerNote?: string;
  listingId?: string;
}

export interface AvailabilityScheduleRule {
  daysOfWeek: number[]; // 0 = Sun .. 6 = Sat
  openTime: string; // "06:00"
  closeTime: string; // "23:00"
  is24Hours: boolean;
}

export interface OwnerParkingListing extends ParkingSpace {
  description: string;
  country: string;
  state: string;
  locality: string;
  postalCode: string;
  maxVehicleSize: 'Compact' | 'Standard' | 'Large SUV' | 'Van / Oversized';
  ownerVehicleCategories: OwnerVehicleCategory[];
  extraFacilities: string[];
  maxDurationHours: number;
  additionalFee: number;
  exitInstructions: string;
  vehicleRestrictions: string;
  operatingHours: string;
  accessRestrictions: string;
  specialInstructions: string;
  operationalStatus: ListingOperationalStatus;
  verificationStatus: VerificationStatus;
  verificationNote?: string;
  recurringUnavailableDays: number[]; // 0 = Sun .. 6 = Sat
  bufferMinutes: number;
  availabilitySchedule: AvailabilityScheduleRule;
  verificationDocs: OwnerDocumentRecord[];
  createdAtIso: string;
  updatedAtIso: string;
}

export interface BookingStatusHistoryEntry {
  status: BookingStatus | 'qr_verified' | 'checked_in' | 'checked_out' | 'issue_reported';
  timestampIso: string;
  actor: string;
  note: string;
}

export interface OwnerBookingRecord extends BookingRecord {
  ownerId: string;
  customerName: string;
  customerEmail: string;
  customerPhoneMasked: string;
  vehicleType: VehicleType | OwnerVehicleCategory;
  customerInstructions?: string;
  checkInAtIso?: string;
  checkOutAtIso?: string;
  checkedInBy?: string;
  checkedOutBy?: string;
  statusHistory: BookingStatusHistoryEntry[];
  issueReported?: string;
}

export interface OwnerTransactionRecord {
  id: string;
  ownerId: string;
  bookingId: string;
  listingId: string;
  listingTitle: string;
  bookingDateIso: string;
  grossAmount: number;
  platformCommission: number;
  commissionRate: number;
  taxesAndFees: number;
  refundsAndDeductions: number;
  netOwnerEarnings: number;
  currency: string;
  status: 'settled' | 'pending' | 'refunded' | 'partially_refunded';
  createdAtIso: string;
}

export interface OwnerBankDetails {
  accountHolderName: string;
  bankName: string;
  accountNumberMasked: string;
  accountNumberLast4: string;
  ifscOrRouting: string;
  upiId?: string;
  payoutSchedule: 'weekly' | 'biweekly' | 'manual';
  updatedAtIso: string;
}

export interface OwnerPayoutRecord {
  id: string;
  ownerId: string;
  amount: number;
  currency: string;
  status: 'pending' | 'completed' | 'failed';
  bankSummary: string;
  transactionRef: string;
  requestedAtIso: string;
  processedAtIso?: string;
  failureReason?: string;
  note?: string;
}

export interface OwnerReviewRecord {
  id: string;
  listingId: string;
  listingTitle: string;
  bookingId: string;
  customerName: string;
  rating: number;
  safetyRating: number;
  accuracyRating: number;
  accessRating: number;
  comment: string;
  createdAtIso: string;
  ownerReply?: string;
  ownerRepliedAtIso?: string;
  reportedForModeration?: boolean;
  reportReason?: string;
}

export interface OwnerMessageRecord {
  id: string;
  ownerId: string;
  threadId: string;
  customerId: string;
  customerName: string;
  listingId: string;
  listingTitle: string;
  bookingId?: string;
  sender: 'customer' | 'owner';
  body: string;
  read: boolean;
  reported?: boolean;
  createdAtIso: string;
}

export type OwnerNotificationCategory =
  | 'booking'
  | 'cancellation'
  | 'arrival'
  | 'checkin_checkout'
  | 'payment'
  | 'payout'
  | 'message'
  | 'review'
  | 'verification'
  | 'dispute';

export interface OwnerNotificationRecord {
  id: string;
  ownerId: string;
  category: OwnerNotificationCategory;
  title: string;
  body: string;
  targetSection: OwnerDashboardSection;
  relatedId?: string;
  read: boolean;
  createdAtIso: string;
}

export interface AuthorizedStaffMember {
  id: string;
  ownerId: string;
  fullName: string;
  email: string;
  phone: string;
  role: 'authorized_scanner';
  assignedListingIds: string[];
  status: 'active' | 'suspended';
  totalScans: number;
  lastActiveIso?: string;
  createdAtIso: string;
}

export interface OwnerSupportTicket {
  id: string;
  ownerId: string;
  bookingId?: string;
  listingId?: string;
  category:
    | 'booking_dispute'
    | 'payout_billing'
    | 'verification_help'
    | 'customer_complaint'
    | 'listing_issue'
    | 'technical_support';
  priority: 'normal' | 'urgent';
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved';
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OwnerActivityItem {
  id: string;
  type:
    | 'new_booking'
    | 'cancellation'
    | 'qr_checkin'
    | 'qr_checkout'
    | 'payment'
    | 'payout'
    | 'verification'
    | 'listing';
  title: string;
  detail: string;
  timestampIso: string;
  targetSection: OwnerDashboardSection;
  relatedId?: string;
}

export interface AuditLogRecord {
  id: string;
  ownerId: string;
  actor: string;
  actorRole: 'owner' | 'authorized_scanner' | 'system';
  action: string;
  targetId?: string;
  detail: string;
  timestampIso: string;
}

export interface OwnerProfileDetails {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  photoUrl: string;
  address: string;
  city: string;
  state: string;
  postalCode: string;
  businessName?: string;
  verificationStatus: VerificationStatus;
  verificationNote?: string;
  currency: 'INR' | 'USD' | 'GBP' | 'EUR';
  language: string;
  notificationPrefs: {
    newBookings: boolean;
    cancellations: boolean;
    qrCheckIns: boolean;
    payoutUpdates: boolean;
    customerMessages: boolean;
    reviewAlerts: boolean;
  };
  privacyPrefs: {
    maskPhoneInMessages: boolean;
    shareExactGateCodeOnlyAfterPayment: boolean;
  };
  createdAtIso: string;
  updatedAtIso: string;
}

export interface OwnerWorkspaceState {
  profile: OwnerProfileDetails;
  listings: OwnerParkingListing[];
  bookings: OwnerBookingRecord[];
  transactions: OwnerTransactionRecord[];
  bankDetails: OwnerBankDetails | null;
  payouts: OwnerPayoutRecord[];
  reviews: OwnerReviewRecord[];
  messages: OwnerMessageRecord[];
  notifications: OwnerNotificationRecord[];
  verificationDocs: OwnerDocumentRecord[];
  staff: AuthorizedStaffMember[];
  tickets: OwnerSupportTicket[];
  activity: OwnerActivityItem[];
  auditLogs: AuditLogRecord[];
}

export interface QrVerificationResult {
  valid: boolean;
  code:
    | 'valid'
    | 'invalid_qr'
    | 'expired_qr'
    | 'already_used'
    | 'cancelled_booking'
    | 'unpaid_booking'
    | 'wrong_location'
    | 'not_yet_valid'
    | 'outside_window';
  message: string;
  booking?: OwnerBookingRecord;
}

export interface CreateListingPayload {
  title: string;
  description: string;
  parkingType: ParkingType;
  country: string;
  state: string;
  city: string;
  locality: string;
  address: string;
  postalCode: string;
  lat: number;
  lng: number;
  photos: string[];
  maxLengthMeters: number;
  maxWidthMeters: number;
  maxHeightMeters: number;
  maxVehicleSize: 'Compact' | 'Standard' | 'Large SUV' | 'Van / Oversized';
  ownerVehicleCategories: OwnerVehicleCategory[];
  facilities: FacilityKey[];
  extraFacilities: string[];
  hourlyRate: number;
  dailyRate: number;
  overnightRate: number;
  minDurationHours: number;
  maxDurationHours: number;
  additionalFee: number;
  accessInstructions: string;
  exitInstructions: string;
  vehicleRestrictions: string;
  operatingHours: string;
  accessRestrictions: string;
  specialInstructions: string;
  cancellationPolicy: string;
  freeCancellationHoursBefore: number;
  verificationDocs: Omit<OwnerDocumentRecord, 'id' | 'uploadedAtIso' | 'status'>[];
}

export type AvailabilityPatchPayload = {
  operationalStatus?: ListingOperationalStatus;
  addBlockedWindow?: TimeWindowBlock;
  removeBlockedWindowIndex?: number;
  recurringUnavailableDays?: number[];
  bufferMinutes?: number;
  availabilitySchedule?: AvailabilityScheduleRule;
};
