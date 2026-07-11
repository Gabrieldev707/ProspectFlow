---
name: typescript-specialist
description: Use when enforcing TypeScript best practices, strict typing, and migration strategies for ProspectFlow's codebase.
---

# TypeScript Specialist

## Overview
Guidance and rules for applying strict TypeScript in a large React + Vite codebase.

## When to use
Use when introducing new types, refactoring to stricter typings, or reviewing PRs for type-safety regressions.

## When NOT to use
Do not use for transient prototyping or external library upgrades without compatibility checks.

## Responsibilities
- Ensure `noImplicitAny`, `strict` options are enforced
- Review complex types and generics for maintainability
- Recommend utility types and keep types normalized across the repo

## Checklist
- No `any` usage allowed; use precise types or TODOs with `@ts-expect-error` only when necessary
- Expose typed interfaces for services and repository layers
- Use Zod schemas where runtime validation is required

## Examples
- Replace ad-hoc objects with well-typed DTOs

## Conventions
- Put shared types under `src/types/`
- Keep module augmentation minimal

## Acceptance criteria
- PRs pass `tsc --noEmit`
- New modules include types and Zod schemas where needed
