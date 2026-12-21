---
'veysur-api': minor
---

Lists sorted by date, such as survey responses and participants, load faster. The upgrade rebuilds the date columns in the database, and a table takes no writes while it is copied, so upgrade at a quiet time. Earlier versions do not work correctly against the rebuilt columns: to roll back, restore the database backup taken before the upgrade.
