---
title: "Telegram Test Data Centers in 2026: What Still Works, What Broke & The Session Controller Architecture"
description: "Deep engineering study clarifying that Telegram Test DCs 1/2/3 remain operational in December 2026 even though synthetic +99966XYYYY accounts are disabled, mobile-only SMS registration, locked free Stars, Intent vs. Actual state machines, and a polyglot Session Controller blueprint."
date: 2026-12-28
category: "Software Architecture"
tags: ["telegram-test-dc", "mtproto", "tdlib", "state-machines", "qa-infrastructure", "bot-testing"]
thumbnail: ./_assets/cover-telegram-test-dc.jpg
order: 5
lang: en
---

A widespread misconception among bot developers in 2025–2026 is that *"Telegram shut down its Test Data Centers."* That confusion collapses **two completely separate subsystems** into one:

1. **Telegram's parallel Test DC server infrastructure** (`DC 1/2/3` MTProto endpoints and Bot API `/test/` routing) **still exists and remains actively operated as of December 2026**—Telegram itself used the Test Server in November 2026 to stage unreleased in-message HTML widget features.
2. **Telegram's synthetic `+99966XYYYY` public test accounts** **were disabled for regular developers starting in late 2024**, now returning `400 PHONE_CODE_INVALID` (confirmed by TDLib maintainer `levlam` in `tdlib/td#3361` & `#3370` and Go's `gotd/td`).

Compounding the friction, Telegram also restricted **new-account SMS registration strictly to official mobile apps** and **locked down free Telegram Stars top-ups** on the test server in late 2025 due to abuse. This deep engineering study maps exactly what still works, what broke, and how to architect a **Two-Tier Isolated QA Environment Controller** that prevents session corruption, flood-wait storms, and production bleed.

