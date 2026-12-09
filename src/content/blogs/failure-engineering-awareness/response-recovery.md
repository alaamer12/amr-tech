---
title: "Pillar Three: Failure Response, Policy, and Recovery"
order: 5
---

Once a failure has been identified and assessed, the system must decide what to do. The response is selected according to scope, origin, intent, behavior, severity, impact, and system policy — and it must be proportionate. Shutting down a whole system because one of fifty sources is failing is as wrong as ignoring a critical invariant violation.

### The ten response strategies

| Strategy | Meaning |
| :--- | :--- |
| **Ignore** | Take no further action when the outcome is known to be harmless and permitted. |
| **Record** | Log or emit an event for later analysis. |
| **Retry** | Repeat an operation when retrying is safe and potentially useful. |
| **Fallback** | Use an alternative provider, method, or result. |
| **Isolate** | Temporarily remove a failing source or component from normal work. |
| **Degrade** | Continue with reduced functionality. |
| **Recover** | Perform a defined recovery procedure. |
| **Escalate** | Notify an operator or a higher-level decision process. |
| **Abort** | Stop the affected operation or workflow. |
| **Shutdown** | Stop a component or system when continuing would be unsafe or invalid. |

### Local response versus system-level response

A single operation failure should not automatically shut down an entire system. If one of fifty scraping sources is failing, the system may isolate that source and continue processing the other forty-nine. But if a critical invariant is violated — a financial transaction entering an uncertain or inconsistent state — the affected workflow may need to stop immediately.

The scope of the response follows the scope of the assessed failure. That is the entire point of the classification work upstream.

### Policy-driven response

Responses should be defined through explicit policies rather than scattered, arbitrary conditionals. A policy may consider the error type and code, the source or component, failure rate, time window, consecutive failure count, severity and impact, whether the operation is safe to retry, whether a fallback exists, security or business constraints, and whether human approval is required.

Policies should have clear ownership, safe defaults, and auditable decisions — every automated action should be explainable after the fact.

### Authority and decision ownership

FEA supports two modes of response:

**Automatic response** — the system executes a previously approved policy, such as retrying a transient request or isolating a failing source.

**Advisory response** — the system reports an assessment and recommends an action, but a human or domain-specific component makes the final decision.

The FEA layer must not silently override business rules, security controls, or domain ownership. It executes only actions it is explicitly authorized to perform.

### Licensing: when "failure" is correct behavior

A commercial application enforcing license policy shows why intent and context matter. A valid license, an expired license, an invalid key, an unreachable verification provider, tampered license data, and a bypass attempt are not identical technical exceptions — and must not be treated as such.

An expired license may be a valid business-policy condition rather than a software defect: the application behaves *correctly* when it denies access to licensed functionality. A failed license check does not prove malicious intent. The appropriate responses differ accordingly:

- Deny access to paid features.
- Preserve access to explicitly permitted features.
- Request license renewal.
- Retry verification when the provider is temporarily unavailable.
- Enter a policy-defined limited mode.
- Record and investigate suspected tampering.
- Escalate security-relevant events.

The key principle: the response depends on the *meaning and impact* of the condition — not merely on the fact that an operation returned an error.

### Recovery is not finished when the action runs

A response is not complete when an action has been attempted — it is complete when the outcome is validated. A retry must be checked for success. A fallback must be checked for acceptable output. An isolated source must be tested before reactivation. A restarted worker must demonstrate that it is processing work. A recovered database connection must be verified before dependent workflows resume.

Recovery validation answers five questions:

1. Did the original problem stop?
2. Did the affected capability return to its required behavior?
3. Is the output correct and complete enough?
4. Did the recovery create new errors?
5. Is the system stable over an appropriate observation period?

After recovery, the system returns to continuous assessment. A recovery action must not hide an unresolved underlying problem — and a single successful retry is not proof of restored operation.
