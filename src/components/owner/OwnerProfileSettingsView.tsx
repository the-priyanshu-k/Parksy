import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  HelpCircle,
  KeyRound,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { formatShortDateTime } from '../../lib/formatters';
import type {
  AuthorizedStaffMember,
  OwnerBookingRecord,
  OwnerParkingListing,
  OwnerProfileDetails,
  OwnerSupportTicket,
} from '../../types/owner';

interface OwnerProfileViewProps {
  profile: OwnerProfileDetails;
  isGoogleAuth: boolean;
  onUpdateProfile: (patch: Partial<OwnerProfileDetails>) => Promise<void>;
  onChangePassword: (currentPassword: string, newPassword: string) => Promise<void>;
}

export const OwnerProfileView: React.FC<OwnerProfileViewProps> = ({
  profile,
  isGoogleAuth,
  onUpdateProfile,
  onChangePassword,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [businessName, setBusinessName] = useState(profile.businessName || '');
  const [address, setAddress] = useState(profile.address);
  const [city, setCity] = useState(profile.city);
  const [stateVal, setStateVal] = useState(profile.state);
  const [postalCode, setPostalCode] = useState(profile.postalCode);
  const [photoUrl, setPhotoUrl] = useState(profile.photoUrl);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 1_500_000) {
      setFeedback({ type: 'error', text: 'Profile image must be under 1.5 MB.' });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setPhotoUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    setFeedback(null);
    try {
      await onUpdateProfile({
        fullName: fullName.trim(),
        phone: phone.trim(),
        businessName: businessName.trim(),
        address: address.trim(),
        city: city.trim(),
        state: stateVal.trim(),
        postalCode: postalCode.trim(),
        photoUrl: photoUrl.trim(),
      });
      setFeedback({ type: 'success', text: 'Owner profile saved.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setFeedback({ type: 'error', text: 'New password must be at least 8 characters.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'error', text: 'New passwords do not match.' });
      return;
    }
    setSavingPassword(true);
    setFeedback(null);
    try {
      await onChangePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'success', text: 'Account password updated securely.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to change password.',
      });
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-start gap-2 ${
            feedback.type === 'error'
              ? 'bg-[#fef3f2] border-[#fecdca] text-[#b42318]'
              : 'bg-[#edf7e6] border-[#cde5bc] text-[#28530b]'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form
          onSubmit={(e) => void handleSaveProfile(e)}
          className="lg:col-span-2 bg-white rounded-2xl border border-[#e4e9e4] p-6 space-y-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#edf1ed] pb-4">
            <div className="flex items-center gap-4">
              {photoUrl ? (
                <img
                  src={photoUrl}
                  alt={profile.fullName}
                  className="w-14 h-14 rounded-2xl object-cover border border-[#d6ded6]"
                />
              ) : (
                <div className="w-14 h-14 rounded-2xl bg-[#10291a] text-[#c6f35c] flex items-center justify-center font-bold text-lg">
                  {profile.fullName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <h2 className="text-base font-semibold text-[#10291a]">{profile.fullName}</h2>
                <div className="text-xs text-[#596a60]">{profile.email}</div>
                <div className="text-[11px] font-semibold text-[#28530b] capitalize mt-0.5">
                  Verification: {profile.verificationStatus.replace('_', ' ')}
                </div>
              </div>
            </div>
            <label className="cursor-pointer px-3 py-1.5 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4]">
              Upload Photo
              <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="owner-fullname" className="block text-xs font-medium text-[#3f5147] mb-1">
                Full Name
              </label>
              <input
                id="owner-fullname"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
            </div>
            <div>
              <label htmlFor="owner-phone" className="block text-xs font-medium text-[#3f5147] mb-1">
                Phone Number
              </label>
              <input
                id="owner-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
            </div>
            <div>
              <label htmlFor="owner-business" className="block text-xs font-medium text-[#3f5147] mb-1">
                Business / Property Name (Optional)
              </label>
              <input
                id="owner-business"
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                placeholder="e.g., GreenPark Residences"
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
            </div>
            <div>
              <label htmlFor="owner-email" className="block text-xs font-medium text-[#3f5147] mb-1">
                Email Address (Account Login)
              </label>
              <input
                id="owner-email"
                disabled
                value={profile.email}
                className="w-full rounded-xl border border-[#edf1ed] bg-[#f6f8f6] px-3 py-2 text-xs text-[#596a60]"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="owner-address" className="block text-xs font-medium text-[#3f5147] mb-1">
                Street Address
              </label>
              <input
                id="owner-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
            </div>
            <div>
              <label htmlFor="owner-city" className="block text-xs font-medium text-[#3f5147] mb-1">
                City
              </label>
              <input
                id="owner-city"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="owner-state" className="block text-xs font-medium text-[#3f5147] mb-1">
                  State
                </label>
                <input
                  id="owner-state"
                  value={stateVal}
                  onChange={(e) => setStateVal(e.target.value)}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                />
              </div>
              <div>
                <label htmlFor="owner-postal" className="block text-xs font-medium text-[#3f5147] mb-1">
                  Postal Code
                </label>
                <input
                  id="owner-postal"
                  value={postalCode}
                  onChange={(e) => setPostalCode(e.target.value)}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={savingProfile}
            className="px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] disabled:opacity-60"
          >
            {savingProfile ? 'Saving...' : 'Save Profile Changes'}
          </button>
        </form>

        {/* Password & Security Card */}
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#4f8a12]" />
            <h3 className="text-sm font-semibold text-[#10291a]">Account Security</h3>
          </div>
          {isGoogleAuth ? (
            <p className="text-xs text-[#596a60] leading-relaxed">
              Your Parksy Owner account is authenticated via Google Sign-In. Manage your password and 2-Step Verification directly through your Google Account security settings.
            </p>
          ) : (
            <form onSubmit={(e) => void handlePasswordSubmit(e)} className="space-y-3">
              <div>
                <label htmlFor="pw-current" className="block text-xs font-medium text-[#3f5147] mb-1">
                  Current Password
                </label>
                <input
                  id="pw-current"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                />
              </div>
              <div>
                <label htmlFor="pw-new" className="block text-xs font-medium text-[#3f5147] mb-1">
                  New Password
                </label>
                <input
                  id="pw-new"
                  type="password"
                  required
                  minLength={8}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                />
              </div>
              <div>
                <label htmlFor="pw-confirm" className="block text-xs font-medium text-[#3f5147] mb-1">
                  Confirm New Password
                </label>
                <input
                  id="pw-confirm"
                  type="password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="w-full py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-60"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

interface OwnerSettingsSupportViewProps {
  profile: OwnerProfileDetails;
  listings: OwnerParkingListing[];
  bookings: OwnerBookingRecord[];
  staff: AuthorizedStaffMember[];
  tickets: OwnerSupportTicket[];
  staffPreviewMode: boolean;
  initialSupportListingId?: string | null;
  onToggleStaffPreview: (enabled: boolean) => void;
  onUpdateProfile: (patch: Partial<OwnerProfileDetails>) => Promise<void>;
  onAddStaff: (payload: {
    fullName: string;
    email: string;
    phone: string;
    assignedListingIds: string[];
  }) => Promise<void>;
  onToggleStaffStatus: (staffId: string, nextStatus: 'active' | 'suspended') => Promise<void>;
  onRemoveStaff: (staffId: string) => Promise<void>;
  onCreateTicket: (payload: {
    bookingId?: string;
    listingId?: string;
    category: OwnerSupportTicket['category'];
    priority: 'normal' | 'urgent';
    subject: string;
    description: string;
  }) => Promise<void>;
  onLogout: () => void;
}

const OWNER_FAQS = [
  {
    q: 'When do new parking listings appear to customers?',
    a: 'Newly submitted spaces start in Pending Review until Parksy compliance verifies your proof of ownership or authorization. Verified spaces set to Available appear immediately in Customer Find Parking.',
  },
  {
    q: 'How are Parksy owner earnings calculated?',
    a: 'Parksy deducts a transparent 12% platform commission from the parking base charge plus any customer refunds. Your net earnings and itemized statements are available in Earnings & Payouts.',
  },
  {
    q: 'What can Authorized Scanner Staff access?',
    a: 'Authorized staff can scan customer QR codes, view assigned bookings, and record check-ins/check-outs. They cannot view earnings, edit bank details, delete listings, or access verification documents.',
  },
];

export const OwnerSettingsSupportView: React.FC<OwnerSettingsSupportViewProps> = ({
  profile,
  listings,
  bookings,
  staff,
  tickets,
  staffPreviewMode,
  initialSupportListingId,
  onToggleStaffPreview,
  onUpdateProfile,
  onAddStaff,
  onToggleStaffStatus,
  onRemoveStaff,
  onCreateTicket,
  onLogout,
}) => {
  // Add Staff form
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPhone, setStaffPhone] = useState('');
  const [assignedIds, setAssignedIds] = useState<string[]>(() =>
    listings[0] ? [listings[0].id] : []
  );

  // Support ticket form
  const [ticketCategory, setTicketCategory] =
    useState<OwnerSupportTicket['category']>('booking_dispute');
  const [ticketPriority, setTicketPriority] = useState<'normal' | 'urgent'>('normal');
  const [ticketListingId, setTicketListingId] = useState(initialSupportListingId || '');
  const [ticketBookingId, setTicketBookingId] = useState('');
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketDescription, setTicketDescription] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const togglePref = async (
    group: 'notificationPrefs' | 'privacyPrefs',
    key: string,
    val: boolean
  ) => {
    setBusy(true);
    setFeedback(null);
    try {
      if (group === 'notificationPrefs') {
        await onUpdateProfile({
          notificationPrefs: { ...profile.notificationPrefs, [key]: val },
        });
      } else {
        await onUpdateProfile({
          privacyPrefs: { ...profile.privacyPrefs, [key]: val },
        });
      }
      setFeedback({ type: 'success', text: 'Preferences saved.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save preference.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await onAddStaff({
        fullName: staffName.trim(),
        email: staffEmail.trim(),
        phone: staffPhone.trim(),
        assignedListingIds: assignedIds,
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPhone('');
      setFeedback({ type: 'success', text: 'Authorized scanner staff member added.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to add staff member.',
      });
    } finally {
      setBusy(false);
    }
  };

  const handleCreateTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      await onCreateTicket({
        category: ticketCategory,
        priority: ticketPriority,
        listingId: ticketListingId || undefined,
        bookingId: ticketBookingId || undefined,
        subject: ticketSubject.trim(),
        description: ticketDescription.trim(),
      });
      setTicketSubject('');
      setTicketDescription('');
      setFeedback({ type: 'success', text: 'Support ticket created and logged in ticket history.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit support ticket.',
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {feedback && (
        <div
          role={feedback.type === 'error' ? 'alert' : 'status'}
          className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-start gap-2 ${
            feedback.type === 'error'
              ? 'bg-[#fef3f2] border-[#fecdca] text-[#b42318]'
              : 'bg-[#edf7e6] border-[#cde5bc] text-[#28530b]'
          }`}
        >
          {feedback.type === 'error' ? (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Team Members & Authorized Scanners (RBAC) */}
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[#4f8a12]" />
              <h2 className="text-base font-semibold text-[#10291a]">
                Team Members &amp; Authorized QR Scanners
              </h2>
            </div>
            <p className="text-xs text-[#596a60] mt-0.5">
              Delegate gate check-in &amp; QR verification to attendants without exposing earnings, payout bank details, or account settings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onToggleStaffPreview(!staffPreviewMode)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border transition whitespace-nowrap shrink-0 ${
              staffPreviewMode
                ? 'bg-[#10291a] text-[#c6f35c] border-[#10291a]'
                : 'border-[#d6ded6] text-[#10291a] hover:bg-[#f4f7f4]'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            {staffPreviewMode ? 'Exit Staff Preview Mode' : 'Preview as Authorized Staff'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Existing Staff List */}
          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-[#596a60]">
              Authorized Scanners ({staff.length})
            </h3>
            {staff.length === 0 ? (
              <p className="text-xs text-[#596a60]">No staff members assigned yet.</p>
            ) : (
              <div className="space-y-2.5">
                {staff.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-xl border border-[#edf1ed] bg-[#fafbfa] p-3.5 flex items-start justify-between gap-3"
                  >
                    <div className="space-y-0.5 text-xs min-w-0">
                      <div className="font-semibold text-[#10291a] flex items-center gap-2">
                        <UserCheck className="w-3.5 h-3.5 text-[#4f8a12]" />
                        <span>{m.fullName}</span>
                        <span
                          className={`text-[10px] uppercase font-bold ${
                            m.status === 'active' ? 'text-[#28530b]' : 'text-[#b42318]'
                          }`}
                        >
                          {m.status}
                        </span>
                      </div>
                      <div className="text-[#596a60]">
                        {m.email} · {m.phone}
                      </div>
                      <div className="text-[11px] text-[#6b7d72] tabular-nums">
                        Role: QR Scanner &amp; Bookings Only · {m.totalScans} scans logged
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          void onToggleStaffStatus(
                            m.id,
                            m.status === 'active' ? 'suspended' : 'active'
                          )
                        }
                        className="px-2.5 py-1 rounded-lg border border-[#d6ded6] bg-white text-[11px] font-semibold text-[#10291a] hover:bg-[#f4f7f4]"
                      >
                        {m.status === 'active' ? 'Suspend' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Remove ${m.fullName}`}
                        onClick={() => void onRemoveStaff(m.id)}
                        className="p-1.5 rounded-lg border border-[#fecdca] text-[#b42318] hover:bg-[#fef3f2]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Add New Staff Form */}
          <form
            onSubmit={(e) => void handleAddStaff(e)}
            className="rounded-xl border border-[#edf1ed] p-4 space-y-3"
          >
            <div className="text-xs font-semibold text-[#10291a]">Add Authorized Scanner Staff</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                required
                value={staffName}
                onChange={(e) => setStaffName(e.target.value)}
                aria-label="Staff full name"
                placeholder="Full name"
                className="rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
              <input
                required
                type="email"
                value={staffEmail}
                onChange={(e) => setStaffEmail(e.target.value)}
                aria-label="Staff email"
                placeholder="Email address"
                className="rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
            </div>
            <input
              required
              value={staffPhone}
              onChange={(e) => setStaffPhone(e.target.value)}
              aria-label="Staff phone"
              placeholder="Phone number"
              className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
            />
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#596a60]">Assigned Parking Spaces:</span>
              <div className="flex flex-wrap gap-1.5">
                {listings.map((l) => {
                  const checked = assignedIds.includes(l.id);
                  return (
                    <button
                      key={l.id}
                      type="button"
                      onClick={() =>
                        setAssignedIds((prev) =>
                          prev.includes(l.id)
                            ? prev.filter((x) => x !== l.id)
                            : [...prev, l.id]
                        )
                      }
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium border ${
                        checked
                          ? 'bg-[#edf7e6] border-[#9fd07c] text-[#28530b]'
                          : 'border-[#d6ded6] text-[#596a60]'
                      }`}
                    >
                      {l.title}
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d]"
            >
              <Plus className="w-3.5 h-3.5" />
              Authorize Scanner Staff
            </button>
          </form>
        </div>
      </div>

      {/* Preferences & Session Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4">
          <h3 className="text-sm font-semibold text-[#10291a]">Notification &amp; Privacy Settings</h3>
          <div className="space-y-2.5 text-xs">
            {(
              [
                ['newBookings', 'New booking alerts'],
                ['cancellations', 'Booking cancellation alerts'],
                ['qrCheckIns', 'QR scan & check-in alerts'],
                ['payoutUpdates', 'Payout & settlement updates'],
                ['customerMessages', 'Customer message alerts'],
                ['reviewAlerts', 'New customer review alerts'],
              ] as const
            ).map(([key, label]) => (
              <label key={key} className="flex items-center justify-between gap-3 py-1 cursor-pointer">
                <span className="text-[#10291a]">{label}</span>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={profile.notificationPrefs[key]}
                  onChange={(e) => void togglePref('notificationPrefs', key, e.target.checked)}
                  className="accent-[#4f8a12] w-4 h-4"
                />
              </label>
            ))}
          </div>

          <div className="pt-3 border-t border-[#edf1ed] space-y-2.5 text-xs">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#10291a]">Mask my phone number in customer chat</span>
              <input
                type="checkbox"
                disabled={busy}
                checked={profile.privacyPrefs.maskPhoneInMessages}
                onChange={(e) =>
                  void togglePref('privacyPrefs', 'maskPhoneInMessages', e.target.checked)
                }
                className="accent-[#4f8a12] w-4 h-4"
              />
            </label>
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span className="text-[#10291a]">Share exact entry instructions only after payment</span>
              <input
                type="checkbox"
                disabled={busy}
                checked={profile.privacyPrefs.shareExactGateCodeOnlyAfterPayment}
                onChange={(e) =>
                  void togglePref(
                    'privacyPrefs',
                    'shareExactGateCodeOnlyAfterPayment',
                    e.target.checked
                  )
                }
                className="accent-[#4f8a12] w-4 h-4"
              />
            </label>
          </div>

          <div className="pt-3 border-t border-[#edf1ed] flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-xs">
              <label htmlFor="owner-lang" className="text-[#596a60]">
                Language:
              </label>
              <select
                id="owner-lang"
                value={profile.language}
                onChange={(e) => void onUpdateProfile({ language: e.target.value })}
                className="rounded-lg border border-[#d6ded6] bg-white px-2.5 py-1 text-xs text-[#10291a]"
              >
                <option value="English (IN)">English (IN)</option>
                <option value="English (US)">English (US)</option>
                <option value="Hindi">Hindi</option>
                <option value="Kannada">Kannada</option>
              </select>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#fecdca] text-xs font-semibold text-[#b42318] hover:bg-[#fef3f2]"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out Session
            </button>
          </div>
        </div>

        {/* Help Center & Support Tickets */}
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-4 h-4 text-[#4f8a12]" />
            <h3 className="text-sm font-semibold text-[#10291a]">Help Center &amp; Booking Disputes</h3>
          </div>

          <div className="space-y-2">
            {OWNER_FAQS.map((item) => (
              <details
                key={item.q}
                className="rounded-xl border border-[#edf1ed] bg-[#fafbfa] px-3.5 py-2.5 text-xs"
              >
                <summary className="font-semibold text-[#10291a] cursor-pointer">{item.q}</summary>
                <p className="text-[#596a60] mt-1.5 leading-relaxed">{item.a}</p>
              </details>
            ))}
          </div>

          <form
            onSubmit={(e) => void handleCreateTicket(e)}
            className="pt-3 border-t border-[#edf1ed] space-y-2.5"
          >
            <div className="text-xs font-semibold text-[#10291a]">Contact Support / Submit Dispute</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                aria-label="Support category"
                value={ticketCategory}
                onChange={(e) =>
                  setTicketCategory(e.target.value as OwnerSupportTicket['category'])
                }
                className="rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
              >
                <option value="booking_dispute">Booking Dispute / Overstay</option>
                <option value="payout_billing">Payout &amp; Commission Billing</option>
                <option value="verification_help">Verification &amp; Compliance</option>
                <option value="customer_complaint">Customer Conduct Complaint</option>
                <option value="listing_issue">Listing Availability Issue</option>
                <option value="technical_support">Technical Support</option>
              </select>
              <select
                aria-label="Ticket priority"
                value={ticketPriority}
                onChange={(e) => setTicketPriority(e.target.value as 'normal' | 'urgent')}
                className="rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
              >
                <option value="normal">Normal Priority</option>
                <option value="urgent">Urgent Priority</option>
              </select>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <select
                aria-label="Related parking space"
                value={ticketListingId}
                onChange={(e) => setTicketListingId(e.target.value)}
                className="rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
              >
                <option value="">Related Space (Optional)</option>
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
              <select
                aria-label="Related booking"
                value={ticketBookingId}
                onChange={(e) => setTicketBookingId(e.target.value)}
                className="rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
              >
                <option value="">Related Booking (Optional)</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} — {b.customerName}
                  </option>
                ))}
              </select>
            </div>
            <input
              required
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Ticket subject"
              className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
            />
            <textarea
              required
              rows={2}
              value={ticketDescription}
              onChange={(e) => setTicketDescription(e.target.value)}
              placeholder="Provide booking details, timestamps, or issue summary..."
              className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
            />
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28]"
            >
              Submit Support Ticket
            </button>
          </form>

          {tickets.length > 0 && (
            <div className="pt-3 border-t border-[#edf1ed] space-y-2">
              <div className="text-xs font-semibold text-[#10291a]">
                Ticket History ({tickets.length})
              </div>
              {tickets.map((t) => (
                <div
                  key={t.id}
                  className="rounded-xl border border-[#edf1ed] bg-[#fafbfa] px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#10291a] truncate">
                      {t.id} · {t.subject}
                    </div>
                    <div className="text-[11px] text-[#596a60] tabular-nums">
                      {formatShortDateTime(t.createdAtIso)}
                    </div>
                  </div>
                  <span className="text-[11px] font-semibold uppercase text-[#28530b] shrink-0">
                    {t.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 text-xs text-[#596a60]">
        <ShieldCheck className="w-4 h-4 text-[#4f8a12]" />
        <span>All owner actions, QR check-ins, and cancellations are recorded in the Parksy audit log.</span>
      </div>
    </div>
  );
};
