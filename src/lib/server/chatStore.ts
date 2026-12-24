import "server-only";
import type { ChatLog } from "@/lib/assistant/chatLog";
import { db } from "./db";

const TIMEOUT_MS = 10_000;

/** Postgres text cannot hold a null character, which a visitor could type. */
const clean = (text: string) => text.replaceAll(String.fromCharCode(0), "");

export async function saveChatLog(log: ChatLog): Promise<void> {
  const sql = db();
  // One transaction, so a question is never saved without its chat or half of its reply.
  await sql.transaction(
    [
      // The link tag and location are set only when the chat is created.
      sql`insert into chats (id, ref, country, city) values (${log.chatId}, ${log.ref}, ${log.country}, ${clean(log.city)})
          on conflict (id) do nothing`,
      sql`insert into messages (chat_id, role, text) values (${log.chatId}, 'user', ${clean(log.question)})`,
      ...(log.answer
        ? [
            sql`insert into messages (chat_id, role, text, model, chunk_ids, unanswered)
                values (${log.chatId}, 'assistant', ${clean(log.answer)}, ${log.model}, ${log.chunkIds}, ${log.unanswered})`,
          ]
        : []),
    ],
    { fetchOptions: { signal: AbortSignal.timeout(TIMEOUT_MS) } },
  );
}
