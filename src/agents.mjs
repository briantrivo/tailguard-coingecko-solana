import {
  CoinGeckoClient,
  buildIncludedMap,
  normalizePoolResource,
} from "./coingeckoClient.mjs";
import { KNOWN_SOLANA_MINTS, SolanaClient } from "./solanaClient.mjs";

function formatUsd(n) {
  if (!Number.isFinite(n)) return "$0.00";
  if (n >= 1e9) return `$${(n / 1e9).toFixed(2)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(2)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(2)}K`;
  if (n >= 1) return `$${n.toFixed(2)}`;
  return `$${n.toFixed(6)}`;
}

export class TailGuardAgents {
  constructor({
    coingecko = new CoinGeckoClient(),
    solana = new SolanaClient(),
  } = {}) {
    this.coingecko = coingecko;
    this.solana = solana;
  }

  async scanLongTailPools({ mode = "trending", page = 1 } = {}) {
    const { payload, receipt } =
      mode === "new"
        ? await this.coingecko.getSolanaNewPools(page)
        : await this.coingecko.getSolanaTrendingPools(page);

    const includedMap = buildIncludedMap(payload.included || []);
    const pools = (payload.data || []).map((p) => {
      const n = normalizePoolResource(p, includedMap);
      const totalTx1h = n.txns1h.buys + n.txns1h.sells;
      const buyRatio1h = totalTx1h > 0 ? Number((n.txns1h.buys / totalTx1h).toFixed(2)) : 0.5;
      const liqRatio = n.fdvUsd > 0 ? Number((n.reserveUsd / n.fdvUsd).toFixed(4)) : 0;
      const turnover24h = n.reserveUsd > 0 ? Number((n.volume24hUsd / n.reserveUsd).toFixed(2)) : 0;
      return {
        ...n,
        signals: {
          buyRatio1h,
          liquidityToFdvRatio: liqRatio,
          volumeToReserve24h: turnover24h,
        },
      };
    });

    return {
      mode,
      scannedAt: new Date().toISOString(),
      poolCount: pools.length,
      pools,
      citations: [receipt],
    };
  }

