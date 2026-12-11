import dns from "node:dns";
import { buildCitationReceipt, ipv4HttpsFetch } from "./coingeckoClient.mjs";

dns.setDefaultResultOrder("ipv4first");

const DEFAULT_SOLANA_RPC = "https://api.mainnet-beta.solana.com";
// Public fallback endpoints, rotated on HTTP 429 / 5xx so a single
// rate-limited endpoint cannot blank out holder-concentration data.
// A user-provided SOLANA_RPC_URL always stays first.
export const PUBLIC_SOLANA_RPCS = [
  "https://api.mainnet-beta.solana.com",
  "https://solana-rpc.publicnode.com",
  "https://solana.api.onfinality.io/public",
];
const SPL_TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";

export const KNOWN_SOLANA_MINTS = {
  So11111111111111111111111111111111111111112: { symbol: "WSOL", coingeckoId: "solana", isStable: false },
  EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: { symbol: "USDC", coingeckoId: "usd-coin", isStable: true },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: { symbol: "USDT", coingeckoId: "tether", isStable: true },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: { symbol: "JUP", coingeckoId: "jupiter-exchange-solana", isStable: false },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: { symbol: "BONK", coingeckoId: "bonk", isStable: false },
  EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm: { symbol: "WIF", coingeckoId: "dogwifcoin", isStable: false },
};

export function isValidSolanaPubkey(addr) {
  return typeof addr === "string" && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr.trim());
}

