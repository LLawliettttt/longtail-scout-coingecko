"use strict";
/* Longtail Scout — Solana long-tail discovery.
   Market data: CoinGecko API (user's own key, header x-cg-demo-api-key) or labelled sample data.
   Solana: Phantom via window.solana + public RPC getBalance + signMessage. No transactions. */
const $ = (id) => document.getElementById(id);
const CG_BASE = "https://api.coingecko.com/api/v3";
const SOL_RPC = "https://api.mainnet-beta.solana.com";
const LAMPORTS_PER_SOL = 1e9;

let tokens = [];
let mode = "demo"; // "demo" | "live"
let watchlist = new Set(JSON.parse(localStorage.getItem("ls_watchlist") || "[]"));
let walletPubkey = null;

/* ---------- formatting ---------- */
const fmtUsd = (n) => {
  if (n == null || isNaN(n)) return "—";
  if (Math.abs(n) >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (Math.abs(n) >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (Math.abs(n) >= 1e3) return "$" + (n / 1e3).toFixed(1) + "k";
  return "$" + n.toFixed(2);
};
const fmtPrice = (n) => n == null ? "—" : "$" + (n >= 1 ? n.toFixed(2) : n >= 0.01 ? n.toFixed(4) : n.toPrecision(3));
const fmtPct = (n) => n == null || isNaN(n) ? "—" : (n >= 0 ? "+" : "") + n.toFixed(1) + "%";
const pctCls = (n) => n == null ? "" : n >= 0 ? "pos" : "neg";
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));

/* ---------- scoring (formulas also documented in UI + README) ---------- */
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
function score(t) {
  const ch24 = t.price_change_percentage_24h ?? 0;
  const ch7 = t.price_change_percentage_7d_in_currency ?? t.price_change_percentage_7d ?? 0;
  const mcap = t.market_cap || 0;
  const vol = t.total_volume || 0;
  const turnover = mcap > 0 ? vol / mcap : 0;
  // Momentum 0-100: 24h (40) + 7d (35) + turnover (25)
  const momentum = clamp(
    ((clamp(ch24, -20, 20) + 20) / 40) * 40 +
    ((clamp(ch7, -40, 40) + 40) / 80) * 35 +
    (clamp(turnover, 0, 0.5) / 0.5) * 25, 0, 100);
  // Risk 0-100 (higher = riskier): small mcap (40) + thin turnover (30) + volatility (30)
  const sizeRisk = mcap > 0 ? clamp((10 - Math.log10(mcap)) / 4, 0, 1) * 40 : 40; // $1M→40, $10B→0
  const thinRisk = (1 - clamp(turnover / 0.2, 0, 1)) * 30;
  const volRisk = (clamp(Math.abs(ch24), 0, 30) / 30) * 30;
  const risk = clamp(sizeRisk + thinRisk + volRisk, 0, 100);
  const scout = 0.55 * momentum + 0.45 * (100 - risk);
  return { momentum, risk, scout, turnover, ch24, ch7 };
}
const riskTier = (r) => r < 35 ? "lower" : r < 60 ? "moderate" : "higher";
const pill = (v, invert) => {
  const good = invert ? v < 35 : v >= 65, mid = invert ? v < 60 : v >= 45;
  return `<span class="pill ${good ? "hi" : mid ? "mid" : "lo"}">${Math.round(v)}</span>`;
};

