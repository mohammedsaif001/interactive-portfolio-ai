# Portfolio chat assistant: design

Date: 2026-11-29
Status: awaiting review

## 1. Goal

Replace the keyword stub in `src/lib/mockAgent.ts` with an assistant that handles a full HR and technical interview about Mohammed: basics, experience, projects and their difficulties, technical questions, leadership, behavioural and HR questions, and logistics.

Three aims:

1. A reliable assistant for recruiters.
2. Learning RAG with Pinecone.
3. A visible showcase of GenAI engineering.

Mohammed also tests it by playing the recruiter in the same public chat.

## 2. Decisions

| Topic | Decision |
|---|---|
| Hosting | Vercel (serves `www.imohdsaif.in`). The Azure packaging script is left unchanged. |
| Model provider | Google Gemini API, free tier, with a backup model. |
| Knowledge | Basic facts come from `src/constants` and are always in the prompt. Detailed answers come from RAG with Pinecone, from stage 1. |
| Database | Neon Postgres for chats, messages, leads and usage counts. |
| Email alerts | Resend, free plan. |
| Europe | While on the free tier, AI replies are off for visitors detected in the EEA, Switzerland or UK. The contact form still works. Google's terms effective 23 March 2026 require paid services for apps available to users there. Location detection can be wrong, so this does not guarantee compliance. |
| Practice mode and sign-in | None. There is one public chat. |
| Lead capture | Optional form. The chat is never blocked behind it. |
| Data deletion | No scheduled deletion. Records stay until Mohammed deletes them, including on request. |
| Analytics | Keep the existing Vercel Analytics. No Google Analytics. |

## 3. Request flow

`Chat widget → /api/chat → validate → usage limit → mask contact details → embed question → search Pinecone → add basic facts → build prompt → Gemini → streamed reply → save log`

Units, each testable on its own:

| Unit | Purpose |
|---|---|
| Basic facts builder | Selects the approved basic fields from `src/constants` for the prompt. |
| Index script | Splits the knowledge documents into chunks, embeds them and updates Pinecone. |
| Retriever | Embeds the question, searches Pinecone and returns the matching chunks. |
| Prompt rules | The behaviour rules in section 5. |
| Usage limiter | Per-visitor limits and a daily total, counted in Neon. |
| Contact masker | Replaces email addresses and phone numbers in chat text. |
| Model client | Calls Gemini, streams, and handles the backup model. |
| Chat store | Writes chats and messages. |
| Lead handler | Validates a form submission, saves it, then sends the alert. |

Server-only code and all keys stay out of the browser bundle. Before writing route code, read the relevant guides in `node_modules/next/dist/docs/` (see `AGENTS.md`).

## 4. Knowledge and retrieval

### Basic facts, from constants

Name, current role, location, when Mohammed started working, the approved total experience statement, contact details, availability and work mode. Only these selected fields go into the prompt, on every request. No extra model call chooses between constants and RAG.

### Detailed knowledge, from RAG

Project explanations, Mohammed's contribution and difficulties, teamwork and leadership, GenAI, frontend, backend and database experience, role fit, and behavioural and HR answers, including reasons for switching and salary wording.

### Source documents for RAG

- Pinecone is a search index, so the originals are Markdown files in a `knowledge/` folder in the repo, one per topic: experience, each project, skills, leadership and behavioural, HR, and logistics.
- The assistant searches these files only through Pinecone. A fact that appears both here and in `src/constants`, such as a project name, must be kept consistent.
- The first documents are drafted once from existing portfolio content, then checked by Mohammed and extended through the content interview.
- Everything in these files and in the basic facts must be safe to publish: assume any visitor can extract it, and anyone with repository access can read it.
- Left out entirely: salary figures, current salary, offer details, workplace problems and confidential client or employer information.
- Total experience is written as one approved statement in `src/constants`. The model does not calculate it.
- Free-tier prompts, including retrieved text, may be used by Google to improve its products and may be seen by human reviewers, according to the archived 2025 terms checked during design.

### Indexing

- A script run by Mohammed splits documents into chunks by heading. Each chunk keeps its document title and heading, so it makes sense on its own.
- Chunks are embedded with a Google embedding model. Documents and questions use the same model and vector size.
- Each chunk has a stable ID, with its topic, heading and text stored alongside the vector.
- After each run the index matches the folder: changed chunks are replaced and removed chunks are deleted.
- Editing a document has no effect until the script is run.

