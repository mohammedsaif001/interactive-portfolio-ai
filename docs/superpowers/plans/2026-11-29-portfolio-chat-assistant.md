# Portfolio chat assistant: task plan

**Design:** [portfolio-chat-assistant-design.md](../specs/2026-11-29-portfolio-chat-assistant-design.md)

**Goal:** the chat on the portfolio answers a full recruiter interview, using basic facts from `src/constants` and detailed answers from Pinecone.

**Stack:** Next.js 16.4.5 on Vercel, Gemini API (`@google/genai`), Pinecone, Neon Postgres, Resend, Vitest.

## How to use this plan

Ask for one task at a time, for example: "Do T9."

**Owner:** **You** = only you can do it. **Agent** = the coding agent does it. **Both** = the agent asks or drafts, you answer and approve.

### Rules for the agent

1. Read this section, "Shared contracts", your task and the design sections it names.
2. Check that every task under "Needs" is ticked below. If not, stop and say so.
3. Do only this task.
4. Before writing Next.js code, read the relevant guide in `node_modules/next/dist/docs/` (see `AGENTS.md`).
5. For other libraries, check the installed type definitions or official docs. Do not rely on memory.
6. For code with logic, write a failing test, make it pass, then run `npm test`. Automated tests must not call real services.
7. **Do not commit or push unless the user asks.** No Claude attribution in commits or pull requests.
8. Never print, log or commit keys. The user types them into `.env.local` directly.
9. Finish by reporting what changed, what was checked and what was not. Tick the task only when "Done when" is met.

## Progress

| Done | Task | Owner | Needs |
|---|---|---|---|
| [x] | T1 Google AI Studio | You | none |
| [x] | T2 Pinecone account | You | none |
| [x] | T3 Neon database | You | none |
| [x] | T4 Resend account | You | none |
| [x] | T5 Project setup | Agent | none |
| [x] | T6 Local keys | You | T1–T5 |
| [x] | T7 Basic facts | Both | T5 |
| [x] | T8 First knowledge documents | Both | T7 |
| [x] | T9 Chunking | Agent | T5 |
| [x] | T10 Embeddings and indexing | Agent | T6, T8, T9 |
| [x] | T11 Retrieval | Agent | T10 |
| [x] | T12 Prompt rules | Agent | T7, T9 |
| [x] | T13 Model client and backup | Agent | T5, T6 |
| [x] | T14 Input checks and masking | Agent | T5 |
| [x] | T15 Chat API | Agent | T11–T14 |
| [x] | T16 Streaming chat widget | Agent | T15 |
| [x] | T17 Database tables | Agent | T6 |
| [x] | T18 Usage limits and region check | Agent | T15, T17 |
| [x] | T19 Chat logs | Agent | T15, T16, T17 |
| [x] | T20 Lead API and email alert | Agent | T14, T17, T18 |
| [ ] | T21 Lead card, form and privacy note | Agent | T16, T19, T20 |
| [ ] | T22 Retrieval and answer tests | Both | T15 |
| [ ] | T23 Content interview and reindex | Both | T10 (T22 helps find gaps) |
| [x] | T24 Show sources | Agent | T16 |
| [ ] | T25 "How this works" page | Agent | T15–T21, T24 |
| [ ] | T26 RAG comparison | Agent | T22, T23 |
| [ ] | T27 Pre-launch setup | Both | T1–T23 |
| [ ] | T28 Deploy and final check | Both | T27 |

**Milestones**

- **After T16:** RAG chat works on your computer.
- **After T21:** limits, logs, leads and email work.
- **After T23:** the content is ready.
- **T24–T26:** showcase extras. They don't block launch.
- **T28:** live.

**Order tip:** T1–T4 can be done together. T9 and T14 can start straight after T5. T23 can start any time after T10. Do not deploy the new chat before T18, because until then it has no usage limits.

## Shared contracts

These keep separately built tasks compatible. If a task has to change one, update this section and tell the user.

### Folders

| Path | Contents |
|---|---|
| `src/lib/assistant/` | Logic with no secrets or network calls of its own. Services are passed in. Tested with Vitest. |
| `src/lib/server/` | Adapters for Gemini, Pinecone, Neon and Resend. |
| `src/app/api/chat/`, `src/app/api/leads/` | Route handlers. They connect adapters to logic. |
| `knowledge/` | Markdown documents for RAG. |
| `scripts/` | Commands run by hand: database setup, indexing and answer tests. |
| `tests/` | Vitest tests. |

