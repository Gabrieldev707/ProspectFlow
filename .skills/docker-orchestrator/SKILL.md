---
name: docker-orchestrator
description: Use when defining Docker and Compose configuration for local development and deployment of ProspectFlow.
---

# Docker Orchestrator

## Overview
Align Dockerfiles and docker-compose setup with reproducible local environments.

## When to use
Use when updating container configuration or troubleshooting environment parity.

## Responsibilities
- Keep service definitions minimal and secure
- Ensure environment variables are explicit
- Verify image build and runtime behavior

## Checklist
- Containers build cleanly
- Local compose mirrors production shape
- Sensitive data not baked into images

## Outcome
Reliable container-based development and deployment.