/* ---------- data loading ---------- */
function setMode(m, meta) {
  mode = m;
  $("demoBanner").hidden = m !== "demo";
  $("liveBanner").hidden = m !== "live";
  if (meta) $("liveMeta").textContent = meta;
}
function useDemo() {
  tokens = window.DEMO_TOKENS.map((t) => ({ ...t, _s: score(t) }));
  setMode("demo");
  $("apiStatus").textContent = "Showing clearly-labelled sample data (" + tokens.length + " tokens). Add a CoinGecko key for live data.";
  render();
}
async function cgFetch(path) {
  const key = localStorage.getItem("ls_cg_key") || "";
  const headers = key ? { "x-cg-demo-api-key": key } : {};
  const res = await fetch(CG_BASE + path, { headers });
  if (res.status === 429) throw new Error("CoinGecko rate limit (429). Wait a minute, or add a Demo API key for higher limits.");
  if (res.status === 401 || res.status === 403) throw new Error("CoinGecko rejected the request (" + res.status + "). Check your API key.");
  if (!res.ok) throw new Error("CoinGecko request failed: HTTP " + res.status);
  return res.json();
}
async function loadLive() {
  $("apiStatus").textContent = "Fetching Solana-ecosystem markets from CoinGecko…";
  try {
    const data = await cgFetch("/coins/markets?vs_currency=usd&category=solana-ecosystem&order=market_cap_desc&per_page=100&page=1&price_change_percentage=24h,7d");
    if (!Array.isArray(data) || !data.length) throw new Error("CoinGecko returned no tokens for the solana-ecosystem category.");
    tokens = data.map((t) => ({ ...t, _s: score(t) }));
    setMode("live", tokens.length + " Solana-ecosystem tokens · updated " + new Date().toLocaleTimeString());
    $("apiStatus").textContent = "Live data loaded from CoinGecko (" + tokens.length + " tokens).";
    render();
  } catch (e) {
    $("apiStatus").textContent = "⚠️ " + e.message + " Still showing previous data.";
  }
}
async function loadTrending() {
  $("apiStatus").textContent = "Fetching CoinGecko trending search…";
  try {
    const data = await cgFetch("/search/trending");
    const coins = (data.coins || []).map((c) => c.item);
    if (!coins.length) throw new Error("No trending coins returned.");
    // Enrich trending ids with market data in one call.
    const ids = coins.map((c) => c.id).join(",");
    const markets = await cgFetch("/coins/markets?vs_currency=usd&ids=" + encodeURIComponent(ids) + "&price_change_percentage=24h,7d");
    tokens = markets.map((t) => ({ ...t, _s: score(t) }));
    setMode("live", "Trending on CoinGecko · " + tokens.length + " tokens · " + new Date().toLocaleTimeString());
    $("apiStatus").textContent = "Trending tokens loaded from CoinGecko. Note: trending is cross-chain; use “Load live Solana data” for the Solana ecosystem list.";
    render();
  } catch (e) {
    $("apiStatus").textContent = "⚠️ " + e.message;
  }
}

