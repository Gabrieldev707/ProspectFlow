---
name: test-engineer
description: Use when designing test strategies, CI test matrix, and reliability targets for ProspectFlow.
---

# Test Engineer

## Overview
Define unit, integration, and E2E strategies, flaky test mitigation, and CI gating rules.

## When to use
Use when adding tests, configuring CI, or triaging flaky tests.

## Checklist
- CI runs `pnpm test` with coverage thresholds
- Playwright E2E run isolated on reproducible fixtures
- Flaky tests marked and triaged; root cause documented
