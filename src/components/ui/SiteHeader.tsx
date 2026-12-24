import Link from "next/link";
import { ArrowLeft, Download } from "lucide-react";
import { profile } from "@/constants";
import { DoodleAvatar } from "@/components/ui/DoodleAvatar";
import { ThemeToggle } from "@/lib/theme";

const BUTTON = "flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-xl border-2 border-ink text-sm font-bold shadow-[3px_3px_0_var(--shadow)] max-sm:w-10 sm:px-3";

/** The brand bar for pages outside the portfolio views, such as the chat privacy note. */
export function SiteHeader({ page }: { page: string }) {
  return (
    <header className="sticky top-0 z-30 border-b-2 border-ink bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-4xl items-center gap-2.5 px-4 py-2.5 sm:gap-4">
        <Link href="/" className="flex min-w-0 flex-1 items-center gap-3 pl-1">
          <DoodleAvatar size={40} />
          <span className="min-w-0">
            <span className="glow font-hand block truncate pr-1.5 text-xl font-bold leading-none min-[375px]:text-2xl sm:text-3xl">{profile.name}</span>
            <span className="hidden truncate text-xs text-muted sm:block">
              {profile.role} · {page}
            </span>
          </span>
        </Link>
        <Link href="/" aria-label="Back to the portfolio" className={`${BUTTON} bg-card`}>
          <ArrowLeft size={16} aria-hidden /> <span className="hidden sm:inline">Portfolio</span>
        </Link>
        {/* Left off phones, where there is only room for the name beside the other two buttons. */}
        {profile.resumeHref && (
          <a href={profile.resumeHref} aria-label="Resume" className={`${BUTTON} bg-coral max-sm:hidden`}>
            <Download size={16} aria-hidden /> <span className="hidden sm:inline">Resume</span>
          </a>
        )}
        <ThemeToggle className="shrink-0" />
      </div>
    </header>
  );
}
