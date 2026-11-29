import { EMAIL_PLACEHOLDER, PHONE_PLACEHOLDER } from "./placeholders";

// Lengths are bounded so that a long hostile message cannot make matching slow.
const EMAIL = /[a-z0-9._%+-]{1,64}@[a-z0-9-]{1,63}(?:\.[a-z0-9-]{1,63})+/gi;

// A run of digits that may have a leading + and spaces, dots, dashes or brackets between them.
// The lookarounds skip digits that are part of a word, a link or an email address.
const NUMBER_RUN = /(?<![\w/=])(?:\+[ \t]?)?\(?\d(?:[ \t.()-]{0,2}\d)*(?![\w@])/g;

const isListOfYears = (run: string) => (run.match(/\d+/g) ?? []).every((group) => /^(19|20)\d\d$/.test(group));

/**
 * Replaces emails and phone numbers (10 to 15 digits) before text reaches the model or a log.
 * It is pattern-based, so unusual formats can get through.
 */
export function maskContacts(text: string, allowedEmails: string[] = []): string {
  const allowed = new Set(allowedEmails.map((email) => email.toLowerCase()));

  return text
    .replace(EMAIL, (email) => (allowed.has(email.toLowerCase()) ? email : EMAIL_PLACEHOLDER))
    .replace(NUMBER_RUN, (run) => {
      const digits = run.replace(/\D/g, "").length;
      return digits >= 10 && digits <= 15 && !isListOfYears(run) ? PHONE_PLACEHOLDER : run;
    });
}