export class SolanaClient {
  constructor({
    fetchImpl = globalThis.fetch ?? ipv4HttpsFetch,
    rpcUrl = process.env.SOLANA_RPC_URL || DEFAULT_SOLANA_RPC,
    rpcUrls = null,
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.rpcUrl = rpcUrl;
    const configured = rpcUrls && rpcUrls.length > 0 ? rpcUrls : [rpcUrl, ...PUBLIC_SOLANA_RPCS];
    this.rpcUrls = [...new Set(configured.filter(Boolean))];
    this._rpcIndex = 0;
  }

  async rpcCall(method, params = []) {
    const reqInit = {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    };
    const isLiveDefault = this.fetchImpl === ipv4HttpsFetch || this.fetchImpl === globalThis.fetch;
    let lastErr = null;
    // Two passes over the endpoint list (starting from the last known-good
    // one): public endpoints rate-limit getTokenLargestAccounts heavily,
    // and a short pause + second pass materially raises the success rate.
    for (let pass = 0; pass < 2; pass++) {
      if (pass > 0 && isLiveDefault) {
        await new Promise((r) => setTimeout(r, 2500));
      }
      for (let round = 0; round < this.rpcUrls.length; round++) {
      const endpoint = this.rpcUrls[(this._rpcIndex + round) % this.rpcUrls.length];
      try {
        const res = await this.fetchImpl(endpoint, reqInit);
        if (res.status === 429 || res.status >= 502) {
          lastErr = new Error(`Solana RPC HTTP ${res.status} on ${method}`);
          if (isLiveDefault) {
            await new Promise((r) => setTimeout(r, 500 * (round + 1) + Math.floor(Math.random() * 250)));
          }
          continue;
        }
        if (!res.ok) {
          throw new Error(`Solana RPC HTTP ${res.status} on ${method}`);
        }
        const json = await res.json();
        if (json.error) {
          throw new Error(`Solana RPC ${method} error: ${json.error.message || JSON.stringify(json.error)}`);
        }
        this._rpcIndex = (this._rpcIndex + round) % this.rpcUrls.length;
        const receipt = buildCitationReceipt({
          provider: "Solana JSON-RPC",
          sourceUrl: `${endpoint}#${method}`,
          payload: json.result,
        });
        return { result: json.result, receipt };
      } catch (err) {
        lastErr = err;
        if (!isLiveDefault) throw err;
        // network-level failure: rotate to the next endpoint
      }
      }
    }
    throw lastErr || new Error(`Solana RPC ${method} failed on all endpoints`);
  }

  async getSlot() {
    return this.rpcCall("getSlot", []);
  }

  async inspectTokenMint(mintAddress) {
    if (!isValidSolanaPubkey(mintAddress)) {
      throw new Error(`Invalid Solana mint address: ${mintAddress}`);
    }
    const [mintAcc, supplyRes, largestRes] = await Promise.all([
      this.rpcCall("getAccountInfo", [mintAddress, { encoding: "jsonParsed" }]),
      this.rpcCall("getTokenSupply", [mintAddress]),
      this.rpcCall("getTokenLargestAccounts", [mintAddress]).catch((err) => ({
        result: { value: [] },
        receipt: null,
        rateLimited: err.message,
      })),
    ]);

    const parsed = mintAcc.result?.value?.data?.parsed?.info || {};
    const supplyUi = Number(supplyRes.result?.value?.uiAmount ?? 0);
    const decimals = Number(supplyRes.result?.value?.decimals ?? parsed.decimals ?? 0);
    const largest = (largestRes.result?.value || []).slice(0, 10);

    const hasLargest = Boolean(largestRes.receipt);
    const top10SumUi = largest.reduce((acc, item) => acc + Number(item.uiAmount ?? 0), 0);
    const top1Ui = largest.length ? Number(largest[0].uiAmount ?? 0) : 0;
    const top1Pct = hasLargest && supplyUi > 0 ? Number(((top1Ui / supplyUi) * 100).toFixed(2)) : null;
    const top10Pct = hasLargest && supplyUi > 0 ? Number(((top10SumUi / supplyUi) * 100).toFixed(2)) : null;

    return {
      mintAddress,
      programOwner: mintAcc.result?.value?.owner || SPL_TOKEN_PROGRAM,
      decimals,
      totalSupplyUi: supplyUi,
      mintAuthority: parsed.mintAuthority || null,
      freezeAuthority: parsed.freezeAuthority || null,
      isInitialized: Boolean(parsed.isInitialized),
      largestAccountsStatus: hasLargest ? "ok" : "rate_limited_public_rpc",
      top1HolderPct: top1Pct,
      top10HoldersPct: top10Pct,
      largestAccountsCount: largest.length,
      largestAccountsSample: largest.slice(0, 5).map((a) => ({
        address: a.address,
        uiAmount: Number(a.uiAmount ?? 0),
        pctOfSupply: supplyUi > 0 ? Number(((Number(a.uiAmount ?? 0) / supplyUi) * 100).toFixed(2)) : 0,
      })),
      citations: [mintAcc.receipt, supplyRes.receipt, largestRes.receipt].filter(Boolean),
    };
  }

  async inspectWalletHoldings(walletAddress) {
    if (!isValidSolanaPubkey(walletAddress)) {
      throw new Error(`Invalid Solana wallet / Squads vault address: ${walletAddress}`);
    }
    const [balRes, splRes, t22Res] = await Promise.all([
      this.rpcCall("getBalance", [walletAddress]),
      this.rpcCall("getTokenAccountsByOwner", [
        walletAddress,
        { programId: SPL_TOKEN_PROGRAM },
        { encoding: "jsonParsed" },
      ]).catch(() => ({ result: { value: [] }, receipt: null })),
      this.rpcCall("getTokenAccountsByOwner", [
        walletAddress,
        { programId: TOKEN_2022_PROGRAM },
        { encoding: "jsonParsed" },
      ]).catch(() => ({ result: { value: [] }, receipt: null })),
    ]);

    const lamports = Number(balRes.result?.value ?? 0);
    const solAmount = lamports / 1e9;
    const rawAccounts = [...(splRes.result?.value || []), ...(t22Res.result?.value || [])];

    const tokenBalances = [];
    for (const acc of rawAccounts) {
      const info = acc?.account?.data?.parsed?.info;
      const mint = info?.mint;
      const uiAmount = Number(info?.tokenAmount?.uiAmount ?? 0);
      if (!mint || uiAmount <= 0) continue;
      tokenBalances.push({
        mint,
        uiAmount,
        decimals: Number(info?.tokenAmount?.decimals ?? 0),
      });
    }

    const citations = [balRes.receipt, splRes.receipt, t22Res.receipt].filter(Boolean);
    return {
      walletAddress,
      solAmount,
      tokenBalances,
      citations,
    };
  }
}
