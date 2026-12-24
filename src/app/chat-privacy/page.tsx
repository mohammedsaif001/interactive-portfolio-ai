import type { Metadata } from "next";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/ui/SiteHeader";
import { profile } from "@/constants";

export const metadata: Metadata = {
  title: "Chat privacy",
  description: "What the portfolio chat and contact form store, which services process it, and how to ask for deletion.",
  alternates: { canonical: "/chat-privacy" },
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-hand text-3xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

const LIST = "list-disc space-y-1 pl-5";

export default function ChatPrivacyPage() {
  return (
    <>
      <SiteHeader page="Chat privacy" />
      <main className="mx-auto max-w-2xl space-y-7 px-5 py-10 text-[15px] leading-relaxed">
        <header className="space-y-3">
          <h1 className="font-hand text-5xl font-bold">Chat privacy</h1>
          <p>This note covers the “Ask me anything” chat and the “Get in touch” form on this portfolio.</p>
          <p className="text-sm text-muted">Last updated: 24 December 2026</p>
        </header>

        <Section title="Please don’t share confidential information">
          <p>
            Don’t type confidential, sensitive or personal information into the chat, including other people’s details or material you aren’t allowed to
            share. If you want to be contacted, use the “Get in touch” form. The assistant is an AI and can make mistakes. This chat isn’t meant for
            anyone under 18.
          </p>
        </Section>

        <Section title="What the chat saves">
          <ul className={LIST}>
            <li>Your questions and the assistant’s replies, including anything you paste, such as a job description.</li>
            <li>
              Email addresses and phone numbers typed into the chat are hidden before the text is sent to the AI or saved. This works by recognising
              common formats, so it can miss unusual ones.
            </li>
            <li>A random chat ID, the time, which AI model replied, which sections of the portfolio’s information were searched, and whether the assistant lacked the information.</li>
            <li>
              If the link you opened had a tag (such as <code>?ref=…</code>), the tag is saved. It shows which link was used, not who used it.
            </li>
            <li>Your approximate country and city, estimated from your connection. It may be wrong.</li>
          </ul>
          <p>Your browser also keeps the chat ID, the link tag and whether you closed the contact card, until you close the tab.</p>
        </Section>

        <Section title="Google’s AI">
          <p>
            Replies are written by Google’s Gemini AI. Your chat messages, after the masking above, are sent to Google to prepare your question for search
            and to write the reply. The assistant currently uses Google’s free service. On that service, Google may use what is sent and what is returned
            to improve its products, and human reviewers may read it. See{" "}
            <a href="https://ai.google.dev/gemini-api/terms" target="_blank" rel="noreferrer" className="font-bold underline">
              Google’s Gemini API terms
            </a>
            .
          </p>
          <p>AI replies are turned off for visitors detected in the European Economic Area, Switzerland or the United Kingdom.</p>
        </Section>

        <Section title="The contact form">
          <ul className={LIST}>
            <li>It collects your name and email, plus your phone number, company, role and message if you add them.</li>
            <li>It also saves when you sent it, the link tag and the chat ID, which links your details to your chat on this visit.</li>
            <li>Mohammed uses these details to connect with you about opportunities.</li>
            <li>The form’s contents are never sent to the AI or the search service.</li>
            <li>An alert containing your details is emailed to Mohammed through Resend.</li>
          </ul>
        </Section>

        <Section title="Other services">
          <ul className={LIST}>
            <li>
              <strong>Pinecone</strong> searches the portfolio’s information. It receives a numeric form of your question, made by Google’s AI, rather
              than the text.
            </li>
            <li>
              <strong>Neon</strong> hosts the database that stores chats, contact form details and usage counts.
            </li>
            <li>
              <strong>Vercel</strong> hosts the site. Vercel Analytics and Speed Insights measure visits and page speed.
            </li>
          </ul>
          <p>These services process data under their own terms and may do so outside your country.</p>
        </Section>

        <Section title="Usage limits">
          <p>
            To limit how often the chat and form can be used, a scrambled code (a keyed hash) made from your IP address is stored with a time window and
            a request count. The database doesn’t store your readable IP address.
          </p>
        </Section>

        <Section title="Keeping and deleting your information">
          <p>
            There is no automatic deletion schedule. To ask what is stored about you, or to have it corrected or deleted, email{" "}
            <a href={`mailto:${profile.email}`} className="break-all font-bold underline">
              {profile.email}
            </a>
            . Say when you used the chat or which email address you entered in the form, so the records can be found. Deleting them here doesn’t remove
            copies that another service, such as Google, keeps under its own terms, or the alert email until Mohammed deletes it too.
          </p>
        </Section>
      </main>
    </>
  );
}
