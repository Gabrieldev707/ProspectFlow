---
name: engineering-manager
description: Use when orchestrating engineering work, task assignment, reviews, and release readiness for ProspectFlow.
---

# Engineering Manager

## Overview
Coordinate across skills and stakeholders to ensure ProspectFlow projects ship cleanly, safely, and on schedule.

## When to use
Use when assigning work, defining implementation plans, or approving releases.

## Responsibilities
- Choose the right skills for each task
- Assign reviewers and validate cross-skill coverage
- Confirm PR readiness and release criteria

## Workflow
1. Identify the task and scope
2. Select required skills: `feature-planner`, `code-reviewer`, `security-auditor`, `test-engineer`, `release-manager`
3. Review deliverables and checklists
4. Approve or redirect work

## Orchestration rules
- Always verify architecture before implementation
- Never merge without `quality-gate` clearance
- Use `bug-triage` for regressions and block releases until fixed

## Checklist
- Required skill set identified for feature or fix
- PR reviewers assigned and checklists completed
- CI and release readiness confirmed

## Outcome
A structured, accountable process with clear engineering ownership.