  async runTokenDueDiligence(mintAddress) {
    const [tokenRes, onchainMint] = await Promise.all([
      this.coingecko.getSolanaTokenInfo(mintAddress),
      this.solana.inspectTokenMint(mintAddress),
    ]);

    const tAttrs = tokenRes.payload?.data?.attributes || {};
    const tokenIncluded = tokenRes.payload?.included || [];
    const embeddedPools = tokenIncluded.filter((x) => x?.type === "pool");

    let poolsRes = null;
    let pools = [];
    if (embeddedPools.length > 0) {
      const incMap = buildIncludedMap(tokenIncluded);
      pools = embeddedPools.map((p) => normalizePoolResource(p, incMap));
    } else {
      poolsRes = await this.coingecko.getSolanaTokenPools(mintAddress, 1);
      const includedMap = buildIncludedMap(poolsRes.payload?.included || []);
      pools = (poolsRes.payload?.data || []).map((p) => normalizePoolResource(p, includedMap));
    }
    const topPool = pools[0] || null;

    const priceUsd = Number(tAttrs.price_usd || topPool?.basePriceUsd || 0);
    const fdvUsd = Number(tAttrs.fdv_usd || topPool?.fdvUsd || 0);
    const marketCapUsd = Number(tAttrs.market_cap_usd || topPool?.marketCapUsd || fdvUsd);
    const totalReserveUsd =
      Number(tAttrs.total_reserve_in_usd || 0) ||
      pools.reduce((acc, p) => acc + p.reserveUsd, 0);
    const volume24hUsd =
      Number(tAttrs.volume_usd?.h24 || 0) ||
      pools.reduce((acc, p) => acc + p.volume24hUsd, 0);
    const liquidityToFdv = fdvUsd > 0 ? totalReserveUsd / fdvUsd : 0;

    // Holder concentration: Solana RPC getTokenLargestAccounts is the
    // primary source. If every public RPC endpoint rate-limits it, fall
    // back to CoinGecko Onchain top_holders (keyed access). If both fail,
    // the gap is flagged by name below — never scored as zero risk.
    let holderTop1Pct = onchainMint.top1HolderPct;
    let holderTop10Pct = onchainMint.top10HoldersPct;
    let holderDataSource = holderTop10Pct !== null ? "solana_rpc_largest_accounts" : null;
    let holderReceipt = null;
    if (holderTop10Pct === null) {
      try {
        const cgHolders = await this.coingecko.getSolanaTopHolders(mintAddress);
        if (cgHolders) {
          holderTop1Pct = cgHolders.top1HolderPct;
          holderTop10Pct = cgHolders.top10HoldersPct;
          holderDataSource = cgHolders.source;
          holderReceipt = cgHolders.receipt;
        }
      } catch {
        // both sources unavailable; flagged below
      }
    }

    // Deterministic, grounded risk scoring (0 = safest, 100 = highest risk)
    let riskScore = 10;
    const flags = [];

    if (onchainMint.mintAuthority) {
      riskScore += 28;
      flags.push({
        code: "ACTIVE_MINT_AUTHORITY",
        severity: "HIGH",
        detail: `Mint authority is active (${onchainMint.mintAuthority}); new tokens can still be minted.`,
      });
    }
    if (onchainMint.freezeAuthority) {
      riskScore += 18;
      flags.push({
        code: "ACTIVE_FREEZE_AUTHORITY",
        severity: "MEDIUM",
        detail: `Freeze authority is active (${onchainMint.freezeAuthority}); holder accounts can be frozen.`,
      });
    }
    if (holderTop10Pct !== null && holderTop10Pct >= 45) {
      riskScore += 22;
      flags.push({
        code: "HIGH_HOLDER_CONCENTRATION",
        severity: "HIGH",
        detail: `Top-10 accounts hold ${holderTop10Pct}% of supply (Top-1 holds ${holderTop1Pct}%; source: ${holderDataSource}).`,
      });
    } else if (holderTop10Pct !== null && holderTop10Pct >= 25) {
      riskScore += 10;
      flags.push({
        code: "MODERATE_HOLDER_CONCENTRATION",
        severity: "MEDIUM",
        detail: `Top-10 accounts hold ${holderTop10Pct}% of total supply (source: ${holderDataSource}).`,
      });
    }
    if (holderDataSource === "coingecko_onchain_top_holders") {
      flags.push({
        code: "HOLDER_DATA_VIA_COINGECKO",
        severity: "INFO",
        detail: "Public Solana RPC rate-limited getTokenLargestAccounts on all endpoints; concentration taken from CoinGecko Onchain top_holders (upper bound: includes pool vaults and exchange wallets).",
      });
    } else if (holderTop10Pct === null) {
      flags.push({
        code: "PUBLIC_RPC_HOLDERS_RATE_LIMITED",
        severity: "INFO",
        detail: "Holder concentration unavailable: getTokenLargestAccounts was rate-limited (HTTP 429) on all public Solana RPC endpoints and no CoinGecko API key is configured for top_holders. Set SOLANA_RPC_URL or COINGECKO_API_KEY for the concentration breakdown.",
      });
    }
    if (fdvUsd > 0 && liquidityToFdv < 0.02) {
      riskScore += 18;
      flags.push({
        code: "THIN_LIQUIDITY_TO_FDV",
        severity: "HIGH",
        detail: `Total pool reserve (${formatUsd(totalReserveUsd)}) is ${(liquidityToFdv * 100).toFixed(2)}% of FDV (${formatUsd(fdvUsd)}).`,
      });
    }
    if (topPool && Math.abs(topPool.priceChange24h) >= 40) {
      riskScore += 12;
      flags.push({
        code: "EXTREME_24H_VOLATILITY",
        severity: "MEDIUM",
        detail: `Top pool 24h price change is ${topPool.priceChange24h.toFixed(2)}%.`,
      });
    }
    if (pools.length === 0 || totalReserveUsd < 10_000) {
      riskScore += 15;
      flags.push({
        code: "MICRO_LIQUIDITY",
        severity: "HIGH",
        detail: `Low observed DEX liquidity (${formatUsd(totalReserveUsd)} across ${pools.length} pools).`,
      });
    }

    riskScore = Math.min(100, riskScore);
    const verdict =
      riskScore >= 70 ? "CRITICAL_RISK" : riskScore >= 40 ? "ELEVATED_RISK" : "PASS_BASELINE";

    const symbol = tAttrs.symbol || topPool?.baseSymbol || "UNKNOWN";
    const name = tAttrs.name || symbol;
    const citations = [tokenRes.receipt, poolsRes?.receipt, holderReceipt, ...onchainMint.citations].filter(Boolean);

    const holderSourceLabel =
      holderDataSource === "coingecko_onchain_top_holders"
        ? "CoinGecko Onchain top holders"
        : "Solana RPC";
    const holderSummary =
      holderTop10Pct !== null
        ? `Top-1=${holderTop1Pct}% | Top-10=${holderTop10Pct}% (upper bound: includes DEX pool vaults and exchange wallets)`
        : "Unavailable this run (all public RPC endpoints rate-limited; configure SOLANA_RPC_URL or COINGECKO_API_KEY)";

    const memo = [
      `## Token Due-Diligence Memo: ${name} (${symbol})`,
      `- **Mint:** \`${mintAddress}\` (Decimals: ${onchainMint.decimals}, Supply: ${onchainMint.totalSupplyUi.toLocaleString("en-US")})`,
      `- **Market Snapshot [CoinGecko Onchain]:** Price ${formatUsd(priceUsd)} | FDV ${formatUsd(fdvUsd)} | Reserves ${formatUsd(totalReserveUsd)} | 24h Vol ${formatUsd(volume24hUsd)}`,
      `- **Authorities [Solana RPC]:** Mint Authority=${onchainMint.mintAuthority ? "ACTIVE" : "RENOUNCED"} | Freeze Authority=${onchainMint.freezeAuthority ? "ACTIVE" : "RENOUNCED"}`,
      `- **Concentration [${holderSourceLabel}]:** ${holderSummary}`,
      `- **Verdict:** **${verdict}** (Risk Score ${riskScore}/100, ${flags.length} flag(s))`,
      `- **Evidence Receipts:** ${citations.length} cryptographic SHA-256 receipts attached.`,
    ].join("\n");

    return {
      agent: "TokenDueDiligenceAgent",
      mintAddress,
      token: {
        name,
        symbol,
        coingeckoCoinId: tAttrs.coingecko_coin_id || null,
        priceUsd,
        fdvUsd,
        marketCapUsd,
        totalReserveUsd,
        volume24hUsd,
        liquidityToFdvPct: Number((liquidityToFdv * 100).toFixed(2)),
      },
      onchain: {
        programOwner: onchainMint.programOwner,
        decimals: onchainMint.decimals,
        totalSupplyUi: onchainMint.totalSupplyUi,
        mintAuthority: onchainMint.mintAuthority,
        freezeAuthority: onchainMint.freezeAuthority,
        largestAccountsStatus: onchainMint.largestAccountsStatus,
        top1HolderPct: holderTop1Pct,
        top10HoldersPct: holderTop10Pct,
        holderDataSource,
        largestAccountsSample: onchainMint.largestAccountsSample,
      },
      topPools: pools.slice(0, 5),
      riskScore,
      verdict,
      flags,
      memo,
      citations,
    };
  }