> **Key Takeaways**
> - **Test DCs are alive; `+99966XYYYY` synthetic numbers are dead:** Never hardcode `+99966XYYYY` in CI or onboarding docs—it fails immediately with `400 PHONE_CODE_INVALID`.
> - **Bootstrap once on an official mobile app, never inside CI:** Register 1–3 real phone numbers on the Test DC via the official **iOS Debug Menu** (10 taps on Settings → Accounts → Login → Test) or the **Telegram Android Beta APK** (Google Play's standard Android app strips Test DC login), then mint a cached MTProto session using the in-app OTP code.
> - **Test DC flood limits and anti-spam bans are NOT relaxed:** Expect production-grade `FLOOD_WAIT_X` ceilings (<30 msg/s broadcast, stricter per-chat user limits) and real account bans if automated loops hammer Test DC directly.
> - **Own session lifecycles centrally:** Route **95% of automated/agentic QA** to a zero-auth local mock server and gate the final 5% through a single **Environment & Session Controller** enforcing strict profile isolation, OS lockfiles, epoch-guarded leases, and fail-fast cooldown/quarantine transitions.

---

## 1. Fact Verification: What Still Works vs. What Broke (2024–2026)

| Component / Capability | Status (Dec 2026) | Verified Details & Engineering Impact |
| :--- | :---: | :--- |
| **Test DC 1 / 2 / 3 MTProto IPs** (`149.154.175.10`, `149.154.167.40`, `149.154.175.117`, port `443`) | **Operational** | Hardcoded in `gotd/td` (`dcs/test.go`), Telethon v2, WTelegramClient, and TDLib (`use_test_dc=true`). |
| **Bot API `/test/` Routing** (`https://api.telegram.org/botTOKEN/test/METHOD`) | **Operational** | Requires a dedicated bot created via the Test DC's isolated `@BotFather`; production tokens never work on `/test/`. |
| **HTTP Mini Apps Without TLS** | **Operational** | Explicitly allowed on Test DC so developers can test local Web Apps without setting up HTTPS certificates. |
| **Unreleased Feature Staging** | **Operational** | Telegram staged unreleased in-message HTML widgets on Test DC in November 2026. |
| **Synthetic `+99966XYYYY` Public Accounts** | **Disabled** | Returns `400 PHONE_CODE_INVALID` for regular developers and Google Play reviewers (only Apple App Store review retains special access). |
| **Desktop / Third-Party SMS Registration** | **Blocked Server-Side** | Confirmed by `john-preston` (`tdesktop#26361`) and `levlam` (`tdlib/td#3361`); Desktop (`Shift+Alt+Right-click` Add Account) and Web K (`web.telegram.org/k/?test=1`) can log in *only after* mobile registration, and scanning a Test DC QR from a **production** mobile app fails with `AUTH_TOKEN_INVALID2`. |
| **Free Telegram Stars Top-Ups** (`@izpremiumbot` / Stripe test cards) | **Locked / Disabled** | Confirmed Oct–Nov 2025 (`tdesktop#29956`) due to abuse; validate fiat payments via Stripe TEST MODE and mock Stars payloads locally. |
| **Flood Limits & Anti-Spam Bans** | **Enforced (Production Parity)** | Real accounts still trigger `420 FLOOD_WAIT_X` and `USER_DEACTIVATED_BAN` on Test DC. |

---

## 2. Concern Boundaries & Ownership Hierarchy

Most Test DC failures come from collapsing one-time provisioning, session storage, and per-test execution into a single script. Separating ownership eliminates those collisions:

1. **Level 1 — Human Provisioner (Out-of-Band):** Performs one-time phone signup via iOS 10-tap Debug Menu or Android Beta APK, creates the test-env bot via Test DC `@BotFather`, seeds pre-trusted contacts across 1–3 test accounts (public engineering discussions in `tdlib/td#3083` noted 4–5 pre-registered mutual-contact accounts reduced flood waits—yet 1 was still banned almost immediately), and mints an encrypted session string via the in-app OTP.
2. **Level 2 — Environment & Session Controller (Single Runtime Owner):** Owns the immutable **Environment Profile Registry** (`local_mock`, `telegram_test_dc`, `telegram_prod_staging`), enforces hard profile binding (`bot_api_url` must contain `/test/` when targeting Test DC; zero cross-DC session file reuse), acquires an OS advisory lockfile (`flock`), tracks `FLOOD_WAIT` cooldowns, and issues single-holder **Epoch-Guarded Leases**.
3. **Level 3 — Transport Adapters:** Thin interchangeable seams for Local Mock (`http://localhost:8081/bot...`), Test DC Bot API (`https://api.telegram.org/botTOKEN/test/...`), and Test DC MTProto (`149.154.167.40:443`).
4. **Level 4 — Ephemeral Leases (Test Cases / AI Agents):** Receive time-bounded, `allowed_chat_ids`-scoped handles. Individual tests **never** create MTProto clients, read raw phone numbers, or call `sleep(3)` waiting on replies.

---

## 3. Dual State Machines: Controller Intent vs. Wire Reality

```mermaid
stateDiagram-v2
    [*] --> IDLE
    IDLE --> ENSURE_READY: requestLease(profile)
    ENSURE_READY --> LEASED: Cached Test DC session ready (epoch += 1)
    ENSURE_READY --> COOLDOWN: FLOOD_WAIT > threshold
    ENSURE_READY --> SUSPENDED: USER_DEACTIVATED_BAN / PHONE_CODE_INVALID
    LEASED --> IDLE: releaseLease() or timeout (keep warm)
    COOLDOWN --> IDLE: retry_after elapsed
    IDLE --> DISPOSE: disposeAll() / SIGINT
    LEASED --> DISPOSE: disposeAll() / SIGINT
```

| Layer | States | Key Invariants & Failure Guards |
| :--- | :--- | :--- |
| **Intent State (Controller)** | `IDLE`, `ENSURE_READY`, `LEASED`, `COOLDOWN`, `SUSPENDED`, `DISPOSE` | Only one writer holds a lease per Test DC account; `releaseLease()` detaches update listeners and cancels pending waiters while keeping the MTProto auth key warm. |
| **Actual Runtime State (Wire)** | `UNPROVISIONED`, `DISCONNECTED`, `CONNECTING_DC`, `AWAITING_INAPP_OTP`, `READY`, `ACTIVE_IN_FLIGHT`, `FLOOD_LIMITED`, `REVOKED_OR_BANNED`, `DISPOSED` | `PHONE_CODE_INVALID` and `USER_DEACTIVATED_BAN` are **terminal** (never auto-retried); `FLOOD_WAIT_X` enters `COOLDOWN` and demotes CI cleanly to Local Mock if `X > 30s`. |

### Defending Against Stale Replies & Dual-Process Corruption
* **Monotonic Epoch + `baseline_message_id` Windowing:** Before sending a command, record `epoch += 1` and the chat's current `baseline_message_id`. If Test A's slow `/report` command times out and arrives during Test B's `/ping`, any incoming update with `epoch != currentEpoch` or `message_id <= baseline_message_id` is discarded silently.
* **Entity & Peer Caching:** Resolve the test bot's `InputPeer` once per suite rather than calling `contacts.resolveUsername` on every message (repeated username resolution triggers rapid flood waits).
* **OS Lockfile:** Prevent `409 Conflict` (dual `getUpdates` pollers) and corrupted SQLite/TDLib databases when a human opens a TUI/CLI alongside an AI agent.

---

## 4. Polyglot Blueprint: Environment Profile Guard & Epoch-Guarded Lease

### Python (`asyncio` Lock + Timeout + Strict `/test` URL Guard)

```python
from dataclasses import dataclass
from enum import Enum
import asyncio

class EnvKind(Enum):
    LOCAL_MOCK = "local_mock"
    TELEGRAM_TEST_DC = "telegram_test_dc"

@dataclass(frozen=True)
class EnvProfile:
    kind: EnvKind
    bot_token: str
    session_namespace: str
    allowed_chat_ids: frozenset[int]
    mock_base_url: str = "http://localhost:8081"

    def bot_api_base(self) -> str:
        if self.kind is EnvKind.LOCAL_MOCK:
            return f"{self.mock_base_url}/bot{self.bot_token}"
        return f"https://api.telegram.org/bot{self.bot_token}/test"

class SessionController:
    def __init__(self, profile: EnvProfile) -> None:
        self._profile = profile
        self._lock = asyncio.Lock()
        self._epoch = 0

    async def run_leased(self, chat_id: int, timeout_s: float, op):
        if chat_id not in self._profile.allowed_chat_ids:
            raise PermissionError(f"Chat {chat_id} outside QA allowlist")
        async with self._lock:
            self._epoch += 1
            my_epoch = self._epoch
            async with asyncio.timeout(timeout_s):
                result = await op(my_epoch)
                if my_epoch != self._epoch:
                    raise asyncio.CancelledError("Stale epoch result discarded")
                return result
```

### TypeScript (`AbortController` Cooperative Cancellation)

```typescript
type EnvKind = "local_mock" | "telegram_test_dc";

interface EnvProfile {
  readonly kind: EnvKind;
  readonly botToken: string;
  readonly allowedChatIds: ReadonlySet<number>;
  readonly mockBaseUrl?: string;
}

export function resolveBotApiBase(profile: EnvProfile): string {
  if (profile.kind === "local_mock") {
    return `${profile.mockBaseUrl ?? "http://localhost:8081"}/bot${profile.botToken}`;
  }
  return `https://api.telegram.org/bot${profile.botToken}/test`;
}

