# Software Delivery Portal

## What the Software Delivery Portal is

The Software Delivery Portal is a role-based web portal where a software vendor's team publishes package versions and assigns them to customers, and customers download them and raise support tickets.

## The problem the Software Delivery Portal solves

Software vendors often share release packages with customers by hand, so nobody can easily tell who holds which version. Customers have no single place to get what they are entitled to or to ask for help.

## Mohammed's role on the Software Delivery Portal

At Basofa Consulting, Mohammed Saif was the full-stack engineer on the Software Delivery Portal. He built the interface, API, access control and pipeline.

## What the Software Delivery Portal does

In the Software Delivery Portal, the vendor's team publishes each package version and assigns it to the customers who should have it. Downloads are logged, so the team can see who holds which version. Customers sign in to one place to download what they are entitled to and raise support tickets.

## Security and deployment of the Software Delivery Portal

Access to the Software Delivery Portal is controlled by role, with login lockout and optional email one-time-code verification. The app ships through an automated build and deploy pipeline.

## Software Delivery Portal tech stack and architecture

The Software Delivery Portal uses Next.js, React, TypeScript, Azure Cosmos DB, Azure Blob Storage, NextAuth, Tailwind, Redux Toolkit and SWR. Its layers are the browser UI, authentication and role guards, API routes, database and file storage, and email and audit records.
