import { describe, expect, it } from "vitest";
import { profile } from "@/constants";
import { buildBasicFacts } from "@/lib/assistant/basicFacts";

const sample = {
  name: "Test Person",
  role: "Test Role",
  location: "Test City",
  startedWorking: "January 2000",
  experienceStatement: "Test experience statement.",
  email: "test@example.com",
  socials: [
    { label: "SiteA", href: "https://a.example.com" },
    { label: "SiteB", href: "https://b.example.com" },
  ],
  availability: "Test availability",
  joiningNote: "Test joining note.",
  workMode: "Test work mode.",
  // Not a basic fact, so it must not appear.
  bio: "Secret extra field",
};

describe("buildBasicFacts", () => {
  it("prints exactly the basic facts and nothing else", () => {
    expect(buildBasicFacts(sample)).toBe(
      [
        "Name: Test Person",
        "Current role: Test Role",
        "Location: Test City",
        "Started working: January 2000",
        "Experience: Test experience statement.",
        "Email: test@example.com",
        "SiteA: https://a.example.com",
        "SiteB: https://b.example.com",
        "Availability: Test availability",
        "Joining date: Test joining note.",
        "Work mode: Test work mode.",
      ].join("\n"),
    );
  });

  it("leaves projects, recommendations and other profile fields out", () => {
    const facts = buildBasicFacts(profile);
    const excluded = [
      profile.bio,
      profile.tagline,
      ...profile.projects.map((p) => p.title),
      ...profile.recommendations.map((r) => r.name),
      ...profile.experience.map((j) => j.company),
    ];

    expect(excluded.every(Boolean)).toBe(true);
    for (const text of excluded) {
      expect(facts).not.toContain(text);
    }
  });

  it("says he can join immediately and sends timing and relocation questions to him", () => {
    const facts = buildBasicFacts(profile);

    expect(facts).toContain("Mohammed is able to join immediately.");
    expect(facts).toMatch(/how soon he can join, please get in touch with him directly/);
    expect(facts).toMatch(/relocation details, please get in touch with Mohammed directly/);
    // The facts lead with what he is open to, not with what he cannot do.
    expect(facts).not.toMatch(/not possible|cannot|can't|unable|not open/i);
    // No notice period or other length of time.
    expect(facts).not.toMatch(/notice|\b(days?|weeks?|months?)\b/i);
  });
});

describe("experience statement", () => {
  it("matches the resume: around 4.5 years", () => {
    expect(profile.experienceStatement).toMatch(/around 4\.5 years/);
    expect(profile.experienceStatement).not.toMatch(/around 5 years/);
  });
});
