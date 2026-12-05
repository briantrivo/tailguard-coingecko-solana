---
name: tailguard-coingecko-solana
description: Zero-hallucination Solana long-tail token due-diligence, causal price-move explainer, and Squads treasury risk agent powered by CoinGecko API + GeckoTerminal Onchain + Solana JSON-RPC with SHA-256 citation receipts.
---

# TailGuard AI Agent Skill (CoinGecko API x Solana)

Use this skill when an AI coding agent, trading copilot, or DAO operator needs **grounded, citation-backed Solana long-tail market intelligence** where every single figure is traced to live CoinGecko API / GeckoTerminal Onchain and Solana RPC endpoints.

## Available MCP Tools (`POST /mcp`)
1. `scan_solana_long_tail_pools` (`{ mode: "trending" | "new", page }`) — Discovers live Solana DEX pools with buy/sell order flow, liquidity/FDV ratio, and 24h turnover.
2. `due_diligence_solana_token` (`{ mintAddress }`) — Inspects CoinGecko Onchain market stats + Solana RPC `mintAuthority`, `freezeAuthority`, and Top-10 holder concentration to compute a 0–100 Risk Score and Due-Diligence Memo.
3. `explain_token_move` (`{ mintAddress }`) — Attributes 5m/1h/24h price moves to idiosyncratic order-flow imbalances, thin DEX reserves, or SOL/BTC beta moves.
4. `audit_solana_treasury` (`{ walletAddress, minStablePct, maxSingleAssetPct, monthlyBurnUsd }`) — Evaluates live Squads multisig / Solana treasury runway, single-asset caps, and illiquid long-tail exposure, returning structured rebalance proposals.

## Grounding Guarantee
- Zero invented prices, volumes, or holder percentages.
- Every output embeds a `citations` array containing `{ provider, sourceUrl, fetchedAt, sha256 }` for deterministic verification.