export class QaLeaseController {
  private epoch = 0;
  private activeController: AbortController | null = null;

  async execute<T>(
    chatId: number,
    profile: EnvProfile,
    timeoutMs: number,
    fn: (signal: AbortSignal, epoch: number) => Promise<T>
  ): Promise<T> {
    if (!profile.allowedChatIds.has(chatId)) {
      throw new Error(`Blocked write to non-allowlisted chat ${chatId}`);
    }
    this.activeController?.abort(new Error("Preempted by newer QA lease"));
    const myEpoch = ++this.epoch;
    const ac = new AbortController();
    this.activeController = ac;
    const timer = setTimeout(() => ac.abort(new Error("QA step timeout")), timeoutMs);

    try {
      const value = await fn(ac.signal, myEpoch);
      if (myEpoch !== this.epoch || ac.signal.aborted) {
        throw new Error("Discarded stale QA response");
      }
      return value;
    } finally {
      clearTimeout(timer);
      if (this.activeController === ac) this.activeController = null;
    }
  }
}
```

### Go (`context.Context` + Verified Test DC 2 Constant)

```go
package tgqa

import (
	"context"
	"errors"
	"fmt"
	"sync"
	"sync/atomic"
)

const TestDC2Addr = "149.154.167.40:443" // Verified Telegram Test DC 2 endpoint

