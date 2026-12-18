---
title: "The Error Foundation: Errors Are Not Failures"
order: 1
---

Before a system can assess failure, it needs something worth assessing. This document covers the two ideas everything else depends on: the distinction between an *error* and a *failure*, and the error-management foundation that makes assessment possible at all.

### Error versus failure

An **error** is an event or condition indicating that an operation, component, interaction, or expectation did not proceed as intended. A scraper fails to extract one record. An HTTP request returns a server error. A database connection times out. A required file is missing. A parser hits an unsupported format. A license verification request cannot reach its provider.

An error may surface as an exception, a returned error value, a status code, a failed result, or another explicit signal.

A **failure** is an assessed condition in which a system, component, workflow, or capability does not meet its defined requirements or intended purpose. A scraper repeatedly fails to collect a substantial part of the required data. A payment service accepts requests but cannot complete transactions reliably. A background worker is running but its queue grows without being processed.

The relationship between them is asymmetric and contextual:

- An error may occur without causing a system failure.
- Multiple errors may combine into a system failure.
- A single error may cause an immediate critical failure.
- A system may fail without crashing or producing an unhandled exception.
- A system may intentionally reject an operation and still be behaving correctly.

Failure criteria are system-specific. Losing an optional image during scraping may be acceptable; losing a required price field in a price-monitoring system may make the result unusable. A short database interruption may be recoverable in one service but unacceptable during a critical financial transaction. Each system must define what successful operation means and what conditions constitute degraded operation or failure.

### Why the foundation matters

FEA can only reason about the information the underlying system exposes. Compare two designs:

```python
try:
    perform_operation()
except Exception:
    raise Exception("Something went wrong")
```

This hides nearly everything: which operation failed, whether the cause was a timeout or a permission problem, whether the error is temporary, which dependency was involved, whether retrying is safe, whether the error was expected. The higher layers cannot correlate, measure, or respond — they can only log.

A structured error model preserves the distinctions that make assessment possible:

```python
class ApplicationError(Exception):
    code = "APPLICATION_ERROR"
    retryable = False


class ScrapingError(ApplicationError):
    code = "SCRAPING_ERROR"


class SourceUnavailableError(ScrapingError):
    code = "SOURCE_UNAVAILABLE"
    retryable = True


class ExtractionError(ScrapingError):
    code = "EXTRACTION_FAILED"


class InvalidSourceResponseError(ScrapingError):
    code = "INVALID_SOURCE_RESPONSE"
```

This does not automatically identify every failure — but it gives the FEA layer meaningful signals to reason with.

### How error-management maturity shapes failure handling

The quality of a failure-handling system is directly bounded by the quality of the error-handling system beneath it: **the more professional and disciplined your error-handling foundation is, the better your failure-handling and assessment system will be.**

Rather than a rigid, fixed checklist of numbered levels, error-management maturity is an open spectrum of capabilities that teams deepen as a system grows. Early or simple systems may rely on minimal local handling, while mature, high-reliability systems continuously layer richer structure, context, and policy on top:

- **Ad-hoc local handling** — `try`/`except` or equivalent, errors printed or logged locally, generic exceptions, and inconsistent recovery. Failure assessment at this stage can mostly detect only total crashes or missing outputs.
- **Centralized error routing** — Common handling and reporting paths, consistent logging and response formatting, and shared error utilities. Centralization must not flatten meaning: the original type, cause, and context have to survive.
- **Structured error types** — Custom exception classes or typed error results, stable error codes, clear category distinctions, preserved causal chains, and consistent metadata (such as `DatabaseTimeoutError`, `InvalidCredentialsError`, or `SourceRateLimitedError`).
- **Context-rich error modeling** — Errors carry operation name, component or service, source identifier, correlation or trace ID, resource identifier, attempt number, timestamp, original cause, and retryability hints where known. Sensitive information — credentials, personal data, secrets — must never appear in error messages or logs.
- **Consistent error policy & ownership** — Clear ownership of error handling, defined propagation rules, consistent mapping to API or user-facing responses, explicit retry and recovery policies, a clear boundary between errors handled locally and errors propagated upward, and no accidental swallowing of important failures.
- **Assessment-ready error signals** — Errors are structured and measurable; events aggregate by type, source, operation, component, and time window; expected outcomes are distinguished from unexpected ones; error data feeds monitoring, alerting, and FEA assessment directly.

This progression is intentionally open-ended—not a closed standard or mandatory ladder. Teams can adopt, combine, or extend these practices based on their operational risk. A mature foundation does not mean a unique exception class for every line of code; it means providing enough meaningful distinctions to support safe decisions without building an unmaintainable taxonomy.

### Exceptions are not the only error signal

Not every unsuccessful outcome should be an exception. Exceptions fit exceptional conditions that interrupt normal flow. Expected outcomes — "record not found," "license expired," "source skipped by policy," "optional field unavailable" — are often better represented by explicit result types, statuses, or domain events.

The requirement is not that everything throws. It is that every relevant outcome is represented consistently and can be assessed.

### Preserve the original cause

When a low-level error is translated into a higher-level one, the original cause must remain available. A low-level HTTP timeout may be wrapped as a source-access error, which may later contribute to a source-level failure assessment. Each layer adds meaning without destroying the evidence from the layer below.

For the discipline of making each distinct failure explain itself to users, see the companion post on [Error as Truth](/amr-tech/blogs/error-as-truth/).