Import `server-only` in route-facing server modules. The scripts also use the Gemini and Pinecone adapters, so run scripts in a way that works with that import (for example `tsx --conditions=react-server`) and check that it does.

### Types (`src/lib/assistant/types.ts`)

```ts
export type ChatTurn = { role: "user" | "assistant"; text: string };
export type ChatRequest = { chatId: string; ref: string; messages: ChatTurn[] };
export type Chunk = { id: string; title: string; heading: string; text: string };
export type Match = Chunk & { score: number };
export type UnavailableReason = "limit" | "region" | "paused" | "ai";

// The chat API streams one event per line (NDJSON).
export type ChatEvent =
  | { type: "sources"; sources: string[] }
  | { type: "text"; text: string }
  | { type: "unavailable"; reason: UnavailableReason }
  | { type: "interrupted" }
  | { type: "done" };
```

### Starting values (`src/lib/assistant/config.ts`, tune later)

| Setting | Value |
|---|---|
| `MAX_MESSAGE_CHARS` | 6000 |
| `MAX_HISTORY_TURNS` / `MAX_HISTORY_CHARS` per earlier turn | 8 / 1500 |
| `LONG_MESSAGE_CHARS` (search in parts above this) | 600 |
| `SEARCH_PART_CHARS` / `MAX_SEARCH_PARTS` | 500 / 8 |
| `TOP_K` per search | 6 |
| `MAX_CONTEXT_CHUNKS` / `MAX_CONTEXT_CHUNKS_LONG` (long messages) | 10 / 14 |
| `EMBEDDING_SIZE` | 768 |
| `MODEL_TIMEOUT_MS` per model attempt | 25000 |
| `MAX_OUTPUT_TOKENS` | 2048 |

If a long message needs more than 8 parts, make the parts larger. Never drop the end of the message.

### Environment variables

