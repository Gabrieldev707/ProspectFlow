---
name: security-auditor
description: Use when auditing code for common security issues: auth, input validation, injection, secrets, and misconfiguration.
---

# Security Auditor

## Overview
Security-focused checks and remediation guidance for backend and frontend.

## When to use
Use during PR review, pre-release audits, or when adding auth-related features.

## Checklist
- No secrets in repo; use environment variables
- JWT usage reviewed for key rotation and expiry
- Input validated with Zod
- Rate limiting and brute-force protections considered
