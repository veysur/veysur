---
'veysur-api': minor
---

Self-hosting: a simpler install. `./install.sh --domain <domain>` or `./install.sh --local` asks nothing and takes
the default for every other setting, `--email` also creates the administrator, and `--interactive` keeps the full
walk-through. Fixes a stall under WSL while checking ports, and install failures on macOS. Also: creating the
administrator no longer prints a Redis error or loses that event log entry, and containers report healthy sooner,
so installing is quicker.
