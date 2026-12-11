import test from "node:test";
import assert from "node:assert/strict";
import { createApp } from "../src/server.mjs";
import { buildCitationReceipt } from "../src/coingeckoClient.mjs";

function makeMockFetch() {
  return async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("geckoterminal.com") && u.includes("trending_pools")) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: "solana_pool1",
              attributes: {
                address: "Pool1111111111111111111111111111111111111111",
                name: "ALPHA / SOL",
                base_token_price_usd: "0.042",
                fdv_usd: "4200000",
                reserve_in_usd: "18000",
                volume_usd: { m5: "12000", h1: "85000", h24: "420000" },
                price_change_percentage: { m5: "6.2", h1: "28.4", h24: "64.5" },
                transactions: {
                  h1: { buys: 420, sells: 110, buyers: 180, sellers: 65 },
                  h24: { buys: 2100, sells: 900, buyers: 820, sellers: 410 },
                },
              },
              relationships: {
                base_token: { data: { id: "solana_MintA1pha1111111111111111111111111111111111" } },
                quote_token: { data: { id: "solana_So11111111111111111111111111111111111111112" } },
                dex: { data: { id: "raydium" } },
              },
            },
          ],
          included: [
            { id: "solana_MintA1pha1111111111111111111111111111111111", attributes: { address: "MintA1pha1111111111111111111111111111111111", symbol: "ALPHA", name: "Alpha LongTail" } },
            { id: "solana_So11111111111111111111111111111111111111112", attributes: { address: "So11111111111111111111111111111111111111112", symbol: "SOL" } },
          ],
        }),
        { status: 200 }
      );
    }

    if (u.includes("geckoterminal.com") && u.includes("/tokens/") && u.includes("/pools")) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: "solana_pool1",
              attributes: {
                address: "Pool1111111111111111111111111111111111111111",
                name: "ALPHA / SOL",
                base_token_price_usd: "0.042",
                fdv_usd: "4200000",
                reserve_in_usd: "18000",
                volume_usd: { m5: "12000", h1: "85000", h24: "420000" },
                price_change_percentage: { m5: "6.2", h1: "28.4", h24: "64.5" },
                transactions: {
                  h1: { buys: 420, sells: 110 },
                  h24: { buys: 2100, sells: 900 },
                },
              },
              relationships: {
                base_token: { data: { id: "solana_MintA1pha1111111111111111111111111111111111" } },
                quote_token: { data: { id: "solana_So11111111111111111111111111111111111111112" } },
                dex: { data: { id: "raydium" } },
              },
            },
          ],
          included: [
            { id: "solana_MintA1pha1111111111111111111111111111111111", attributes: { address: "MintA1pha1111111111111111111111111111111111", symbol: "ALPHA" } },
          ],
        }),
        { status: 200 }
      );
    }

    if (u.includes("geckoterminal.com") && u.includes("/tokens/")) {
      return new Response(
        JSON.stringify({
          data: {
            attributes: {
              name: "Alpha LongTail",
              symbol: "ALPHA",
              price_usd: "0.042",
              fdv_usd: "4200000",
              total_reserve_in_usd: "18000",
              volume_usd: { h24: "420000" },
            },
          },
        }),
        { status: 200 }
      );
    }

    if (u.includes("api.coingecko.com/api/v3/simple/price")) {
      return new Response(
        JSON.stringify({
          solana: { usd: 60, usd_24h_change: -5.2 },
          bitcoin: { usd: 42000, usd_24h_change: -4.1 },
          "usd-coin": { usd: 1.0, usd_24h_change: 0.01 },
          tether: { usd: 1.0, usd_24h_change: 0.0 },
        }),
        { status: 200 }
      );
    }

    if (u.includes("mainnet-beta.solana.com")) {
      const body = JSON.parse(opts.body);
      if (body.method === "getSlot") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: 477836999 }), { status: 200 });
      }
      if (body.method === "getAccountInfo") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              value: {
                owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
                data: {
                  parsed: {
                    info: {
                      decimals: 6,
                      isInitialized: true,
                      mintAuthority: "Auth1111111111111111111111111111111111111111",
                      freezeAuthority: "Frz11111111111111111111111111111111111111111",
                    },
                  },
                },
              },
            },
          }),
          { status: 200 }
        );
      }
      if (body.method === "getTokenSupply") {
        return new Response(
          JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value: { uiAmount: 1000000, decimals: 6 } } }),
          { status: 200 }
        );
      }
      if (body.method === "getTokenLargestAccounts") {
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              value: [
                { address: "Whale111111111111111111111111111111111111111", uiAmount: 420000 },
                { address: "Whale222222222222222222222222222222222222222", uiAmount: 180000 },
              ],
            },
          }),
          { status: 200 }
        );
      }
      if (body.method === "getBalance") {
        return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value: 1000_000_000_000 } }), { status: 200 });
      }
      if (body.method === "getTokenAccountsByOwner") {
        const isSpl = body.params[1]?.programId === "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
        return new Response(
          JSON.stringify({
            jsonrpc: "2.0",
            id: 1,
            result: {
              value: isSpl
                ? [
                    {
                      account: {
                        data: {
                          parsed: {
                            info: {
                              mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
                              tokenAmount: { uiAmount: 5000, decimals: 6 },
                            },
                          },
                        },
                      },
                    },
                    {
                      account: {
                        data: {
                          parsed: {
                            info: {
                              mint: "MintA1pha1111111111111111111111111111111111",
                              tokenAmount: { uiAmount: 200000, decimals: 6 },
                            },
                          },
                        },
                      },
                    },
                  ]
                : [],
            },
          }),
          { status: 200 }
        );
      }
    }
    return new Response("Not Found", { status: 404 });
  };
}

