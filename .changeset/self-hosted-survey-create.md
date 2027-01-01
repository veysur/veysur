---
"veysur-api": patch
---

Run project migrations against the single self-hosted database, create the core project tables and indexes before they replay, and keep survey-language writes inside the survey transaction, fixing survey creation on fresh self-hosted installs.
