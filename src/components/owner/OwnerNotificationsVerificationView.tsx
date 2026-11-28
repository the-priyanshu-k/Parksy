import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  CheckCheck,
  CheckCircle2,
  Clock,
  FileText,
  Lock,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import { formatShortDateTime } from '../../lib/formatters';
import type {
  OwnerDashboardSection,
  OwnerDocumentRecord,
  OwnerNotificationRecord,
  OwnerParkingListing,
  VerificationStatus,
} from '../../types/owner';

interface OwnerNotificationsViewProps {
  notifications: OwnerNotificationRecord[];
  onMarkRead: (id?: string) => Promise<void>;
  onNavigate: (section: OwnerDashboardSection) => void;
}

export const OwnerNotificationsView: React.FC<OwnerNotificationsViewProps> = ({
  notifications,
  onMarkRead,
  onNavigate,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const [busy, setBusy] = useState(false);

  const unreadCount = useMemo(
    () => notifications.filter((n) => !n.read).length,
    [notifications]
  );

  const visible = useMemo(
    () => (filter === 'unread' ? notifications.filter((n) => !n.read) : notifications),
    [notifications, filter]
  );

  return (
    <div className="space-y-5">
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
              filter === 'all' ? 'bg-[#10291a] text-white' : 'text-[#596a60] hover:bg-[#f4f7f4]'
            }`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold ${
              filter === 'unread' ? 'bg-[#10291a] text-white' : 'text-[#596a60] hover:bg-[#f4f7f4]'
            }`}
          >
            Unread ({unreadCount})
          </button>
        </div>

        <button
          type="button"
          disabled={busy || unreadCount === 0}
          onClick={async () => {
            setBusy(true);
            try {
              await onMarkRead();
            } finally {
              setBusy(false);
            }
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-[#d6ded6] text-xs font-semibold text-[#10291a] hover:bg-[#f4f7f4] disabled:opacity-50"
        >
          <CheckCheck className="w-3.5 h-3.5 text-[#4f8a12]" />
          Mark All as Read
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-[#e4e9e4] divide-y divide-[#edf1ed]">
        {visible.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="w-7 h-7 text-[#6b7d72] mx-auto mb-2" />
            <p className="text-sm font-semibold text-[#10291a]">All caught up</p>
            <p className="text-xs text-[#596a60] mt-1">
              Booking alerts, QR check-ins, payout updates, and verification notices appear here.
            </p>
          </div>
        ) : (
          visible.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                n.read ? 'bg-white' : 'bg-[#fafdf7]'
              }`}
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#10291a]">{n.title}</span>
                  {!n.read && (
                    <span className="text-[10px] font-bold uppercase text-[#4f8a12]">New</span>
                  )}
                </div>
                <p className="text-xs text-[#596a60]">{n.body}</p>
                <div className="text-[11px] text-[#6b7d72] tabular-nums">
                  {formatShortDateTime(n.createdAtIso)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={async () => {
                    if (!n.read) await onMarkRead(n.id);
                    onNavigate(n.targetSection);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28]"
                >
                  Open
                </button>
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void onMarkRead(n.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#d6ded6] text-xs font-medium text-[#596a60] hover:bg-[#f4f7f4]"
                  >
                    Mark Read
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};

interface OwnerVerificationViewProps {
  accountStatus: VerificationStatus;
  accountNote?: string;
  documents: OwnerDocumentRecord[];
  listings: OwnerParkingListing[];
  onSubmitDocument: (payload: {
    category: OwnerDocumentRecord['category'];
    title: string;
    fileName: string;
    mimeType: string;
    sizeLabel: string;
    listingId?: string;
  }) => Promise<void>;
}

const VERIFICATION_LABEL: Record<VerificationStatus, { text: string; color: string }> = {
  not_submitted: { text: 'Not Submitted', color: 'text-[#596a60]' },
  pending_review: { text: 'Pending Review', color: 'text-[#b54708]' },
  verified: { text: 'Verified', color: 'text-[#28530b]' },
  rejected: { text: 'Rejected — Resubmission Required', color: 'text-[#b42318]' },
  additional_info_required: { text: 'Additional Information Required', color: 'text-[#b54708]' },
};

export const OwnerVerificationView: React.FC<OwnerVerificationViewProps> = ({
  accountStatus,
  accountNote,
  documents,
  listings,
  onSubmitDocument,
}) => {
  const [category, setCategory] = useState<OwnerDocumentRecord['category']>('property_ownership');
  const [title, setTitle] = useState('');
  const [listingId, setListingId] = useState<string>('');
  const [fileMeta, setFileMeta] = useState<{
    fileName: string;
    mimeType: string;
    sizeLabel: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const kb = Math.max(1, Math.round(file.size / 1024));
    const sizeLabel = kb >= 1024 ? `${(kb / 1024).toFixed(1)} MB` : `${kb} KB`;
    setFileMeta({
      fileName: file.name,
      mimeType: file.type || 'application/pdf',
      sizeLabel,
    });
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, ''));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setFeedback({ type: 'error', text: 'Enter a document title.' });
      return;
    }
    const chosen = fileMeta || {
      fileName: `${title.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-')}.pdf`,
      mimeType: 'application/pdf',
      sizeLabel: '240 KB',
    };
    setSubmitting(true);
    setFeedback(null);
    try {
      await onSubmitDocument({
        category,
        title: title.trim(),
        fileName: chosen.fileName,
        mimeType: chosen.mimeType,
        sizeLabel: chosen.sizeLabel,
        listingId: listingId || undefined,
      });
      setTitle('');
      setFileMeta(null);
      setFeedback({
        type: 'success',
        text: 'Document submitted with status PENDING REVIEW. Parksy compliance reviewers will verify ownership before approving public visibility.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to submit document.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const acctBadge = VERIFICATION_LABEL[accountStatus];

  return (
    <div className="space-y-6">
      {/* Account & Listing Verification Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#596a60]">
            <ShieldCheck className="w-4 h-4 text-[#4f8a12]" />
            Owner Account Status
          </div>
          <div className={`text-lg font-bold ${acctBadge.color}`}>{acctBadge.text}</div>
          <p className="text-xs text-[#596a60]">
            {accountNote || 'Identity and property proof are reviewed by Parksy trust & safety.'}
          </p>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3">
          <div className="text-sm font-semibold text-[#10291a]">
            Listing Verification Status ({listings.length})
          </div>
          <div className="divide-y divide-[#edf1ed]">
            {listings.map((l) => {
              const st = VERIFICATION_LABEL[l.verificationStatus];
              return (
                <div key={l.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#10291a] truncate">{l.title}</div>
                    {l.verificationNote && (
                      <div className="text-[11px] text-[#596a60]">{l.verificationNote}</div>
                    )}
                  </div>
                  <span className={`font-semibold shrink-0 ${st.color}`}>{st.text}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Document Submission Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form
          onSubmit={(e) => void handleSubmit(e)}
          className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-4"
        >
          <div>
            <h2 className="text-base font-semibold text-[#10291a]">Submit Verification Document</h2>
            <p className="text-xs text-[#596a60] mt-0.5">
              Upload identity proof, property ownership records, or landlord authorization letters. Submitted documents enter <strong>Pending Review</strong> and are never self-approved.
            </p>
          </div>

          {feedback && (
            <div
              role={feedback.type === 'error' ? 'alert' : 'status'}
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2 ${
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

          <div className="space-y-3">
            <div>
              <label htmlFor="doc-category" className="block text-xs font-medium text-[#3f5147] mb-1">
                Document Category
              </label>
              <select
                id="doc-category"
                value={category}
                onChange={(e) => setCategory(e.target.value as OwnerDocumentRecord['category'])}
                className="w-full rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
              >
                <option value="identity">Government Identity Proof</option>
                <option value="property_ownership">Property Ownership / Tax Receipt</option>
                <option value="authorization">Society / Landlord Authorization Letter</option>
                <option value="listing_proof">Parking Bay Photo / Permit</option>
                <option value="other">Other Supporting Record</option>
              </select>
            </div>

            <div>
              <label htmlFor="doc-listing" className="block text-xs font-medium text-[#3f5147] mb-1">
                Associated Parking Space (Optional)
              </label>
              <select
                id="doc-listing"
                value={listingId}
                onChange={(e) => setListingId(e.target.value)}
                className="w-full rounded-xl border border-[#d6ded6] bg-white px-3 py-2 text-xs text-[#10291a]"
              >
                <option value="">Owner Account Level</option>
                {listings.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.title}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="doc-title" className="block text-xs font-medium text-[#3f5147] mb-1">
                Document Title
              </label>
              <input
                id="doc-title"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g., RWA Parking Slot Allocation Letter"
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a]"
              />
            </div>

            <div>
              <label htmlFor="doc-file" className="block text-xs font-medium text-[#3f5147] mb-1">
                Select File (PDF, JPG, PNG)
              </label>
              <input
                id="doc-file"
                type="file"
                accept=".pdf,image/*"
                onChange={handleFileChange}
                className="w-full rounded-xl border border-[#d6ded6] px-3 py-2 text-xs text-[#10291a] file:mr-3 file:rounded-lg file:border-0 file:bg-[#edf7e6] file:px-3 file:py-1 file:text-xs file:font-semibold file:text-[#28530b]"
              />
              {fileMeta && (
                <p className="text-[11px] text-[#596a60] mt-1">
                  Attached: {fileMeta.fileName} ({fileMeta.sizeLabel})
                </p>
              )}
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] disabled:opacity-60"
          >
            <Upload className="w-3.5 h-3.5" />
            {submitting ? 'Submitting...' : 'Submit for Compliance Review'}
          </button>

          <div className="flex items-start gap-2 text-[11px] text-[#596a60] pt-2 border-t border-[#edf1ed]">
            <Lock className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#4f8a12]" />
            <span>
              Verification documents are private to your owner account and Parksy reviewers. They are never exposed on public listings or customer dashboards.
            </span>
          </div>
        </form>

        {/* Submitted Documents History */}
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3">
          <h3 className="text-sm font-semibold text-[#10291a]">
            Submitted Documents ({documents.length})
          </h3>
          {documents.length === 0 ? (
            <p className="text-xs text-[#596a60]">No documents uploaded yet.</p>
          ) : (
            <div className="divide-y divide-[#edf1ed]">
              {documents.map((doc) => {
                const st = VERIFICATION_LABEL[doc.status];
                return (
                  <div key={doc.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <FileText className="w-4 h-4 text-[#4f8a12] shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <div className="font-semibold text-[#10291a] truncate">{doc.title}</div>
                        <div className="text-[11px] text-[#596a60]">
                          {doc.fileName} · {doc.sizeLabel} ·{' '}
                          <span className="tabular-nums">{formatShortDateTime(doc.uploadedAtIso)}</span>
                        </div>
                        {doc.reviewerNote && (
                          <div className="text-[11px] text-[#b42318] mt-1">{doc.reviewerNote}</div>
                        )}
                      </div>
                    </div>
                    <span className={`text-[11px] font-semibold shrink-0 flex items-center gap-1 ${st.color}`}>
                      {doc.status === 'pending_review' && <Clock className="w-3 h-3" />}
                      {st.text}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
