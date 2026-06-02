---
name: One-shot celebration gating (StrictMode-safe)
description: How to fire a "show once per event" modal/effect reliably under React 18 StrictMode and across reloads.
---

For a "fire once per completion" UI (e.g. the Save tab goal-completion celebration
modal + confetti, keyed by `tb-celebrated-<tripId|local>` in localStorage):

- **Detection effect: READ the persisted flag only, never write it.** If you write the
  flag in the same pass that opens the modal, React 18 StrictMode's throwaway effect run
  can set the flag and then the remount reads it as "already celebrated" and silently
  skips opening the UI — the celebration never appears.
- **Persistence: write the flag in a SEPARATE effect gated on the modal-shown state**
  (`if (!showCelebration) return; setItem(...)`). A throwaway StrictMode pass can't consume
  the event because the flag is only written once the modal is actually shown.
- **Re-trigger semantics:** clear the flag in the detection effect when the condition is
  no longer met (dropped below goal), so reaching it again re-fires.
- **Wait for real data:** gate detection on `!loading` so a transient pre-fetch value
  (e.g. balance 0 before the query resolves) doesn't clear the flag and cause a re-fire on
  every reload.

**Custom modal Esc/focus:** attach the keydown listener via `window` exactly once
(`[]` deps) and call the latest close handler through a ref (`closeRef.current = onClose`)
rather than depending on the inline callback prop — otherwise an unrelated re-render (e.g.
a confetti timer) churns the listener and Esc can intermittently fail to dismiss.
