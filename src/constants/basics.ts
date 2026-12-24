// Identity, headline copy, contact details and availability.
// Source: Mohammed's LinkedIn profile (scraped 2026-11-09).

export const basics = {
  name: "Mohammed Saif",
  // shown in avatars and the favicon-style badge
  initials: "MS",
  photo: "/images/mohammed-saif.jpg",
  role: "Senior Software Engineer",
  subtitle: "Full-stack · GenAI",
  // cycled by the typing animation in the Hello frame
  rotatingRoles: ["Full-stack engineer", "GenAI Engineer", "D365 eCommerce Developer"],
  location: "Bengaluru, India · Remote or hybrid",
  since: "2021", // first engineering work (TCS iON internship, Oct 2021); full-time roles start Jul 2022
  // Used by the chat assistant (see lib/assistant/basicFacts.ts). The internship is not counted.
  startedWorking: "July 2022",
  experienceStatement: "Mohammed has around 4.5 years of software engineering experience.",
  workMode:
    "Open to remote work or hybrid work in Bengaluru. Can visit offices elsewhere in India when needed, and is open to opportunities abroad. For relocation details, please get in touch with Mohammed directly.",
  joiningNote: "Mohammed is able to join immediately. To discuss how soon he can join, please get in touch with him directly.",
  recommendationsUrl: "https://www.linkedin.com/in/mohammedsaif001/details/recommendations/",
  // one-line pitch under the name
  tagline: "Full-stack engineer shipping GenAI into real enterprise products: tool-calling agents, MCP servers and the storefronts around them.",
  // longer intro, also reused by the chat bot and the FAQ answer "What does Mohammed Saif do?"
  bio: "Senior software engineer building software since 2021: React and Next.js interfaces, Node.js services and Azure OpenAI. Today I design how AI fits into Microsoft D365 Commerce, and lead the sprints, reviews and mentoring around it.",
  availability: "Open to senior full-stack and GenAI engineering roles, remote or hybrid in Bangalore",
  resumeHref: "/resume?download=pdf", // the /resume builder is the single source: this opens it and starts the PDF download. Empty hides every Resume button.
  email: "imohdsaif.ai@gmail.com",
};
