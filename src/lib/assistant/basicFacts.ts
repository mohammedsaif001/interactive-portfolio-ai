export type BasicProfile = {
  name: string;
  role: string;
  location: string;
  startedWorking: string;
  experienceStatement: string;
  email: string;
  socials: readonly { label: string; href: string }[];
  availability: string;
  joiningNote: string;
  workMode: string;
};

/**
 * The facts that go into every prompt. Fields are picked one by one, so passing the whole
 * profile cannot leak anything else into it.
 */
export function buildBasicFacts(profile: BasicProfile): string {
  return [
    `Name: ${profile.name}`,
    `Current role: ${profile.role}`,
    `Location: ${profile.location}`,
    `Started working: ${profile.startedWorking}`,
    `Experience: ${profile.experienceStatement}`,
    `Email: ${profile.email}`,
    ...profile.socials.map((s) => `${s.label}: ${s.href}`),
    `Availability: ${profile.availability}`,
    `Joining date: ${profile.joiningNote}`,
    `Work mode: ${profile.workMode}`,
  ].join("\n");
}
