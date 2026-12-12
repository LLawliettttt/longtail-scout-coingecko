# ◎ Longtail Scout

**Discover long-tail Solana ecosystem tokens with transparent momentum & risk scoring — powered by the CoinGecko API.**

Built for the **CoinGecko API Hackathon on Solana** (Superteam Earn).
**Track: Analytics / Data.**

> **Data by [CoinGecko](https://www.coingecko.com).** Market data in live mode comes from the CoinGecko API. Demo mode uses clearly-labelled sample data so anyone can try the app without a key.

## Screenshots

| Overview + agent brief | Token detail |
|---|---|
| ![Overview](screenshots/01-overview.png) | ![Token detail](screenshots/02-token-detail.png) |

| Wallet + API key panel | Mobile |
|---|---|
| ![Wallet and API](screenshots/03-wallet-and-api.png) | ![Mobile](screenshots/04-mobile.png) |

## What it does

Most dashboards rank Solana tokens by market cap — so the interesting long tail (sub-$1B, still liquid, just starting to move) is buried under SOL and the mega-caps. Longtail Scout flips that:

- **Solana-ecosystem token list** from CoinGecko, defaulting to the long tail (< $1B market cap), plus a one-click **trending** view.
- **Filters** — search, market-cap band (micro / small / mid / large / long tail), minimum 24h volume, risk tier, watchlist-only; sortable by Scout Score, momentum, risk, market cap, volume, or 24h change.
- **Transparent scoring** — every token gets Momentum, Risk, and Scout scores from published formulas (below and in the UI). No black box.
- **Agent brief** — a deterministic, rule-based scouting agent (explicitly *not* an LLM) that ranks the current filtered set and explains its top 3 picks with the exact data points that drove each pick. Copyable as text for sharing.
- **Token detail** — price, market cap, volume, scores, reasons, and in live mode CoinGecko detail (ATH, distance from ATH, circulating supply, categories) with a link back to CoinGecko.
- **Watchlist** — star tokens; persisted in `localStorage`.
- **CSV export** of the current filtered view, with the data source labelled per row (`CoinGecko` or `SAMPLE`).
- **Solana wallet panel** — connect Phantom, read SOL balance, sign an ownership message (details below).
- **Demo mode** — bundled sample dataset, banner-labelled as sample data, so judges can evaluate the full UX with zero setup.

## How CoinGecko API is used

CoinGecko is the core data source — without it there is no product. Endpoints used:

| Endpoint | Used for |
|---|---|
| `GET /api/v3/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&price_change_percentage=24h,7d` | The main Solana-ecosystem token list: price, market cap, rank, 24h volume, 24h/7d change, token icons |
| `GET /api/v3/search/trending` | Trending coins, then enriched via `/coins/markets?ids=…` |
| `GET /api/v3/coins/{id}?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false` | Token detail: ATH, ATH change %, circulating supply, categories |

- **Bring your own key:** each user pastes their own CoinGecko Demo API key into the UI. It is stored only in that browser's `localStorage` and sent to CoinGecko as the `x-cg-demo-api-key` header. **No API key exists in this repo** (see `.env.example`).
- **Attribution:** "Data by CoinGecko" is shown in the header and footer, token detail links back to the coin's CoinGecko page, and CSV exports label the source.
- **Error handling:** 401/403 (bad key) and 429 (rate limit) produce plain-language messages and keep the previous data on screen instead of blanking the app.

## How Solana is used

- **Phantom connect** via the injected provider (`window.phantom.solana` / `window.solana`) — the standard Solana wallet interface, no SDK or build step needed.
- **SOL balance** read from a public Solana JSON-RPC endpoint (`https://api.mainnet-beta.solana.com`, `getBalance`), shown with the slot it was read at.
- **Ownership proof** via `signMessage` — the user signs a timestamped Longtail Scout message; the signature is displayed (truncated) as proof of wallet control. **No transaction is ever constructed or sent, and no funds can move.**
- **Graceful degradation:** with no wallet installed, the app explains how to install Phantom and everything else keeps working.

## Scoring formulas

**Momentum (0–100)** = 24h change clamped to ±20% (→40 pts) + 7d change clamped to ±40% (→35 pts) + liquidity turnover `volume ÷ market cap` capped at 0.5 (→25 pts).

**Risk (0–100, higher = riskier)** = small market cap on a log scale, $1M→$10B (→40 pts) + thin turnover (→30 pts) + volatility `|24h change|` capped at 30% (→30 pts).

**Scout Score = 0.55 × Momentum + 0.45 × (100 − Risk)** — rewards tokens that are moving *and* liquid enough to enter/exit, penalises tiny, thin, whipsawing names. Scores are a screening aid, not financial advice.

## Run it

Static site, no build step, no dependencies:

```bash
git clone https://github.com/LLawliettttt/longtail-scout-coingecko.git
cd longtail-scout-coingecko
python3 -m http.server 8000
# open http://localhost:8000
```

Or just open `index.html` in a browser. It works immediately in demo (sample-data) mode; paste a free CoinGecko Demo key from <https://www.coingecko.com/en/api> and click **Load live Solana data** for live data.

**Live demo:** https://llawliettttt.github.io/longtail-scout-coingecko/ (GitHub Pages — if this 404s, Pages still needs enabling in repo Settings → Pages → deploy from `main` branch, root folder).

## Project structure

```
index.html          UI shell
css/styles.css      styling (dark, responsive)
js/app.js           CoinGecko client, scoring, agent brief, filters, wallet
js/demo-data.js     clearly-labelled sample dataset (mirrors /coins/markets shape)
screenshots/        app screenshots
.env.example        documents key handling (no real key, ever)
```

## Roadmap

- Historical sparkline charts from CoinGecko `market_chart`
- Watchlist price alerts
- Optional server-side proxy so a shared key never reaches the client
- On-chain holder/liquidity checks via Solana RPC to enrich the risk score

## License

MIT — see [LICENSE](LICENSE). Market data © CoinGecko; sample data is illustrative only. Not financial advice — always DYOR.
