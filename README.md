# TailGuard AI — CoinGecko x Solana Long-Tail Agent Suite

> **Zero-hallucination AI Agents, MCP Server & Live Console for Solana Long-Tail Token Due Diligence, Causal Move Attribution & Squads Treasury Risk Management.**

**Data powered by [CoinGecko API](https://www.coingecko.com/en/api) & CoinGecko Onchain (GeckoTerminal).**

[![Live Demo](https://img.shields.io/badge/Live_Demo-GitHub_Pages-22c55e?style=for-the-badge)](https://briantrivo.github.io/tailguard-coingecko-solana/)
[![Demo Video](https://img.shields.io/badge/Demo_Video-YouTube_1080p-ef4444?style=for-the-badge)](https://youtu.be/yVyNeQXp9tQ)
[![Tests](https://img.shields.io/badge/Node_Tests-10%2F10_PASS-38bdf8?style=for-the-badge)](#verification--testing)
[![MCP](https://img.shields.io/badge/Protocol-MCP_2024--11--05_%2B_A2A-818cf8?style=for-the-badge)](#mcp--a2a-integration)

- **Watch 1080p Narrated Demo (1:14):** [https://youtu.be/yVyNeQXp9tQ](https://youtu.be/yVyNeQXp9tQ)

---

## Problem & Solution

Autonomous AI agents trading or monitoring Solana long-tail DEX assets routinely suffer from:
1. **Metric Hallucination:** Inventing prices, pool reserves, or holder concentration without verifiable provenance.
2. **Macro vs. Micro Blindness:** Mistaking a chain-wide SOL/BTC move for token-specific demand (or missing thin-pool slippage bombs).
3. **Treasury Blind Spots:** Leaving DAO/Squads vaults over-exposed to illiquid long-tail SPL tokens without stablecoin runway protection.

**TailGuard AI** eliminates ungrounded guessing by fusing **CoinGecko API + CoinGecko Onchain (GeckoTerminal)** market telemetry with live **Solana Mainnet-Beta JSON-RPC** state — attaching deterministic **SHA-256 citation receipts** (`provider`, `sourceUrl`, `fetchedAt`, `sha256`) to every agent output.

---

## How Coingecko API is used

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

---

## Setup & Quickstart

Zero external npm runtime dependencies — runs on **Node.js >= 20**.

```bash
# 1. Clone the repository
git clone https://github.com/briantrivo/tailguard-coingecko-solana.git
cd tailguard-coingecko-solana

# 2. Configure optional environment variables (works out-of-the-box at $0 with public tiers)
cp .env.example .env

# 3. Run the 10-test automated verification suite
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

- **Automated Unit & Integration Tests (`npm test`):** 10 tests covering SHA-256 citation determinism, pool normalization, mint/freeze/concentration flags, Base58 validation, causal move attribution, treasury policy breaches, MCP `tools/list` & `tools/call`, REST routes, and CoinGecko API key headers.
- **Live End-to-End Probe (`npm run probe`):** Verifies live trending Solana pools, `JUP` token on-chain authorities & reserves, and SOL/BTC beta correlation directly against live CoinGecko and Solana endpoints.

---

## License & Attribution

MIT License. Market and pool intelligence powered by [CoinGecko API](https://www.coingecko.com/en/api).