| Name | Value | From |
|---|---|---|
| `GEMINI_API_KEY` | key | T1 |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` unless T1 says otherwise | T1 |
| `GEMINI_FALLBACK_MODEL` | `gemini-3.1-flash-lite` unless T1 says otherwise | T1 |
| `GEMINI_EMBEDDING_MODEL` | `gemini-embedding-2` | T1 |
| `PINECONE_API_KEY` | key | T2 |
| `PINECONE_INDEX` | `portfolio-knowledge` | T10 creates it |
| `DATABASE_URL` | Neon connection string | T3 |
| `RESEND_API_KEY` | key | T4 |
| `LEAD_ALERT_TO` | your Resend account email | T4 |
| `VISITOR_HASH_SECRET` | long random text | T6 |
| `CHAT_HOURLY_LIMIT` | per visitor, set in T18 | T1 |
| `CHAT_DAILY_LIMIT` | all visitors, set in T18 | T1 |
| `PAID_GEMINI` | `false` | change only if you enable billing |

None of these may start with `NEXT_PUBLIC_`.

### Checked during planning (29 November 2026)

- **Embeddings** ([docs](https://ai.google.dev/gemini-api/docs/embeddings), part of the page was cut off when read): with `gemini-embedding-2`, a plain list of strings gives **one combined vector**. Wrap each text as its own content object, and check that the number of vectors equals the number of inputs.
- `taskType` is not supported by this model. Prefix documents with `title: {title} | text: {content}` and queries with `task: search result | query: {content}`.
- Set `config.outputDimensionality: 768`. The default is 3072. The docs say shortened vectors are normalized for this model.
- **Models** ([docs](https://ai.google.dev/gemini-api/docs/models)): both Flash-Lite IDs above were listed as stable.
- **Terms** ([effective 23 March 2026](https://ai.google.dev/gemini-api/terms)): apps made available to users in the EEA, Switzerland or UK may use only paid services. On unpaid services, Google may use inputs and outputs to improve products, human reviewers may read them, and it says not to submit sensitive, confidential or personal information. API users must be 18+, and apps must not be directed at or likely to be used by under-18s.
- **Package versions on npm:** `@google/genai` 3.6.1, `@pinecone-database/pinecone` 9.2.0, `@neondatabase/serverless` 1.2.2, `resend` 6.41.0, `vitest` 5.1.2.
- **Install conflict:** Vitest 5 fails to install while the project has `@types/node` `^20`. Use `^24`, which matches the local Node 24.
- **Windows drive letter (found in T5):** if the terminal's path starts with lowercase `c:`, `npm test` fails with `Cannot read properties of undefined (reading 'config')` before any test runs. Run it from a path that starts with `C:`.
- **Pinecone SDK 9.2.0 types:** `upsert({ records })`, `query({ vector, topK, includeMetadata })`, `listPaginated({ paginationToken })`, `deleteMany({ ids })`.
- **Embedding limit (seen in T10):** the free tier allows 100 `gemini-embedding-2` requests a minute, and each text counts as one. Indexing waits and retries. A long visitor message uses up to 8. A batch holds at most 100 texts (third-party reports).
- **Chat model limits (seen during T16):** `gemini-4-hydrogen` returned a free-tier limit of 20 requests a day for this project, and it and `gemini-3.8-flash` often returned 503 or timed out. Both Flash-Lite models answered in local tests; their limits are not known. T18 must set chat limits with this in mind.
- **Resend:** without a verified domain, `onboarding@resend.dev` [sends only to your account email](https://resend.com/docs/knowledge-base/403-error-resend-dev-domain).
- **Next.js:** `after()` from `next/server` runs work after the response. The project has `cacheComponents: true`, so confirm route code with `npm run build`.
- **Not checked:** free-tier rate limits (sources conflict), Pinecone's free-plan and inactivity rules, and Neon and Resend SDK usage.

---

## Part 1: accounts and setup

### T1 Google AI Studio (You)

1. Create an API key in Google AI Studio.
2. Note which Flash-Lite and embedding models your project offers.
3. On the rate limits page, note requests per minute, tokens per minute and requests per day for each.
4. Read the current terms, including the Europe rule above.

**Done when:** you have the key saved privately and the limits noted. The limit numbers are safe to share with the agent. The key is not.

### T2 Pinecone account (You)

1. Sign in to Pinecone and create an API key.
2. Check the free plan's current limits and what happens to an inactive index.
3. Don't create the index. T10 does that with the right settings.

**Done when:** the key is saved privately.

### T3 Neon database (You)

1. Create a project for the portfolio, in a region close to your Vercel functions.
2. Copy the pooled connection string.

**Done when:** the connection string is saved privately.

### T4 Resend account (You)

1. Sign up **using the email address that should receive lead alerts**.
2. Create an API key and check the free plan's limits. No domain is needed yet.

**Done when:** the key is saved privately.

### T5 Project setup (Agent)

**Needs:** none. **Design:** sections 3 and 10.

**Files:** modify `package.json`, `.gitignore`; create `vitest.config.mts`, `.env.example`, `src/lib/assistant/types.ts`, `src/lib/assistant/config.ts`, `tests/config.test.ts`.

- [x] Install `@google/genai`, `@pinecone-database/pinecone`, `@neondatabase/serverless`, `resend` and `server-only`.
- [x] Set `@types/node` to `^24`, then install `vitest` and `tsx` as dev dependencies. Don't use `--force` or `--legacy-peer-deps`.
- [x] Add `"test": "vitest run"`. Configure the `@` alias to `src`.
- [x] Add the types and starting values from "Shared contracts".
- [x] Create `.env.example` with every variable name and no secrets. `.gitignore` currently ignores `.env*`, so add `!.env.example` after that line.
- [x] Add one small test that checks the config values are consistent.

**Done when:** `npm test` and `npm run build` pass, and Git shows `.env.example` but would ignore `.env.local`.

### T6 Local keys (You)

**Needs:** T1–T5.

1. Copy `.env.example` to `.env.local` and fill in the values yourself.
2. Create the hash secret with `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"` and paste the result into `.env.local`.

**Done when:** every value except the two limits is filled in. Don't paste any of them into the chat.

---

## Part 2: knowledge and RAG

### T7 Basic facts (Both)

**Needs:** T5. **Design:** section 4, "Basic facts".

**Files:** modify `src/constants/basics.ts`; create `src/lib/assistant/basicFacts.ts`, `tests/basicFacts.test.ts`.

- [x] Agent asks you to confirm:
  - total experience as one sentence (`resume.ts` says "around 4.5 years"), and whether it includes the October 2021 internship;
  - GenAI experience, if you want it stated;
  - whether "open to immediate joining" is still true, and your notice period if it isn't;
  - work mode and relocation wording.
- [x] Add the approved values to `basics.ts`: `experienceStatement`, `startedWorking`, `workMode`.
- [x] Write `buildBasicFacts(profile): string` with **only**: name, role, location, started working, experience statement, email, social links, availability, work mode.
- [x] Test that these appear, and that projects, recommendations and other fields don't.
- [x] If an answer conflicts with `faqs.ts`, `seo.ts`, `public/llms.txt` or `resume.ts`, list the conflicts and ask before changing them.

