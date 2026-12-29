<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- Apply database changes through the migration tool and retain its generated Drizzle journal so deployed schema and client types remain synchronized.
- Keep direct ratings reads owner-scoped and use a fixed, per-crossing public projection without author identifiers so community reviews do not expose user identities.
- Keep live access-control regressions in security-tests, using environment-only credentials and disposable accounts, so real row-level policies are tested without touching customer data.

- Tests in tests/ are standalone bun scripts (run with `bun tests/<file>.ts`), not vitest; why: they came that way from the user's GitHub work.

- Keep PWA registration client-only and production-only, and cache only the offline page so app updates and private data never become stale in a service worker.
- Keep crossing identity and region parsing in pure shared helpers so list titles, detail views, favorites and tests agree.
- Keep displayed release information in src/lib/version.ts and align it with VERSION.txt and CHANGELOG.md so users can identify their installed version.
- Keep device-position parsing, auth outcomes, recovery URL detection and splash timing in pure shared helpers so their behavior can be tested without a browser or network.
- Handle password recovery in the root layout and use a dedicated reset route so recovery links work regardless of the page they open.

- Keep crossing merge rules, filter semantics, latest-request ordering, area retries and compass calculations in pure shared helpers so race conditions and duplicate results can be tested independently.
- Keep loading animation and Street View in dedicated components with reduced-motion, failure and missing-imagery states so loading never hides a usable fallback.
- Show Street View with the free embedded page (Maps Embed API), never StreetViewPanorama, which Google bills for every crossing opened.
- Serve optimized logos and silent loading video through asset pointers; keep local PNG launcher icons, and skip video for reduced-motion/data-saving connections so waiting screens stay lightweight.
- Emit city-search analytics only after the latest successful crossing request, using structured city/state/country fields and never queries or coordinates; keep extraction pure so privacy rules remain testable.
- Count route-link activations at the shared PlaceSheet link with an empty event payload, preserving native navigation even when analytics is absent or fails; this measures intent, never arrival or unique practitioners.
- Keep secondary crossing sections in native details elements and key them by crossing identity so each place opens compactly without changing review loading or permissions.
- Confirm the deleted favorite ID before changing list/detail state or reporting success; share the check so failed or denied deletions never appear successful.
- Keep access-road exclusion and street-name cleanup in the pure street-label helper; renew crossing cache keys when detection or naming changes so old results cannot bypass these rules.
- Keep content, bottom navigation and crossing details in the same centered mobile-width frame so desktop actions stay aligned.
- Keep city shortcuts on fixed positions (src/lib/quick-cities.ts), never on the geocoder, so they work when it is down; show the idle Brazil map (a local drawing, never Google Maps) only before a real position so the app never guesses a user's city.
- Preload Google Maps from the page head only when a real position is expected, and keep CrossingMap props stable (it is memoized) so load time and typing stay fast.
- Keep "address not found" and "geocoder unavailable" as separate statuses, and log provider failures without keys or the searched address, so an outage never looks like a wrong address.
- Keep public contact details in site.ts so privacy links have one source of truth.
- Widen a 5 km crossing search in steps (crossings-cache.ts) and stop at 200 results, because the full circle is too heavy for the public Overpass servers.
- Keep the map tab's results, filters and position in map-session.ts, written only by browser effects, since on the server that module is shared by every visitor.
- Keep power places (Pontos de força) in places.ts (kinds, reading, texts). Their data ships with the app in public/places, written by scripts/build-places.py and read by place-tiles.ts; change both sides together, never edit those files by hand, and never go back to Overpass for them (it does not answer searches this wide).
- Fix a wrong name or kind of a power place in the name rules of scripts/build-places.py, then run it again.
- Close sheets through useBackClose so "voltar" closes the sheet instead of leaving the screen.
- Keep ids of power places stable (ways + 1e14, relations + 2e14) because favorites and reviews are stored by that number. Append new kinds to PLACE_KINDS; the data files store the position.
