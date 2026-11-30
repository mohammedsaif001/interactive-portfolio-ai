"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { ArrowLeft } from "lucide-react";
import { profile } from "@/constants";
import { leadForm } from "@/constants/chat";
import { sendLead, type LeadFields, type LeadOutcome } from "@/lib/assistant/clientLead";
import { LEAD_LIMITS } from "@/lib/assistant/validate";
import { tabSession } from "@/components/chat/useChat";

type FieldName = keyof typeof LEAD_LIMITS;

const FIELDS: { name: Exclude<FieldName, "message">; label: string; type: string; autoComplete: string; required?: boolean }[] = [
  { name: "name", label: "Name", type: "text", autoComplete: "name", required: true },
  { name: "email", label: "Email", type: "email", autoComplete: "email", required: true },
  { name: "phone", label: "Phone", type: "tel", autoComplete: "tel" },
  { name: "company", label: "Company", type: "text", autoComplete: "organization" },
  { name: "role", label: "Role you're hiring for", type: "text", autoComplete: "off" },
];

const INPUT = "w-full rounded-lg border-2 border-ink bg-card px-3 py-1.5 text-base outline-none focus:bg-sun/30 sm:text-sm";

type Props = {
  /** Held by the chat widget, so that typed entries survive an error or a look back at the chat. */
  fields: LeadFields;
  onChange: (fields: LeadFields) => void;
  onSent: () => void;
  onBack: () => void;
};

export function LeadForm({ fields, onChange, onSent, onBack }: Props) {
  const id = useId();
  const [sending, setSending] = useState(false);
  const [outcome, setOutcome] = useState<LeadOutcome["type"] | null>(null);
  const first = useRef<HTMLInputElement>(null);
  const done = useRef<HTMLDivElement>(null);
  const messageTooLong = fields.message.length > LEAD_LIMITS.message;

  // Not on phones, where it would open the keyboard before the visitor can read the form.
  useEffect(() => {
    if (!window.matchMedia("(max-width: 639px)").matches) first.current?.focus();
  }, []);
  useEffect(() => {
    if (outcome === "sent") done.current?.focus();
  }, [outcome]);

  const set = (name: keyof LeadFields, value: string) => onChange({ ...fields, [name]: value });

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (sending || messageTooLong) return;
    setSending(true);
    setOutcome(null);
    const result = await sendLead({ ...fields, ...tabSession() });
    setSending(false);
    setOutcome(result.type);
    if (result.type === "sent") onSent();
  }

  const back = (
    <button type="button" onClick={onBack} className="flex items-center gap-1 text-xs font-bold underline">
      <ArrowLeft size={14} aria-hidden /> {leadForm.back}
    </button>
  );

  if (outcome === "sent") {
    return (
      <div ref={done} tabIndex={-1} role="status" className="flex-1 space-y-3 overflow-y-auto p-4 text-sm outline-none">
        <p className="font-hand text-2xl font-bold">{leadForm.sentTitle}</p>
        <p>{leadForm.sentText}</p>
        {back}
      </div>
    );
  }

  return (
    <form onSubmit={submit} aria-labelledby={`${id}-title`} className="flex-1 space-y-2.5 overflow-y-auto p-4">
      {back}
      <h2 id={`${id}-title`} className="font-hand text-2xl font-bold leading-none">
        {leadForm.title}
      </h2>
      {FIELDS.map((field, i) => (
        <div key={field.name}>
          <label htmlFor={`${id}-${field.name}`} className="mb-0.5 block text-xs font-bold">
            {field.label}
            {!field.required && <span className="font-normal text-muted"> (optional)</span>}
          </label>
          <input
            ref={i === 0 ? first : undefined}
            id={`${id}-${field.name}`}
            name={field.name}
            type={field.type}
            autoComplete={field.autoComplete}
            required={field.required}
            maxLength={LEAD_LIMITS[field.name]}
            value={fields[field.name]}
            onChange={(e) => set(field.name, e.target.value)}
            className={INPUT}
          />
        </div>
      ))}
      <div>
        <label htmlFor={`${id}-message`} className="mb-0.5 block text-xs font-bold">
          Message <span className="font-normal text-muted">(optional)</span>
        </label>
        {/* No maxLength: it would cut a pasted message without saying so. */}
        <textarea
          id={`${id}-message`}
          name="message"
          rows={3}
          value={fields.message}
          onChange={(e) => set("message", e.target.value)}
          aria-invalid={messageTooLong}
          aria-describedby={messageTooLong ? `${id}-too-long` : undefined}
          className={`${INPUT} resize-y`}
        />
        {messageTooLong && (
          <p id={`${id}-too-long`} role="alert" className="text-xs font-bold">
            {leadForm.messageTooLong(LEAD_LIMITS.message)}
          </p>
        )}
      </div>

      {/* The spam trap: off screen, out of the tab order, hidden from screen readers and not for autofill. */}
      <div aria-hidden="true" className="absolute -left-[9999px] size-px overflow-hidden">
        <input
          type="text"
          name="contact_extra"
          tabIndex={-1}
          autoComplete="off"
          data-1p-ignore
          data-lpignore="true"
          value={fields.website}
          onChange={(e) => set("website", e.target.value)}
        />
      </div>

      {outcome && (
        <p role="alert" className="rounded-xl border-2 border-dashed border-ink px-3 py-2 text-xs leading-relaxed">
          {leadForm.errors[outcome]}{" "}
          {outcome !== "invalid" && (
            <a href={`mailto:${profile.email}`} className="break-all font-bold underline">
              {profile.email}
            </a>
          )}
        </p>
      )}

      <div className="flex items-center gap-3 pt-1">
        <p id={`${id}-consent`} className="min-w-0 flex-1 text-[11px] leading-snug text-muted">
          {leadForm.consent}
        </p>
        <button
          type="submit"
          disabled={sending || messageTooLong}
          aria-describedby={`${id}-consent`}
          className="shrink-0 rounded-full border-2 border-ink bg-coral px-4 py-1.5 text-sm font-bold shadow-[2px_2px_0_var(--shadow)] disabled:opacity-50"
        >
          {sending ? leadForm.sending : leadForm.send}
        </button>
      </div>
    </form>
  );
}
