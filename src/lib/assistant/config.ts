// Starting values for the chat assistant. Tune them later using the answer tests.

/** Longest new visitor message. Enough for a typical job description. */
export const MAX_MESSAGE_CHARS = 6000;

/** How many earlier turns are kept, and how long each one may be. */
export const MAX_HISTORY_TURNS = 8;
export const MAX_HISTORY_CHARS = 1500;

/** Messages longer than this are searched in parts. */
export const LONG_MESSAGE_CHARS = 600;

/** Target size and number of those parts. If more are needed, make the parts larger. */
export const SEARCH_PART_CHARS = 500;
export const MAX_SEARCH_PARTS = 8;

/** Results requested from each search. */
export const TOP_K = 6;

/** Most chunks added to the prompt, with a higher cap for long messages. */
export const MAX_CONTEXT_CHUNKS = 10;
/** Raised from 14 after the answer tests: a long job description missed a relevant project. */
export const MAX_CONTEXT_CHUNKS_LONG = 18;

/** If search takes longer than this, the chat answers from the basic facts. */
export const RETRIEVAL_TIMEOUT_MS = 12_000;

/** Largest chat request body: room for the history and a long new message in any language. */
export const MAX_BODY_BYTES = 256 * 1024;

/** Time limit for one model attempt, from the request to the last piece of the reply. */
export const MODEL_TIMEOUT_MS = 25_000;

/** Longest reply. Models that think first count that thinking in this limit too. */
export const MAX_OUTPUT_TOKENS = 2048;

/** The "Hiring for a role?" card appears once this many replies have been completed. */
export const LEAD_CARD_AFTER_ANSWERS = 3;

/** Contact form limits: each visitor by the hour, everyone by the day to protect the email quota. */
export const LEAD_LIMITS_PER_VISITOR_HOUR = 5;
export const LEAD_LIMITS_PER_DAY = 50;
export const MAX_LEAD_BODY_BYTES = 32 * 1024;

/** Vector size, shared by documents, questions and the Pinecone index. */
export const EMBEDDING_SIZE = 768;