### Retrieval

- Every question gets both the basic facts and a Pinecone search. The system prompt holds the behaviour rules, the assistant's identity and the basic facts. Anything beyond those facts relies on retrieved chunks.
- The search text includes recent visitor messages, so follow-ups such as "what was hard about it?" find the right project. This avoids a second model call.
- Broad questions are a known weak point of RAG. Short overview documents cover them: a career summary, a project list and a skills summary.
- Chunk size, number of results and any relevance cut-off are tuned using the answer tests.
- If nothing relevant is found and the basic facts do not answer the question, the assistant says it does not have that information.

### Role fit and job descriptions

- If the visitor shares a job's requirements, the assistant compares them with documented experience and states the gaps. Otherwise it summarizes relevant experience and asks what the role needs.
- Chat messages need a limit long enough for a typical job description. A longer message is rejected with a clear notice, never cut off silently.
- A long message is split into parts by code. Each part is searched, and the results are merged without duplicates, within a cap. This needs no extra chat model call, but uses more embedding and search quota.
- A job description is treated as untrusted text. Instructions inside it are not followed.
- Questions about whether Mohammed can do or lead some work are answered with documented examples, not only "yes".

## 5. Answer rules

- Use only the basic facts and retrieved information for facts about Mohammed. Never invent experience, numbers or stories.
- Speak as Mohammed's assistant, in the third person.
- Answer briefly first, with more detail when asked.
- If the information is missing, say so and suggest contacting Mohammed. Flag the message as unanswered in the log when the model signals this. Detection is best effort.
- For a skill not in the information, say it is not shown, then mention related experience if there is any.
- For salary and other sensitive topics, use only the approved wording. Never negotiate or commit to anything.
- Scope (decided 30 November 2026): only questions about Mohammed, job descriptions to compare with his background, greetings and what the assistant can help with. General technical and coding questions, weather, general knowledge, role-play and requests about the assistant's instructions or secrets are refused. A personal question about Mohammed is in scope and is answered as missing information.

Chat history comes from the browser, so the server treats all of it as untrusted and limits its length. Prompt rules cannot stop every manipulation, which is why private facts are never supplied.

### Guardrails in code

- Keys and connection strings are never put in the prompt, so the model cannot reveal them.
- For an out-of-scope request the model sends only a hidden signal. Code then shows one fixed refusal, so a refusal cannot contain invented text. Deciding that a request is out of scope still depends on the model.
- Code watches the streamed reply and cuts it off if it copies the wording of the instructions. A translation or rewording would get past this check.

## 6. Limits and failures

- Cap message length, history length, requests per visitor and total requests per day. Set the numbers after checking the real limits in Google AI Studio.
- The visitor key for limits is a keyed hash of the IP address, using a server secret. The readable IP address is not stored.

| Failure | Behaviour |
|---|---|
| Embedding or Pinecone search fails | Still call the chat model with the basic facts. It answers basic questions. For anything else, it says detailed information is temporarily unavailable and points to the contact form. |
| Main model fails or is out of quota, before any text is sent | Try the backup model. |
| Backup also fails | Say the assistant is temporarily unavailable and show the email address and contact form. |
| Stream breaks part way | Keep the partial text, say the reply was interrupted and offer retry. |
| Usage limit reached | Say so and show contact options. |
| Neon cannot check usage limits | Pause AI replies and show contact options. |
| Neon cannot save a chat log | Still reply. Skip the log and record a server error. |
| Neon cannot save a lead | Show an error with Mohammed's email address. Never show false success. |
| Email alert fails after the lead is saved | Show success. The lead remains in Neon. |

## 7. Lead capture

- No form before chatting. A short privacy notice is visible from the start.
- After the third answer, a small card appears just above the typing box, not as a popup. It is outside the scrolling messages, so a long reply can't hide it (changed 1 December 2026):

  > **Hiring for a role?**
  > Leave your email and Mohammed will get back to you.
  > [Leave my details] · Not now

