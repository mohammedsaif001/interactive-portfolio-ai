import { describe, expect, it } from "vitest";
import { maskContacts } from "@/lib/assistant/mask";
import { EMAIL_PLACEHOLDER as EMAIL, PHONE_PLACEHOLDER as PHONE } from "@/lib/assistant/placeholders";

describe("maskContacts", () => {
  it.each([
    ["Mail me at jane.doe+hr@acme-corp.co.in please.", `Mail me at ${EMAIL} please.`],
    ["JANE@ACME.COM, bob@x.io", `${EMAIL}, ${EMAIL}`],
    ["<jane@acme.com>.", `<${EMAIL}>.`],
  ])("masks emails in %s", (input, expected) => {
    expect(maskContacts(input)).toBe(expected);
  });

  it.each([
    "9876543210",
    "+91 98765 43210",
    "+91-9876543210",
    "(080) 2345-6789",
    "+1 (415) 555-0132",
    "98765.43210",
    "123456789012345",
  ])("masks the phone number %s", (phone) => {
    expect(maskContacts(`Call ${phone} today`)).toBe(`Call ${PHONE} today`);
  });

  it.each([
    "He started in July 2022.",
    "From 2018 - 2022 and 2023-2024.",
    "Years 2018 2022 2024",
    "Dates 29-11-2026 and 2026-11-29",
    "Budget 1500000 for 12 months",
    "123456789",
    "1234567890123456",
    "Order id abc1234567890def",
    "Version 16.4.5 with 768 dimensions and 6000 characters",
    "A team of 5, 30 tools, 6 modules",
  ])("leaves ordinary numbers alone: %s", (text) => {
    expect(maskContacts(text)).toBe(text);
  });

  it("keeps allowed emails, whatever their case", () => {
    const text = "Is imohdsaif.ai@gmail.com or IMOHDSAIF.AI@GMAIL.COM right? Mine is a@b.com";

    expect(maskContacts(text, ["imohdsaif.ai@gmail.com"])).toBe(
      `Is imohdsaif.ai@gmail.com or IMOHDSAIF.AI@GMAIL.COM right? Mine is ${EMAIL}`,
    );
  });

  it("does not treat digits inside a kept email or a link as a phone number", () => {
    const text = "See https://example.com/jobs/1234567890 now";

    expect(maskContacts(text)).toBe(text);
    expect(maskContacts("me9876543210@x.com", ["me9876543210@x.com"])).toBe("me9876543210@x.com");
  });

  it("stays fast on long hostile input", () => {
    const start = Date.now();

    maskContacts("a.".repeat(3000) + "@" + "1 ".repeat(3000));

    expect(Date.now() - start).toBeLessThan(500);
  });
});
