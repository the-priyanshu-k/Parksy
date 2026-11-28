import React, { useState } from 'react';
import {
  AlertTriangle,
  Building2,
  CheckCircle2,
  HelpCircle,
  LifeBuoy,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  User,
} from 'lucide-react';
import type {
  BookingRecord,
  SupportTicketRecord,
  UserProfileRecord,
} from '../../types/dashboard';
import { formatShortDateTime } from '../../lib/formatters';

interface MyProfileViewProps {
  profile: UserProfileRecord;
  onUpdateProfile: (patch: Partial<UserProfileRecord>) => Promise<void>;
  onLogout: () => void;
}

function calculateAgeFromDob(dob: string): number | null {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

export const MyProfileView: React.FC<MyProfileViewProps> = ({
  profile,
  onUpdateProfile,
  onLogout,
}) => {
  const [fullName, setFullName] = useState(profile.fullName);
  const [phone, setPhone] = useState(profile.phone);
  const [dateOfBirth, setDateOfBirth] = useState(profile.dateOfBirth);
  const [currency, setCurrency] = useState<UserProfileRecord['currency']>(profile.currency);
  const [language, setLanguage] = useState(profile.language);
  const [notificationsEnabled, setNotificationsEnabled] = useState(profile.notificationsEnabled);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);
  const [ownerModalOpen, setOwnerModalOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  const computedAge = calculateAgeFromDob(dateOfBirth);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedNotice(null);
    try {
      await onUpdateProfile({
        fullName: fullName.trim() || profile.fullName,
        phone: phone.trim(),
        dateOfBirth,
        currency,
        language,
        notificationsEnabled,
      });
      setSavedNotice('Profile and preferences saved to your account.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">My Profile &amp; Account</h1>
          <p className="text-xs text-[#596a60]">
            Manage personal information, verification statuses, regional preferences, and session
            security.
          </p>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="px-3.5 py-2 rounded-xl border border-red-200 text-xs font-medium text-red-700 hover:bg-red-50 inline-flex items-center gap-1.5"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>

      {savedNotice && (
        <div className="px-4 py-2.5 rounded-xl bg-[#edf7e6] border border-[#cde6ba] text-xs text-[#1f4a07] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Personal Info Form */}
        <form
          onSubmit={(e) => void handleSave(e)}
          className="lg:col-span-7 bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4"
        >
          <div className="flex items-center gap-3 pb-4 border-b border-[#f0f3f0]">
            <div className="w-12 h-12 rounded-full bg-[#10291a] text-[#c6f35c] flex items-center justify-center font-semibold text-base shrink-0">
              {profile.photoUrl ? (
                <img
                  src={profile.photoUrl}
                  alt={profile.fullName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full rounded-full object-cover"
                />
              ) : (
                profile.fullName.slice(0, 2).toUpperCase()
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-[#10291a]">{profile.fullName}</h2>
              <p className="text-xs text-[#596a60]">
                {profile.email} · Member since{' '}
                {new Date(profile.createdAtIso).toLocaleDateString()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={profile.email}
                className="w-full h-9 px-3 rounded-lg border border-[#e8ede8] bg-[#f6f8f6] text-[#5c6d62]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Mobile Phone</label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+91 98765 43210"
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">
                Date of Birth (Optional){computedAge !== null ? ` · Age ${computedAge}` : ''}
              </label>
              <input
                type="date"
                value={dateOfBirth}
                onChange={(e) => setDateOfBirth(e.target.value)}
                className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] font-mono text-[#10291a]"
              />
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Display Currency</label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value as UserProfileRecord['currency'])}
                className="w-full h-9 px-2.5 rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
              >
                <option value="INR">INR (₹)</option>
                <option value="USD">USD ($)</option>
                <option value="GBP">GBP (£)</option>
                <option value="EUR">EUR (€)</option>
              </select>
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Language</label>
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
              >
                <option value="English (India)">English (India)</option>
                <option value="English (US)">English (US)</option>
                <option value="English (UK)">English (UK)</option>
                <option value="Hindi">Hindi</option>
              </select>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[#2d3f34] pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={notificationsEnabled}
              onChange={(e) => setNotificationsEnabled(e.target.checked)}
              className="accent-[#10291a]"
            />
            Receive booking reminders, QR expiration alerts, and refund notifications
          </label>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-50"
            >
              {saving ? 'Saving...' : 'Save Profile Changes'}
            </button>
          </div>
        </form>

        {/* Honest Verification Status + Mode Switch + Danger Zone */}
        <div className="lg:col-span-5 space-y-4">
          <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3">
            <h3 className="text-sm font-semibold text-[#10291a] flex items-center gap-2">
              <User className="w-4 h-4 text-[#4f8a12]" />
              Verification Status
            </h3>
            <p className="text-xs text-[#596a60]">
              Status badges reflect real verification records — Parksy never marks unverified items
              as verified.
            </p>
            <div className="space-y-2.5 text-xs pt-1">
              <div className="flex items-center justify-between py-2 border-b border-[#f0f3f0]">
                <span className="text-[#46574c]">Email Verification</span>
                {profile.emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[#3b7209] font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                    <ShieldAlert className="w-3.5 h-3.5" />
                    Not verified yet
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between py-2 border-b border-[#f0f3f0]">
                <span className="text-[#46574c]">Mobile Phone OTP</span>
                {profile.phoneVerified ? (
                  <span className="inline-flex items-center gap-1 text-[#3b7209] font-semibold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Verified
                  </span>
                ) : (
                  <span className="text-[#66766c]">Unverified (OTP required in production)</span>
                )}
              </div>
              <div className="flex items-center justify-between py-2">
                <span className="text-[#46574c]">Driver Identity (KYC)</span>
                <span className="capitalize text-[#66766c]">{profile.identityStatus}</span>
              </div>
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-[#10291a] flex items-center gap-2">
              <Building2 className="w-4 h-4 text-[#4f8a12]" />
              Have an Unused Parking Space?
            </h3>
            <p className="text-xs text-[#596a60]">
              List your driveway, garage, or apartment bay in Owner Mode to earn passive income.
            </p>
            <button
              type="button"
              onClick={() => setOwnerModalOpen(true)}
              className="px-3.5 py-2 rounded-xl border border-[#10291a] text-xs font-semibold text-[#10291a] hover:bg-[#10291a] hover:text-white transition-colors"
            >
              Switch to Owner Mode
            </button>
          </section>

          <section className="bg-white rounded-2xl border border-red-200/80 p-5 space-y-2.5">
            <h3 className="text-sm font-semibold text-red-800 flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Account Deletion
            </h3>
            {profile.deletionRequested ? (
              <p className="text-xs text-red-700">
                Your account deletion request has been recorded. Our privacy desk will confirm
                before removing active booking history.
              </p>
            ) : !confirmDeleteOpen ? (
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(true)}
                className="text-xs font-medium text-red-700 hover:underline"
              >
                Request permanent account deletion
              </button>
            ) : (
              <div className="space-y-2 text-xs">
                <p className="text-red-800">
                  Are you sure you want to submit a deletion request? Active bookings should be
                  completed or cancelled first.
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(false)}
                    className="px-3 py-1.5 rounded-lg border border-[#dce3dc] text-[#4c5d53]"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await onUpdateProfile({ deletionRequested: true });
                      setConfirmDeleteOpen(false);
                    }}
                    className="px-3 py-1.5 rounded-lg bg-red-700 text-white font-medium"
                  >
                    Confirm Request
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Owner Mode Notice Modal */}
      {ownerModalOpen && (
        <div
          className="fixed inset-0 z-[150] bg-black/50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white rounded-2xl border border-[#dce3dc] max-w-md w-full p-5 space-y-3 shadow-2xl">
            <h3 className="text-base font-semibold text-[#10291a]">Owner Dashboard Coming Next</h3>
            <p className="text-xs text-[#54655b] leading-relaxed">
              Your Parksy account supports both Driver and Parking Owner roles. The full Owner
              Dashboard (listing creation, availability calendars, QR gate scanner, and payout
              ledger) is scheduled for the next milestone.
            </p>
            <div className="flex justify-end pt-2">
              <button
                type="button"
                onClick={() => setOwnerModalOpen(false)}
                className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold"
              >
                Continue in User Dashboard
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface HelpSupportViewProps {
  bookings: BookingRecord[];
  tickets: SupportTicketRecord[];
  prefillBookingId?: string | null;
  onCreateTicket: (payload: {
    bookingId?: string;
    category: SupportTicketRecord['category'];
    priority: 'normal' | 'urgent';
    subject: string;
    description: string;
  }) => Promise<void>;
}

const FAQS = [
  {
    q: 'How do I enter the parking space when I arrive?',
    a: 'Open My QR Codes from the left sidebar and show or scan your active Parksy QR pass at the gate kiosk or security desk. Your pass remains saved in your account even if you log out or switch devices.',
  },
  {
    q: 'What happens if my vehicle does not fit the parking bay?',
    a: 'Parksy automatically compares your saved vehicle length, width, height, and vehicle class against every bay before checkout and prevents incompatible bookings.',
  },
  {
    q: 'How do cancellations and refunds work?',
    a: 'Cancelling before the free cancellation deadline (typically 2 hours before arrival) issues a 100% refund. Cancelling within the deadline before start issues a 50% partial refund.',
  },
  {
    q: 'Why does checkout say Test Mode?',
    a: 'Payments currently run through our server-verified test-mode gateway so you can test UPI, Card, Net Banking, promo codes, and failed-payment retry without real bank charges.',
  },
];

export const HelpSupportView: React.FC<HelpSupportViewProps> = ({
  bookings,
  tickets,
  prefillBookingId,
  onCreateTicket,
}) => {
  const [bookingId, setBookingId] = useState(prefillBookingId || '');
  const [category, setCategory] = useState<SupportTicketRecord['category']>('access_issue');
  const [priority, setPriority] = useState<'normal' | 'urgent'>('normal');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [faqQuery, setFaqQuery] = useState('');

  const activeBooking = bookings.find(
    (b) => b.bookingStatus === 'active' || b.bookingStatus === 'upcoming'
  );

  const filteredFaqs = FAQS.filter((f) => {
    const q = faqQuery.trim().toLowerCase();
    if (!q) return true;
    return f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q);
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject.trim() || !description.trim() || submitting) return;
    setSubmitting(true);
    setNotice(null);
    try {
      await onCreateTicket({
        bookingId: bookingId || undefined,
        category,
        priority,
        subject: subject.trim(),
        description: description.trim(),
      });
      setSubject('');
      setDescription('');
      setNotice('Support ticket created and logged under your account.');
    } finally {
      setSubmitting(false);
    }
  };

  const prefillUrgentAccess = () => {
    if (activeBooking) setBookingId(activeBooking.id);
    setCategory('access_issue');
    setPriority('urgent');
    setSubject(
      activeBooking
        ? `Urgent gate / bay access help for ${activeBooking.id}`
        : 'Urgent gate / bay access issue'
    );
    setDescription('I am at the parking entrance and need immediate access assistance.');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-[#10291a]">Help &amp; Support</h1>
        <p className="text-xs text-[#596a60]">
          Instant answers, urgent active-booking access help, and ticket tracking.
        </p>
      </div>

      {/* Urgent Access Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <div>
            <div className="font-semibold">Having trouble entering a reserved bay right now?</div>
            <p className="mt-0.5 text-amber-900/90">
              Flag an urgent access ticket linked to your active booking for priority assistance.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={prefillUrgentAccess}
          className="px-3.5 py-2 rounded-xl bg-amber-900 text-white text-xs font-semibold hover:bg-amber-950"
        >
          Request Urgent Access Help
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Ticket Creation Form */}
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="lg:col-span-6 bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4"
        >
          <h2 className="text-sm font-semibold text-[#10291a] flex items-center gap-2">
            <LifeBuoy className="w-4 h-4 text-[#4f8a12]" />
            Open a Support Ticket
          </h2>

          {notice && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#edf7e6] text-xs text-[#1f4a07] flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{notice}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Issue Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as SupportTicketRecord['category'])}
                className="w-full h-9 px-2.5 rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
              >
                <option value="access_issue">Parking Access / Gate Issue</option>
                <option value="payment_refund">Payment or Refund Question</option>
                <option value="qr_problem">QR Code Problem</option>
                <option value="listing_mismatch">Space Mismatch / Dimensions</option>
                <option value="account_help">Account &amp; Profile Help</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="font-medium text-[#46574c] block mb-1">Related Booking</label>
              <select
                value={bookingId}
                onChange={(e) => setBookingId(e.target.value)}
                className="w-full h-9 px-2.5 rounded-lg border border-[#dce3dc] bg-white text-[#10291a]"
              >
                <option value="">General (not booking-specific)</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.id} · {b.listingTitle}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="text-xs">
            <label className="font-medium text-[#46574c] block mb-1">Subject *</label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Brief summary of the issue"
              className="w-full h-9 px-3 rounded-lg border border-[#dce3dc] text-[#10291a]"
            />
          </div>

          <div className="text-xs">
            <label className="font-medium text-[#46574c] block mb-1">Details *</label>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what happened so our team can resolve it quickly..."
              className="w-full p-3 rounded-xl border border-[#dce3dc] text-[#10291a]"
            />
          </div>

          <div className="flex items-center justify-between">
            <label className="flex items-center gap-2 text-xs text-[#46574c] cursor-pointer">
              <input
                type="checkbox"
                checked={priority === 'urgent'}
                onChange={(e) => setPriority(e.target.checked ? 'urgent' : 'normal')}
                className="accent-amber-700"
              />
              Mark as urgent priority
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-50"
            >
              {submitting ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>

        {/* FAQs + Existing Tickets */}
        <div className="lg:col-span-6 space-y-4">
          <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-[#10291a] flex items-center gap-2">
                <HelpCircle className="w-4 h-4 text-[#4f8a12]" />
                Frequently Asked Questions
              </h2>
              <input
                type="text"
                value={faqQuery}
                onChange={(e) => setFaqQuery(e.target.value)}
                placeholder="Search FAQs..."
                className="h-8 px-2.5 rounded-lg border border-[#dce3dc] text-xs w-40"
              />
            </div>
            <div className="divide-y divide-[#f0f3f0]">
              {filteredFaqs.map((faq) => (
                <div key={faq.q} className="py-2.5">
                  <div className="text-xs font-semibold text-[#10291a]">{faq.q}</div>
                  <p className="mt-1 text-xs text-[#54655b] leading-relaxed">{faq.a}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#10291a]">
              My Support Tickets ({tickets.length})
            </h2>
            {tickets.length === 0 ? (
              <p className="text-xs text-[#64756a]">You have not submitted any support tickets.</p>
            ) : (
              <div className="divide-y divide-[#f0f3f0]">
                {tickets.map((t) => (
                  <div key={t.id} className="py-2.5 text-xs space-y-0.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-[#10291a]">
                        {t.id}
                        {t.bookingId ? ` · ${t.bookingId}` : ''}
                      </span>
                      <span
                        className={`font-semibold capitalize ${
                          t.priority === 'urgent' ? 'text-amber-700' : 'text-[#3b7209]'
                        }`}
                      >
                        {t.status} · {t.priority}
                      </span>
                    </div>
                    <div className="font-medium text-[#223429]">{t.subject}</div>
                    <div className="text-[11px] text-[#6a7a70] font-mono">
                      {formatShortDateTime(t.createdAtIso)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