/* ---------- filtering / rendering ---------- */
function filtered() {
  const q = $("q").value.trim().toLowerCase();
  const band = $("mcapBand").value, minVol = +$("minVol").value, tier = $("riskTier").value;
  let list = tokens.filter((t) => {
    if (q && !(t.name.toLowerCase().includes(q) || t.symbol.toLowerCase().includes(q))) return false;
    const m = t.market_cap || 0;
    if (band === "micro" && m >= 1e7) return false;
    if (band === "small" && (m < 1e7 || m >= 1e8)) return false;
    if (band === "mid" && (m < 1e8 || m >= 1e9)) return false;
    if (band === "large" && m < 1e9) return false;
    if (band === "longtail" && m >= 1e9) return false;
    if ((t.total_volume || 0) < minVol) return false;
    if (tier !== "all" && riskTier(t._s.risk) !== tier) return false;
    if ($("watchOnly").checked && !watchlist.has(t.id)) return false;
    return true;
  });
  const by = $("sortBy").value;
  const key = { scout: (t) => -t._s.scout, momentum: (t) => -t._s.momentum, riskAsc: (t) => t._s.risk,
    mcap: (t) => -(t.market_cap || 0), volume: (t) => -(t.total_volume || 0), change24: (t) => -t._s.ch24 }[by];
  return list.sort((a, b) => key(a) - key(b));
}
function render() {
  const list = filtered();
  $("resultCount").textContent = list.length + " of " + tokens.length + " tokens shown" + (mode === "demo" ? " · SAMPLE DATA" : " · live CoinGecko data");
  $("rows").innerHTML = list.map((t, i) => `<tr data-id="${esc(t.id)}">
    <td><button class="star ${watchlist.has(t.id) ? "on" : ""}" data-star="${esc(t.id)}" title="Watchlist">★</button></td>
    <td>${t.market_cap_rank ?? i + 1}</td>
    <td><span class="token">${t.image ? `<img src="${esc(t.image)}" alt="">` : "◎"}<span>${esc(t.name)} <span class="sym">${esc(t.symbol)}</span></span></span></td>
    <td>${fmtPrice(t.current_price)}</td>
    <td class="${pctCls(t._s.ch24)}">${fmtPct(t._s.ch24)}</td>
    <td class="${pctCls(t._s.ch7)}">${fmtPct(t._s.ch7)}</td>
    <td>${fmtUsd(t.market_cap)}</td><td>${fmtUsd(t.total_volume)}</td>
    <td>${t._s.turnover.toFixed(3)}</td>
    <td>${pill(t._s.momentum)}</td><td>${pill(t._s.risk, true)}</td><td>${pill(t._s.scout)}</td></tr>`).join("")
    || `<tr><td colspan="12" style="text-align:center">No tokens match these filters. Loosen the market-cap band or volume floor.</td></tr>`;
  document.querySelectorAll("[data-star]").forEach((b) => b.addEventListener("click", (e) => { e.stopPropagation(); toggleWatch(b.dataset.star); }));
  document.querySelectorAll("#rows tr[data-id]").forEach((r) => r.addEventListener("click", () => showDetail(r.dataset.id)));
  renderStats(list); renderBrief(list);
}
function renderStats(list) {
  const totalMcap = list.reduce((a, t) => a + (t.market_cap || 0), 0);
  const totalVol = list.reduce((a, t) => a + (t.total_volume || 0), 0);
  const gainers = list.filter((t) => t._s.ch24 > 0).length;
  const avgScout = list.length ? list.reduce((a, t) => a + t._s.scout, 0) / list.length : 0;
  $("stats").innerHTML = [
    [list.length, "tokens in view"], [fmtUsd(totalMcap), "combined market cap"],
    [fmtUsd(totalVol), "combined 24h volume"], [gainers + " / " + list.length, "gainers (24h)"],
    [Math.round(avgScout) + " / 100", "average Scout Score"], [watchlist.size, "on your watchlist"]
  ].map(([v, l]) => `<div class="stat"><b>${v}</b><span>${l}</span></div>`).join("");
}
function reasons(t) {
  const s = t._s, out = [];
  if (s.ch7 >= 10) out.push(`Strong 7d trend (${fmtPct(s.ch7)})`);
  else if (s.ch7 > 0) out.push(`Positive 7d trend (${fmtPct(s.ch7)})`);
  if (s.ch24 >= 5) out.push(`Hot today (${fmtPct(s.ch24)} in 24h)`);
  if (s.turnover >= 0.1) out.push(`Liquid for its size — volume is ${(s.turnover * 100).toFixed(0)}% of market cap`);
  else if (s.turnover < 0.02) out.push(`⚠️ Thin turnover (${s.turnover.toFixed(3)}) — exits may slip`);
  if ((t.market_cap || 0) < 1e8) out.push(`True long tail at ${fmtUsd(t.market_cap)} market cap — high beta, size accordingly`);
  if (s.risk >= 60) out.push(`⚠️ Higher-risk profile (risk ${Math.round(s.risk)}/100)`);
  else if (s.risk < 35) out.push(`Lower-risk profile (risk ${Math.round(s.risk)}/100)`);
  return out.slice(0, 4);
}
let briefText = "";
function renderBrief(list) {
  const top = [...list].sort((a, b) => b._s.scout - a._s.scout).slice(0, 3);
  $("brief").innerHTML = top.length ? top.map((t, i) => `<div class="pick">
    <span class="tag">Pick #${i + 1} · Scout ${Math.round(t._s.scout)}/100</span>
    <h3>${esc(t.name)} <span class="sym">${esc(t.symbol)}</span></h3>
    <div>${fmtPrice(t.current_price)} · <span class="${pctCls(t._s.ch24)}">${fmtPct(t._s.ch24)}</span> 24h · ${fmtUsd(t.market_cap)} mcap</div>
    <ul>${reasons(t).map((r) => `<li>${esc(r)}</li>`).join("")}</ul></div>`).join("")
    : "<p class='muted'>No candidates under the current filters — widen the net.</p>";
  briefText = "Longtail Scout agent brief (" + (mode === "demo" ? "SAMPLE DATA" : "live CoinGecko data") + ", " + new Date().toISOString() + ")\n" +
    top.map((t, i) => `${i + 1}. ${t.name} (${t.symbol.toUpperCase()}) — Scout ${Math.round(t._s.scout)}/100, momentum ${Math.round(t._s.momentum)}, risk ${Math.round(t._s.risk)}; ${fmtPct(t._s.ch24)} 24h, ${fmtPct(t._s.ch7)} 7d, mcap ${fmtUsd(t.market_cap)}. ` + reasons(t).join("; ")).join("\n") +
    "\nData by CoinGecko. Rule-based screening, not financial advice.";
}
function toggleWatch(id) {
  watchlist.has(id) ? watchlist.delete(id) : watchlist.add(id);
  localStorage.setItem("ls_watchlist", JSON.stringify([...watchlist]));
  render();
}
async function showDetail(id) {
  const t = tokens.find((x) => x.id === id); if (!t) return;
  $("detailCard").hidden = false;
  $("detailTitle").textContent = t.name + " (" + t.symbol.toUpperCase() + ")" + (mode === "demo" ? " — sample data" : "");
  let extra = "";
  if (mode === "live") {
    $("detailBody").innerHTML = "<p class='muted'>Loading CoinGecko detail…</p>";
    try {
      const d = await cgFetch("/coins/" + encodeURIComponent(id) + "?localization=false&tickers=false&market_data=true&community_data=false&developer_data=false");
      const md = d.market_data || {};
      extra = `<div><b>${fmtUsd(md.ath?.usd)}</b><br><span class="muted">All-time high</span></div>
        <div><b>${fmtPct(md.ath_change_percentage?.usd)}</b><br><span class="muted">From ATH</span></div>
        <div><b>${(md.circulating_supply ?? 0).toLocaleString()}</b><br><span class="muted">Circulating supply</span></div>
        <div><b>${esc((d.categories || []).slice(0, 3).join(", ") || "—")}</b><br><span class="muted">CoinGecko categories</span></div>`;
    } catch (e) { extra = `<div class="muted">Detail fetch failed: ${esc(e.message)}</div>`; }
  }
  $("detailBody").innerHTML = `<div class="detail-grid">
    <div><b>${fmtPrice(t.current_price)}</b><br><span class="muted">Price</span></div>
    <div><b>${fmtUsd(t.market_cap)}</b><br><span class="muted">Market cap (rank ${t.market_cap_rank ?? "—"})</span></div>
    <div><b>${fmtUsd(t.total_volume)}</b><br><span class="muted">24h volume</span></div>
    <div><b>${Math.round(t._s.scout)} / 100</b><br><span class="muted">Scout (momentum ${Math.round(t._s.momentum)}, risk ${Math.round(t._s.risk)})</span></div>
    ${extra}</div>
    <p class="muted">${reasons(t).map(esc).join(" · ")}</p>
    <p><a href="https://www.coingecko.com/en/coins/${encodeURIComponent(id)}" target="_blank" rel="noopener">View on CoinGecko ↗</a>
    · <button class="btn ghost" id="detailWatch">${watchlist.has(id) ? "★ Watching" : "☆ Add to watchlist"}</button></p>`;
  $("detailWatch").addEventListener("click", () => { toggleWatch(id); showDetail(id); });
  $("detailCard").scrollIntoView({ behavior: "smooth" });
}

