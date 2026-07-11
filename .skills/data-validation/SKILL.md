---
name: data-validation
description: Use when defining runtime validation and schema contracts for incoming data in ProspectFlow.
---

# Data Validation

## Overview
Use Zod and typed validators to enforce contract boundaries and prevent invalid inputs.

## When to use
Use when accepting external payloads, parsing query params, or validating form submissions.

## Responsibilities
- Define Zod schemas for request shapes
- Keep validation close to the boundary
- Return consistent validation errors

## Checklist
- All external inputs validated before business logic
- Runtime schemas mirror TypeScript types
- Validation errors are safe and descriptive

## Outcome
Fail-fast validation that reduces downstream bugs.
