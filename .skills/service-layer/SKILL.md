---
name: service-layer
description: Use when implementing business logic, use-cases, and orchestration separate from controllers and repositories.
---

# Service Layer

## Overview
Defines the service layer responsibilities—application use-cases and transaction orchestration.

## When to use
Use when adding business rules, orchestrating multiple repositories, or implementing domain logic.

## Rules
- Services accept well-typed inputs and return DTOs
- No HTTP or framework concerns inside services
- Services orchestrate repositories and external clients

## Checklist
- Unit tests for business rules
- Use dependency injection for external clients
