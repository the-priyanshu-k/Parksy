import React, { useMemo, useState } from 'react';
import {
  Bell,
  CheckCheck,
  MessageSquare,
  Send,
  ShieldCheck,
} from 'lucide-react';
import type { ParkingSpace } from '../../lib/parkingLogic';
import type {
  DashboardSection,
  MessageRecord,
  NotificationRecord,
} from '../../types/dashboard';
import { formatShortDateTime } from '../../lib/formatters';

interface MessagesViewProps {
  messages: MessageRecord[];
  spaces: ParkingSpace[];
  initialListingId?: string | null;
  initialBookingId?: string | null;
  onSendMessage: (payload: { listingId: string; bookingId?: string; body: string }) => Promise<void>;
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  messages,
  spaces,
  initialListingId,
  initialBookingId,
  onSendMessage,
}) => {
  const threads = useMemo(() => {
    const map = new Map<
      string,
      {
        listingId: string;
        ownerName: string;
        listingTitle: string;
        bookingId?: string;
        items: MessageRecord[];
      }
    >();
    for (const m of messages) {
      const existing = map.get(m.listingId);
      if (existing) {
        existing.items.push(m);
      } else {
        map.set(m.listingId, {
          listingId: m.listingId,
          ownerName: m.ownerName,
          listingTitle: m.listingTitle,
          bookingId: m.bookingId,
          items: [m],
        });
      }
    }
    if (initialListingId && !map.has(initialListingId)) {
      const sp = spaces.find((s) => s.id === initialListingId);
      if (sp) {
        map.set(sp.id, {
          listingId: sp.id,
          ownerName: sp.ownerName,
          listingTitle: sp.title,
          bookingId: initialBookingId || undefined,
          items: [],
        });
      }
    }
    return Array.from(map.values()).map((t) => ({
      ...t,
      items: [...t.items].sort((a, b) => Date.parse(a.createdAtIso) - Date.parse(b.createdAtIso)),
    }));
  }, [messages, spaces, initialListingId, initialBookingId]);

  const [activeListingId, setActiveListingId] = useState<string>(
    initialListingId || threads[0]?.listingId || spaces[0]?.id || ''
  );
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const activeThread =
    threads.find((t) => t.listingId === activeListingId) ||
    (() => {
      const sp = spaces.find((s) => s.id === activeListingId);
      if (!sp) return null;
      return {
        listingId: sp.id,
        ownerName: sp.ownerName,
        listingTitle: sp.title,
        bookingId: initialBookingId || undefined,
        items: [] as MessageRecord[],
      };
    })();

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !draft.trim() || sending) return;
    setSending(true);
    try {
      await onSendMessage({
        listingId: activeThread.listingId,
        bookingId: activeThread.bookingId,
        body: draft.trim(),
      });
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-[#10291a]">Messages</h1>
        <p className="text-xs text-[#596a60]">
          Private in-app messaging with parking space owners — your phone number and personal email
          stay hidden.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[460px]">
        {/* Thread List */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-[#e4e9e4] overflow-hidden flex flex-col">
          <div className="px-4 py-3 border-b border-[#edf1ed] text-xs font-semibold text-[#10291a]">
            Owner Conversations ({threads.length})
          </div>
          <div className="divide-y divide-[#f0f3f0] flex-1 overflow-y-auto">
            {threads.length === 0 ? (
              <div className="p-6 text-center text-xs text-[#637469]">
                Start a conversation with any parking host from Find Parking or My Bookings.
              </div>
            ) : (
              threads.map((t) => {
                const last = t.items[t.items.length - 1];
                const isActive = t.listingId === activeThread?.listingId;
                return (
                  <button
                    key={t.listingId}
                    type="button"
                    onClick={() => setActiveListingId(t.listingId)}
                    className={`w-full px-4 py-3.5 text-left transition-colors ${
                      isActive ? 'bg-[#f2f7f0]' : 'hover:bg-[#fafcfa]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[#10291a] truncate">
                        {t.ownerName}
                      </span>
                      {last && (
                        <span className="text-[10px] font-mono text-[#6e7f74] shrink-0">
                          {new Date(last.createdAtIso).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-[#4f8a12] truncate mt-0.5">
                      {t.listingTitle}
                    </div>
                    <p className="text-[11px] text-[#637469] truncate mt-1">
                      {last ? last.body : 'Send a message to coordinate access...'}
                    </p>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Chat Pane */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-[#e4e9e4] flex flex-col overflow-hidden">
          {activeThread ? (
            <>
              <div className="px-5 py-3.5 border-b border-[#edf1ed] flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-semibold text-[#10291a] truncate">
                    {activeThread.ownerName}
                  </div>
                  <div className="text-xs text-[#596a60] truncate">
                    {activeThread.listingTitle}
                    {activeThread.bookingId ? ` · Booking ${activeThread.bookingId}` : ''}
                  </div>
                </div>
                <span className="text-[11px] text-[#3b7209] inline-flex items-center gap-1 shrink-0">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Relay Protected
                </span>
              </div>

              <div className="flex-1 p-5 space-y-3 overflow-y-auto max-h-[340px] bg-[#fafcfa]">
                {activeThread.items.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[#637469]">
                    <MessageSquare className="w-7 h-7 mx-auto mb-2 text-[#85978b]" />
                    Ask {activeThread.ownerName} about gate entry, EV charger plug type, or late
                    arrival.
                  </div>
                ) : (
                  activeThread.items.map((m) => (
                    <div
                      key={m.id}
                      className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 text-xs ${
                          m.sender === 'user'
                            ? 'bg-[#10291a] text-white'
                            : 'bg-white border border-[#e4e9e4] text-[#10291a]'
                        }`}
                      >
                        <p className="leading-relaxed">{m.body}</p>
                        <div
                          className={`mt-1 text-[10px] font-mono ${
                            m.sender === 'user' ? 'text-white/70' : 'text-[#738479]'
                          }`}
                        >
                          {formatShortDateTime(m.createdAtIso)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <form
                onSubmit={(e) => void handleSend(e)}
                className="p-3.5 border-t border-[#edf1ed] bg-white flex gap-2"
              >
                <input
                  type="text"
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  placeholder={`Message ${activeThread.ownerName}...`}
                  className="flex-1 h-10 px-3.5 rounded-xl border border-[#dce3dc] text-xs text-[#10291a] focus:outline-none focus:border-[#10291a]"
                />
                <button
                  type="submit"
                  disabled={sending || !draft.trim()}
                  className="px-4 h-10 rounded-xl bg-[#10291a] text-white text-xs font-semibold hover:bg-[#1a3e28] disabled:opacity-45 inline-flex items-center gap-1.5"
                >
                  <Send className="w-3.5 h-3.5" />
                  Send
                </button>
              </form>
            </>
          ) : (
            <div className="p-10 text-center text-xs text-[#637469]">
              Select a parking space conversation to start messaging.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface NotificationsViewProps {
  notifications: NotificationRecord[];
  onMarkRead: (id?: string) => Promise<void>;
  onNavigateTab: (tab: DashboardSection) => void;
}

export const NotificationsView: React.FC<NotificationsViewProps> = ({
  notifications,
  onMarkRead,
  onNavigateTab,
}) => {
  const [filter, setFilter] = useState<'all' | 'unread'>('all');
  const unreadCount = notifications.filter((n) => !n.read).length;
  const visible =
    filter === 'unread' ? notifications.filter((n) => !n.read) : notifications;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-[#10291a]">Notifications</h1>
          <p className="text-xs text-[#596a60]">
            Booking confirmations, QR code alerts, refund updates, and host replies.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex bg-white p-1 rounded-xl border border-[#e4e9e4]">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                filter === 'all' ? 'bg-[#10291a] text-white' : 'text-[#4e5f55]'
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('unread')}
              className={`px-3 py-1 rounded-lg text-xs font-medium ${
                filter === 'unread' ? 'bg-[#10291a] text-white' : 'text-[#4e5f55]'
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>
          {unreadCount > 0 && (
            <button
              type="button"
              onClick={() => void onMarkRead()}
              className="px-3 py-1.5 rounded-xl border border-[#dce3dc] bg-white text-xs font-medium text-[#10291a] hover:bg-[#f4f7f4] inline-flex items-center gap-1.5"
            >
              <CheckCheck className="w-3.5 h-3.5 text-[#4f8a12]" />
              Mark all read
            </button>
          )}
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-[#e4e9e4] divide-y divide-[#f0f3f0] overflow-hidden">
        {visible.length === 0 ? (
          <div className="p-10 text-center">
            <Bell className="w-8 h-8 text-[#7d8f83] mx-auto mb-2" />
            <h3 className="text-sm font-semibold text-[#10291a]">You&apos;re all caught up</h3>
            <p className="text-xs text-[#5d6e63] mt-1">
              No notifications in this view right now.
            </p>
          </div>
        ) : (
          visible.map((n) => (
            <div
              key={n.id}
              className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                !n.read ? 'bg-[#f8fbf6]' : 'bg-white'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs">
                  {!n.read && <span className="w-2 h-2 rounded-full bg-[#4f8a12]" />}
                  <span className="font-semibold text-[#10291a]">{n.title}</span>
                  <span className="text-[#78887d]">·</span>
                  <span className="text-[11px] font-mono text-[#6a7a70] capitalize">
                    {n.category}
                  </span>
                </div>
                <p className="text-xs text-[#4b5c52]">{n.body}</p>
                <div className="text-[11px] font-mono text-[#76877c]">
                  {formatShortDateTime(n.createdAtIso)}
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                {!n.read && (
                  <button
                    type="button"
                    onClick={() => void onMarkRead(n.id)}
                    className="px-2.5 py-1.5 rounded-lg border border-[#dce3dc] text-xs text-[#4c5d53] hover:bg-[#f4f7f4]"
                  >
                    Mark read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!n.read) void onMarkRead(n.id);
                    onNavigateTab(n.targetTab);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#10291a] text-white text-xs font-medium"
                >
                  Open
                </button>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
};
