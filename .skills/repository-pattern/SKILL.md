---
name: repository-pattern
description: Use when organizing data access using the Repository Pattern to prevent direct Prisma usage outside repository modules.
---

# Repository Pattern

## Overview
Enforce repository abstraction for data access; repositories mediate all Prisma interactions.

## When to use
Use when implementing or refactoring data access logic.

## Rules
- All DB access must be in `src/repositories/*`
- Repositories expose typed interfaces used by services
- No Prisma client instantiation outside repository layer

## Checklist
- Repositories have unit tests mocking Prisma
- Transactions handled inside repositories or via service orchestration
