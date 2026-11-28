import type { VehicleSpec } from '../lib/parkingLogic';
import type { ListingReview } from '../data/sampleSpaces';

export type DashboardSection =
  | 'overview'
  | 'find'
  | 'bookings'
  | 'qrcodes'
  | 'vehicles'
  | 'saved'
  | 'payments'
  | 'messages'
  | 'notifications'
  | 'profile'
  | 'support';

export type BookingStatus = 'upcoming' | 'active' | 'completed' | 'cancelled';

export type PaymentStatus =
  | 'pending'
  | 'processing'
  | 'successful'
  | 'failed'
  | 'cancelled'
  | 'refund_pending'
  | 'refunded'
  | 'partially_refunded';

export type QrStatus = 'valid' | 'used' | 'expired' | 'revoked';

export interface UserProfileRecord {
  userId: string;
  fullName: string;
  email: string;
  phone: string;
  dateOfBirth: string;
  photoUrl: string;
  roleMode: 'user' | 'owner';
  authProvider: 'google_firebase' | 'parksy_email';
  emailVerified: boolean;
  phoneVerified: boolean;
  identityStatus: 'unverified' | 'pending' | 'verified';
  currency: 'INR' | 'USD' | 'GBP' | 'EUR';
  language: string;
  notificationsEnabled: boolean;
  deletionRequested: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface BookingRecord {
  id: string;
  userId: string;
  listingId: string;
  listingTitle: string;
  listingPhoto: string;
  listingAddress: string;
  listingLat: number;
  listingLng: number;
  ownerName: string;
  vehicleId: string;
  vehicleLabel: string;
  vehiclePlate: string;
  startIso: string;
  endIso: string;
  durationHours: number;
  parkingCharge: number;
  platformFee: number;
  taxAmount: number;
  discountAmount: number;
  totalAmount: number;
  currency: string;
  bookingStatus: BookingStatus;
  paymentStatus: PaymentStatus;
  paymentId: string;
  paymentMethod: string;
  qrToken: string;
  qrStatus: QrStatus;
  accessInstructions: string;
  cancellationDeadlineIso: string;
  refundAmount: number;
  reviewSubmitted: boolean;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface PaymentRecord {
  id: string;
  userId: string;
  bookingId: string;
  listingTitle: string;
  amount: number;
  currency: string;
  method: string;
  gatewayMode: 'razorpay_test' | 'simulated_test';
  orderId: string;
  status: PaymentStatus;
  refundAmount: number;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface MessageRecord {
  id: string;
  userId: string;
  threadId: string;
  listingId: string;
  bookingId?: string;
  ownerName: string;
  listingTitle: string;
  sender: 'user' | 'owner';
  body: string;
  read: boolean;
  createdAtIso: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  category: 'booking' | 'payment' | 'qr' | 'message' | 'system';
  title: string;
  body: string;
  targetTab: DashboardSection;
  relatedId?: string;
  read: boolean;
  createdAtIso: string;
}

export interface SupportTicketRecord {
  id: string;
  userId: string;
  bookingId?: string;
  category:
    | 'access_issue'
    | 'payment_refund'
    | 'qr_problem'
    | 'listing_mismatch'
    | 'account_help'
    | 'other';
  priority: 'normal' | 'urgent';
  subject: string;
  description: string;
  status: 'open' | 'in_review' | 'resolved';
  createdAtIso: string;
  updatedAtIso: string;
}

export interface WorkspaceState {
  profile: UserProfileRecord;
  vehicles: VehicleSpec[];
  bookings: BookingRecord[];
  payments: PaymentRecord[];
  savedListingIds: string[];
  messages: MessageRecord[];
  notifications: NotificationRecord[];
  tickets: SupportTicketRecord[];
  reviews: ListingReview[];
}

export interface SavedLocationItem {
  id: string;
  label: string;
  address: string;
  lat: number;
  lng: number;
}
