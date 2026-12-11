# clone-web

Personal one-page site for Wisnu Wicaksono. Built with SvelteKit, ported from a Next.js design and restyled with a volumetric smiley.

## Run

```sh
pnpm install
pnpm dev
```

Open http://localhost:5173.

For production, deploy to Vercel. The `@sveltejs/adapter-vercel` adapter builds the serverless output. Cache headers for static assets live in `vercel.json`.

## Verify

```sh
pnpm check
pnpm lint
pnpm build
```

## Structure

- `src/routes/+page.svelte`: page content, glitch letter sequence numbers
- `src/lib/glitch`: glitch text renderer and timing constants
- `src/lib/smiley`: WebGL smiley engine, attached to the canvas
- `src/lib/shots`: project screenshot windows on hover
- `src/lib/clock`: Jakarta clock and time note
- `src/lib/selection`: custom text selection bands and handles
- `src/lib/pointer`: custom cursor with magnetic highlight

## Notes

- Glitch `seq` values on the page are cumulative letter counts. Recompute them when chunk texts change.
- The smiley light direction is the `lightKey` prop passed from the page component.
- The smiley is hidden below 1024px viewport width.