const VALID_MINT = "MintA1pha1111111111111111111111111111111111";
const VALID_WALLET = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

test("1. Citation receipt produces deterministic SHA-256 digest", () => {
  const a = buildCitationReceipt({ provider: "CoinGecko", sourceUrl: "https://example.com", payload: { x: 1 }, fetchedAt: "2026-12-05T00:00:00Z" });
  const b = buildCitationReceipt({ provider: "CoinGecko", sourceUrl: "https://example.com", payload: { x: 1 }, fetchedAt: "2026-12-05T00:00:00Z" });
  assert.equal(a.sha256, b.sha256);
  assert.equal(a.sha256.length, 64);
});

test("2. Pool scanner normalizes CoinGecko Onchain pools and computes buyRatio1h & turnover", async () => {
  const { agents } = createApp({ fetchImpl: makeMockFetch() });
  const res = await agents.scanLongTailPools({ mode: "trending" });
  assert.equal(res.poolCount, 1);
  assert.equal(res.pools[0].baseSymbol, "ALPHA");
  assert.ok(res.pools[0].signals.buyRatio1h > 0.75);
  assert.ok(res.pools[0].signals.volumeToReserve24h > 20);
  assert.equal(res.citations.length, 1);
});

test("3. Token Due-Diligence flags active mint/freeze authority, concentration & thin liquidity", async () => {
  const { agents } = createApp({ fetchImpl: makeMockFetch() });
  const dd = await agents.runTokenDueDiligence(VALID_MINT);
  assert.equal(dd.verdict, "CRITICAL_RISK");
  assert.ok(dd.riskScore >= 70);
  const codes = dd.flags.map((f) => f.code);
  assert.ok(codes.includes("ACTIVE_MINT_AUTHORITY"));
  assert.ok(codes.includes("ACTIVE_FREEZE_AUTHORITY"));
  assert.ok(codes.includes("HIGH_HOLDER_CONCENTRATION"));
  assert.ok(codes.includes("THIN_LIQUIDITY_TO_FDV"));
  assert.equal(dd.onchain.top10HoldersPct, 60);
  assert.ok(dd.citations.length >= 4);
});

test("4. Token Due-Diligence rejects invalid Solana Base58 mint format", async () => {
  const { agents } = createApp({ fetchImpl: makeMockFetch() });
  await assert.rejects(() => agents.runTokenDueDiligence("bad-mint!"), /Invalid Solana mint/);
});

test("5. Why-Did-It-Move Agent explains idiosyncratic rally with thin liquidity & order-flow citations", async () => {
  const { agents } = createApp({ fetchImpl: makeMockFetch() });
  const res = await agents.runWhyDidItMove(VALID_MINT);
  assert.equal(res.symbol, "ALPHA");
  assert.equal(res.primaryDriver, "THIN_LIQUIDITY_AMPLIFICATION");
  assert.ok(res.metrics.excessReturnVsSolPct > 65);
  assert.ok(res.causes.some((c) => c.includes("buy-side order flow")));
  assert.equal(res.citations.length, 2);
});

test("6. Treasury Risk Agent detects low stablecoin buffer, single-asset cap breach & illiquid long-tail exposure", async () => {
  const { agents } = createApp({ fetchImpl: makeMockFetch() });
  const audit = await agents.runTreasuryAudit(VALID_WALLET, { minStablePct: 25, maxSingleAssetPct: 45, monthlyBurnUsd: 2500 });
  assert.equal(audit.summary.healthStatus, "ACTION_REQUIRED");
  assert.equal(audit.summary.runwayMonths, 2);
  const codes = audit.alerts.map((a) => a.code);
  assert.ok(codes.includes("LOW_STABLECOIN_BUFFER"));
  assert.ok(codes.includes("SINGLE_ASSET_CONCENTRATION"));
  assert.ok(codes.includes("ILLIQUID_LONG_TAIL_EXPOSURE"));
  assert.ok(audit.rebalanceProposal.length >= 2);
});

