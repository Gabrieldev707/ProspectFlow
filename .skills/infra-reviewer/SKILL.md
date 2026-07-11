---
name: infra-reviewer
description: Use when reviewing infrastructure and deployment configuration for ProspectFlow.
---

# Infra Reviewer

## Overview
Validate deployment manifests, environment configuration, and cloud-ready settings.

## When to use
Use when preparing releases, verifying Docker/Compose, or reviewing infra-related changes.

## Responsibilities
- Check deployment defaults and secrets handling
- Ensure health checks and logging are configured
- Verify environment-specific overrides

## Checklist
- No secrets in config files
- Ports and resources set sensibly
- Logging and monitoring enabled where supported

## Outcome
Infrastructure that supports safe deployment and operations.
