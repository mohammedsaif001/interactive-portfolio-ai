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

// Heading of the collapsed list under a reply.
export const searchedLabel = "Information searched";

// The contact option under the chat, and the card shown after a few answers.
export const getInTouch = "Get in touch";
export const privacyNotice = "If you share your details, Mohammed will use them to connect with you about opportunities.";
export const leadCard = {
  title: "Hiring for a role?",
  text: "Leave your email and Mohammed will get back to you.",
  accept: "Leave my details",
  dismiss: "Not now",
};

// The contact form.
export const leadForm = {
  title: "Get in touch",
  consent: "By sending, you agree that Mohammed may use these details to contact you about opportunities.",
  send: "Send",
  sending: "Sending…",
  back: "Back to chat",
  sentTitle: "Thank you",
  sentText: "Your details were sent to Mohammed.",
  messageTooLong: (max: number) => `Please keep the message to ${max.toLocaleString("en")} characters.`,
  errors: {
    invalid: "Please check your name and email address, and that no field is too long.",
    limit: "The form has reached its limit for now. Please email Mohammed instead.",
    failed: "Your details could not be sent. Please try again, or email Mohammed.",
  },
};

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
