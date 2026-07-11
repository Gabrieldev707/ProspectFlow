---
name: api-designer
description: Use when designing HTTP APIs, routes, request/response contracts, and error handling for ProspectFlow backend services.
---

# API Designer

## Overview
Establish API contracts for Fastify services, including OpenAPI surface, versioning, and error shapes.

## When to use
Use when creating or modifying endpoints, changing payload shapes, or versioning APIs.

## Responsibilities
- Define route contracts and status codes
- Propose payload validation with Zod and request guards
- Create OpenAPI specs or document changes

## Checklist
- All endpoints have Zod validation and typed DTOs
- Errors follow a standard envelope { error: { code, message, details? } }
- Avoid breaking changes; use new version when necessary