/* ---------- Solana wallet (Phantom) ---------- */
const provider = () => window.phantom?.solana || window.solana || null;
async function rpc(method, params) {
  const res = await fetch(SOL_RPC, { method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }) });
  const json = await res.json();
  if (json.error) throw new Error(json.error.message || "RPC error");
  return json.result;
}
async function refreshBalance() {
  if (!walletPubkey) return;
  $("walletStatus").textContent = "Reading SOL balance from public RPC…";
  try {
    const r = await rpc("getBalance", [walletPubkey]);
    const sol = (r.value / LAMPORTS_PER_SOL).toFixed(6);
    $("walletInfo").innerHTML = `Connected: <code>${esc(walletPubkey)}</code><br>Balance: <strong>${sol} SOL</strong> <span class="muted">(slot ${r.context.slot}, via api.mainnet-beta.solana.com)</span>`;
    $("walletStatus").textContent = "";
  } catch (e) { $("walletStatus").textContent = "⚠️ Balance read failed: " + e.message; }
}
async function connectWallet() {
  const p = provider();
  if (!p) {
    $("walletStatus").innerHTML = `No Solana wallet detected. Install <a href="https://phantom.app" target="_blank" rel="noopener">Phantom</a>, then reload — everything else in Longtail Scout works without a wallet.`;
    return;
  }
  try {
    const resp = await p.connect();
    walletPubkey = resp.publicKey.toString();
    $("walletBtn").textContent = walletPubkey.slice(0, 4) + "…" + walletPubkey.slice(-4);
    ["balanceBtn", "signBtn", "disconnectBtn"].forEach((i) => $(i).disabled = false);
    await refreshBalance();
  } catch (e) { $("walletStatus").textContent = "⚠️ Connection declined or failed: " + e.message; }
}
async function signOwnership() {
  const p = provider(); if (!p || !walletPubkey) return;
  const msg = `Longtail Scout ownership check\nWallet: ${walletPubkey}\nTime: ${new Date().toISOString()}\nThis signature moves no funds.`;
  try {
    const { signature } = await p.signMessage(new TextEncoder().encode(msg), "utf8");
    const b64 = btoa(String.fromCharCode(...new Uint8Array(signature)));
    $("walletStatus").innerHTML = `✅ Signed. Signature (base64, truncated): <code>${esc(b64.slice(0, 32))}…</code> — proves you control this wallet; nothing was sent on-chain.`;
  } catch (e) { $("walletStatus").textContent = "⚠️ Signing declined or failed: " + e.message; }
}
async function disconnectWallet() {
  try { await provider()?.disconnect(); } catch (_) {}
  walletPubkey = null;
  $("walletBtn").textContent = "Connect Phantom";
  $("walletInfo").textContent = "No wallet connected.";
  ["balanceBtn", "signBtn", "disconnectBtn"].forEach((i) => $(i).disabled = true);
}

