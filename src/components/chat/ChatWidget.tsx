"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { MessageCircle, RotateCcw, Send, Sparkles, User, X } from "lucide-react";
import { profile } from "@/constants";
import { DoodleAvatar } from "@/components/ui/DoodleAvatar";
import { LeadCard } from "@/components/chat/LeadCard";
import { LeadForm } from "@/components/chat/LeadForm";
import { Sources } from "@/components/chat/Sources";
import { useChat, type ChatNotice } from "@/components/chat/useChat";
import { emptyLead, showLeadCard } from "@/lib/assistant/clientLead";
import { MAX_MESSAGE_CHARS } from "@/lib/assistant/config";
import { followTarget } from "@/lib/assistant/reveal";
import { chatGreeting, chatInterrupted, chatNetworkError, chatStatus, chatTooLong, chatUnavailable, getInTouch, privacyNotice, suggestedPrompts } from "@/constants/chat";
import { onLeadFormRequest } from "@/lib/leadFormEvent";

type Role = "user" | "assistant";

/** Remembers, for this visit, that the contact card should stay away. */
const CARD_HIDDEN_KEY = "chat-lead-card-hidden";

/** Small round avatar beside each message: the sketch for the assistant, a person glyph for the visitor. */
function ChatAvatar({ role }: { role: Role }) {
  if (role === "user") {
    return (
      <span aria-hidden className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-ink bg-sky shadow-[2px_2px_0_var(--shadow)]">
        <User size={16} strokeWidth={2.4} />
      </span>
    );
  }
  return (
    <span aria-hidden className="relative size-8 shrink-0">
      <span className="absolute inset-0 overflow-hidden rounded-full border-2 border-ink bg-white shadow-[2px_2px_0_var(--shadow)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/mohammed-doodle.webp" alt="" width={32} height={32} className="h-full w-full object-cover" />
      </span>
      <span className="absolute -bottom-1 -right-1 grid size-4 place-items-center rounded-full border-[1.5px] border-ink bg-sun">
        <Sparkles size={9} strokeWidth={2.6} />
      </span>
    </span>
  );
}

function TypingBubble() {
  return (
    <div className="flex items-end gap-2" role="status" aria-label="Assistant is typing">
      <ChatAvatar role="assistant" />
      <div className="flex items-center gap-1.5 rounded-2xl rounded-bl-sm border-2 border-ink bg-card px-4 py-3">
        {[0, 1, 2].map((i) => (
          <motion.span
            key={i}
            className="size-2 rounded-full bg-ink"
            animate={{ y: [0, -4, 0], opacity: [0.4, 1, 0.4] }}
            transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.15, ease: "easeInOut" }}
          />
        ))}
      </div>
    </div>
  );
}

/** What went wrong with the last message, with a way to carry on. */
function Notice({ notice, onRetry }: { notice: ChatNotice; onRetry: () => void }) {
  const text =
    notice.type === "unavailable" ? chatUnavailable[notice.reason]
    : notice.type === "too_long" ? chatTooLong(notice.length, MAX_MESSAGE_CHARS)
    : notice.type === "interrupted" ? chatInterrupted
    : chatNetworkError;
  // Asking again cannot help with a usage limit, a blocked region, paused replies or a long message.
  const canRetry = notice.type === "interrupted" || notice.type === "network" || (notice.type === "unavailable" && notice.reason === "ai");

  return (
    <div role="status" className="ml-10 rounded-xl border-2 border-dashed border-ink bg-card px-3 py-2 text-xs leading-relaxed">
      <p>{text}</p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {notice.type === "unavailable" && (
          <a href={`mailto:${profile.email}`} className="mt-1 break-all font-bold underline">
            {profile.email}
          </a>
        )}
        {canRetry && (
          <button type="button" onClick={onRetry} className="mt-1 flex items-center gap-1 rounded-full border-2 border-ink px-3 py-0.5 font-bold hover:bg-sun">
            <RotateCcw size={12} aria-hidden /> Retry
          </button>
        )}
      </div>
    </div>
  );
}

