// Lets a button anywhere on the page open the chat's "Get in touch" form.
const OPEN_LEAD_FORM = "portfolio:open-lead-form";

/** Asks the chat widget to open with the contact form showing. */
export function requestLeadForm(target: EventTarget = window): void {
  target.dispatchEvent(new Event(OPEN_LEAD_FORM));
}

/** Calls `handler` whenever the form is asked for. Returns a function that stops listening. */
export function onLeadFormRequest(handler: () => void, target: EventTarget = window): () => void {
  target.addEventListener(OPEN_LEAD_FORM, handler);
  return () => target.removeEventListener(OPEN_LEAD_FORM, handler);
}
