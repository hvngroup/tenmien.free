# TODOS — tênmiền.free

Growth-loop backlog (from /plan-ceo-review 2026-06-10, free-data-tool path).

## P1 — Instrument the funnel (ACCEPTED, do now)
Vercel Web Analytics + custom events so we can see the growth loop.
- [ ] Add `@vercel/analytics` (<Analytics/> in app/layout.tsx)
- [ ] Events: `search_run` (check + feed search), `analyze_clicked` (✦ AI),
      `watchlist_created`, `digest_optin`
- [ ] Watch 2-4 weeks → traffic source split + activation + watchlist conversion

## P2 — Programmatic SEO (DEFERRED — gated on data)
Gate: build only if search ≥15% of traffic OR /check Google-landings non-trivial.
- Per-domain indexable ISR page (/d/{ten}.vn) with meta/OG + schema.org
- Daily / category / TLD list pages, statically rendered
- sitemap.xml + robots; drop blanket `force-dynamic` where it blocks indexing
Why: 15.8k domains + a daily freed stream = programmatic-SEO goldmine; VN domainers
Google "tên miền .vn vừa giải phóng".

## P2 — Remove watchlist login friction (DEFERRED — gated on conversion metric)
First-timers must OTP-login to save → retention loop never starts for most.
- Anonymous watchlist (localStorage) that converts to account on digest opt-in
- Email-only digest opt-in (no full login)
Confirm with the watchlist-conversion number before building.

## P3 — Distribution
- Shareable "look at this domain" OG card → seed VN domainer FB groups / Zalo / forums
