---
'veysur-api': minor
---

Add `MYSQL_SSL_CA` (and `MYSQL_SSL_REJECT_UNAUTHORIZED`) so the API can connect to MySQL over TLS with a verified server certificate. Unset keeps plain TCP.
