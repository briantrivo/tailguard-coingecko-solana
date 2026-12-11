# TailGuard AI — CoinGecko x Solana Long-Tail Agent Suite

> **Zero-hallucination AI Agents, MCP Server & Live Console for Solana Long-Tail Token Due Diligence, Causal Move Attribution & Squads Treasury Risk Management.**

**Data powered by [CoinGecko API](https://www.coingecko.com/en/api) & CoinGecko Onchain (GeckoTerminal).**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-22c55e?style=for-the-badge)](https://briantrivo.github.io/tailguard-coingecko-solana/)
[![Demo Video](https://img.shields.io/badge/Demo_Video-YouTube_1080p-ef4444?style=for-the-badge)](https://youtu.be/yVyNeQXp9tQ)
[![Tests](https://img.shields.io/badge/Node_Tests-14%2F14_PASS-38bdf8?style=for-the-badge)](#verification--testing)
[![MCP](https://img.shields.io/badge/Protocol-MCP_2024--11--05_%2B_A2A-818cf8?style=for-the-badge)](#mcp--a2a-integration)

- **Watch 1080p Narrated Demo (1:14):** [https://youtu.be/yVyNeQXp9tQ](https://youtu.be/yVyNeQXp9tQ)

---

## Try it in 60 seconds (no install, no API key)

1. Open the live console: https://briantrivo.github.io/tailguard-coingecko-solana/
2. **Tab 1 — Pool Scanner** loads live trending Solana pools from CoinGecko Onchain automatically. Click **DD** on any row.
3. **Tab 2 — Token Due-Diligence** runs against live Solana mainnet RPC. One-click presets: **JUP**, **BONK**, **WIF** — or paste any SPL mint.
4. **Tab 3 — Why Did It Move?** separates token-specific order flow from SOL/BTC macro beta (CoinGecko v3).
5. **Tab 4 — Treasury & MCP** audits any wallet / Squads vault address and shows the MCP tool manifest.

Every number on screen carries a citation receipt (`provider`, `sourceUrl`, `fetchedAt`, `sha256`) computed over the exact API payload. Nothing is invented: if a source is rate-limited, the UI says so instead of guessing.

---

## Problem & Solution

Autonomous AI agents trading or monitoring Solana long-tail DEX assets routinely suffer from:
1. **Metric Hallucination:** Inventing prices, pool reserves, or holder concentration without verifiable provenance.
2. **Macro vs. Micro Blindness:** Mistaking a chain-wide SOL/BTC move for token-specific demand (or missing thin-pool slippage bombs).
3. **Treasury Blind Spots:** Leaving DAO/Squads vaults over-exposed to illiquid long-tail SPL tokens without stablecoin runway protection.

**TailGuard AI** eliminates ungrounded guessing by fusing **CoinGecko API + CoinGecko Onchain (GeckoTerminal)** market telemetry with live **Solana Mainnet-Beta JSON-RPC** state — attaching deterministic **SHA-256 citation receipts** (`provider`, `sourceUrl`, `fetchedAt`, `sha256`) to every agent output.

## Architecture

```
                ┌──────────────────────────────────────────────┐
 CoinGecko API  │  src/coingeckoClient.mjs                     │
 (v3 + Onchain) │  · onchain pools/tokens/top_holders          │
 ──────────────▶│  · /simple/price · pacing, cache, 429        │
                │    backoff, SHA-256 citation receipts        │
 Solana RPC ───▶│  src/solanaClient.mjs                        │
 (mainnet,      │  · mint/freeze authorities · supply ·        │
  3-endpoint    │    top-10 holders · SPL + Token-2022         │
  rotation)     │    balances                                  │
                └──────────────────┬───────────────────────────┘
                                   ▼
                src/agents.mjs — 4 deterministic agents
                PoolScanner · TokenDueDiligence ·
                WhyDidItMove · TreasuryRisk
                                   ▼
        ┌──────────────────┬──────────────────┬─────────────────┐
        │ Web console      │ REST API         │ MCP + A2A       │
        │ web/index.html   │ /api/*           │ POST /mcp       │
        │ (GitHub Pages    │                  │ /.well-known/   │
        │  live CORS mode) │                  │ agent.json      │
        └──────────────────┴──────────────────┴─────────────────┘
```

Zero runtime dependencies: Node.js ≥ 20 standard library only (`node:http`, `node:crypto`, `node:test`).

---

## How Coingecko API is used

| Endpoint | Used by | What it drives |
|---|---|---|
| `GET /onchain/networks/solana/trending_pools` · `new_pools` | Pool Scanner | Live DEX pool discovery: price, FDV, reserves, 5m/1h/24h change, buys/sells |
| `GET /onchain/networks/solana/tokens/{mint}?include=top_pools` | Due-Diligence, Treasury | Token price, FDV, market cap, total reserve depth, 24h DEX volume |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Due-Diligence, Why-Moved | Per-pool reserves + order flow (buys/sells, buyers/sellers) |
| `GET /onchain/networks/solana/tokens/{mint}/top_holders` | Due-Diligence | Holder concentration fallback when public RPC rate-limits (Analyst/Pro key) |
| `GET /simple/price?ids=solana,bitcoin,usd-coin,tether&include_24hr_change=true` | Why-Moved, Treasury | SOL/BTC macro beta + stablecoin pricing for treasury valuation |

**Two data modes, same code path:**
- **With a CoinGecko API key** (`COINGECKO_API_KEY` in `.env`): onchain calls go to CoinGecko's API hosts — Analyst/Pro keys use `pro-api.coingecko.com` with the `x-cg-pro-api-key` header, Demo keys use `api.coingecko.com` with `x-cg-demo-api-key` — unlocking higher rate limits and top-holders data. If a keyed call fails, the client falls back to the public mirror and the citation receipt names the provider that actually answered.
- **Keyless (judge-friendly default):** the same requests use the public CoinGecko Onchain (GeckoTerminal) mirror with request pacing, TTL caching, and HTTP 429 exponential backoff — the live demo above runs this way.

Either way, every response is wrapped in a SHA-256 citation receipt naming its provider and source URL. Market data is attributed to CoinGecko in the UI header, footer, README, and every agent payload.

TailGuard AI uses both **CoinGecko API v3** and **CoinGecko Onchain (GeckoTerminal API)** across all four specialized agents ([`src/coingeckoClient.mjs`](src/coingeckoClient.mjs)):

1. **Long-Tail Pool Scanner (`scanLongTailPools`):**
   - Queries `/networks/solana/trending_pools` and `/networks/solana/new_pools` (`include=base_token,quote_token,dex`).
   - Normalizes price USD, FDV, reserve liquidity, 5m/1h/24h returns, and transaction counts (`buys`, `sells`, `buyers`, `sellers`) to compute real-time `buyRatio1h`, `liquidityToFdvRatio`, and `volumeToReserve24h` turnover.
2. **Token Due-Diligence Agent (`runTokenDueDiligence`):**
   - Queries `/networks/solana/tokens/{mint}?include=top_pools` and `/tokens/{mint}/pools` for spot price, FDV, market cap, pool reserve depth, and 24h DEX volume.
   - Flags `THIN_LIQUIDITY_TO_FDV` (`< 2%`), `MICRO_LIQUIDITY` (`< $10K` reserves), and `EXTREME_24H_VOLATILITY`.
3. **Why-Did-It-Move? Causal Attribution Agent (`runWhyDidItMove`):**
   - Correlates token-level pool telemetry from CoinGecko Onchain (`/tokens/{mint}/pools`) against CoinGecko v3 macro beta (`/simple/price?ids=solana,bitcoin&vs_currencies=usd&include_24hr_change=true`).
   - Classifies moves deterministically into `SOL_BETA_TAILWIND`, `SOL_BETA_DRAWDOWN`, `THIN_LIQUIDITY_AMPLIFICATION`, `IDIOSYNCRATIC_BUY_PRESSURE`, or `IDIOSYNCRATIC_SELL_PRESSURE`.
4. **Treasury Valuation & Rebalance Agent (`runTreasuryAudit`):**
   - Uses CoinGecko `/simple/price` (`solana`, `usd-coin`, `tether`) and CoinGecko Onchain `/tokens/{mint}` to price live SOL + SPL holdings and assess exit liquidity of any long-tail exposure.
   - Optional API key header support (`x-cg-demo-api-key` or `x-cg-pro-api-key`) via `.env`, plus automatic IPv4 routing, caching, and HTTP `429` exponential backoff.

---

## How Solana is used

Every market signal from CoinGecko is cross-verified against live **Solana Mainnet-Beta JSON-RPC** state ([`src/solanaClient.mjs`](src/solanaClient.mjs)):

1. **Mint & Freeze Authority Auditing (`getAccountInfo` with `jsonParsed`):**
   - Inspects SPL / Token-2022 mint accounts directly on Solana to verify whether `mintAuthority` (infinite inflation risk) or `freezeAuthority` (account censorship risk) remain active or renounced.
2. **Real-Time Supply & Top-10 Holder Concentration (`getTokenSupply` & `getTokenLargestAccounts`):**
   - Computes exact circulating supply, decimals, Top-1 share, and Top-10 concentration %, raising `HIGH_HOLDER_CONCENTRATION` (`>= 45%`) or `MODERATE_HOLDER_CONCENTRATION` (`>= 25%`), while gracefully reporting rate limits on shared free public RPCs.
3. **Live Wallet & Squads Vault Auditing (`getBalance` & `getTokenAccountsByOwner`):**
   - Queries native SOL lamports plus both legacy **SPL Token** (`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`) and **Token-2022** (`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`) accounts for any Solana wallet or Squads multisig vault.
   - Evaluates USDC/USDT stablecoin runway against configurable burn policy and outputs actionable `SWAP_TO_USDC` / `TRIM_CONCENTRATION` proposals.

## Risk score (transparent by design)

The Due-Diligence verdict is a deterministic 0–100 score. Every point traces to a cited data point — no model intuition. The browser console and the Node server run the identical model:

| Signal | Points | Source |
|---|---|---|
| Base score | 10 | — |
| Active mint authority (supply can still be inflated) | +28 | Solana RPC `getAccountInfo` |
| Active freeze authority (accounts can be frozen) | +18 | Solana RPC `getAccountInfo` |
| Top-10 holder concentration ≥ 45% | +22 | Solana RPC `getTokenLargestAccounts` / CoinGecko top holders |
| Top-10 holder concentration ≥ 25% | +10 | same |
| Pool reserves < 2% of FDV (thin-liquidity trap) | +18 | CoinGecko Onchain |
| No pools or total reserves < $10K | +15 | CoinGecko Onchain |
| 24h price move ≥ 40% on the lead pool | +12 | CoinGecko Onchain |

Verdicts: **≥ 70 CRITICAL_RISK · 40–69 ELEVATED_RISK · < 40 PASS_BASELINE**. Missing data is reported as a named flag (e.g. `PUBLIC_RPC_HOLDERS_RATE_LIMITED`), never scored as zero risk.

---

## Screenshots

### 1. Live Long-Tail Pool Scanner (CoinGecko Onchain)
![Long-Tail Pool Scanner](screenshots/01_pool_scanner.png)

### 2. Token Due-Diligence Agent (Authorities + Reserves + SHA-256 Receipts)
![Token Due-Diligence Agent](screenshots/02_token_dd.png)

### 3. "Why Did It Move?" Causal Attribution Agent
![Why Did It Move Agent](screenshots/03_why_moved.png)

### 4. Squads Treasury Risk Auditor & MCP JSON-RPC 2.0 Inspector
![Treasury Risk and MCP Inspector](screenshots/04_treasury_mcp.png)

## Sample output

Real Due-Diligence run on Jupiter (JUP), captured 2026-12-12 from the live pipeline (`npm run probe`):

```
## Token Due-Diligence Memo: Jupiter (JUP)
- Mint: JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN (Decimals: 6, Supply: 6,861,485,326.764)
- Market Snapshot [CoinGecko Onchain]: Price $0.190825 | FDV $1.31B | Reserves $3.06M | 24h Vol $2.38M
- Authorities [Solana RPC]: Mint Authority=RENOUNCED | Freeze Authority=RENOUNCED
- Concentration [CoinGecko Onchain top holders]: Top-1=24.78% | Top-10=64.71% (upper bound: includes DEX pool vaults and exchange wallets)
- Verdict: ELEVATED_RISK (Risk Score 50/100, 3 flag(s))
- Evidence Receipts: 4 cryptographic SHA-256 receipts attached.
```

Note the honest verdict: even a blue-chip token scores ELEVATED when holder concentration is high and reserves are thin relative to FDV (0.23%). Reproduce it yourself: `npm run probe` runs the same three live checks (pool scan → JUP due diligence → why-did-it-move) against production CoinGecko + Solana endpoints and prints the full memos with citation counts.

---

## Setup & Quickstart

Zero external npm runtime dependencies — runs on **Node.js >= 20**.

```bash
# 1. Clone the repository
git clone https://github.com/briantrivo/tailguard-coingecko-solana.git
cd tailguard-coingecko-solana

# 2. Configure optional environment variables (works out-of-the-box at $0 with public tiers)
cp .env.example .env

# 3. Run the 14-test automated verification suite
npm test

# 4. Run a live CoinGecko + Solana Mainnet-Beta probe on JUP
npm run probe

# 5. Start the web UI + REST + MCP server locally
npm start
# Open http://localhost:8790
```

---

## MCP & A2A Integration

TailGuard AI implements **MCP JSON-RPC 2.0 (`2024-11-05`)** at `POST /mcp` and publishes an **A2A Agent Card** at `GET /.well-known/agent.json`:

| MCP Tool Name | Description | Data Sources |
| :--- | :--- | :--- |
| `scan_solana_long_tail_pools` | Scan trending/new Solana pools with buy ratio & turnover | CoinGecko Onchain |
| `due_diligence_solana_token` | Audit mint/freeze authorities, FDV/reserves & risk score | CoinGecko Onchain + Solana RPC |
| `explain_token_move` | Correlate 5m/1h/24h DEX order flow vs SOL/BTC macro beta | CoinGecko Onchain + CoinGecko v3 |
| `audit_solana_treasury` | Evaluate SOL/SPL/long-tail wallet weights & stablecoin runway | Solana RPC + CoinGecko v3 |

Also see [`SKILL.md`](SKILL.md) for Open Agent Skill metadata.

---

## Verification & Testing

- **Automated Unit & Integration Tests (`npm test`):** 14 tests covering SHA-256 citation determinism, pool normalization, mint/freeze/concentration flags, Base58 validation, causal move attribution, treasury policy breaches, MCP `tools/list` & `tools/call`, REST routes, CoinGecko API key headers, Pro-host onchain routing, CoinGecko `top_holders` fallback when public RPC rate-limits, public-mirror fallback with honest provider receipts, and vault-surrogate header handling.
- **Live End-to-End Probe (`npm run probe`):** Verifies live trending Solana pools, `JUP` token on-chain authorities & reserves, and SOL/BTC beta correlation directly against live CoinGecko and Solana endpoints.

## Limitations (read before trusting a verdict)

- **Holder concentration is an upper bound.** The top-10 figure counts the largest token accounts, which include DEX pool vaults and exchange wallets — not only individual whales.
- **Public RPC rate limits are real.** On free public Solana endpoints, `getTokenLargestAccounts` can return HTTP 429. TailGuard rotates three public endpoints with backoff, then falls back to CoinGecko Onchain `top_holders` when a key is configured (`HOLDER_DATA_VIA_COINGECKO` flag); if both fail it reports `PUBLIC_RPC_HOLDERS_RATE_LIMITED` and scores without that signal rather than inventing a number. Set `SOLANA_RPC_URL` to a dedicated endpoint for uninterrupted RPC data.
- **Treasury pricing is capped per run.** The Treasury agent prices native SOL, known mints (WSOL/USDC/USDT/JUP/BONK/WIF), and up to 2 additional long-tail mints per audit via CoinGecko Onchain; unpriced dust positions are listed at $0 and excluded from weights. The browser console values SOL + stablecoins only and labels that subtotal honestly.
- **Screening, not financial advice.** The score flags known rug patterns (live authorities, thin liquidity, concentration, extreme volatility). It cannot see off-chain intent, unlock schedules, or social engineering. Always read the cited evidence.

## Built during the hackathon

TailGuard AI was built from scratch for **"Long Tail": A CoinGecko API Hackathon on Solana** (AI Agents track). The repository was created on 2026-12-05; the four agents, MCP/A2A server, live console, test suite, and demo were all written during the hackathon window. No pre-existing project was reskinned.

---

## License & Attribution

MIT License — see [LICENSE](LICENSE). Market and pool intelligence powered by [CoinGecko API](https://www.coingecko.com/en/api).
