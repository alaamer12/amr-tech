---
title: "Worked Example: A Fifty-Source Scraping System"
order: 6
---

This example walks one scenario through all three pillars: a scraper collecting data from fifty sources where one source — Source X — has a high extraction failure rate while its requests and responses succeed normally.

### Step 1 — The raw signal

Forty-nine sources work normally. Source X returns responses, but extraction fails repeatedly. Without structure, this looks like noise in the logs. With a mature, context-rich error foundation, each failure arrives as a structured event carrying an error code, source identifier, operation stage, timestamp, attempt number, correlation identifier, and original cause.

### Step 2 — Identification

Each event classifies cleanly:

- **Scope:** source-level (contributing to a possible workflow impact, but contained).
- **Origin:** external or unknown — the failures happen at an external source, but the evidence does not yet prove whether the cause is the source's markup change or something local.
- **Intent:** unknown — there is no evidence of adversarial behavior, and none should be assumed.
- **Behavior:** repeated and persistent — not isolated blips.
- **Severity:** high for Source X's data completeness, low for the rest of the system.

### Step 3 — Assessment

FEA now evaluates the signals in context:

- Failures are concentrated in Source X — the distribution check from [Pillar Two](./assessment.md) shows other sources healthy.
- The request and response stages succeed; only the extraction stage fails — the location check pins the problem precisely.
- The failure rate exceeds Source X's configured threshold from [the threshold policy](./thresholds-state.md).
- The pattern is repeated across a meaningful sample, not a two-attempt fluke.

The verdict: Source X is degraded-to-failed at source scope; the scraping workflow overall remains healthy because forty-nine sources still meet their requirements. The system state model stays "healthy" at system level with one degraded component — exactly the granularity a single global health flag could never express.

### Step 4 — Response

A configured policy executes an approved, proportionate response:

1. Temporarily isolate Source X.
2. Continue processing the other forty-nine sources.
3. Record the isolation reason for audit.
4. Notify an operator if the policy requires it.
5. Schedule a later health check.
6. Re-enable the source only after successful validation.

Notice what did *not* happen: no system shutdown, no blanket retry storm, no manual emergency. The response matched the assessed scope.

### Step 5 — Recovery validation

The system does not consider Source X recovered because one retry succeeded. It may require a defined number of successful checks, a successful test extraction, or an acceptable success rate over a validation window — the five recovery questions from [Pillar Three](./response-recovery.md).

Only when the source demonstrably extracts correctly again does it rejoin the pipeline. Throughout the entire episode, the rest of the system remained operational — which is the practical payoff of distinguishing local failure, source-level failure, and system-level failure.
