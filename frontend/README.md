# Frontend

The Next.js app for Sandbox Forge: the landing page, sign-in and sign-up, and the agent workspace. See the [root README](../README.md) for what the project does and how to run all of it.

## Run it on its own

```bash
npm install
npm run dev     # http://localhost:3000
```

The workspace needs the backend running. By default it calls `http://127.0.0.1:8001`. To use a different backend, set `NEXT_PUBLIC_API_URL`.

## Routes

| Route | What it is |
| --- | --- |
| `/` | Landing page with the Three.js hero |
| `/auth` | Sign in and create account. Add `?mode=signup` to open the sign-up tab |
| `/app` | The workspace. Redirects to `/auth` without a session |

## Design

- **Fonts:** Syncopate for display type, Roboto Mono for everything else, loaded with `next/font`.
- **Theme:** colour tokens and shared styles (hazard tape, grain, crosshairs, framed panels, buttons) live in `src/app/globals.css`.
- **3D scene:** `src/components/HeroScene.tsx` builds the hero with Three.js. It pauses when off-screen and renders a still frame if the visitor prefers reduced motion.

## Notes

- Accounts live in the browser (`src/lib/session.ts`). They gate the interface only and are not real authentication.
- This is Next.js 16, which differs from older versions. Check `node_modules/next/dist/docs/` before relying on older conventions.