test("7. MCP server supports initialize, tools/list, and tools/call for all 4 tools", async () => {
  const { mcpHandler } = createApp({ fetchImpl: makeMockFetch() });
  const initRes = await mcpHandler.handleJsonRpc({ jsonrpc: "2.0", id: 1, method: "initialize" });
  assert.equal(initRes.result.serverInfo.name, "tailguard-coingecko-solana-mcp");

  const listRes = await mcpHandler.handleJsonRpc({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  assert.equal(listRes.result.tools.length, 4);

  const callRes = await mcpHandler.handleJsonRpc({
    jsonrpc: "2.0",
    id: 3,
    method: "tools/call",
    params: { name: "explain_token_move", arguments: { mintAddress: VALID_MINT } },
  });
  assert.equal(callRes.result.structuredContent.symbol, "ALPHA");
});

test("8. MCP server returns JSON-RPC error for unknown tools and missing methods", async () => {
  const { mcpHandler } = createApp({ fetchImpl: makeMockFetch() });
  const badTool = await mcpHandler.handleJsonRpc({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "nonexistent" } });
  assert.equal(badTool.error.code, -32601);
  const badReq = await mcpHandler.handleJsonRpc({ jsonrpc: "2.0", id: 2 });
  assert.equal(badReq.error.code, -32600);
});

test("9. HTTP REST server serves /api/health, /.well-known/agent.json, /api/dd/:mint, and /api/treasury/audit", async () => {
  const { server } = createApp({ fetchImpl: makeMockFetch(), baseUrl: "http://127.0.0.1:0" });
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;
  try {
    const h = await fetch(`${base}/api/health`).then((r) => r.json());
    assert.equal(h.ok, true);

    const card = await fetch(`${base}/.well-known/agent.json`).then((r) => r.json());
    assert.equal(card.capabilities.zeroHallucinationGrounding, true);

    const dd = await fetch(`${base}/api/dd/${VALID_MINT}`).then((r) => r.json());
    assert.equal(dd.token.symbol, "ALPHA");

    const tr = await fetch(`${base}/api/treasury/audit`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ walletAddress: VALID_WALLET }),
    }).then((r) => r.json());
    assert.equal(tr.agent, "TreasuryRiskAgent");
  } finally {
    await new Promise((r) => server.close(r));
  }
});

test("10. CoinGeckoClient respects optional API key headers (demo & pro)", async () => {
  let seenHeaders = null;
  const spyFetch = async (_u, opts) => {
    seenHeaders = opts.headers;
    return new Response(JSON.stringify({ solana: { usd: 60 } }), { status: 200 });
  };
  const { coingecko } = createApp({ fetchImpl: spyFetch, apiKey: "CG-TEST-KEY" });
  await coingecko.getMajorPrices(["solana"]);
  assert.equal(seenHeaders["x-cg-demo-api-key"], "CG-TEST-KEY");
});

test("11. Pro/Analyst key routes onchain calls via pro-api CoinGecko with pro header", async () => {
  const seen = [];
  const spyFetch = async (url, opts = {}) => {
    seen.push({ url: String(url), headers: opts.headers || {} });
    return new Response(JSON.stringify({ data: [], included: [] }), { status: 200 });
  };
  const { coingecko } = createApp({ fetchImpl: spyFetch, apiKey: "CG-PRO-TEST", usePro: true });
  const res = await coingecko.getSolanaTrendingPools(1);
  assert.ok(seen[0].url.startsWith("https://pro-api.coingecko.com/api/v3/onchain/networks/solana/trending_pools"));
  assert.equal(seen[0].headers["x-cg-pro-api-key"], "CG-PRO-TEST");
  assert.equal(res.receipt.provider, "CoinGecko API — Onchain");
  assert.equal(res.receipt.sha256.length, 64);
});