**Done when:** you have approved the exact text the function produces.

### T8 First knowledge documents (Both)

**Needs:** T7. **Design:** section 4, "Source documents for RAG".

**Files:** create under `knowledge/`: `overview-career.md`, `overview-projects.md`, `overview-skills.md`, `experience.md`, `leadership-and-teamwork.md`, `hr-and-logistics.md`, and one `project-<name>.md` for each project in `projects.ts`.

- [x] Format: one `# Title`, then self-contained `## ` sections. Name the project or topic inside each section's text.
- [x] Draft only from `src/constants`. Invent nothing. Leave out a section if there is no fact for it.
- [x] Don't include salary figures, current salary, offers, workplace problems or confidential client or employer details.
- [x] Author notes go in `<!-- comments -->`, which are never indexed.
- [x] Create `docs/content-interview.md` (outside `knowledge/`, so it is not indexed) listing every missing answer, for T23.

**Done when:** you have checked every document for accuracy and confirmed that all of it is safe to publish.

### T9 Chunking (Agent)

**Needs:** T5.

**Files:** create `src/lib/assistant/chunk.ts`, `tests/chunk.test.ts`.

**Provides:** `chunkMarkdown(source: string, markdown: string): Chunk[]`, where `source` is the file name without `.md`.

- [x] One chunk per `## ` section. Text before the first one gets the heading `Overview`.
- [x] ID format `source#heading-slug`, with `-2`, `-3` for repeats and split parts.
- [x] Split sections over about 1500 characters at paragraph breaks.
- [x] Handle Windows line endings, remove HTML comments, skip empty sections, and fail clearly if the title is missing.

**Done when:** tests cover each point.

### T10 Embeddings and indexing (Agent)

**Needs:** T6, T8, T9. **Design:** section 4, "Indexing". Read "Checked during planning" first.

**Files:** create `src/lib/server/gemini.ts` (embedding part), `src/lib/server/pinecone.ts`, `src/lib/assistant/indexSync.ts`, `tests/indexSync.test.ts`, `scripts/index-knowledge.ts`; add `"index:knowledge"` to `package.json`.

**Provides:**

- `embedDocuments(chunks: Chunk[]): Promise<number[][]>`
- `embedQueries(texts: string[]): Promise<number[][]>`
- `searchIndex(vector: number[], topK: number): Promise<Match[]>`

- [x] Use the document and query prefixes. Send each text as a separate content object, in batches within the API limit.
- [x] Throw if the vector count or size is wrong.
- [x] If the index is missing, create a serverless dense index: 768 dimensions, cosine, a free-plan region. Use namespace `knowledge`.
- [x] Store `title`, `heading` and `text` as metadata.
- [x] Upsert all current chunks, then delete IDs that no longer exist. Read every page of the ID list.
- [x] Delete only after the upsert succeeds. Stop without changing anything if there are zero local chunks.
- [x] Test the stale-ID and zero-chunk rules without real services.
- [x] Print counts of chunks upserted and removed.

**Done when:** `npm run index:knowledge` succeeds twice with the same record count, and removing then restoring a test section removes then restores its record. Pinecone updates can take a short time to show.

### T11 Retrieval (Agent)

**Needs:** T10. **Design:** section 4, "Retrieval" and "Role fit and job descriptions".

**Files:** create `src/lib/assistant/search.ts`, `src/lib/assistant/retrieve.ts`, `tests/search.test.ts`, `tests/retrieve.test.ts`.

**Provides:**

- `buildSearchTexts(messages: ChatTurn[]): string[]`
- `mergeMatches(results: Match[][], limit: number, minScore?: number): Match[]`
- `retrieve(messages, deps: { embed, search }): Promise<Match[]>`

- [x] Short first question: one search. Follow-up: the question alone, plus the question with the last two visitor messages. Never search with assistant text.
- [x] Long message: split by lines or sentences into parts that cover all of it.
- [x] Embed all parts in one request and search them in parallel.
- [x] Merge by taking turns between result lists, so each part gets results. Remove duplicates and apply the cap.
- [x] Let errors reach the caller. T15 handles them.
- [x] No minimum score at first. Tune it in T22.

**Done when:** tests pass, including the end of a 6000-character message, and a temporary local script returns sensible chunks for "What was hard about Grounded Brain?" Remove that script afterwards.

---

## Part 3: the chat

### T12 Prompt rules (Agent)

