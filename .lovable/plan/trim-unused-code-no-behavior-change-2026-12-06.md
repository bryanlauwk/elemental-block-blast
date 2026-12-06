# Trim unused code (no behavior change)

Goal: remove everything the game never uses, keeping the look, gameplay, leaderboard, admin and sound exactly the same. "Half" is the target; only truly dead code is removed — nothing that runs today.

## What gets deleted
1. **Unused game pieces** (left over from removed features): BombMeter, DifficultyPanel, KeyboardHints, PhasePill, analytics helper, keyboard-controls hook (~800 lines).
2. **~34 unused stock UI kits** never imported by the app: accordion, alert, alert-dialog, aspect-ratio, avatar, badge, breadcrumb, calendar, card, carousel, chart, checkbox, collapsible, command, context-menu, drawer, dropdown-menu, form, hover-card, input-otp, menubar, navigation-menu, pagination, popover, progress, radio-group, resizable, scroll-area, select, sidebar, table, tabs, textarea, toggle-group (~4,000 lines).
3. **Their now-orphaned packages** in package.json (e.g. recharts, embla-carousel, cmdk, vaul, react-day-picker, input-otp, react-resizable-panels, and the matching Radix packages) — smaller install and bundle.
4. A second sweep after deletion for anything newly orphaned (helpers, CSS keyframes used only by deleted parts, unused exports in engine/sounds).

## Then compact what remains (same behavior)
- `Index.tsx` (972 lines): pull repeated sidebar/panel markup into small loops; drop leftover props/state from removed hint/difficulty features.
- `sounds.ts` (900 lines): collapse the repeated per-mood definitions into one table.
- `ReactionParticles.tsx`: merge duplicated effect-stage blocks.

## Safety checks
- Clean build/typecheck after each step.
- Run existing tests (engine, SoundSettings, ReactionParticles).
- Playwright pass: home page, start a game, place pieces, open each modal.

Expected result: roughly 16k → ~9k lines, app looks and plays identically.