/* ---------- wiring ---------- */
$("saveKey").addEventListener("click", () => {
  const v = $("apiKey").value.trim();
  if (!v) { $("apiStatus").textContent = "Paste a key first, or just use sample data."; return; }
  localStorage.setItem("ls_cg_key", v); $("apiKey").value = "";
  $("apiStatus").textContent = "Key saved in this browser only. Now hit “Load live Solana data”.";
});
$("clearKey").addEventListener("click", () => { localStorage.removeItem("ls_cg_key"); $("apiStatus").textContent = "Key cleared from this browser."; });
$("loadLive").addEventListener("click", loadLive);
$("loadTrending").addEventListener("click", loadTrending);
$("loadDemo").addEventListener("click", useDemo);
["q", "mcapBand", "minVol", "riskTier", "sortBy", "watchOnly"].forEach((i) => $(i).addEventListener("input", render));
$("closeDetail").addEventListener("click", () => $("detailCard").hidden = true);
$("copyBrief").addEventListener("click", async () => {
  try { await navigator.clipboard.writeText(briefText); $("copyBrief").textContent = "Copied ✓"; }
  catch (_) { $("copyBrief").textContent = "Copy failed"; }
  setTimeout(() => $("copyBrief").textContent = "Copy brief", 1600);
});
$("exportCsv").addEventListener("click", () => {
  const rows = [["id","symbol","name","price_usd","change_24h_pct","change_7d_pct","market_cap_usd","volume_24h_usd","momentum","risk","scout_score","data_source"],
    ...filtered().map((t) => [t.id, t.symbol, t.name, t.current_price, t._s.ch24, t._s.ch7, t.market_cap, t.total_volume,
      Math.round(t._s.momentum), Math.round(t._s.risk), Math.round(t._s.scout), mode === "demo" ? "SAMPLE" : "CoinGecko"])];
  const blob = new Blob([rows.map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(",")).join("\n")], { type: "text/csv" });
  const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = "longtail-scout.csv"; a.click();
  URL.revokeObjectURL(a.href);
});
$("walletBtn").addEventListener("click", connectWallet);
$("balanceBtn").addEventListener("click", refreshBalance);
$("signBtn").addEventListener("click", signOwnership);
$("disconnectBtn").addEventListener("click", disconnectWallet);
if (localStorage.getItem("ls_cg_key")) $("apiStatus").textContent = "A CoinGecko key is saved in this browser — “Load live Solana data” when ready.";
useDemo();
