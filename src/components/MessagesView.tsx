import React, { useEffect, useRef, useState } from 'react';
import { Send, Smile, ShieldAlert, Ban } from 'lucide-react';
import { QUICK_EMOJIS } from '../data/catalog';
import {
  markDirectMessageRead,
  pairDocId,
  sendDirectMessage,
  subscribeConversation,
} from '../services/firestoreService';
import { DirectMessage, UserProfile } from '../types/vikku';
import { AvatarSvg } from './AvatarSvg';

interface MessagesViewProps {
  me: UserProfile;
  friendProfiles: UserProfile[];
  selectedFriendUid: string | null;
  blockedUsers: string[];
  onSelectFriend: (uid: string) => void;
  onToggleBlock: (uid: string) => void;
  onReportUser: (uid: string, username: string) => void;
}

function formatMsgTime(createdAt: unknown): string {
  if (!createdAt) return 'Now';
  const ms =
    typeof (createdAt as { toMillis?: () => number })?.toMillis === 'function'
      ? (createdAt as { toMillis: () => number }).toMillis()
      : typeof createdAt === 'number'
        ? createdAt
        : Date.now();
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  me,
  friendProfiles,
  selectedFriendUid,
  blockedUsers,
  onSelectFriend,
  onToggleBlock,
  onReportUser,
}) => {
  const activeUid = selectedFriendUid || friendProfiles[0]?.uid || null;
  const activeFriend = friendProfiles.find((f) => f.uid === activeUid) || null;
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [showEmojis, setShowEmojis] = useState(false);
  const [sending, setSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!activeUid) {
      setMessages([]);
      return;
    }
    const unsub = subscribeConversation(me.uid, activeUid, (msgs) => {
      setMessages(msgs);
      const convId = pairDocId(me.uid, activeUid);
      msgs.forEach((m) => {
        if (m.recipientUid === me.uid && !m.read) {
          markDirectMessageRead(convId, m.id);
        }
      });
    });
    return () => unsub();
  }, [me.uid, activeUid]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  const isBlocked = activeFriend ? blockedUsers.includes(activeFriend.uid) : false;

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeFriend || !draft.trim() || isBlocked) return;
    setSending(true);
    try {
      await sendDirectMessage(me, activeFriend.uid, draft);
      setDraft('');
      setShowEmojis(false);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="h-[calc(100vh-11rem)] lg:h-[calc(100vh-6rem)] flex flex-col lg:flex-row rounded-2xl bg-[#131728] border border-white/10 overflow-hidden">
      {/* Friends Thread List */}
      <aside className="lg:w-72 border-b lg:border-b-0 lg:border-r border-white/10 flex flex-col shrink-0">
        <div className="p-4 border-b border-white/10">
          <h1 className="text-base font-bold font-display text-white">Direct Messages</h1>
        </div>
        <div className="flex lg:flex-col overflow-x-auto lg:overflow-y-auto p-2 gap-1.5">
          {friendProfiles.length === 0 ? (
            <p className="text-xs text-slate-400 p-3">Add friends first to start messaging.</p>
          ) : (
            friendProfiles.map((f) => {
              const isSelected = f.uid === activeUid;
              return (
                <button
                  key={f.uid}
                  type="button"
                  onClick={() => onSelectFriend(f.uid)}
                  className={`min-h-[52px] px-3 py-2 rounded-xl flex items-center gap-3 text-left transition-colors shrink-0 ${
                    isSelected ? 'bg-violet-600/20 border border-violet-500/40' : 'hover:bg-white/5 border border-transparent'
                  }`}
                >
                  <AvatarSvg config={f.avatarConfig} size={36} />
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">{f.username}</div>
                    <div className="text-xs text-slate-400 font-mono-nums">{f.vikkuId}</div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </aside>

      {/* Active Conversation */}
      <div className="flex-1 flex flex-col min-h-0">
        {!activeFriend ? (
          <div className="flex-1 flex items-center justify-center p-6 text-center text-sm text-slate-400">
            Select a friend to view chat history and send messages.
          </div>
        ) : (
          <>
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AvatarSvg config={activeFriend.avatarConfig} size={40} />
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{activeFriend.username}</div>
                  <div className="text-xs text-slate-400 font-mono-nums">{activeFriend.vikkuId}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onToggleBlock(activeFriend.uid)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-slate-300 inline-flex items-center gap-1.5"
                >
                  <Ban className="w-3.5 h-3.5" />
                  {isBlocked ? 'Unblock' : 'Block'}
                </button>
                <button
                  type="button"
                  onClick={() => onReportUser(activeFriend.uid, activeFriend.username)}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-white/5 hover:bg-rose-500/20 text-xs text-slate-300 hover:text-rose-300 inline-flex items-center gap-1.5"
                >
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Report
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {messages.length === 0 && (
                <p className="text-center text-xs text-slate-500 py-8">
                  No messages yet. Say hello to {activeFriend.username}!
                </p>
              )}
              {messages.map((m) => {
                const mine = m.senderUid === me.uid;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <div
                      className={`max-w-[78%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                        mine
                          ? 'bg-violet-600 text-white rounded-br-sm'
                          : 'bg-[#0B0D17] border border-white/10 text-slate-100 rounded-bl-sm'
                      }`}
                    >
                      {m.text}
                    </div>
                    <span className="text-[11px] text-slate-500 mt-1 px-1">
                      {formatMsgTime(m.createdAt)}
                    </span>
                  </div>
                );
              })}
              <div ref={bottomRef} />
            </div>

            {isBlocked ? (
              <div className="p-4 border-t border-white/10 text-center text-xs text-rose-300">
                You have blocked {activeFriend.username}. Unblock them to resume messaging.
              </div>
            ) : (
              <form onSubmit={handleSend} className="p-3.5 border-t border-white/10 space-y-2">
                {showEmojis && (
                  <div className="flex flex-wrap gap-1.5 p-2 rounded-xl bg-[#0B0D17] border border-white/10">
                    {QUICK_EMOJIS.map((em) => (
                      <button
                        key={em}
                        type="button"
                        onClick={() => setDraft((d) => `${d}${em}`)}
                        className="w-9 h-9 rounded-lg hover:bg-white/10 text-lg flex items-center justify-center"
                      >
                        {em}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowEmojis((s) => !s)}
                    aria-label="Toggle emoji picker"
                    className="min-h-[44px] min-w-[44px] rounded-xl bg-[#0B0D17] border border-white/10 text-slate-300 hover:text-white inline-flex items-center justify-center shrink-0"
                  >
                    <Smile className="w-4 h-4" />
                  </button>
                  <input
                    type="text"
                    maxLength={600}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={`Message ${activeFriend.username}...`}
                    className="flex-1 min-h-[44px] px-4 rounded-xl bg-[#0B0D17] border border-white/10 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-violet-500"
                  />
                  <button
                    type="submit"
                    disabled={sending || !draft.trim()}
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white text-sm font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Send className="w-4 h-4" />
                    Send
                  </button>
                </div>
              </form>
            )}
          </>
        )}
      </div>
    </div>
  );
};
