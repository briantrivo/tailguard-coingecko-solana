# Superteam Earn Submission Pack — "Long Tail": A CoinGecko API Hackathon on Solana

- **Target Track:** AI Agents (`https://superteam.fun/earn/listing/long-tail-ai-agents-with-coingecko-data`)
- **Project Name:** TailGuard AI
- **Tagline / One-liner:** Zero-hallucination AI Agent Suite & MCP Server fusing CoinGecko Onchain + CoinGecko API v3 with live Solana Mainnet-Beta JSON-RPC for long-tail token due diligence, causal price-move attribution, and Squads treasury risk management.
- **GitHub Repository:** `https://github.com/briantrivo/tailguard-coingecko-solana`
- **Live Application / Demo URL:** `https://briantrivo.github.io/tailguard-coingecko-solana/`
- **Demo Video (< 3 min):** Upload `demo/tailguard_ai_demo_1080p.mp4` to YouTube (`Unlisted` or `Public`) and paste the URL in the submission form.

## Suggested Submission Narrative (Copy-Paste)

**How TailGuard AI Works:**
TailGuard AI gives autonomous Solana agents and operators a verifiable, zero-hallucination intelligence layer for long-tail assets:
1. **Long-Tail Pool Scanner:** Streams trending and newly created Solana DEX pools via CoinGecko Onchain (GeckoTerminal), computing 1h buy-side flow ratios and 24h reserve turnover.
2. **Token Due-Diligence Agent:** Cross-checks CoinGecko FDV, market cap, and pool reserve depth against live Solana Mainnet-Beta JSON-RPC (`getAccountInfo`, `getTokenSupply`, `getTokenLargestAccounts`) to catch active mint/freeze authorities, thin liquidity traps, and top-holder concentration.
3. **"Why Did It Move?" Agent:** Correlates DEX buy/sell transaction flow against CoinGecko v3 SOL & BTC 24h beta (`SOL_BETA_DRAWDOWN`, `THIN_LIQUIDITY_AMPLIFICATION`, `IDIOSYNCRATIC_BUY_PRESSURE`).
4. **Squads / Solana Treasury Risk Agent:** Audits live native SOL, SPL Token, and Token-2022 balances, prices them via CoinGecko, flags stablecoin runway breaches, and outputs concrete rebalance proposals.

Every response attaches deterministic **SHA-256 citation receipts** (`provider`, `sourceUrl`, `fetchedAt`, `sha256`), and all 4 agents are callable by Claude, Cursor, or external agents via **MCP JSON-RPC 2.0 (`POST /mcp`)** and **A2A (`/.well-known/agent.json`)**.

**CoinGecko Attribution:** Clearly displayed in UI header pill, footer (`Data powered by CoinGecko API & CoinGecko Onchain`), README, and all agent citation payloads.
