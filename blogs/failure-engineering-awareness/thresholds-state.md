---
title: "Thresholds and System State: When Errors Become Failures"
order: 4
---

Assessment needs boundaries: how many errors, over what period, on how many attempts, before a capability counts as degraded or failed? This document covers the threshold machinery and the state model that turns continuous signals into a health verdict.

### A threshold is meaningless without its measurement context

A failure rate of 10% over a month is not equivalent to 10% over a minute. Every threshold is defined by *what it measures, over what window, against what baseline* — never by the number alone.

### Common threshold types

**Time-based thresholds** measure failure over a defined window: last minute, last hour, last 24 hours, last seven days.

**Volume-based thresholds** measure failed operations against a defined number of attempts — for example, 20 failures in the last 100 attempts.

**Consecutive-failure thresholds** measure successive failures — for example, isolating a source after five consecutive unsuccessful attempts.

**Impact-based thresholds** trigger on the importance or consequence of a failure even when the count is low. One corrupted financial transaction outweighs a thousand dropped optional fields.

### Rolling windows beat fixed calendar periods

Rolling windows continuously evaluate recent behavior instead of resetting at arbitrary boundaries. A system might evaluate the last 100 attempts, the last 15 minutes, or the last hour — whichever fits the operation's expected volume and timing. A scraper that runs once a day needs a different window than an API serving thousands of requests per minute.

### Baselines and sample size

A threshold should not fire without considering how much evidence exists. A 50% failure rate from two attempts is weak evidence; a 10% failure rate across 10,000 attempts may be decisive. Assessment should weigh:

- Minimum sample size before a rate means anything.
- The expected baseline for that operation.
- Recent historical behavior and seasonality.
- Scheduled workloads that legitimately change the error mix.
- Confidence and uncertainty in the measurement.
- Whether the data is representative of real conditions.

### Thresholds are not universal constants

A single global threshold is rarely appropriate. A critical payment workflow may tolerate far less than an optional enrichment task; a high-volume scraping source and a rarely-used admin endpoint have different noise floors. Thresholds are calibrated per source, component, and business capability — and recalibrated as workloads evolve.

### An illustrative policy

```python
failure_policy = {
    "source_x": {
        "windows": {
            "1m": {"minimum_attempts": 20, "failure_rate_limit": 0.50},
            "1h": {"minimum_attempts": 100, "failure_rate_limit": 0.20},
            "24h": {"minimum_attempts": 500, "failure_rate_limit": 0.10},
        },
        "max_consecutive_failures": 5,
        "response": "isolate_source",
    }
}
```

This is illustrative configuration, not a recommended universal policy. Note the shape, though: tighter tolerance over short windows (catch acute incidents), looser over long windows (catch chronic decay), a minimum sample size so noise cannot trigger action, and a named response the policy is authorized to take. Real thresholds must be calibrated to workload, requirements, and operational risk.

### The system state model

FEA distinguishes the health of an individual operation from the health of the larger system. A possible state model:

| State | Meaning |
| :--- | :--- |
| **Healthy** | The system meets its defined requirements. |
| **Degraded** | The system remains usable but some capabilities or quality targets are impaired. |
| **Critical** | A major requirement is at risk or a serious failure is developing. |
| **Failed** | The system or capability cannot meet a required outcome. |
| **Recovering** | A recovery action is in progress and success has not yet been validated. |

These states are not a single universal linear sequence. A system can be healthy overall while one optional component is degraded — so state is tracked at each scope: operation, resource or source, component, workflow, and system. The system-level state is derived from defined requirements and the states of relevant capabilities, not from a simplistic count of exceptions.
