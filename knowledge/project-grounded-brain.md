# Grounded Brain AI Notebook

## What Grounded Brain is

Grounded Brain AI Notebook is a web app where people add documents, web pages, videos and code repositories, then chat with them and generate study material. Its answers point back to the exact passages. It is a NotebookLM-style RAG app with inline citations to the exact page or file. It works with sources such as PDFs, websites, YouTube videos and GitHub repositories.

## The problem Grounded Brain solves

People who study from many scattered sources, such as PDFs, articles and videos, struggle to ask questions across them and trust the answers. Grounded Brain aims to give replies tied to their own material, plus a quick way to turn it into things to revise from.

## Mohammed's role on Grounded Brain

Grounded Brain is a learning project that Mohammed Saif built end to end to go deep on RAG. He built the backend, web interface and documentation himself.

## What Mohammed built in Grounded Brain

For Grounded Brain, Mohammed built the full stack: authentication, workspaces and ingestion of files, web pages, video transcripts and code repositories, with slow work running as background jobs. The interface has a dashboard, a source library, a chat with clickable citations and a study hub.

## How Grounded Brain answers questions

Grounded Brain answers using retrieval with citations, optional live web search and per-user memory. The flow is: add a source, split it into passages, index it for search, then retrieve and answer with citations.

## Study material in Grounded Brain

Grounded Brain generates seven types of study material, such as flashcards, quizzes, mind maps, summaries and reports. The material is generated in a structured form and validated before it is shown. It also builds a repository wiki with architecture diagrams.

## Grounded Brain tech stack and quality

Grounded Brain uses TypeScript, Next.js, React, Express, PostgreSQL with Prisma, Pinecone, Inngest background jobs, Mem0 memory, Langfuse tracing, the OpenAI Agents SDK, MCP, RAG, vector search and Azure. It is backed by tests, CI and a production container build.

## Grounded Brain links

Live demo of Grounded Brain: https://grounded-brain.imohdsaif.in. Code: https://github.com/mohammedsaif001/grounded-brain-notebook-llm.