type EnvKind int

const (
	LocalMock EnvKind = iota
	TelegramTestDC
)

type Controller struct {
	mu      sync.Mutex
	epoch   atomic.Uint64
	kind    EnvKind
	token   string
	allowed map[int64]struct{}
}

func (c *Controller) BotAPIBase() string {
	if c.kind == LocalMock {
		return fmt.Sprintf("http://localhost:8081/bot%s", c.token)
	}
	return fmt.Sprintf("https://api.telegram.org/bot%s/test", c.token)
}

func (c *Controller) RunLeased(
	ctx context.Context,
	chatID int64,
	op func(ctx context.Context, epoch uint64) error,
) error {
	if _, ok := c.allowed[chatID]; !ok {
		return errors.New("chat not in QA allowlist")
	}
	c.mu.Lock()
	defer c.mu.Unlock()

	myEpoch := c.epoch.Add(1)
	if err := op(ctx, myEpoch); err != nil {
		return err
	}
	if c.epoch.Load() != myEpoch || ctx.Err() != nil {
		return context.Canceled
	}
	return nil
}
```

---

## 5. Failure Modes & When to Pick a Production Staging Bot Instead

| Failure Scenario | Root Cause | Mandatory Defense |
| :--- | :--- | :--- |
| `400 PHONE_CODE_INVALID` on `+99966XYYYY` | Synthetic test accounts disabled for regular developers | Abort immediately; switch to mobile-registered real-number Test DC session or Local Mock. |
| Registration SMS never arrives | Telegram blocks Desktop/TDLib/Telethon signup (and some carriers fail on Beta) | Bootstrap once on official iOS 10-tap Debug Menu or Android Beta APK; verify carrier delivery before committing CI. |
| Desktop QR returns `AUTH_TOKEN_INVALID2` | Scanning a Test Server QR from a production mobile session | Log the mobile app into Test DC first before scanning Desktop's Test Server QR. |
| Cross-DC `AUTH_KEY_UNREGISTERED` | Reusing a production session file with `use_test_dc=true` | Enforce separate session directories per environment profile and fail startup synchronously on mismatch. |
| Stars checkout unresponsive | Free Stars top-ups locked in late 2025 | Test fiat with Stripe TEST MODE; mock Stars updates locally + run minimal paid-Star smoke tests on staging. |

**Pragmatic Alternative — Private Production Staging Bot:** If your bot does **not** require HTTP-without-TLS Mini Apps or unreleased Test Server features, creating a **second private staging bot on production Telegram** (paired with `cloudflared`/`ngrok` HTTPS tunnels for Mini Apps) eliminates mobile-beta registration friction and lets you verify real Telegram Stars payments cleanly—while still running 95% of automated QA offline against a local mock server.
