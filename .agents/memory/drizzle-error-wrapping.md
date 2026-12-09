---
name: Drizzle error wrapping
description: Handling PostgreSQL errors raised through Drizzle transactions.
---

PostgreSQL errors from Drizzle operations may be wrapped in a `DrizzleQueryError`, with the original SQLSTATE on a nested `cause` rather than the top-level error.

**Why:** A duplicate-message test showed a unique-conflict handler missed SQLSTATE `23505` when it only checked the outer error.

**How to apply:** For unique conflicts or idempotency handling, inspect a bounded chain of `cause` values for the database code. Re-throw unrelated database errors instead of masking them.
