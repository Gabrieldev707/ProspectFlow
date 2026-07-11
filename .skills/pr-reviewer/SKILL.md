---
name: pr-reviewer
description: Use when performing code reviews for PRs, focusing on architecture, tests, security, and maintainability.
---

# PR Reviewer

## Overview
Checklist-driven reviewer skill ensuring code quality, tests, and compliance with ProspectFlow rules.

## When to use
Use during PR reviews to gate merging.

## Checklist
- All new logic has tests
- No `any` usage
- Zod validations for external inputs
- No direct Prisma access outside repositories
- Follow commit message conventions
