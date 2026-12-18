# AGENTS.md

## Commands

- `npm run dev` — local Vite dev server (runs in demo mode when Supabase env vars are unset or `VITE_DEMO_MODE=true`)
- `npm run format:check` · `npm run lint` · `npm run typecheck` · `npm run test` · `npm run deadcode`
- `npm run build` — Cloudflare Workers build (`.cloudflare/output/`) · `npm run check:astryx` — Astryx build check
- `npm run build:selfhost` — Node SSR build (`dist/`) · `sh scripts/test-migrations.sh` — migration delta test (Docker)

## Gotchas

- `supabase/migrations/` is additive-only; never edit applied migrations.
- Deployments use `npx cf deploy` (`cloudflare.config.ts`), not `wrangler`.
- Themes go through `npx astryx theme add <slug>` (`theme eject <slug>` only to fork); see `npx astryx help` for CLI docs.

<!-- ASTRYX:START -->

## UI (Astryx)

- New pages: scaffold via `npx astryx build "<idea>"` then `npx astryx template <name> <path>` (keep frame, gap, padding); on existing pages, add blocks inside existing sections. Read `npx astryx docs layout` before changing a template frame.
- Run `npx astryx component <Name>` to inspect props before using a component.
- Dense data = rows (`Table`, `List`/`Item`), not `Card`-wrapped lists. `Badge` = counts only.
- Style with component props first, then token-backed Tailwind utilities. (Raw `<div>`/`<span>`, `style={{...}}`, ad-hoc `.css` imports, `:root`/`@apply`, and arbitrary hex/px values are enforced by ESLint, `design-system.test.ts`, and `check:astryx`.)

<!-- ASTRYX:END -->