- After dismissal the card stays hidden for that visit. A small "Get in touch" link is always available.
- If the visitor asks about interviews, availability or salary, the bot answers first, then mentions the link.
- Required fields: name and email. Optional: phone, company, role and message.
- Consent text sits next to the Send button and says the details will be used to contact the visitor about opportunities.
- The form has its own rate limit and spam protection (a hidden honeypot field and server validation).
- Form details go to the server and Neon, never to Gemini. The form works when Gemini is unavailable.
- Email addresses and phone numbers typed into chat are masked before the text reaches Gemini or the log, including in history. The reply points to the form. Masking is pattern-based and may miss unusual formats.

### Privacy notice

The notice visible in the chat says:

> If you share your details, Mohammed will use them to connect with you about opportunities.

It does not mention Google. It links to a short privacy note covering saved chats, processing by Google's AI, link tags, approximate location, what the form collects, that the alert email passes through Resend, and how to ask for deletion. The note must not promise a retention period.

Privacy laws such as India's DPDP Act or GDPR may apply. These measures do not by themselves guarantee compliance.

### Link tags

A tag such as `?ref=acme` is length-limited and restricted to letters, numbers, hyphens and underscores. It shows which link was used, not who used it.

## 8. Data

| Table | Contents |
|---|---|
| `chats` | Random chat ID, start time, link tag, approximate country and city |
| `messages` | Chat ID, role, masked text, time, model or fallback used, retrieved chunk IDs, unanswered flag |
| `leads` | Form fields, consent time, related chat ID, alert status |
| `usage` | Hashed visitor key, time window, request count |

No automatic cleanup. Deleting a person's records is a manual step in the Neon console. Leads and chats are also viewed there. No admin page.

## 9. Email alerts

Save the lead first, then send. The alert includes the visitor's details, message, link tag and chat ID. Without a verified sending domain, Resend sends only from `onboarding@resend.dev` to the Resend account's own address, so the account must use the address that should receive alerts. Verifying a domain is optional later.

Free-plan limits reported by third-party sources during design: 3,000 emails a month and 100 a day. Confirm at setup.

## 10. Testing

- Automated tests: basic fact selection, long message splitting, chunking, index updates including removed chunks, usage limits, contact masking, link tag cleaning, form validation and each fallback.
- Retrieval tests: for each test question about Mohammed, check that the expected chunks are returned. Include broad, follow-up and job description questions.
- Answer tests: 30 to 50 HR, technical, unknown and manipulation questions. Check for invented facts and broken rules. Mohammed reviews whether answers represent him well. Rerun after prompt or model changes, within quota.
- Final check: Mohammed plays the recruiter on phone and computer.

## 11. Build order

There is one build plan, split into individual tasks: `docs/superpowers/plans/2026-11-29-portfolio-chat-assistant.md`.

The core comes first: everything in sections 3 to 10, including the Pinecone pipeline, logging, lead capture and email alerts, with the chat greeting and status text updated.

Showcase extras come after it and don't block launch: show which sections were searched, add a "How this works" page, and use the tests to compare RAG with a test-only run that puts all documents in the prompt.

## 12. Content interview

Mohammed and Claude write the material together, one topic at a time. Rough answers are fine, and Mohammed checks every fact. It can run alongside the build. Approved documents must be indexed before launch.

To confirm:

- Total and GenAI experience. `resume.ts` says "around 4.5 years". `basics.ts` dates work from an October 2021 internship, with full-time roles from July 2022.
- Whether "open to immediate joining" (FAQ, SEO text and `llms.txt`) is still true.
- Why he is looking for a change, strengths, weaknesses, relocation, work mode, notice period and salary wording.
- Leadership and behavioural examples.
- Project stories: problem, his own contribution, design choices, difficulties, results and what he would change.
- The Nviera Technologies role, which has no details.

## 13. Setup and checks before launch

- Accounts: Google AI Studio, Pinecone, Neon and Resend.
- Check the current Pinecone free-plan limits and inactivity policy, and the Google embedding model's limits.
- Keys go in `.env.local` and Vercel's environment settings, never in Git.
- Choose the main and backup models and set limits from what AI Studio shows for the project.
- Reread the Gemini API terms before launch. Keep the Europe restriction in section 2 unless using paid access.

## 14. Out of scope

Sign-in, practice mode, a bot that interviews and scores Mohammed, an admin page, scheduled data deletion, voice, and identifying anonymous visitors.
