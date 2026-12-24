---
'veysur-api': patch
---

A survey update sent to one survey can no longer change another survey in the same project. A survey patch whose `id` does not match the survey in the URL is now rejected with a 400.
