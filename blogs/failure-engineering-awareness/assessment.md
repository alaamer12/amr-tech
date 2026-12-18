---
title: "Pillar Two: Failure Context and Assessment"
order: 3
---

Classification describes the signal. Assessment determines what it *means*. This pillar moves beyond individual errors and evaluates their relationships, distribution, timing, and impact — answering the question a dashboard cannot: is this actually a problem, and for whom?

### A. Failure location

Identify the exact stage or boundary where the problem occurred, not just the component that surfaced it. In a scraping pipeline:

```mermaid
flowchart TD
    subgraph Scraper["Scraping System"]
        A["Source A<br/>Request · Response · Extraction"]
        B["Source B<br/>Request · Response · Extraction"]
        X["Source X<br/>Request ✓ · Response ✓ · Extraction ✗"]
    end
```

Pinning the failure to the *extraction* stage of Source X prevents two common mistakes: blaming the whole source when only one stage fails, and blaming the system when only one source is affected.

### B. Failure correlation

Determine whether failures are related to a particular source, operation, workflow stage, data type, release or configuration, user or tenant, time period, shared dependency, or infrastructure segment.

Correlation is evidence for investigation, not automatic proof of causation. Twenty failures that all started after a deploy are a strong hint — but the deploy is a hypothesis until the evidence confirms it.

### C. Failure distribution

Measure how failures spread across sources, components, users, or workflows. Aggregate metrics hide localized failures:

| Source | Attempts | Failed | Failure rate |
| :--- | ---: | ---: | ---: |
| A | 1,000 | 5 | 0.5% |
| B | 1,000 | 10 | 1% |
| C | 1,000 | 20 | 2% |
| X | 1,000 | 700 | 70% |

The aggregate failure rate is about 18.4% — but Source X accounts for nearly all of it. FEA evaluates both overall health and the relevant subgroups, because the right response to "18.4% of operations failed" is completely different depending on whether the failures are spread evenly or concentrated in one source.

### D. Failure impact

The number of failed operations does not equal the damage done. Impact may involve lost or incomplete data, incorrect results, delayed processing, unavailable functionality, financial loss, security exposure, contractual or regulatory violations, loss of user trust, or failure of a critical business workflow.

Impact is evaluated against the system's purpose and the importance of the affected capability. Losing optional images may be acceptable in a scraper; losing required price data may make the output unusable. As the approach puts it:

> **Failure rate is not the same as failure impact.**

### E. Failure propagation and dependency

A local failure can spread through dependent components:

```mermaid
flowchart TD
    DB["Database Failure"] --> AUTH["Authentication Failure"]
    AUTH --> SESS["Session Failure"]
    SESS --> APP["Application Capability Failure"]
```

FEA identifies dependency relationships and distinguishes an isolated failure from a propagating one. A separate but related concern is *shared dependency failure*: several components failing simultaneously because they rely on the same database, provider, network, or service. The symptoms look like many independent bugs; the cause is one shared dependency.

### F. System purpose and failure criteria

Every system or capability should define what successful operation means:

- A scraper must collect required fields with an acceptable completeness and correctness level.
- A payment system must complete transactions safely and consistently.
- An authentication service must correctly authenticate authorized users and reject unauthorized users.
- A worker system must process its queue within an acceptable time.
- A licensed application must enforce its license policy while preserving the functionality the product is designed to provide.

Failure criteria should be explicit, measurable where possible, and aligned with business and technical requirements. They are the yardstick every assessment is measured against — which is why they belong to the system's owners, not to the error-handling layer.
