# D365 B2B Commerce AI Assistant

## What the D365 B2B Commerce AI Assistant is

The D365 B2B Commerce AI Assistant is a chat assistant for D365 B2B Commerce customers. It answers account, order and product questions from live data, and guides customers through adding items to the cart.

## The problem the D365 assistant solves

D365 B2B Commerce customers had to go through several storefront screens to check balances, invoices, orders and stock, or to build a cart from a spreadsheet.

## Mohammed's role on the D365 assistant

At Basofa Consulting, Mohammed Saif built the D365 B2B Commerce AI Assistant end to end, then optimised it with a two-model setup. He architected the assistant.

## How the D365 assistant was built

Mohammed built the D365 assistant as a standalone service on Azure OpenAI and the OpenAI Agents SDK, with about 30 tools over the D365 Commerce endpoint. It answers questions on accounts, invoices, orders, products and warranty, confirms before changing the cart, accepts CSV or Excel bulk orders, and is also available as an MCP server. Its technologies include Node.js, Express and TypeScript.

## D365 assistant architecture

In the D365 B2B Commerce AI Assistant, a request goes from the storefront chat to a router model, then to the main agent model, which uses tool groups that call the D365 Commerce endpoint.

## Reducing LLM cost in the D365 assistant

To keep model calls lean in the D365 assistant, Mohammed trimmed prompts, merged tools and added prompt caching, then introduced a router model that picks only the tool groups each request needs. This lowered LLM cost per request.

## Checking quality in the D365 assistant

For the D365 assistant, evals with an LLM judge and cost logging verified each change, so that cost reductions were checked against answer quality.
