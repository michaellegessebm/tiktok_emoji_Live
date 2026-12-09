---
name: TikTok connector compatibility
description: Avoid assuming the unofficial TikTok connector README matches its installed event model.
---
Verify the installed connector's event types rather than copying its README blindly. The installed modern schema used different comment-content and user-handle fields from the README examples.

**Why:** The README examples compiled against an older event shape, which would cause actual comment triggers to silently miss input if bypassed with type assertions.

**How to apply:** On dependency upgrades, inspect the exported webcast/protobuf types and keep the comment extraction aligned. Preserve explicit connection errors; never replace failed external connectivity with synthetic live events.

Diagnose transport, received chat, and effect matching separately before blaming TikTok for missing animations.

**Why:** A real LIVE delivered emoji-picker selections as bracket-style text codes, not Unicode; the user confirmed effects worked after expanding those codes. Treating the initial missing animation as an unavailable chat feed led to reconnect advice instead of inspecting the input representation.

**How to apply:** During a live-only failure, use one short read-only public connection check to identify the actual message representation. Log receipt and successful matching separately without recording viewer names or message bodies. Do not claim end-to-end success from a connected socket alone.
