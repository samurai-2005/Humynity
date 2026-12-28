"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { MessageSquare, Send } from "lucide-react";
import { ROLE_LABELS, type WorkplaceRole } from "@/components/workplace/types";
import { createClient } from "@/lib/supabase/client";

const MAX_MESSAGE_LENGTH = 2000;

interface ChatMessage {
  id: string;
  senderRole: WorkplaceRole;
  body: string;
  sentAt: string;
}

type ConnectionState = "connecting" | "connected" | "error";

interface WorkplaceChatPanelProps {
  gigId: string;
  currentRole: WorkplaceRole;
}

function isChatMessage(value: unknown): value is ChatMessage {
  const msg = value as Partial<ChatMessage> | null;
  return (
    typeof msg?.id === "string" &&
    typeof msg.body === "string" &&
    typeof msg.sentAt === "string" &&
    (msg.senderRole === "client" || msg.senderRole === "specialist")
  );
}

function formatTime(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" });
}

/**
 * Live chat between the gig's client and specialist over Supabase Realtime.
 * Messages are not stored, so sending is only possible while the other side is present.
 */
export function WorkplaceChatPanel({ gigId, currentRole }: WorkplaceChatPanelProps) {
  const supabase = useMemo(() => createClient(), []);
  const channelRef = useRef<RealtimeChannel | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [connection, setConnection] = useState<ConnectionState>("connecting");
  const [otherPresent, setOtherPresent] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);

  const otherRole: WorkplaceRole = currentRole === "client" ? "specialist" : "client";
  const otherLabel = ROLE_LABELS[otherRole].toLowerCase();

  useEffect(() => {
    let isMounted = true;
    const channel = supabase.channel(`workspace_chat_${gigId}`, {
      config: { broadcast: { ack: true }, presence: { key: currentRole } },
    });
    channelRef.current = channel;

    channel
      .on("broadcast", { event: "message" }, ({ payload }) => {
        if (isMounted && isChatMessage(payload)) {
          setMessages((prev) => [...prev, payload]);
        }
      })
      .on("presence", { event: "sync" }, () => {
        if (isMounted) setOtherPresent(otherRole in channel.presenceState());
      })
      .subscribe((status) => {
        if (!isMounted) return;
        if (status === "SUBSCRIBED") {
          setConnection("connected");
          channel.track({});
        } else {
          setConnection("error");
          setOtherPresent(false);
        }
      });

    return () => {
      isMounted = false;
      channelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [supabase, gigId, currentRole, otherRole]);

  // Scroll only the message list, so a new message never moves the whole page.
  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages.length]);

  const canSend = connection === "connected" && otherPresent && !sending;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = draft.trim();
    const channel = channelRef.current;
    if (!body || !channel || !canSend) return;

    const message: ChatMessage = {
      id: crypto.randomUUID(),
      senderRole: currentRole,
      body,
      sentAt: new Date().toISOString(),
    };

    setSending(true);
    setSendError(null);
    try {
      const result = await channel.send({ type: "broadcast", event: "message", payload: message });
      if (result !== "ok") throw new Error(`Broadcast ${result}`);
      setMessages((prev) => [...prev, message]);
      setDraft("");
    } catch (err) {
      console.error("[Workplace Chat] Send error:", err);
      setSendError("Message not sent. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const statusLabel =
    connection === "connecting"
      ? "Connecting..."
      : connection === "error"
      ? "Reconnecting..."
      : otherPresent
      ? `${ROLE_LABELS[otherRole]} is here`
      : `${ROLE_LABELS[otherRole]} is away`;

  return (
    <section className="rounded-panel bg-white border-[1.5px] border-[#0A0A0A] overflow-hidden flex flex-col min-h-[380px]">
      <div className="px-5 py-3.5 border-b border-[#0A0A0A] flex items-center justify-between gap-2 bg-[#0A0A0A]/[0.02]">
        <div className="flex items-center gap-2">
          <MessageSquare className="w-4 h-4 text-[#EC008C]" />
          <h2 className="font-serif text-lg font-bold">Workplace Chat</h2>
        </div>
        <span
          role="status"
          className={`px-2.5 py-0.5 rounded-pill border border-[#0A0A0A] text-[10px] font-bold ${
            connection === "connected" && otherPresent ? "bg-[#FFF200]" : "bg-white"
          }`}
        >
          {statusLabel}
        </span>
      </div>

      <div
        ref={listRef}
        aria-live="polite"
        className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 max-h-[360px]"
      >
        <p className="mx-auto max-w-md px-3.5 py-2 rounded-[13px] border border-[#0A0A0A]/20 bg-[#FFF200]/30 text-[11px] font-semibold text-center text-[#0A0A0A]/80">
          Live chat only: messages aren&apos;t saved and disappear when you leave or refresh this page.
        </p>

        {messages.map((msg) => {
          const isSelf = msg.senderRole === currentRole;
          return (
            <div
              key={msg.id}
              className={`flex flex-col gap-1 max-w-[85%] ${
                isSelf ? "ml-auto items-end" : "mr-auto items-start"
              }`}
            >
              <div className="flex items-center gap-2 text-[10px] text-[#0A0A0A]/60 font-mono">
                <span className="font-bold text-[#0A0A0A] font-sans">
                  {isSelf ? "You" : ROLE_LABELS[msg.senderRole]}
                </span>
                <span>{formatTime(msg.sentAt)}</span>
              </div>
              <div
                className={`px-4 py-2.5 rounded-[16px] border-[1.5px] border-[#0A0A0A] text-xs leading-relaxed text-[#0A0A0A] whitespace-pre-wrap break-words max-w-full ${
                  isSelf ? "bg-[#00AEEF]" : "bg-white"
                }`}
              >
                {msg.body}
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={handleSubmit} className="p-4 space-y-2 border-t border-[#0A0A0A]/10">
        {sendError && (
          <p role="alert" className="text-[11px] font-semibold text-[#EC008C]">
            {sendError}
          </p>
        )}
        <div className="flex items-center gap-2">
          <input
            type="text"
            aria-label="Message"
            value={draft}
            maxLength={MAX_MESSAGE_LENGTH}
            onChange={(e) => setDraft(e.target.value)}
            placeholder={
              otherPresent
                ? `Message the ${otherLabel}...`
                : `You can send messages when the ${otherLabel} is here`
            }
            className="flex-1 min-w-0 h-11 px-4 rounded-pill border-[1.5px] border-[#0A0A0A] text-xs bg-white placeholder:text-[#0A0A0A]/45"
          />
          <button
            type="submit"
            disabled={!canSend || !draft.trim()}
            className="btn-tactile h-11 px-5 rounded-pill border-[1.5px] border-[#0A0A0A] bg-[#0A0A0A] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Send className="w-3.5 h-3.5" />
            Send
          </button>
        </div>
      </form>
    </section>
  );
}
