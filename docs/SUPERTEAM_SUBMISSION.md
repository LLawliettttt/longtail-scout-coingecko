# Superteam Submission Pack — Longtail Scout

Copy-paste pack for the CoinGecko API Hackathon on Solana (Superteam Earn).
Prepared 12 Dec 2026. Deadline: 16 Dec 2026, 06:59 WIB.

## Title

Longtail Scout — Solana long-tail token discovery with transparent momentum & risk scoring

## Track

Analytics / Data

## Short description (one-liner / summary field)

Longtail Scout helps you discover long-tail Solana ecosystem tokens (sub-$1B market cap, still liquid, just starting to move) with transparent Momentum, Risk, and Scout scores powered by the CoinGecko API — no black box, every formula is published in the UI.

## Long description

Most dashboards rank Solana tokens by market cap, so the interesting long tail is buried under SOL and the mega-caps. Longtail Scout flips that.

It loads the Solana-ecosystem token list from CoinGecko and defaults to the long tail (< $1B market cap), with a one-click trending view. You can filter by search, market-cap band (micro / small / mid / large / long tail), minimum 24h volume, risk tier, and watchlist-only, and sort by Scout Score, momentum, risk, market cap, volume, or 24h change.

Every token gets transparent scores from published formulas:
- Momentum (0–100): 24h change clamped to ±20% (40 pts) + 7d change clamped to ±40% (35 pts) + liquidity turnover (volume ÷ market cap) capped at 0.5 (25 pts).
- Risk (0–100, higher = riskier): small market cap on a log scale $1M→$10B (40 pts) + thin turnover (30 pts) + volatility |24h change| capped at 30% (30 pts).
- Scout Score = 0.55 × Momentum + 0.45 × (100 − Risk).

A deterministic, rule-based scouting agent (explicitly not an LLM) ranks the current filtered set and explains its top 3 picks with the exact data points that drove each pick; the brief is copyable as text for sharing.

Token detail shows price, market cap, volume, scores and reasons, and in live mode CoinGecko detail (ATH, distance from ATH, circulating supply, categories) with a link back to CoinGecko. You can star tokens into a watchlist (persisted in localStorage) and export the current filtered view to CSV with the data source labelled per row (CoinGecko or SAMPLE).

It runs immediately in demo mode with a clearly-labelled sample dataset, so judges can evaluate the full UX with zero setup; paste a free CoinGecko Demo API key to load live data. Static site, no build step, no dependencies. Scores are a screening aid, not financial advice.

## How CoinGecko API is used

CoinGecko is the core data source — without it there is no product. Endpoints used:

- GET /api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&price_change_percentage=24h,7d — the main Solana-ecosystem token list: price, market cap, rank, 24h volume, 24h/7d change, token icons.
- GET /api/v3/search/trending — trending coins, then enriched via /coins/markets?ids=…
- GET /api/v3/coins/{id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false — token detail: ATH, ATH change %, circulating supply, categories.

Bring your own key: each user pastes their own CoinGecko Demo API key into the UI. It is stored only in that browser's localStorage and sent to CoinGecko as the x-cg-demo-api-key header. No API key exists in the repo. Attribution: "Data by CoinGecko" is shown in the header and footer, token detail links back to the coin's CoinGecko page, and CSV exports label the source. Error handling: 401/403 (bad key) and 429 (rate limit) produce plain-language messages and keep the previous data on screen instead of blanking the app.

## How Solana is used

- Phantom connect via the injected provider (window.phantom.solana / window.solana) — the standard Solana wallet interface, no SDK or build step needed.
- SOL balance read from a public Solana JSON-RPC endpoint (https://api.mainnet-beta.solana.com, getBalance), shown with the slot it was read at.
- Ownership proof via signMessage — the user signs a timestamped Longtail Scout message; the signature is displayed (truncated) as proof of wallet control. No transaction is ever constructed or sent, and no funds can move.
- Graceful degradation: with no wallet installed, the app explains how to install Phantom and everything else keeps working.

## Links

- GitHub repo: https://github.com/LLawliettttt/longtail-scout-coingecko
- Live demo: https://llawliettttt.github.io/longtail-scout-coingecko/ (GitHub Pages, enabled 12 Dec 2026; opens in demo/sample-data mode, add a CoinGecko Demo key for live data)

## Payout wallet (Solana)

CnAy1L437EgdwNS6ozRbEnbR3iRsR5NSjjU5PJi9zpqu

## Screenshots (in repo)

- screenshots/01-overview.png — overview + agent brief
- screenshots/02-token-detail.png — token detail
- screenshots/03-wallet-and-api.png — wallet + API key panel
- screenshots/04-mobile.png — mobile

## Checklist — sisa langkah Ilham (only steps only Ilham can do)

- [ ] Buat / login akun Superteam Earn sendiri (agent tidak membuat akun atas nama Ilham).
- [ ] Isi form API key Analyst CoinGecko sebelum 13 Des 2026 06:59 WIB.
- [ ] Rekam video demo ≤ 3 menit (buka live demo, tunjukkan demo mode, filter long tail, agent brief top 3, token detail, watchlist/CSV, connect Phantom + sign message, lalu live mode pakai API key sendiri kalau sudah ada), upload, simpan link-nya.
- [ ] Submit di Superteam sebelum 16 Des 2026 06:59 WIB: paste judul, track Analytics, deskripsi, How CoinGecko API is used, How Solana is used, link repo, link demo, link video, dan wallet payout di atas.
- [ ] Screenshot / catat bukti submit (submission id / halaman konfirmasi) dan kirim ke Led.

## Notes

- Demo mode uses clearly-labelled sample data; live mode needs the viewer's own CoinGecko Demo API key.
- Not financial advice — always DYOR. Market data © CoinGecko.