  async runWhyDidItMove(mintAddress) {
    const [poolsRes, majorsRes] = await Promise.all([
      this.coingecko.getSolanaTokenPools(mintAddress, 1),
      this.coingecko.getMajorPrices(["solana", "bitcoin"]),
    ]);

    const includedMap = buildIncludedMap(poolsRes.payload?.included || []);
    const pools = (poolsRes.payload?.data || []).map((p) => normalizePoolResource(p, includedMap));
    if (pools.length === 0) {
      throw new Error(`No active Solana DEX pools found on CoinGecko Onchain for mint ${mintAddress}`);
    }

    const leadPool = pools[0];
    const sol24h = Number(majorsRes.payload?.solana?.usd_24h_change ?? 0);
    const btc24h = Number(majorsRes.payload?.bitcoin?.usd_24h_change ?? 0);
    const token24h = leadPool.priceChange24h;
    const token1h = leadPool.priceChange1h;
    const token5m = leadPool.priceChange5m;

    const totalTx1h = leadPool.txns1h.buys + leadPool.txns1h.sells;
    const totalTx24h = leadPool.txns24h.buys + leadPool.txns24h.sells;
    const buyShare1h = totalTx1h > 0 ? leadPool.txns1h.buys / totalTx1h : 0.5;
    const buyShare24h = totalTx24h > 0 ? leadPool.txns24h.buys / totalTx24h : 0.5;
    const turnover24h = leadPool.reserveUsd > 0 ? leadPool.volume24hUsd / leadPool.reserveUsd : 0;
    const excessReturnVsSol = Number((token24h - sol24h).toFixed(2));

    const causes = [];
    let primaryDriver = "RANGE_BOUND_ROTATION";

    if (Math.abs(token24h) > 10 && leadPool.reserveUsd < 50_000) {
      primaryDriver = "THIN_LIQUIDITY_AMPLIFICATION";
      causes.push(
        `Lead pool (${leadPool.name} on ${leadPool.dex}) only holds ${formatUsd(leadPool.reserveUsd)} in reserves, amplifying ${token24h >= 0 ? "upward" : "downward"} slippage (${token24h.toFixed(2)}% over 24h).`
      );
    }

    if (excessReturnVsSol >= 8 && buyShare1h >= 0.56) {
      primaryDriver = primaryDriver === "RANGE_BOUND_ROTATION" ? "IDIOSYNCRATIC_BUY_PRESSURE" : primaryDriver;
      causes.push(
        `Idiosyncratic outperformance of +${excessReturnVsSol}% vs SOL (${sol24h.toFixed(2)}%) backed by ${(buyShare1h * 100).toFixed(1)}% 1h buy-side order flow (${leadPool.txns1h.buys} buys vs ${leadPool.txns1h.sells} sells).`
      );
    } else if (excessReturnVsSol <= -8 && buyShare1h <= 0.45) {
      primaryDriver = primaryDriver === "RANGE_BOUND_ROTATION" ? "IDIOSYNCRATIC_SELL_PRESSURE" : primaryDriver;
      causes.push(
        `Underperformed SOL by ${excessReturnVsSol}% over 24h while 1h buy share fell to ${(buyShare1h * 100).toFixed(1)}% (${leadPool.txns1h.sells} sells vs ${leadPool.txns1h.buys} buys).`
      );
    } else if (Math.sign(token24h) === Math.sign(sol24h) && Math.abs(sol24h) >= 4 && Math.abs(excessReturnVsSol) < 8) {
      primaryDriver = sol24h >= 0 ? "SOL_BETA_TAILWIND" : "SOL_BETA_DRAWDOWN";
      causes.push(
        `Move tracks macro Solana/crypto beta: token ${token24h.toFixed(2)}% vs SOL ${sol24h.toFixed(2)}% and BTC ${btc24h.toFixed(2)}% (excess vs SOL: ${excessReturnVsSol}%).`
      );
    }

    if (turnover24h >= 3) {
      causes.push(
        `High liquidity turnover (${turnover24h.toFixed(2)}x reserve: ${formatUsd(leadPool.volume24hUsd)} 24h vol vs ${formatUsd(leadPool.reserveUsd)} reserve) signals active rotation.`
      );
    }

    if (causes.length === 0) {
      causes.push(
        `Balanced order flow (${leadPool.txns24h.buys} buys / ${leadPool.txns24h.sells} sells) across ${pools.length} observed pool(s); 24h delta ${token24h.toFixed(2)}% vs SOL ${sol24h.toFixed(2)}%.`
      );
    }

    const citations = [poolsRes.receipt, majorsRes.receipt];
    const narrative = [
      `## Why Did ${leadPool.baseSymbol} Move?`,
      `- **Primary Driver:** \`${primaryDriver}\``,
      `- **Price Action [CoinGecko Onchain]:** 5m=${token5m.toFixed(2)}% | 1h=${token1h.toFixed(2)}% | 24h=${token24h.toFixed(2)}% (vs SOL ${sol24h.toFixed(2)}%, BTC ${btc24h.toFixed(2)}%)`,
      `- **Order Flow (${leadPool.dex}):** 1h ${leadPool.txns1h.buys} buys / ${leadPool.txns1h.sells} sells (${(buyShare1h * 100).toFixed(1)}% buys) | 24h ${(buyShare24h * 100).toFixed(1)}% buys | Turnover ${turnover24h.toFixed(2)}x`,
      ...causes.map((c) => `- ${c}`),
    ].join("\n");

    return {
      agent: "WhyDidItMoveAgent",
      mintAddress,
      symbol: leadPool.baseSymbol,
      leadPool: {
        name: leadPool.name,
        dex: leadPool.dex,
        poolAddress: leadPool.poolAddress,
        priceUsd: leadPool.basePriceUsd,
        reserveUsd: leadPool.reserveUsd,
        volume24hUsd: leadPool.volume24hUsd,
      },
      metrics: {
        priceChange5m: token5m,
        priceChange1h: token1h,
        priceChange24h: token24h,
        sol24hChange: sol24h,
        btc24hChange: btc24h,
        excessReturnVsSolPct: excessReturnVsSol,
        buyShare1hPct: Number((buyShare1h * 100).toFixed(1)),
        buyShare24hPct: Number((buyShare24h * 100).toFixed(1)),
        turnover24h: Number(turnover24h.toFixed(2)),
      },
      primaryDriver,
      causes,
      narrative,
      citations,
    };
  }

