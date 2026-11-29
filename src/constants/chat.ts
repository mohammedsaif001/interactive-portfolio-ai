// Static text for the "Ask me anything" chat widget.
import type { UnavailableReason } from "@/lib/assistant/types";

/** Quick-reply chips shown under the first message. */
export const suggestedPrompts = [
  "Summarize his experience",
  "What has he built with GenAI?",
  "Is he a fit for a senior full-stack role?",
  "How can I contact him?",
];

// First bot message; takes the first name so it stays correct if the profile changes.
export const chatGreeting = (firstName: string) =>
  `Hi! I'm ${firstName}'s AI assistant. Ask me about his experience, projects or skills, or paste a job description to check the fit.`;

// Status line in the chat header, next to the status dot.
export const chatStatus = "AI assistant · it can make mistakes";

// Notices under the conversation when a reply can't be completed. An email link follows the unavailable ones.
export const chatUnavailable: Record<UnavailableReason, string> = {
  limit: "The chat has reached its usage limit for now. Please try again later, or email Mohammed.",
  region: "AI replies aren't available in your region. You can still reach Mohammed by email.",
  paused: "AI replies are paused at the moment. You can still reach Mohammed by email.",
  ai: "The assistant is temporarily unavailable. Please try again in a little while, or email Mohammed.",
};
export const chatInterrupted = "The reply was interrupted.";
export const chatNetworkError = "I couldn't reach the assistant. Check your connection and try again.";
export const chatTooLong = (length: number, max: number) =>
  length > max
    ? `That message is ${length.toLocaleString("en")} characters and the limit is ${max.toLocaleString("en")}. Nothing was sent. Please shorten it.`
    : // The server can also refuse a request that is too big as a whole.
      "That was too long to send. Please shorten your message.";
