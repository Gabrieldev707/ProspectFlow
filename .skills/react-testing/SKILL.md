---
name: react-testing
description: Use when writing unit and integration tests for React components, hooks, and flows using Playwright and testing libraries.
---

# React Testing

## Overview
Patterns for testable React components, integration flows, and Playwright E2E where applicable.

## When to use
Use when authoring tests for components, forms, or user flows, and for flaky test debugging.

## Responsibilities
- Provide test structure and fixtures
- Recommend test patterns for React Hook Form and async flows
- Ensure tests run reliably under TDD

## Checklist
- Tests exercised via `npm test` or `pnpm test`
- Use real DOM (JSDOM) for unit tests; Playwright for end-to-end
