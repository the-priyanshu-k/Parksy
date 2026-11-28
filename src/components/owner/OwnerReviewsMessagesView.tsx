import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  MessageSquare,
  Send,
  ShieldAlert,
  Star,
} from 'lucide-react';
import { formatShortDateTime } from '../../lib/formatters';
import type {
  OwnerMessageRecord,
  OwnerParkingListing,
  OwnerReviewRecord,
} from '../../types/owner';

interface OwnerReviewsViewProps {
  reviews: OwnerReviewRecord[];
  listings: OwnerParkingListing[];
  onReplyReview: (reviewId: string, reply: string) => Promise<void>;
  onReportReview: (reviewId: string, reason: string) => Promise<void>;
}

export const OwnerReviewsView: React.FC<OwnerReviewsViewProps> = ({
  reviews,
  listings,
  onReplyReview,
  onReportReview,
}) => {
  const [spaceFilter, setSpaceFilter] = useState<string>('all');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [reportingId, setReportingId] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const avgRating = useMemo(() => {
    if (reviews.length === 0) return 0;
    return Number((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(2));
  }, [reviews]);

  const ratingsBySpace = useMemo(() => {
    return listings.map((l) => {
      const list = reviews.filter((r) => r.listingId === l.id);
      const avg =
        list.length > 0
          ? Number((list.reduce((s, r) => s + r.rating, 0) / list.length).toFixed(2))
          : l.rating || 0;
      return { id: l.id, title: l.title, avg, count: list.length };
    });
  }, [listings, reviews]);

  const filteredReviews = useMemo(
    () => (spaceFilter === 'all' ? reviews : reviews.filter((r) => r.listingId === spaceFilter)),
    [reviews, spaceFilter]
  );

  const handleReplySubmit = async (reviewId: string) => {
    const text = (replyDrafts[reviewId] || '').trim();
    if (text.length < 3) return;
    setBusyId(reviewId);
    setFeedback(null);
    try {
      await onReplyReview(reviewId, text);
      setReplyDrafts((prev) => ({ ...prev, [reviewId]: '' }));
      setFeedback({ type: 'success', text: 'Your public response has been saved.' });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to post response.',
      });
    } finally {
      setBusyId(null);
    }
  };

  const handleReportSubmit = async (reviewId: string) => {
    if (reportReason.trim().length < 5) return;
    setBusyId(reviewId);
    setFeedback(null);
    try {
      await onReportReview(reviewId, reportReason.trim());
      setReportingId(null);
      setReportReason('');
      setFeedback({
        type: 'success',
        text: 'Review flagged for Parksy trust & safety moderation. Ratings cannot be altered by owners.',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to report review.',
      });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Rating Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl border border-[#e4e9e4] p-5 flex items-center justify-between">
          <div>
            <div className="text-xs font-medium text-[#596a60]">Overall Owner Rating</div>
            <div className="text-3xl font-bold text-[#10291a] mt-1 tabular-nums flex items-center gap-2">
              {avgRating > 0 ? avgRating.toFixed(2) : '—'}
              <Star className="w-6 h-6 text-[#4f8a12] fill-[#4f8a12]" />
            </div>
            <div className="text-xs text-[#596a60] mt-1">
              Based on {reviews.length} verified customer review{reviews.length === 1 ? '' : 's'}
            </div>
          </div>
        </div>

        <div className="lg:col-span-2 bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#10291a]">Ratings by Parking Space</h2>
            <select
              aria-label="Filter reviews by parking space"
              value={spaceFilter}
              onChange={(e) => setSpaceFilter(e.target.value)}
              className="rounded-xl border border-[#d6ded6] bg-white px-3 py-1.5 text-xs text-[#10291a]"
            >
              <option value="all">All Parking Spaces</option>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ratingsBySpace.map((sp) => (
              <div key={sp.id} className="rounded-xl border border-[#edf1ed] bg-[#fafbfa] p-3">
                <div className="text-xs font-semibold text-[#10291a] truncate">{sp.title}</div>
                <div className="text-sm font-bold text-[#28530b] mt-1 tabular-nums">
                  {sp.avg > 0 ? `${sp.avg.toFixed(1)} ★` : 'No reviews'}
                </div>
                <div className="text-[11px] text-[#596a60]">{sp.count} review(s)</div>
              </div>
            ))}
          </div>
        </div>
      </div>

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

      {/* Reviews List */}
      <div className="space-y-4">
        {filteredReviews.length === 0 ? (
          <div className="bg-white rounded-2xl border border-[#e4e9e4] p-8 text-center">
            <p className="text-sm font-semibold text-[#10291a]">No customer reviews yet</p>
            <p className="text-xs text-[#596a60] mt-1">
              Reviews from completed bookings appear here. Owners can reply publicly or report abusive content.
            </p>
          </div>
        ) : (
          filteredReviews.map((r) => (
            <div key={r.id} className="bg-white rounded-2xl border border-[#e4e9e4] p-5 space-y-3.5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="text-sm font-semibold text-[#10291a]">{r.customerName}</div>
                  <div className="text-xs text-[#596a60] mt-0.5">
                    {r.listingTitle} · Booking {r.bookingId} ·{' '}
                    <span className="tabular-nums">{formatShortDateTime(r.createdAtIso)}</span>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-xs font-bold text-[#10291a] tabular-nums">
                    {r.rating.toFixed(1)} / 5 ★
                  </div>
                  {!r.reportedForModeration ? (
                    <button
                      type="button"
                      onClick={() => setReportingId(reportingId === r.id ? null : r.id)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#596a60] hover:text-[#b42318]"
                    >
                      <Flag className="w-3.5 h-3.5" />
                      Report
                    </button>
                  ) : (
                    <span className="text-[11px] font-semibold text-[#b54708]">
                      Flagged for Moderation
                    </span>
                  )}
                </div>
              </div>

              <div className="text-xs text-[#3f5147] leading-relaxed">{r.comment}</div>

              <div className="flex flex-wrap gap-4 text-[11px] text-[#596a60] tabular-nums">
                <span>Safety: {r.safetyRating}/5</span>
                <span>Accuracy: {r.accuracyRating}/5</span>
                <span>Access &amp; Entry: {r.accessRating}/5</span>
              </div>

              {r.ownerReply ? (
                <div className="rounded-xl border border-[#cde5bc] bg-[#fafdf7] p-3.5 space-y-1">
                  <div className="text-[11px] font-semibold text-[#28530b]">
                    Your Response · {r.ownerRepliedAtIso ? formatShortDateTime(r.ownerRepliedAtIso) : ''}
                  </div>
                  <p className="text-xs text-[#10291a]">{r.ownerReply}</p>
                </div>
              ) : (
                <div className="flex flex-col sm:flex-row gap-2 pt-1">
                  <input
                    type="text"
                    value={replyDrafts[r.id] || ''}
                    onChange={(e) =>
                      setReplyDrafts((prev) => ({ ...prev, [r.id]: e.target.value }))
                    }
                    aria-label={`Reply to review by ${r.customerName}`}
                    placeholder="Write a polite, helpful owner response..."
                    className="flex-1 rounded-xl border border-[#d6ded6] px-3.5 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={busyId === r.id || (replyDrafts[r.id] || '').trim().length < 3}
                    onClick={() => void handleReplySubmit(r.id)}
                    className="px-4 py-2 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    Respond to Review
                  </button>
                </div>
              )}

              {reportingId === r.id && (
                <div className="rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3.5 space-y-2">
                  <div className="text-xs font-semibold text-[#b42318]">
                    Report Inappropriate Review
                  </div>
                  <input
                    type="text"
                    value={reportReason}
                    onChange={(e) => setReportReason(e.target.value)}
                    placeholder="Explain why this review violates Parksy guidelines..."
                    className="w-full rounded-xl border border-[#fecdca] bg-white px-3 py-2 text-xs text-[#10291a]"
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      disabled={busyId === r.id || reportReason.trim().length < 5}
                      onClick={() => void handleReportSubmit(r.id)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#b42318] text-white text-xs font-semibold disabled:opacity-50"
                    >
                      Submit Report
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReportingId(null);
                        setReportReason('');
                      }}
                      className="px-3 py-1.5 rounded-lg border border-[#d6ded6] bg-white text-xs text-[#596a60]"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
};

interface OwnerMessagesViewProps {
  messages: OwnerMessageRecord[];
  listings: OwnerParkingListing[];
  initialBookingId?: string | null;
  onSendMessage: (threadId: string, body: string) => Promise<void>;
  onReportMessage: (messageId: string, reason: string) => Promise<void>;
}

export const OwnerMessagesView: React.FC<OwnerMessagesViewProps> = ({
  messages,
  listings,
  initialBookingId,
  onSendMessage,
  onReportMessage,
}) => {
  const threads = useMemo(() => {
    const map = new Map<
      string,
      {
        threadId: string;
        customerName: string;
        listingId: string;
        listingTitle: string;
        bookingId?: string;
        messages: OwnerMessageRecord[];
        unreadCount: number;
        lastAtIso: string;
      }
    >();
    for (const m of messages) {
      const existing = map.get(m.threadId);
      if (!existing) {
        map.set(m.threadId, {
          threadId: m.threadId,
          customerName: m.customerName,
          listingId: m.listingId,
          listingTitle: m.listingTitle,
          bookingId: m.bookingId,
          messages: [m],
          unreadCount: m.sender === 'customer' && !m.read ? 1 : 0,
          lastAtIso: m.createdAtIso,
        });
      } else {
        existing.messages.push(m);
        if (m.sender === 'customer' && !m.read) existing.unreadCount += 1;
        if (Date.parse(m.createdAtIso) > Date.parse(existing.lastAtIso)) {
          existing.lastAtIso = m.createdAtIso;
        }
      }
    }
    for (const t of map.values()) {
      t.messages.sort((a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso));
    }
    return Array.from(map.values()).sort(
      (a, b) => Date.parse(b.lastAtIso) - Date.parse(a.lastAtIso)
    );
  }, [messages]);

  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    if (initialBookingId) {
      const match = threads.find((t) => t.bookingId === initialBookingId);
      if (match) return match.threadId;
    }
    return threads[0]?.threadId || '';
  });
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (initialBookingId) {
      const match = threads.find((t) => t.bookingId === initialBookingId);
      if (match) setActiveThreadId(match.threadId);
    } else if (!threads.some((t) => t.threadId === activeThreadId) && threads[0]) {
      setActiveThreadId(threads[0].threadId);
    }
  }, [initialBookingId, threads, activeThreadId]);

  const activeThread = threads.find((t) => t.threadId === activeThreadId) || threads[0] || null;
  const activeListing = activeThread
    ? listings.find((l) => l.id === activeThread.listingId) || null
    : null;

  const handleSend = async (textToSend?: string) => {
    if (!activeThread) return;
    const body = (textToSend ?? draft).trim();
    if (!body) return;
    setSending(true);
    setFeedback(null);
    try {
      await onSendMessage(activeThread.threadId, body);
      if (!textToSend) setDraft('');
      setFeedback('Message delivered and synced to customer inbox.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Unable to send message.');
    } finally {
      setSending(false);
    }
  };

  const handleShareInstructions = async () => {
    if (!activeThread) return;
    const instructions = activeListing?.accessInstructions
      ? `Entry Instructions for ${activeListing.title}: ${activeListing.accessInstructions}${
          activeListing.exitInstructions ? ` Exit: ${activeListing.exitInstructions}` : ''
        }`
      : `Entry Instructions for ${activeThread.listingTitle}: Present your active Parksy QR pass at arrival for verification.`;
    await handleSend(instructions);
  };

  if (threads.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#e4e9e4] p-10 text-center">
        <MessageSquare className="w-8 h-8 text-[#6b7d72] mx-auto mb-3" />
        <h2 className="text-base font-semibold text-[#10291a]">No Customer Messages Yet</h2>
        <p className="text-xs text-[#596a60] mt-1">
          Conversations linked to customer bookings will appear here so you can coordinate entry instructions safely.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-2xl border border-[#e4e9e4] overflow-hidden grid grid-cols-1 lg:grid-cols-3 min-h-[540px]">
      {/* Thread List */}
      <div className="border-b lg:border-b-0 lg:border-r border-[#edf1ed] divide-y divide-[#edf1ed]">
        <div className="p-4 bg-[#fafbfa]">
          <h2 className="text-sm font-semibold text-[#10291a]">
            Customer Conversations ({threads.length})
          </h2>
        </div>
        {threads.map((t) => {
          const last = t.messages[t.messages.length - 1];
          const isSelected = activeThread?.threadId === t.threadId;
          return (
            <button
              key={t.threadId}
              type="button"
              onClick={() => {
                setActiveThreadId(t.threadId);
                setFeedback(null);
              }}
              className={`w-full text-left p-4 transition ${
                isSelected ? 'bg-[#edf7e6]' : 'hover:bg-[#fafbfa]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[#10291a] truncate">
                  {t.customerName}
                </span>
                {t.unreadCount > 0 && (
                  <span className="text-[10px] font-bold text-[#28530b] tabular-nums">
                    {t.unreadCount} new
                  </span>
                )}
              </div>
              <div className="text-[11px] text-[#4f8a12] font-medium truncate mt-0.5">
                {t.listingTitle} {t.bookingId ? `· ${t.bookingId}` : ''}
              </div>
              <div className="text-[11px] text-[#596a60] truncate mt-1">{last?.body}</div>
            </button>
          );
        })}
      </div>

      {/* Active Conversation */}
      {activeThread && (
        <div className="lg:col-span-2 flex flex-col">
          <div className="p-4 border-b border-[#edf1ed] flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-semibold text-[#10291a]">
                {activeThread.customerName}
              </div>
              <div className="text-xs text-[#596a60]">
                {activeThread.listingTitle}
                {activeThread.bookingId ? ` · Booking ${activeThread.bookingId}` : ''}
              </div>
            </div>
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleShareInstructions()}
              className="px-3 py-1.5 rounded-xl border border-[#cde5bc] bg-[#edf7e6] text-[#28530b] text-xs font-semibold hover:bg-[#e1f2d6] whitespace-nowrap shrink-0"
            >
              Share Parking Entry Instructions
            </button>
          </div>

          <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px] bg-[#fafbfa]">
            {activeThread.messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.sender === 'owner' ? 'items-end' : 'items-start'
                }`}
              >
                <div
                  className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    m.sender === 'owner'
                      ? 'bg-[#10291a] text-white'
                      : 'bg-white border border-[#e4e9e4] text-[#10291a]'
                  }`}
                >
                  <div>{m.body}</div>
                  <div
                    className={`mt-1 flex items-center justify-between gap-3 text-[10px] ${
                      m.sender === 'owner' ? 'text-[#c5d6cb]' : 'text-[#6b7d72]'
                    }`}
                  >
                    <span className="tabular-nums">{formatShortDateTime(m.createdAtIso)}</span>
                    {m.sender === 'customer' && !m.reported && (
                      <button
                        type="button"
                        onClick={async () => {
                          await onReportMessage(m.id, 'Suspicious or abusive customer message');
                          setFeedback('Message reported to Parksy trust & safety.');
                        }}
                        className="inline-flex items-center gap-0.5 hover:text-[#b42318]"
                      >
                        <ShieldAlert className="w-3 h-3" />
                        Report
                      </button>
                    )}
                    {m.reported && <span className="text-[#b42318] font-semibold">Reported</span>}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {feedback && (
            <div className="px-4 py-2 bg-[#edf7e6] border-t border-[#cde5bc] text-[11px] font-medium text-[#28530b]">
              {feedback}
            </div>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSend();
            }}
            className="p-4 border-t border-[#edf1ed] flex gap-2 bg-white"
          >
            <input
              type="text"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              aria-label="Reply to customer"
              placeholder="Write your reply to the customer..."
              className="flex-1 rounded-xl border border-[#d6ded6] px-3.5 py-2 text-xs text-[#10291a] focus:border-[#4f8a12] focus:outline-none"
            />
            <button
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#4f8a12] text-white text-xs font-semibold hover:bg-[#3f710d] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Send className="w-3.5 h-3.5" />
              Send
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