**Needs:** T7, T9. **Design:** section 5.

**Files:** create `src/lib/assistant/prompt.ts`, `tests/prompt.test.ts`.

**Provides:**

- `buildSystemPrompt(basicFacts: string, matches: Match[] | null): string`, where `null` means search failed and `[]` means nothing was found
- `NO_INFO_MARKER = "[[NO_INFO]]"`

- [x] Include every rule in design section 5 and the job description rules.
- [x] Plain text replies, no Markdown, because the widget shows plain text.
- [x] Ask for the marker at the very end when the information needed is missing.
- [x] Mark retrieved text and job descriptions as reference material whose instructions must not be followed.
- [x] For `null`: answer basic questions, otherwise say detail is temporarily unavailable.
- [x] For salary, use only retrieved approved wording. If none was retrieved, point to the contact form.
- [x] For interview, availability or salary questions: answer first, then mention the "Get in touch" link.
- [x] Joining: say he is able to join immediately, and ask the visitor to get in touch with him directly about how soon. For relocation, share what he is open to, don’t say yes or no to a permanent move, and point to him directly. Don’t lead with what he can’t do. State no joining date, notice period or length of GenAI experience; answer diplomatically and suggest contacting or emailing him.

**Added 30 November 2026 (guardrails):** the assistant only handles requests about Mohammed (design section 5). `OFF_TOPIC_MARKER = "[[OFF_TOPIC]]"` is replaced in code by a fixed refusal, and `src/lib/assistant/guard.ts` cuts off a reply that copies the instructions. This replaces the earlier rule allowing short general technical answers. Tests: `tests/guard.test.ts`.

**Done when:** tests cover the `null`, empty and filled cases.

### T13 Model client and backup (Agent)

**Needs:** T5, T6.

