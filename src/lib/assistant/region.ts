// Google's terms (effective 23 March 2026) require paid services for apps available to users in the
// EEA, Switzerland or the UK. Location detection can be wrong, so this check does not guarantee compliance.

const RESTRICTED = new Set(
  [
    // The 27 EU countries (list checked on gov.uk/eu-eea).
    "AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE",
    // EU regions that have their own country code.
    "AX GF GP MF MQ RE YT",
    // The rest of the EEA (list checked on efta.int), then Switzerland and the UK.
    "IS LI NO CH GB",
  ]
    .join(" ")
    .split(" "),
);

export function isRegionBlocked(country: string | null, { paid, production }: { paid: boolean; production: boolean }): boolean {
  if (paid) return false;
  const code = country?.trim().toUpperCase() ?? "";
  // XX means unknown. Locally there is no country header, so an unknown country is allowed there.
  if (!/^[A-Z]{2}$/.test(code) || code === "XX") return production;
  return RESTRICTED.has(code);
}
