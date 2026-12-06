
- Lo-fi music plays only the recorded mood tracks (no synth fallback); add a mood by adding its track to LOFI_MUSIC_PRESETS in src/game/sounds.ts. Why: every mood has a recording, so the synth path was dead code.
- Bomb visuals in ReactionParticles are data-driven (BLOBS table + one items list); effect deps use gridOffset.x/.y, never the object, or bursts re-fire on every render.
