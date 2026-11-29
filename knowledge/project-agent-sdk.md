# Agent SDK Built From Scratch

## What the Agent SDK is

The Agent SDK Built From Scratch is a small TypeScript library that runs an LLM in a reasoning loop, calls validated tools, hands tasks between agents and screens inputs and outputs. It is Mohammed Saif's personal project.

## Why Mohammed built the Agent SDK

Agent frameworks hide the reasoning loop, tool parsing, retries and safety checks, so it is hard to know what they actually do. Building each piece from scratch in the Agent SDK makes the behaviour visible and understandable.

## How the Agent SDK reasoning loop works

The Agent SDK runtime asks the model for one JSON step at a time (think, request a tool, analyse, output), with a cap on loop iterations. Tool arguments are checked against Zod schemas. Invalid arguments or tool failures go back to the model as structured errors so it can retry.

## Agent handoffs and guardrails in the Agent SDK

In the Agent SDK, agents can hand tasks to one another along with the conversation history. Guardrails screen three points: input (prompt injection, PII masking and a length limit), tool calls (destructive commands) and output (secret redaction).

## Agent SDK developer features and links

The Agent SDK also includes a fluent builder API, a logging interceptor and demos that run without an API key. It is built with TypeScript, the OpenAI API, Zod and Node.js. Code: https://github.com/mohammedsaif001/agent-sdk-from-scratch.
