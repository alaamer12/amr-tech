---
title: "Pillar One: Failure Identification and Classification"
order: 2
---

The first pillar of FEA determines what kind of failure signal has occurred and how it should be described. Classification is multidimensional — a single label is rarely enough. A failure is described along five independent axes, and the axes combine: an *external, repeated, high-severity source failure* is a different situation from an *internal, isolated, low-severity operation error*, even if both surface as exceptions.

### A. Scope — where is the failure?

Scope describes the level at which the problem is observed:

- **Operation failure:** one execution or task failed.
- **Resource failure:** a specific record, file, transaction, or resource could not be processed.
- **Source failure:** a particular external or internal source is failing.
- **Component failure:** a module, worker, or service is failing.
- **Workflow failure:** a sequence of dependent operations cannot complete.
- **Dependency failure:** a required external or internal dependency is unavailable or unusable.
- **System failure:** the system as a whole cannot meet its defined requirements.

These scopes are related levels, not mutually exclusive labels. An operation failure may contribute to a source failure, which may contribute to a workflow failure. This nesting is what allows a local problem to stay local instead of triggering a system-wide response.

### B. Origin — where did the failure originate?

- **Internal:** a defect, invalid state, configuration problem, or resource problem within the system.
- **External:** a remote provider, user environment, network, or external condition.
- **Dependency-related:** a library, database, service, infrastructure component, or other dependency.
- **Unknown:** the available evidence is insufficient to determine the origin.

Origin must be evidence-based. The system should not confidently label an error as external merely because it happened during an external request — the request may have failed because of a local bug. "Unknown" is a legitimate classification, and often the honest one.

### C. Intent — was the behavior intentional?

- **Accidental:** an unintended error or condition.
- **Intentional:** a deliberate action or policy-driven outcome.
- **Adversarial:** behavior that appears designed to exploit, bypass, abuse, or compromise the system.
- **Unknown:** intent cannot be reliably established.

Intent matters most in security, licensing, authorization, and abuse prevention. A system should distinguish evidence of malicious activity from ordinary user mistakes, and should avoid treating an uncertain signal as proof of malicious intent. An expired license and a tampering attempt may both surface as "license check failed," but they are not the same event.

### D. Behavior — how does the failure occur?

- **Isolated:** occurs once or rarely, without a known pattern.
- **Repeated:** occurs multiple times.
- **Consecutive:** occurs repeatedly in successive attempts.
- **Persistent:** continues over an extended period.
- **Intermittent:** appears and disappears.
- **Correlated:** occurs alongside a shared source, dependency, condition, or event.
- **Cascading:** causes or contributes to failures in dependent operations.

Behavior is what separates a blip from a trend. Five identical errors spread across a day and five identical errors in five consecutive seconds point at different problems, and the classification has to capture that difference.

### E. Severity — how serious is it?

- **Low:** limited impact; normal operation remains largely unaffected.
- **Medium:** noticeable degradation or limited loss of functionality.
- **High:** important functionality is significantly impaired.
- **Critical:** a critical requirement, security boundary, or essential business operation is compromised.

Severity must be based on impact and system requirements, not merely on the exception class or the number of errors. A `NullPointerException` in a cosmetic code path and a `NullPointerException` in a payment path share a type but not a severity.

### Putting the axes together

A normalized failure signal records all five dimensions plus the raw error identity. A typical event carries fields like `error_code`, `scope`, `origin`, `component`, `operation`, `source_id`, `behavior`, `severity`, `timestamp`, `correlation_id`, `attempt`, and `retryable` — enough for the assessment pillar to do its work without re-deriving context from logs.

Classification is deliberately conservative: when the evidence does not support a confident origin or intent, the honest label is `unknown`. Downstream assessment treats `unknown` as a reason to gather more evidence, not as a license to guess.
