---
'veysur-api': patch
'veysur-common': patch
'veysur-app': patch
---

Limit guesses at emailed password reset and email verification codes to 10 per account in 24 hours, however many codes are issued. The previous per-code limit could be got past with parallel requests or a new code. The `/password` endpoints also have a tighter rate limit (`RATE_LIMIT_AUTH_LIMIT`, 30 per 15 minutes by default). The app now says to try again in 24 hours when the limit is reached.
