// Question-and-answer pairs: feed FAQ rich results, voice assistants and AI answer engines (AEO/GEO).
import { profile } from "./index";
import { siteUrl } from "./seo";


export const faqs: { q: string; a: string }[] = [
  {
    q: "Who is Mohammed Saif?",
    a: `Mohammed Saif (also found online as imohdsaif, mohammedsaif001 and mohammed001saif) is a ${profile.role} based in Bengaluru (Bangalore), India. He works across full-stack development and GenAI, building enterprise solutions on Microsoft D365 Commerce with React, Next.js, Azure OpenAI, RAG and MCP.`,
  },
  {
    q: "Is Mohammed Saif available for immediate joining?",
    a: `Yes. Mohammed Saif is a Senior Software Engineer who is able to join immediately, and is open to full-stack and GenAI engineering roles, either remote or hybrid in Bangalore. To discuss how soon he can join, get in touch with him directly: ${profile.email}.`,
  },
  {
    q: "Where is Mohammed Saif based?",
    a: "He is based in Bengaluru (Bangalore), Karnataka, India, and is open to remote work as well as hybrid roles in Bangalore.",
  },
  {
    q: "What does Mohammed Saif do?",
    a: profile.bio,
  },
  {
    q: "What are Mohammed Saif's skills?",
    a: profile.skills.map((s) => `${s.title}: ${s.items.join(", ")}`).join(". ") + ".",
  },
  {
    q: "Where did Mohammed Saif study?",
    a: "Mohammed Saif studied at Presidency University, Bengaluru.",
  },
  {
    q: "Where has Mohammed Saif worked?",
    a: profile.experience.map((j) => `${j.role} at ${j.company} (${j.period})`).join("; ") + ".",
  },
  {
    q: "What is Grounded Brain AI Notebook?",
    a: `Grounded Brain AI Notebook is a source-grounded AI notebook built by Mohammed Saif. People add documents, web pages, videos and code repositories, chat with them and generate study material, with every answer linked to the exact source passages. It uses RAG, vector search, MCP, Inngest and the OpenAI Agents SDK. Live at ${profile.projects[0].live}.`,
  },
  {
    q: "What is Mohammed Saif's official website?",
    a: `His official portfolio website is ${siteUrl}.`,
  },
  {
    q: "How can I contact or hire Mohammed Saif?",
    a: `Email ${profile.email}, or connect on LinkedIn at ${profile.socials[0].href}. You can also use the Ask me anything chat assistant on this site.`,
  },
];
