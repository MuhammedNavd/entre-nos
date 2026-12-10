## What this changes

<!-- One or two sentences. Why, not only what. -->

## How I checked it

<!-- What you ran, what you saw. “Build passes” is not a play test. -->

- [ ] `dotnet build services/EntreNos.Api -c Release -warnaserror` passes
- [ ] `bun run build` passes in `apps/web`
- [ ] `node scripts/smoke.mjs` passes against a local server
- [ ] I played the change in a browser (say what you did)

## Contract changes

<!-- Tick the boxes that apply. A frame or endpoint change needs a doc update. -->

- [ ] No change to the WebSocket frames or REST endpoints
- [ ] `docs/02-api.md` updated
- [ ] `shared/lanave.json` changed (geometry, tasks or vents)
- [ ] `docs/07-map-layout.md` updated to match the map
- [ ] The in-game manual (`src/ui/Manual.tsx` and `docs/08-manual.md`) is still correct

## Screenshots

<!-- For any UI change. Before and after if the layout moved. -->

## Risk

<!-- What can break, who is affected, and how we roll back. -->
