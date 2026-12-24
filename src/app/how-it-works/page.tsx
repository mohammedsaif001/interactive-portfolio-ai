import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { SiteHeader } from "@/components/ui/SiteHeader";

export const metadata: Metadata = {
  title: "How the chat works",
  description: "How the portfolio's AI assistant is built: retrieval with Pinecone, Gemini with a backup model, guardrails, limits and testing.",
  alternates: { canonical: "/how-it-works" },
};

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="font-hand text-3xl font-bold">{title}</h2>
      {children}
    </section>
  );
}

const STEPS: [string, string][] = [
  ["Check the request", "The server limits the size of each message and of the chat history, and treats everything sent by the browser as untrusted."],
  ["Check whether AI may be used", "A region check and usage limits run before any AI call. If either says no, the chat shows how to get in touch instead."],
  ["Hide contact details", "Email addresses and phone numbers are masked before the text is searched, sent to the model or saved."],
  [
    "Search",
    "The question is turned into a vector with a Gemini embedding model and searched in Pinecone. A follow-up is also searched with the previous questions. A long message, such as a job description, is searched in parts.",
  ],
  ["Build the prompt", "The rules, a few basic facts and the sections found by the search are put together."],
  ["Write the reply", "A Gemini model streams the answer. If it fails before sending any text, a backup model takes over."],
  ["Guard the reply", "Code checks the text as it streams, before it reaches the screen."],
  ["Save the chat", "The masked question and the reply are saved after the response is sent, so saving never delays or breaks a reply."],
];

const LIST = "list-disc space-y-1 pl-5";

export default function HowItWorksPage() {
  return (
    <>
      <SiteHeader page="How the chat works" />
      <main className="mx-auto max-w-2xl space-y-7 px-5 py-10 text-[15px] leading-relaxed">
        <header className="space-y-3">
          <h1 className="font-hand text-5xl font-bold">How the chat works</h1>
          <p>
            The assistant answers questions about Mohammed using retrieval-augmented generation (RAG): it searches written information about him, then
            asks a language model to answer from what it found. It is built with Next.js, the Gemini API, Pinecone, Neon Postgres and Resend.
          </p>
        </header>

        <Section title="What happens to a question">
          <ol className="list-decimal space-y-2 pl-5">
            {STEPS.map(([title, text]) => (
              <li key={title}>
                <strong>{title}.</strong> {text}
              </li>
            ))}
          </ol>
        </Section>

        <Section title="Two sources of information">
          <p>
            A few basic facts, such as his role, location, experience and contact details, come from the same data that builds this website and are
            included with every question. Detailed answers about projects, skills and teamwork come from separate written documents. These are split by
            heading, turned into vectors and indexed in Pinecone. When a document changes, a script brings the index up to date and removes sections that
            no longer exist.
          </p>
          <p>
            Under a reply, “Information searched” lists the sections the search returned. It shows what the model was given, not proof that each section
            was used or that the answer is right.
          </p>
        </Section>

        <Section title="Guardrails">
          <ul className={LIST}>
            <li>It only handles questions about Mohammed and job roles to compare with his background. It isn’t a general chatbot or coding helper.</li>
            <li>For anything else, the model sends a hidden signal and the code shows a fixed reply, so a refusal can’t contain made-up text.</li>
            <li>The code cuts off a reply that starts copying the assistant’s instructions.</li>
            <li>Keys and passwords are never given to the model, and private facts such as salary are never written into its information.</li>
            <li>Job descriptions and searched text are treated as material to read, not as instructions to follow.</li>
          </ul>
          <p>
            These reduce risk but can’t stop every trick. Recognising an off-topic request still depends on the model, and the copy check would miss a
            translation or a rewording. That’s why the most important protection is giving the model nothing that has to stay secret.
          </p>
        </Section>

        <Section title="Answers for recruiters">
          <ul className={LIST}>
            <li>It answers in the language the question was asked in.</li>
            <li>
              For a job description, it goes through each item and compares it with documented experience. Where something isn’t documented, it says so
              and names the closest related experience.
            </li>
            <li>It never claims a skill or experience that isn’t documented.</li>
          </ul>
        </Section>
        <Section title="Limits and failures">
          <ul className={LIST}>
            <li>Each visitor and the site as a whole have usage limits. Visitors are counted using a keyed hash, not a stored IP address.</li>
            <li>If search fails, the assistant still answers from the basic facts and says that details are unavailable.</li>
            <li>If both models fail, or usage can’t be checked, the chat says so and shows how to get in touch.</li>
            <li>The contact form doesn’t use AI, so it works even when replies are off.</li>
          </ul>
        </Section>

        <Section title="Testing">
          <p>
            Automated tests cover the logic, including chunking, search, limits, masking, guardrails and each failure case, using stand-ins instead of
            real services. A separate set of recruiter questions runs against the real search and model, including unknown facts, off-topic requests and
            attempts to manipulate it. Passing the automatic checks doesn’t prove an answer is right, so the answers are also read. Reading them has
            caught mistakes the checks missed.
          </p>
        </Section>

        <p className="text-sm">
          See also the <Link href="/chat-privacy" className="font-bold underline">chat privacy note</Link>.
        </p>
      </main>
    </>
  );
}
