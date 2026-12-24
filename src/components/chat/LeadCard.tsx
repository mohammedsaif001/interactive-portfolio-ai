import { leadCard } from "@/constants/chat";

/**
 * An offer just above the typing box. It is outside the scrolling messages, so it is seen however
 * long the reply is, and it is not a popup, so it never blocks the chat.
 */
export function LeadCard({ onAccept, onDismiss }: { onAccept: () => void; onDismiss: () => void }) {
  return (
    <aside aria-label={leadCard.title} className="border-t-2 border-ink bg-sun px-3 py-2 text-xs leading-snug">
      <p>
        <strong className="text-sm">{leadCard.title}</strong> {leadCard.text}
      </p>
      <div className="mt-1.5 flex flex-wrap items-center gap-3">
        <button type="button" onClick={onAccept} className="rounded-full border-2 border-ink bg-card px-3 py-0.5 font-bold">
          {leadCard.accept}
        </button>
        <button type="button" onClick={onDismiss} className="font-semibold underline">
          {leadCard.dismiss}
        </button>
      </div>
    </aside>
  );
}