  async runTreasuryAudit(
    walletAddress,
    { minStablePct = 20, maxSingleAssetPct = 50, monthlyBurnUsd = 5000 } = {}
  ) {
    const [holdings, majorsRes] = await Promise.all([
      this.solana.inspectWalletHoldings(walletAddress),
      this.coingecko.getMajorPrices([
        "solana",
        "usd-coin",
        "tether",
        "bitcoin",
        "jupiter-exchange-solana",
        "bonk",
        "dogwifcoin",
      ]),
    ]);

    const solPrice = Number(majorsRes.payload?.solana?.usd ?? 0);
    const usdcPrice = Number(majorsRes.payload?.["usd-coin"]?.usd ?? 1);
    const usdtPrice = Number(majorsRes.payload?.tether?.usd ?? 1);

    const citations = [...holdings.citations, majorsRes.receipt];
    const positions = [];

    if (holdings.solAmount > 0) {
      positions.push({
        symbol: "SOL",
        mint: "NATIVE_SOL",
        amount: Number(holdings.solAmount.toFixed(4)),
        priceUsd: solPrice,
        valueUsd: Number((holdings.solAmount * solPrice).toFixed(2)),
        isStable: false,
        poolLiquidityUsd: null,
      });
    }

    // Prioritize KNOWN_SOLANA_MINTS first, then cap live GeckoTerminal lookups at 2 unknown mints
    const orderedTokens = [...holdings.tokenBalances].sort((a, b) => {
      const ka = KNOWN_SOLANA_MINTS[a.mint] ? 0 : 1;
      const kb = KNOWN_SOLANA_MINTS[b.mint] ? 0 : 1;
      return ka - kb;
    });

    let unknownCount = 0;
    for (const tb of orderedTokens.slice(0, 12)) {
      const known = KNOWN_SOLANA_MINTS[tb.mint];
      let symbol = known?.symbol || tb.mint.slice(0, 6);
      let isStable = known?.isStable || false;
      let priceUsd = 0;
      let poolLiquidityUsd = null;

      if (symbol === "USDC") priceUsd = usdcPrice;
      else if (symbol === "USDT") priceUsd = usdtPrice;
      else if (symbol === "WSOL") priceUsd = solPrice;
      else if (known?.coingeckoId) {
        priceUsd = Number(majorsRes.payload?.[known.coingeckoId]?.usd ?? 0);
      } else if (unknownCount < 2) {
        unknownCount++;
        try {
          const infoRes = await this.coingecko.getSolanaTokenInfo(tb.mint);
          const attrs = infoRes.payload?.data?.attributes || {};
          symbol = attrs.symbol || symbol;
          priceUsd = Number(attrs.price_usd || 0);
          poolLiquidityUsd = Number(attrs.total_reserve_in_usd || 0);
          citations.push(infoRes.receipt);
        } catch {
          priceUsd = 0;
        }
      }

      const valueUsd = Number((tb.uiAmount * priceUsd).toFixed(2));
      if (tb.uiAmount > 0) {
        positions.push({
          symbol,
          mint: tb.mint,
          amount: Number(tb.uiAmount.toFixed(4)),
          priceUsd,
          valueUsd,
          isStable,
          poolLiquidityUsd,
        });
      }
    }

    positions.sort((a, b) => b.valueUsd - a.valueUsd);
    const totalUsd = positions.reduce((acc, p) => acc + p.valueUsd, 0);
    const stableUsd = positions.filter((p) => p.isStable).reduce((acc, p) => acc + p.valueUsd, 0);
    const stablePct = totalUsd > 0 ? Number(((stableUsd / totalUsd) * 100).toFixed(2)) : 0;
    const topAsset = positions[0] || null;
    const topAssetPct =
      totalUsd > 0 && topAsset ? Number(((topAsset.valueUsd / totalUsd) * 100).toFixed(2)) : 0;
    const runwayMonths = monthlyBurnUsd > 0 ? Number((stableUsd / monthlyBurnUsd).toFixed(1)) : 0;

    const alerts = [];
    const rebalanceProposal = [];

    if (stablePct < minStablePct && totalUsd > 0) {
      const targetStableUsd = (minStablePct / 100) * totalUsd;
      const deficitUsd = Number((targetStableUsd - stableUsd).toFixed(2));
      alerts.push({
        code: "LOW_STABLECOIN_BUFFER",
        severity: "HIGH",
        detail: `Stablecoin share is ${stablePct}% (${formatUsd(stableUsd)}), below ${minStablePct}% policy floor (runway ${runwayMonths} months at ${formatUsd(monthlyBurnUsd)}/mo burn).`,
      });
      if (topAsset && !topAsset.isStable) {
        rebalanceProposal.push({
          action: "SWAP_TO_USDC",
          fromSymbol: topAsset.symbol,
          toSymbol: "USDC",
          amountUsd: deficitUsd,
          rationale: `Restore ${minStablePct}% stablecoin runway buffer (${formatUsd(targetStableUsd)} USDC target).`,
        });
      }
    }

    if (topAsset && topAssetPct > maxSingleAssetPct && totalUsd > 0) {
      const excessUsd = Number((((topAssetPct - maxSingleAssetPct) / 100) * totalUsd).toFixed(2));
      alerts.push({
        code: "SINGLE_ASSET_CONCENTRATION",
        severity: "MEDIUM",
        detail: `${topAsset.symbol} accounts for ${topAssetPct}% of treasury (${formatUsd(topAsset.valueUsd)}), breaching ${maxSingleAssetPct}% single-asset cap.`,
      });
      rebalanceProposal.push({
        action: "TRIM_CONCENTRATION",
        fromSymbol: topAsset.symbol,
        toSymbol: "USDC",
        amountUsd: excessUsd,
        rationale: `Cap ${topAsset.symbol} weight at <= ${maxSingleAssetPct}% via Squads multisig batch proposal.`,
      });
    }

    for (const pos of positions) {
      if (!pos.isStable && pos.poolLiquidityUsd !== null && pos.valueUsd > 100 && pos.poolLiquidityUsd < 25_000) {
        alerts.push({
          code: "ILLIQUID_LONG_TAIL_EXPOSURE",
          severity: "HIGH",
          detail: `${pos.symbol} position (${formatUsd(pos.valueUsd)}) faces thin DEX reserves (${formatUsd(pos.poolLiquidityUsd)}).`,
        });
      }
    }

    const healthStatus = alerts.some((a) => a.severity === "HIGH")
      ? "ACTION_REQUIRED"
      : alerts.length > 0
      ? "WATCH"
      : "HEALTHY";

    return {
      agent: "TreasuryRiskAgent",
      walletAddress,
      policy: { minStablePct, maxSingleAssetPct, monthlyBurnUsd },
      summary: {
        totalUsd: Number(totalUsd.toFixed(2)),
        stableUsd: Number(stableUsd.toFixed(2)),
        stablePct,
        runwayMonths,
        topAssetSymbol: topAsset?.symbol || null,
        topAssetPct,
        healthStatus,
      },
      positions: positions.map((p) => ({
        ...p,
        weightPct: totalUsd > 0 ? Number(((p.valueUsd / totalUsd) * 100).toFixed(2)) : 0,
      })),
      alerts,
      rebalanceProposal,
      citations,
    };
  }
}
