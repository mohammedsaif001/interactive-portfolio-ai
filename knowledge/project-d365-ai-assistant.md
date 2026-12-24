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

To keep model calls lean in the D365 assistant, Mohammed trimmed prompts, merged tools and added prompt caching, then introduced a router model that answers greetings and off-topic messages itself and picks only the tool groups each request needs. Measured on the assistant's eval suite, input tokens per model call fell by about 40% (from about 14,400 to about 8,400), 84 to 98% of input was served from the prompt cache, the cost of the same eval messages fell by 18 to 33%, and small talk and off-topic messages cost 63 to 69% less because they no longer reach the main model.

## Checking quality in the D365 assistant

For the D365 assistant, evals with an LLM judge and cost logging verified each change, so that cost reductions were checked against answer quality. The latest eval run passed 176 of 180 cases (97.8%).

## How the D365 assistant's router works

In the D365 B2B Commerce AI Assistant, a small router model reads each new message with the last few messages. It answers greetings and off-topic messages itself, so they never reach the main model. For business questions, it picks which tool groups the main model gets, such as orders, products, cart or invoices. Follow-up messages keep the groups already loaded, and if the router fails or times out, every tool is loaded so the request still works.

## How the D365 assistant's evals work

The D365 assistant's eval suite has about 180 cases covering routing, small talk, off-topic and safety requests, accounts, invoices, orders, products, cart, bulk upload, documents, warranty and discounts. Tool calls are checked by code, text replies are graded by an LLM judge, and each run reports tokens and cost per category, so every change is checked for both quality and cost.

## What Mohammed would improve next in the D365 assistant

Next steps Mohammed noted for the D365 assistant are trying a cheaper router model and watching real traffic for routing mistakes.
