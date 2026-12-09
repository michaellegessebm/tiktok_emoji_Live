---
name: Stale workflow listeners
description: A failed managed restart can leave old servers answering requests while replacement servers report occupied ports.
---
Do not equate a successful HTTP response with a healthy managed workflow. Older pnpm child processes can remain alive across an environment/workflow refresh and occupy the replacement server's port.

**Why:** Both API and frontend replacement workflows failed with address-in-use errors even though the earlier servers still answered requests. Blindly restarting did not resolve ownership.

**How to apply:** Compare workflow logs with process command and working directory. Terminate only positively identified stale app-owned listeners, then restart the existing managed workflow. Do not create duplicate workflows or change allocated ports to hide this condition.