export function ChatWidget() {
  const [open, setOpen] = useState(false);
  const { messages, input, setInput, busy, notice, answers, send, retry } = useChat();
  const [view, setView] = useState<"chat" | "form">("chat");
  const [lead, setLead] = useState(emptyLead);
  const [cardHidden, setCardHidden] = useState(false);

  // Read after the first render, because the server has no sessionStorage.
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      if (sessionStorage.getItem(CARD_HIDDEN_KEY)) setCardHidden(true);
    } catch {
      // Storage is blocked, so the choice lasts only until the page is reloaded.
    }
  }, []);

  const hideCard = () => {
    setCardHidden(true);
    try {
      sessionStorage.setItem(CARD_HIDDEN_KEY, "1");
    } catch {
      // As above.
    }
  };
  const cardShown = !notice && showLeadCard({ answers, hidden: cardHidden });
  const logRef = useRef<HTMLDivElement>(null);
  // Whether the conversation moves by itself as a reply grows. Scrolling by hand turns it off.
  const following = useRef(true);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  // The greeting is only for show: it is never sent to the assistant.
  const shown: { role: Role; text: string; time: string; sources?: string[] }[] = [
    { role: "assistant", text: chatGreeting(profile.name.split(" ")[0]), time: "" },
    ...messages,
  ];
  // The typing dots stay until the first piece of the reply arrives.
  const waiting = busy && shown[shown.length - 1].role === "user";

  // Scroll only the message list. scrollIntoView would also scroll the panel around it (it is overflow-hidden),
  // which pushed the header and messages out of view on phones and left a blank sheet.
  useEffect(() => {
    const log = logRef.current;
    if (!log) return;
    const bottom = log.scrollHeight - log.clientHeight;
    // A new question, or a notice that needs attention: glide to the end and follow what comes next.
    if (notice || messages.at(-1)?.role !== "assistant") {
      following.current = true;
      log.scrollTo({ top: bottom, behavior: "smooth" });
      return;
    }
    if (!following.current) return;
    // While a reply grows, small instant steps look smoother than restarting a gliding scroll.
    const reply = log.querySelector("[data-latest-reply]");
    const replyTop = reply ? reply.getBoundingClientRect().top - log.getBoundingClientRect().top + log.scrollTop : null;
    log.scrollTop = followTarget(bottom, replyTop);
    // cardShown is here because the card takes room from the message list when it appears.
  }, [messages, busy, notice, open, view, cardShown]);

  const stopFollowing = () => {
    following.current = false;
  };

  // The box grows with its content, up to a limit, so a pasted job description can be read and edited.
  useEffect(() => {
    const box = inputRef.current;
    if (!box) return;
    box.style.height = "auto";
    // The extra 4px is the top and bottom border.
    box.style.height = `${Math.min(box.scrollHeight + 4, 128)}px`;
  }, [input, open, view]);

  // Keep the cursor in the box on desktop (not on phones, where it would pop the keyboard up).
  useEffect(() => {
    if (open && !window.matchMedia("(max-width: 639px)").matches) inputRef.current?.focus();
  }, [open, busy, view]);

  // The "Get in touch" button in the contact section opens the chat straight to the form.
  useEffect(
    () =>
      onLeadFormRequest(() => {
        setView("form");
        setOpen(true);
      }),
    [],
  );

  // While the chat is open: Escape closes it, and on a phone the page behind it stops scrolling.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    const phone = window.matchMedia("(max-width: 639px)").matches;
    const html = document.documentElement;
    const prevOverflow = html.style.overflow;
    if (phone) html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prevOverflow;
    };
  }, [open]);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    void send(input);
  };

  // Enter sends, as before. Shift+Enter adds a line. Enter that only finishes typing a word (IME) is ignored.
  const onInputKey = (e: ReactKeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key !== "Enter" || e.shiftKey || e.nativeEvent.isComposing) return;
    e.preventDefault();
    if (!busy) void send(input);
  };

  return (
    <>
      {/* Phones only: dim and blur the page so the chat reads as its own layer. Tap it to close. */}
      {open && <div aria-hidden onClick={() => setOpen(false)} className="fixed inset-0 z-40 bg-black/55 backdrop-blur-[3px] sm:hidden" />}

    <div className="fixed bottom-4 right-4 z-50">
      {open && (
        <motion.section
          initial={{ y: 28, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          role="dialog"
          aria-label="Ask about me"
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          // phone: a bottom sheet across the full width; sm and up: the small floating panel
          className="mb-3 flex h-[min(520px,70dvh)] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border-2 border-ink bg-card shadow-[5px_5px_0_var(--shadow)] max-sm:fixed max-sm:inset-x-0 max-sm:bottom-0 max-sm:mb-0 max-sm:h-[82dvh] max-sm:w-auto max-sm:rounded-b-none max-sm:rounded-t-3xl max-sm:border-x-0 max-sm:border-b-0 max-sm:shadow-[0_-6px_0_var(--shadow)]"
        >
          <header className="flex items-center justify-between border-b-2 border-ink bg-sun px-4 py-2.5">
            <div className="flex items-center gap-2.5">
              <DoodleAvatar size={38} />
              <div>
                <p className="font-hand text-2xl font-bold leading-none">Ask about {profile.name.split(" ")[0]}</p>
                <p className="flex items-center gap-1.5 text-[11px]">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-mint opacity-70" />
                    <span className="relative inline-flex size-2 rounded-full border border-ink bg-mint" />
                  </span>
                  {chatStatus}
                </p>
              </div>
            </div>
            <button onClick={() => setOpen(false)} aria-label="Close chat" className="rounded-md p-1 hover:bg-ink/10">
              <X size={18} aria-hidden />
            </button>
          </header>

          {view === "form" ? (
            <LeadForm fields={lead} onChange={setLead} onSent={() => { hideCard(); setLead(emptyLead); }} onBack={() => setView("chat")} />
          ) : (
          <>
          <div ref={logRef} onWheel={stopFollowing} onTouchMove={stopFollowing} onPointerDown={stopFollowing} onKeyDown={stopFollowing} className="flex-1 space-y-4 overflow-y-auto overflow-x-hidden bg-[radial-gradient(color-mix(in_srgb,var(--ink)_16%,transparent)_0.8px,transparent_0.8px)] [background-size:16px_16px] bg-fixed p-4" role="log" aria-live="polite" aria-label="Conversation" aria-busy={busy}>
            {shown.map((m, i) => {
              const user = m.role === "user";
              return (
                <motion.div
                  key={i}
                  data-latest-reply={!user && i === shown.length - 1 ? "" : undefined}
                  initial={{ opacity: 0, y: 10, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                  className={`flex items-end gap-2 ${user ? "flex-row-reverse" : ""}`}
                >
                  <ChatAvatar role={m.role} />
                  <div className={`flex min-w-0 max-w-[80%] flex-col ${user ? "items-end" : "items-start"}`}>
                    <p
                      className={`max-w-full whitespace-pre-line [overflow-wrap:anywhere] rounded-2xl border-2 border-ink px-3 py-2 text-sm leading-relaxed ${
                        user ? "rounded-br-sm bg-sky" : "rounded-bl-sm bg-card"
                      }`}
                    >
                      {m.text.trim()}
                    </p>
                    <span className="mt-1 px-1 text-[10px] text-muted">
                      <span className="sr-only">{user ? "You said, " : "Reply, "}</span>
                      {user ? "You" : "AI assistant"}{m.time && ` · ${m.time}`}
                    </span>
                    {m.sources && m.sources.length > 0 && <Sources sources={m.sources} />}
                  </div>
                </motion.div>
              );
            })}
            {waiting && <TypingBubble />}
            {notice && <Notice notice={notice} onRetry={retry} />}
            {/* chips stay available after every bot reply, so a visitor is never left at a dead end */}
            {!busy && (
              <div className="flex flex-wrap gap-2 pl-10 pt-1">
                {suggestedPrompts.map((p) => (
                  <button
                    key={p}
                    onClick={() => void send(p)}
                    className="rounded-full border-2 border-ink bg-card px-3 py-1 text-xs font-semibold hover:bg-sun"
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* It stays while the next reply is written, so the messages do not jump each time. */}
          {cardShown && <LeadCard onAccept={() => setView("form")} onDismiss={hideCard} />}

          <form onSubmit={onSubmit} className="flex items-end gap-2 border-t-2 border-ink bg-card p-3">
            {/* No maxLength: it would cut a pasted message without saying so. */}
            <textarea
              ref={inputRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={onInputKey}
              rows={1}
              placeholder="Ask anything…"
              aria-label="Your question"
              className="min-h-11 min-w-0 flex-1 resize-none rounded-3xl border-2 border-ink bg-card px-4 py-2.5 text-sm leading-5 outline-none focus:bg-sun/30"
            />
            <button type="submit" aria-label="Send" disabled={!input.trim() || busy} className="grid size-11 shrink-0 place-items-center rounded-full border-2 border-ink bg-coral shadow-[2px_2px_0_var(--shadow)] transition enabled:hover:-translate-y-0.5 disabled:opacity-50">
              <Send size={16} aria-hidden />
            </button>
          </form>
          </>
          )}
          <p className="border-t-2 border-ink bg-card px-3 py-1.5 text-[11px] leading-snug text-muted">
            {view === "chat" && (
              <>
                <button type="button" onClick={() => setView("form")} className="font-bold text-ink underline">
                  {getInTouch}
                </button>
                {" · "}
              </>
            )}
            {privacyNotice}{" "}
            {/* A new tab, so that reading it does not end the chat. */}
            <Link href="/chat-privacy" target="_blank" className="font-bold text-ink underline">
              Privacy<span className="sr-only"> (opens in a new tab)</span>
            </Link>
            {" · "}
            <Link href="/how-it-works" target="_blank" className="font-bold text-ink underline">
              How this works<span className="sr-only"> (opens in a new tab)</span>
            </Link>
          </p>
        </motion.section>
      )}

      <button
        onClick={() => {
          following.current = true;
          setOpen((o) => !o);
        }}
        aria-label={open ? "Close chat" : "Ask me anything"}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={`ml-auto flex items-center gap-2 rounded-full border-2 border-ink bg-coral p-3 font-bold shadow-[4px_4px_0_var(--shadow)] sm:px-4 transition hover:-translate-y-0.5 ${open ? "max-sm:hidden" : ""}`}
      >
        <MessageCircle size={20} aria-hidden />
        <span className="font-hand hidden text-xl leading-none sm:inline">Ask me anything</span>
      </button>
    </div>
    </>
  );
}
