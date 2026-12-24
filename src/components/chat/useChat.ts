"use client";

import { useEffect, useRef, useState } from "react";
import { createId, sendChat, toRequestTurns, type SendOutcome } from "@/lib/assistant/clientChat";
import { MAX_MESSAGE_CHARS } from "@/lib/assistant/config";
import { createTypist } from "@/lib/assistant/reveal";
import type { ChatTurn } from "@/lib/assistant/types";
import { cleanRef } from "@/lib/assistant/validate";

/** `sources` names the sections that were searched for a reply. It is never sent to the server. */
export type ChatMessage = ChatTurn & { time: string; sources?: string[] };

/** A message shown under the conversation. It is never sent to the server. */
export type ChatNotice = Exclude<SendOutcome, { type: "done" } | { type: "too_long" }> | { type: "too_long"; length: number };

const now = () => new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });

// One chat ID and link tag per browser tab. They are only created in the browser, never while
// the page is prerendered. The variable covers browsers that block sessionStorage.
let session: { chatId: string; ref: string } | undefined;

export function tabSession() {
  if (session) return session;
  const fromUrl = cleanRef(new URLSearchParams(window.location.search).get("ref"));
  try {
    const chatId = sessionStorage.getItem("chat-id") || createId();
    const ref = fromUrl || cleanRef(sessionStorage.getItem("chat-ref"));
    sessionStorage.setItem("chat-id", chatId);
    sessionStorage.setItem("chat-ref", ref);
    session = { chatId, ref };
  } catch {
    session = { chatId: createId(), ref: fromUrl };
  }
  return session;
}

export function useChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<ChatNotice | null>(null);
  /** Replies that finished successfully, which decides when the contact card appears. */
  const [answers, setAnswers] = useState(0);
  // The latest values, for use while a reply is still streaming in.
  const history = useRef<ChatMessage[]>([]);
  const sending = useRef(false);
  const abort = useRef<AbortController | null>(null);
  const typing = useRef<ReturnType<typeof createTypist> | null>(null);

  // Captures ?ref= on the first load, before the visitor does anything.
  useEffect(() => {
    tabSession();
    return () => {
      abort.current?.abort();
      typing.current?.stop();
    };
  }, []);

  const update = (next: ChatMessage[]) => {
    history.current = next;
    setMessages(next);
  };

  async function send(raw: string) {
    const text = raw.trim();
    if (!text || sending.current) return;
    if (text.length > MAX_MESSAGE_CHARS) {
      // Nothing is cut: the whole message stays in the box to be shortened.
      setInput(raw);
      setNotice({ type: "too_long", length: text.length });
      return;
    }

    sending.current = true;
    setBusy(true);
    setNotice(null);
    setInput("");
    const asked: ChatMessage[] = [...history.current, { role: "user", text, time: now() }];
    update(asked);

    const time = now();
    // Large blocks of text are revealed smoothly, or at once for visitors who ask for less motion.
    let sources: string[] | undefined;
    const typist = createTypist((visible) => update([...asked, { role: "assistant", text: visible, time, sources }]), {
      instant: () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    });
    typing.current = typist;
    abort.current = new AbortController();
    const outcome = await sendChat(
      { ...tabSession(), messages: toRequestTurns(asked) },
      typist.add,
      { signal: abort.current.signal, onSources: (list) => (sources = list) },
    );
    // The reply counts as finished once all of it is on screen.
    await typist.finish();

    if (outcome.type === "too_long") {
      update(asked.slice(0, -1));
      setInput(raw);
      setNotice({ type: "too_long", length: text.length });
    } else if (outcome.type !== "done") {
      setNotice(outcome);
    } else {
      setAnswers((count) => count + 1);
    }
    sending.current = false;
    setBusy(false);
  }

  /** Asks the last question again, replacing it and any partial reply. */
  function retry() {
    const all = history.current;
    const at = all.map((m) => m.role).lastIndexOf("user");
    if (at < 0 || sending.current) return;
    update(all.slice(0, at));
    void send(all[at].text);
  }

  return { messages, input, setInput, busy, notice, answers, send, retry };
}
