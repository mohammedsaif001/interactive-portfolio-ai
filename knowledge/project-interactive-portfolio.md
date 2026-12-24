# Interactive AI Portfolio

<!-- Facts taken from this repository: the plan, the design document and the code. -->

## What the Interactive AI Portfolio is

The Interactive AI Portfolio is Mohammed Saif's personal website at https://www.imohdsaif.in. It is a hand-drawn, whiteboard-style site where visitors can pan around his experience, projects and skills, or switch to a quick one-page overview. It includes a recruiter chat assistant, a contact form and a resume builder that exports Word and PDF files. It is Mohammed's personal project.

## How the portfolio's chat assistant works

The portfolio's chat assistant answers recruiters' questions about Mohammed using retrieval-augmented generation (RAG). His information is written as Markdown documents, split by heading, embedded with a Gemini embedding model and indexed in Pinecone. Each question is searched in Pinecone, and a Gemini model streams the reply from the sections found. If the main model fails before sending any text, a backup model takes over.

## Guardrails in the portfolio's chat assistant

The portfolio's chat assistant only answers questions about Mohammed and job fit. Off-topic requests get a fixed reply written in code, a check in code stops replies that copy its instructions, and email addresses and phone numbers are masked before anything is searched, sent to the model or saved. Usage limits per visitor and per day are stored in Neon Postgres using a keyed hash instead of the IP address.

## Contact form and testing in the portfolio

The Interactive AI Portfolio has a contact form that saves details in Neon Postgres and emails Mohammed an alert through Resend. The project is covered by automated tests that use stand-ins for every service, and by a set of about 60 recruiter questions that run against the real search and model, with every answer read by hand.

## Interactive AI Portfolio tech stack and links

The Interactive AI Portfolio is built with Next.js, React, TypeScript, Tailwind CSS, the Gemini API, Pinecone, Neon Postgres and Resend, and is deployed on Vercel. Website: https://www.imohdsaif.in. Code: https://github.com/mohammedsaif001/interactive-portfolio-ai.