test("12. Due-Diligence falls back to CoinGecko top_holders when all RPC endpoints 429", async () => {
  const mockFetch = async (url, opts = {}) => {
    const u = String(url);
    if (u.includes("pro-api.coingecko.com") && u.includes("/top_holders")) {
      return new Response(
        JSON.stringify({
          data: {
            attributes: {
              holders: [
                { rank: 1, percentage: "20.5" },
                { rank: 2, percentage: "15.0" },
                { rank: 3, percentage: "12.5" },
                { rank: 4, percentage: "2.0" },
              ],
            },
          },
        }),
        { status: 200 }
      );
    }
    if (u.includes("pro-api.coingecko.com") && u.includes("/tokens/") && u.includes("/pools")) {
      return new Response(
        JSON.stringify({
          data: [
            {
              id: "solana_pool1",
              attributes: {
                address: "Pool1111111111111111111111111111111111111111",
                name: "ALPHA / SOL",
                base_token_price_usd: "0.042",
                fdv_usd: "4200000",
                reserve_in_usd: "180000",
                volume_usd: { h24: "420000" },
                price_change_percentage: { h24: "5.0" },
                transactions: { h1: { buys: 10, sells: 5 }, h24: { buys: 100, sells: 50 } },
              },
              relationships: {
                base_token: { data: { id: `solana_${VALID_MINT}` } },
                dex: { data: { id: "raydium" } },
              },
            },
          ],
          included: [{ id: `solana_${VALID_MINT}`, attributes: { address: VALID_MINT, symbol: "ALPHA" } }],
        }),
        { status: 200 }
      );
    }
    if (u.includes("pro-api.coingecko.com") && u.includes("/tokens/")) {
      return new Response(
        JSON.stringify({
          data: { attributes: { name: "Alpha LongTail", symbol: "ALPHA", price_usd: "0.042", fdv_usd: "4200000", total_reserve_in_usd: "180000", volume_usd: { h24: "420000" } } },
        }),
        { status: 200 }
      );
    }
    // Solana JSON-RPC on any endpoint
    const body = JSON.parse(opts.body || "{}");
    if (body.method === "getTokenLargestAccounts") {
      return new Response("Too Many Requests", { status: 429 });
    }
    if (body.method === "getAccountInfo") {
      return new Response(
        JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value: { owner: "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", data: { parsed: { info: { decimals: 6, isInitialized: true, mintAuthority: null, freezeAuthority: null } } } } } }),
        { status: 200 }
      );
    }
    if (body.method === "getTokenSupply") {
      return new Response(JSON.stringify({ jsonrpc: "2.0", id: 1, result: { value: { uiAmount: 1000000, decimals: 6 } } }), { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  };
  const { agents } = createApp({ fetchImpl: mockFetch, apiKey: "CG-PRO-TEST", usePro: true });
  const dd = await agents.runTokenDueDiligence(VALID_MINT);
  assert.equal(dd.onchain.top10HoldersPct, 50);
  assert.equal(dd.onchain.top1HolderPct, 20.5);
  assert.equal(dd.onchain.holderDataSource, "coingecko_onchain_top_holders");
  const codes = dd.flags.map((f) => f.code);
  assert.ok(codes.includes("HIGH_HOLDER_CONCENTRATION"));
  assert.ok(codes.includes("HOLDER_DATA_VIA_COINGECKO"));
  assert.ok(!codes.includes("PUBLIC_RPC_HOLDERS_RATE_LIMITED"));
  assert.ok(dd.citations.some((c) => c.provider === "CoinGecko API — Onchain" && c.sourceUrl.includes("top_holders")));
});

test("13. Keyed onchain failure falls back to public GeckoTerminal mirror, receipt names real provider", async () => {
  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes("pro-api.coingecko.com")) {
      return new Response("Internal Server Error", { status: 500 });
    }
    if (u.includes("geckoterminal.com")) {
      return new Response(JSON.stringify({ data: [], included: [] }), { status: 200 });
    }
    return new Response("Not Found", { status: 404 });
  };
  const { coingecko } = createApp({ fetchImpl: mockFetch, apiKey: "CG-PRO-TEST", usePro: true });
  const res = await coingecko.getSolanaTrendingPools(1);
  assert.equal(res.receipt.provider, "CoinGecko Onchain (GeckoTerminal) API");
  assert.ok(res.receipt.sourceUrl.includes("geckoterminal.com"));
});

test("14. Vault mode sends only the hsurr surrogate as the pro key header", async () => {
  const seen = [];
  const spyFetch = async (url, opts = {}) => {
    seen.push({ url: String(url), headers: opts.headers || {} });
    return new Response(JSON.stringify({ solana: { usd: 60 } }), { status: 200 });
  };
  const { coingecko } = createApp({
    fetchImpl: spyFetch,
    vaultMode: true,
    vaultSurrogateProvider: async () => "hsurr:test-surrogate-value",
  });
  await coingecko.getMajorPrices(["solana"]);
  assert.ok(seen[0].url.startsWith("https://pro-api.coingecko.com/api/v3/simple/price"));
  assert.equal(seen[0].headers["x-cg-pro-api-key"], "hsurr:test-surrogate-value");
});
