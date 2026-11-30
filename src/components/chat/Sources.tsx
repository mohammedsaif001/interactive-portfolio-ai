import { searchedLabel } from "@/constants/chat";

/**
 * A collapsed list of the sections searched for a reply. They are what the search found,
 * not proof that each one was used or that the reply is right.
 */
export function Sources({ sources }: { sources: string[] }) {
  return (
    <details className="mt-1 max-w-full px-1 text-[11px] leading-snug text-muted">
      <summary className="select-none font-semibold underline">
        {searchedLabel} ({sources.length})
      </summary>
      <ul className="mt-1 list-disc space-y-0.5 break-words pl-4">
        {sources.map((source) => (
          <li key={source}>{source}</li>
        ))}
      </ul>
    </details>
  );
}
