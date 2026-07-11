---
name: quality-gate
description: Use when defining merge criteria, CI gating, and release readiness checks for ProspectFlow.
---

# Quality Gate

## Overview
Establish the minimal quality criteria required to merge code safely.

## When to use
Use when configuring PR policies, CI checks, or release readiness requirements.

## Responsibilities
- Define required tests and checks
- Ensure code coverage and lint gates are enforced
- Block merge on critical failures

## Checklist
- `pnpm lint` passes
- `pnpm test` passes
- Security and schema checks are green

## Outcome
Clear pass/fail criteria for merges.