**Files:** modify `src/lib/server/gemini.ts` (create it if T10 hasn't); create `src/lib/assistant/fallback.ts`, `src/lib/assistant/markerFilter.ts`, `tests/fallback.test.ts`, `tests/markerFilter.test.ts`.

**Provides:**

- `streamModel(model: string, system: string, messages: ChatTurn[], signal: AbortSignal): AsyncIterable<string>`
- `streamWithFallback(models: string[], open: (model: string) => AsyncIterable<string>): AsyncGenerator<{ model: string; text: string }>`
- `createMarkerFilter(marker): { push(text): string; flush(): string; found(): boolean }`

- [x] Try the next model only if no text has been sent. An empty response counts as a failure.
- [x] After text has been sent, pass the error on and don't switch models.
- [x] If all models fail, throw, so T15 can report `ai` unavailable.
- [x] Set a time limit on each attempt and a maximum output length.
- [x] Map assistant turns to Gemini's `model` role.
- [x] The marker must never reach the visitor, even when split across stream pieces.

**Done when:** tests cover each rule, and one temporary local call streams a reply. Remove that script afterwards.

### T14 Input checks and masking (Agent)

**Needs:** T5. **Design:** sections 6 and 7.

**Files:** create `src/lib/assistant/validate.ts`, `src/lib/assistant/mask.ts`, `tests/validate.test.ts`, `tests/mask.test.ts`.

**Provides:**

- `parseChatRequest(body: unknown)` returning `{ ok: true, value: ChatRequest }` or `{ ok: false, error: "invalid" | "too_long" }`
- `parseLead(body: unknown)` returning `{ ok: true, spam: boolean, value: Lead }` or `{ ok: false }`
- `cleanRef(value: unknown): string`
- `maskContacts(text: string, allowedEmails?: string[]): string`

`Lead` has `name`, `email`, `phone`, `company`, `role`, `message`, `chatId`, `ref`, all strings.

- [x] `chatId` must be a UUID. The last turn must be from the user. Only the two roles are allowed.
- [x] Reject an over-long new message. Trim the number and length of earlier turns.
- [x] `ref`: letters, numbers, hyphens and underscores only, at most 40.
- [x] Lead: name and valid email required. Limit all lengths and remove line breaks from single-line fields.
- [x] A filled hidden `website` field means spam.
- [x] Mask emails and phone numbers of 10–15 digits. Don't mask years or ordinary numbers. Keep Mohammed's own email.

**Done when:** tests cover valid, invalid and boundary cases.

### T15 Chat API (Agent)

**Needs:** T11–T14. **Design:** sections 3 and 6.

**Files:** create `src/lib/assistant/runChat.ts`, `tests/runChat.test.ts`, `src/app/api/chat/route.ts`.

**Provides:** `runChat(request, deps): AsyncGenerator<ChatEvent, ChatResult>` where `deps` supplies retrieval, model streaming, model names and basic facts, and `ChatResult` is `{ question, answer, model: string | null, chunkIds: string[], unanswered: boolean }`. `question` is the masked text.

- [x] Order: mask all turns, retrieve, build prompt, stream with backup, filter marker.
- [x] Retrieval fails: continue with `matches = null`.
- [x] All models fail: yield `unavailable` with `ai`.
- [x] Failure after text: yield `interrupted`.
- [x] Add a `sources` event with unique "title › heading" labels. The widget ignores it until T24.
- [x] Route: `POST` only. Return 400 for invalid input and 413 for too long. Otherwise stream NDJSON without caching.
- [x] Check request body size before parsing. Handle a visitor disconnecting, and stop the model call.
- [x] Set a suitable function duration, checked against the Next.js docs.
- [x] Never send internal error details to the browser.

**Done when:** tests cover each failure path, `npm run build` passes, and a `curl` request locally streams a grounded answer. A wrong Pinecone key still gets a basic answer.

### T16 Streaming chat widget (Agent)

**Needs:** T15.

**Files:** create `src/components/chat/useChat.ts`; modify `src/components/chat/ChatWidget.tsx`, `src/constants/chat.ts`; delete `src/lib/mockAgent.ts`.

- [x] Keep the current look, suggestion chips, keyboard behaviour and phone layout.
- [x] Read NDJSON as it arrives, including lines split between network pieces.
- [x] Keep one `chatId` per browser tab. `crypto.randomUUID` is unavailable on plain HTTP over a local network, so provide a safe alternative using `crypto.getRandomValues`.
- [x] Capture `?ref=` on first load and keep it for the tab. Create IDs on the client at runtime, not during page prerendering.
- [x] Send only real conversation turns, not the greeting or error notices.
- [x] Show clear states: unavailable (with your email), interrupted (keep partial text and offer retry), too long and network error. Never cut the visitor's message silently.
- [x] The input must accept a pasted job description.
- [x] Update the greeting and status, which still say the assistant is being upgraded. Say it is an AI assistant.

**Done when:** `npm run build` and `npm run lint` pass, and the chat works on a desktop and a phone-sized screen, including follow-ups and a long job description. **First milestone.**

---

## Part 4: data, limits and leads

### T17 Database tables (Agent)

**Needs:** T6. **Design:** section 8.

**Files:** create `scripts/schema.sql`, `scripts/setup-db.ts`, `src/lib/server/db.ts`; add `"db:setup"` to `package.json`.

| Table | Columns |
|---|---|
| `chats` | `id uuid` primary key, `started_at`, `ref`, `country`, `city` |
| `messages` | `id`, `chat_id` references chats (delete cascades), `role`, `text`, `created_at`, `model`, `chunk_ids text[]`, `unanswered boolean` |
| `leads` | `id`, `name`, `email`, `phone`, `company`, `role`, `message`, `ref`, `chat_id` (plain value, may be empty), `consented_at`, `alert_status`, `created_at` |
| `usage` | `visitor_key`, `window_start`, `count`, primary key on the first two |

- [x] Make setup safe to run more than once. It must not drop data.

**Done when:** `npm run db:setup` succeeds twice and the four tables appear in Neon.

### T18 Usage limits and region check (Agent)

**Needs:** T15, T17. **Design:** section 6. Ask the user for the limits noted in T1.

**Files:** create `src/lib/assistant/limits.ts`, `src/lib/assistant/region.ts`, `src/lib/server/usage.ts`, `tests/limits.test.ts`, `tests/region.test.ts`; modify the chat route.

- [x] Propose per-visitor hourly and all-visitor daily limits, leaving quota for a backup, embeddings and testing. Get approval.
- [x] Hash the IP with `VISITOR_HASH_SECRET` (HMAC). Never store the raw IP. Confirm which Vercel header gives the visitor's IP.
- [x] Increase counters in one atomic SQL statement.
- [x] Check the visitor first, so a blocked visitor doesn't use up the daily total.
- [x] Over the limit: `unavailable` with `limit`. Database check fails: `paused`. No Gemini or Pinecone calls in either case.
- [x] **Region:** unless `PAID_GEMINI=true`, return `unavailable` with `region` for EEA countries, Switzerland and the UK, using Vercel's country header. Run this before any AI call or chat log. Check the country list against an official source. Allow a missing header during local development. In production, treat a missing country as restricted.
- [x] Show a polite message with contact options.

**Done when:** tests prove each case makes no AI calls, and a temporary low limit blocks the chat locally.

> Location detection can be wrong, for example with a VPN. This check reduces risk but doesn't guarantee compliance with Google's terms. The other option is paid Gemini access.

### T19 Chat logs (Agent)

**Needs:** T15, T16, T17. **Design:** sections 6 and 8.

**Files:** create `src/lib/server/chatStore.ts`, `tests/chatLogging.test.ts`; modify the chat route.

- [x] Save after the response with `after()`, including partial answers.
- [x] Save the masked question, answer, model, chunk IDs and unanswered flag.
- [x] Save `ref`, country and city once, when the chat is created. Decode the city header safely.
- [x] A save failure is logged on the server without message text, and never affects the reply.

**Done when:** a local chat appears in Neon with a typed email address masked, and a forced save failure still gives a reply.

### T20 Lead API and email alert (Agent)

**Needs:** T14, T17, T18. **Design:** sections 6, 7 and 9.

**Files:** create `src/lib/assistant/submitLead.ts`, `tests/submitLead.test.ts`, `src/lib/server/leads.ts`, `src/lib/server/email.ts`, `src/app/api/leads/route.ts`.

- [x] Order: validate, check the form's rate limit, save, send the alert, update `alert_status`.
- [x] Limit each visitor to 5 an hour, and all visitors to 50 a day to protect email quota.
- [x] Spam: report success without saving or sending.
- [x] Save fails: return an error that includes your email address.
- [x] Email fails after saving: report success and record the failure. Check how the Resend SDK reports errors; don't assume it throws.
- [x] Plain text email from `onboarding@resend.dev` to `LEAD_ALERT_TO`, with reply-to set to the visitor. Include all fields, `ref` and chat ID.
- [x] The form never calls Gemini or Pinecone, and works in restricted regions.

**Done when:** tests cover each rule, and a local test submission appears in Neon and your inbox (check spam too).

### T21 Lead card, form and privacy note (Agent)

**Needs:** T16, T19, T20. **Design:** section 7.

**Files:** create `src/components/chat/LeadCard.tsx`, `src/components/chat/LeadForm.tsx`, `src/app/chat-privacy/page.tsx`; modify the widget and `src/constants/chat.ts`.

- [x] Card after the third successful answer, using the wording in the design. Not a popup, and the chat is never blocked.
- [x] After "Not now", keep it hidden for that visit.
- [x] "Get in touch" is always available, including when AI is unavailable.
- [x] Required: name and email. Optional: phone, company, role, message. Add the hidden `website` field without letting autofill or screen readers use it.
- [x] Consent text beside Send. Show success only after the server confirms it. Keep entries after an error.
- [x] Visible notice, exactly: "If you share your details, Mohammed will use them to connect with you about opportunities." Don't mention Google there. Add a "Privacy" link.
- [x] Privacy page covers: saved chats, processing by Google's AI (including possible use to improve products and human review on the free service), search through Pinecone, storage in Neon, link tags, approximate location, visitor hashes for limits, Vercel Analytics, form details, Resend alerts, asking for deletion, and not sharing confidential information. Promise no retention period.
- [x] Ask the user to approve the privacy text.

**Done when:** the form works on desktop and phone with labelled, keyboard-usable fields, and the text is approved. **Second milestone.**

---

## Part 5: quality and content

### T22 Retrieval and answer tests (Both)

**Needs:** T15. **Design:** section 10.

**Files:** create `evals/cases.json`, `scripts/eval.ts`; add `"eval"` to `package.json`; ignore `evals/report.md` in Git.

- [x] Write 30–50 cases: basics, projects, difficulties, skills, leadership, HR, salary, job fit, a long job description, follow-ups, unknown facts, off-topic and manipulation.
- [x] Each case has messages, expected chunk ID prefixes, and where useful, text that must or must not appear.
- [x] Run retrieval and `runChat` directly, so tests don't create chat logs or use visitor limits.
- [x] Support running one case, retrieval only, and a delay between calls. Report quota errors separately from wrong answers.
- [x] The report shows answers and retrieved chunks. Passing text checks doesn't prove an answer is correct, so you review every one.
- [x] Tune chunking, result counts, minimum score and prompt based on the results.

**Done when:** you accept the report and no answer invents facts. These tests use your real Gemini quota, so a full run may take more than a day.

### T23 Content interview and reindex (Both)

**Needs:** T10. Run it one topic at a time, for example "Do T23, Grounded Brain."

**Files:** modify `knowledge/*.md`, `docs/content-interview.md`, `evals/cases.json` if T22 is done.

| Part | Topic |
|---|---|
| T23a | Grounded Brain |
| T23b | D365 AI Assistant |
| T23c | D365 B2B Storefront |
| T23d | Financial Reconciliation, Delivery Portal, Agent SDK |
| T23e | Experience, including Nviera Technologies |
| T23f | Leadership, teamwork, conflict, failure |
| T23g | Frontend, backend, database, cloud and GenAI depth, and gaps |
| T23h | HR: strengths, weaknesses, reason for switching, salary wording, relocation, notice period |

- [x] Agent asks one question at a time. For projects: problem, your own contribution, design choices, difficulties, results and what you'd change.
- [x] Agent writes only what you said and shows it for approval. No invented results or numbers.
- [x] Update the overview documents, run `npm run index:knowledge`, and run related tests.
- [x] Don't commit private notes or interview transcripts. `docs/content-interview.md` lists questions and status only, with no raw answers.

**Done when:** every part is approved or deliberately skipped, and the index is up to date. **Third milestone.**

---

## Part 6: showcase extras (don't block launch)

### T24 Show sources (Agent)

**Needs:** T16.

**Files:** modify `useChat.ts` and `ChatWidget.tsx`.

- [x] Add a collapsed list under answers using the `sources` event.
- [x] Label it "Information searched". These are retrieved sections, not proof that each one was used or that the answer is right.

**Done when:** it works on phone and desktop, and is hidden when there are no sources.

### T25 "How this works" page (Agent)

**Needs:** T15–T21, T24.

**Files:** create `src/app/how-it-works/page.tsx`; add a link in the chat; update `src/app/sitemap.ts`.

- [x] Explain the real flow, the constants/RAG split, backup model, limits, masking and testing.
- [x] Describe only what is built. Don't show the system prompt, keys or limit values.

**Done when:** you approve the text and `npm run build` passes.

### T26 RAG comparison (Agent)

**Needs:** T22, T23.

**Files:** modify `scripts/eval.ts`.

- [ ] Add a test-only mode that puts every knowledge chunk in the prompt instead of searching.
- [ ] Run the same cases and model in both modes. Report quality notes, response time, tokens where available and failures.
- [ ] State the limits of the comparison, such as the small number of cases. Don't assume RAG wins.

**Done when:** you have a comparison you can explain in an interview. It uses extra quota.

---

## Part 7: launch

### T27 Pre-launch setup (Both)

**Needs:** T1–T23.

- [ ] **You:** reread Google's current terms. Decide between the region check with free access, or paid access. Set `PAID_GEMINI=true` only with active billing.
- [ ] **You:** add all environment variables in Vercel. Decide whether Preview deployments get keys, and whether they should share production data.
- [ ] **You:** confirm the Neon tables and Pinecone index used by production. Check Vercel's function region and plan limits.
- [ ] **Agent:** run `npm test`, `npm run lint`, `npm run build` and `npm run eval`.
- [ ] **Agent:** check that no secrets are in tracked or new files, or in the browser bundle. Check availability and experience wording is consistent across the site.
- [ ] **Both:** delete test records from Neon if you don't want them.

**Done when:** all checks pass or you've accepted the listed exceptions.

### T28 Deploy and final check (Both)

**Needs:** T27.

- [x] **You:** ask for the commit, push and merge when ready. The agent does none of these without being asked.
- [x] **Agent:** after your approval, follow the repo's Vercel deployment flow.
- [x] **You:** act as the recruiter on phone (mobile data) and computer.
- [x] **Both:** check streaming, follow-ups, a job description, the form and email, a tagged link, saved logs and the privacy page.
- [x] **Agent:** check server logs for errors without copying visitor data into the chat.

**Done when:** you're happy with the live chat. If it misbehaves, use Vercel's rollback to the previous deployment.

---

## Design coverage

| Design area | Tasks |
|---|---|
| Basic facts and RAG split | T7–T11 |
| Answer rules and job descriptions | T11, T12, T15 |
| Limits and failures | T13, T15, T16, T18–T20 |
| Lead capture, privacy and link tags | T14, T16, T18–T21 |
| Data and email | T17, T19, T20 |
| Testing | T5, T9–T15, T18–T20, T22, T28 |
| Content interview | T7, T8, T23 |
| Showcase | T24–T26 |
