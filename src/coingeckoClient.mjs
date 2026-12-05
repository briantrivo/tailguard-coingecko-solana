import crypto from "node:crypto";
import dns from "node:dns";
import https from "node:https";
import http from "node:http";

dns.setDefaultResultOrder("ipv4first");

const COINGECKO_BASE = "https://api.coingecko.com/api/v3";
const GECKOTERMINAL_BASE = "https://api.geckoterminal.com/api/v2";

export function ipv4HttpsFetch(url, options = {}) {
  return new Promise((resolve, reject) => {
    const parsed = new URL(url);
    const transport = parsed.protocol === "http:" ? http : https;
    const req = transport.request(
      parsed,
      {
        method: options.method || "GET",
        headers: options.headers || {},
        family: 4,
        timeout: 20_000,
      },
      (res) => {
        const chunks = [];
        res.on("data", (c) => chunks.push(c));
        res.on("end", () => {
          const bodyStr = Buffer.concat(chunks).toString("utf8");
          const status = res.statusCode || 500;
          resolve({
            ok: status >= 200 && status < 300,
            status,
            headers: { get: (k) => res.headers?.[String(k).toLowerCase()] ?? null },
            text: async () => bodyStr,
            json: async () => JSON.parse(bodyStr),
          });
        });
      }
    );
    req.on("timeout", () => {
      req.destroy(new Error(`Request timeout (${url})`));
    });
    req.on("error", reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

async function fetchWithRetry(fetchImpl, url, options, retries = 3) {
  let lastErr;
  const isLiveDefault = fetchImpl === ipv4HttpsFetch || fetchImpl === globalThis.fetch;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetchImpl(url, options);
      if ((res.status === 429 || res.status >= 502) && attempt < retries) {
        const ra = Number(res.headers?.get?.("retry-after") || 0);
        const waitMs = ra > 0 ? Math.min(15_000, Math.max(3000, ra * 1000)) : 3500 * (attempt + 1);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      return res;
    } catch (err) {
      lastErr = err;
      if (attempt < retries && isLiveDefault) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

export function buildCitationReceipt({ provider, sourceUrl, payload, fetchedAt = new Date().toISOString() }) {
  const canonical = JSON.stringify(payload);
  const sha256 = crypto.createHash("sha256").update(canonical).digest("hex");
  return {
    provider,
    sourceUrl,
    fetchedAt,
    sha256,
  };
}

export class CoinGeckoClient {
  constructor({
    fetchImpl = ipv4HttpsFetch,
    apiKey = process.env.COINGECKO_API_KEY || "",
    usePro = process.env.COINGECKO_PRO === "1",
    cacheTtlMs = 60_000,
  } = {}) {
    this.fetchImpl = fetchImpl;
    this.apiKey = apiKey;
    this.usePro = usePro;
    this.cacheTtlMs = cacheTtlMs;
    this.cache = new Map();
    this._gtQueue = Promise.resolve();
    this._lastGtTs = 0;
  }

  async _paceIfPublicGt(url) {
    if (this.fetchImpl !== ipv4HttpsFetch || this.apiKey || !url.includes("geckoterminal.com")) {
      return;
    }
    const prev = this._gtQueue;
    let release;
    this._gtQueue = new Promise((r) => { release = r; });
    await prev;
    try {
      const elapsed = Date.now() - this._lastGtTs;
      if (this._lastGtTs > 0 && elapsed < 1800) {
        await new Promise((r) => setTimeout(r, 1800 - elapsed));
      }
      this._lastGtTs = Date.now();
    } finally {
      release();
    }
  }

  async _fetchJson(url, headers = {}) {
    const now = Date.now();
    const cached = this.cache.get(url);
    if (cached && now - cached.ts < this.cacheTtlMs) {
      return cached.result;
    }

    await this._paceIfPublicGt(url);

    const reqHeaders = {
      Accept: "application/json",
      "User-Agent": "TailGuard-AI/1.0",
      ...headers,
    };

    const res = await fetchWithRetry(this.fetchImpl, url, { headers: reqHeaders });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} from ${url}: ${text.slice(0, 180)}`);
    }
    const payload = await res.json();
    const receipt = buildCitationReceipt({
      provider: url.includes("geckoterminal.com")
        ? "CoinGecko Onchain (GeckoTerminal) API"
        : "CoinGecko API v3",
      sourceUrl: url,
      payload,
    });
    const result = { payload, receipt };
    this.cache.set(url, { ts: now, result });
    return result;
  }

  _cgHeaders() {
    if (!this.apiKey) return {};
    return this.usePro
      ? { "x-cg-pro-api-key": this.apiKey }
      : { "x-cg-demo-api-key": this.apiKey };
  }

  async getMajorPrices(ids = ["solana", "bitcoin", "usd-coin"]) {
    const cgBase = this.usePro ? "https://pro-api.coingecko.com/api/v3" : COINGECKO_BASE;
    const url = `${cgBase}/simple/price?ids=${encodeURIComponent(ids.join(","))}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true`;
    return this._fetchJson(url, this._cgHeaders());
  }

  async getTrendingSearch() {
    const cgBase = this.usePro ? "https://pro-api.coingecko.com/api/v3" : COINGECKO_BASE;
    const url = `${cgBase}/search/trending`;
    return this._fetchJson(url, this._cgHeaders());
  }

  async getSolanaTrendingPools(page = 1) {
    const url = `${GECKOTERMINAL_BASE}/networks/solana/trending_pools?include=base_token,quote_token,dex&page=${page}`;
    return this._fetchJson(url);
  }

  async getSolanaNewPools(page = 1) {
    const url = `${GECKOTERMINAL_BASE}/networks/solana/new_pools?include=base_token,quote_token,dex&page=${page}`;
    return this._fetchJson(url);
  }

  async getSolanaTokenInfo(mintAddress) {
    const url = `${GECKOTERMINAL_BASE}/networks/solana/tokens/${encodeURIComponent(mintAddress)}?include=top_pools`;
    return this._fetchJson(url);
  }

  async getSolanaTokenPools(mintAddress, page = 1) {
    const url = `${GECKOTERMINAL_BASE}/networks/solana/tokens/${encodeURIComponent(mintAddress)}/pools?include=base_token,quote_token,dex&page=${page}`;
    return this._fetchJson(url);
  }
}

export function normalizePoolResource(poolItem, includedMap = new Map()) {
  const attrs = poolItem?.attributes || {};
  const rels = poolItem?.relationships || {};
  const baseId = rels.base_token?.data?.id || "";
  const quoteId = rels.quote_token?.data?.id || "";
  const dexId = rels.dex?.data?.id || "";
  const baseObj = includedMap.get(baseId)?.attributes || {};
  const quoteObj = includedMap.get(quoteId)?.attributes || {};
  const txns = attrs.transactions || {};

  const num = (v) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : 0;
  };

  return {
    poolAddress: attrs.address || poolItem?.id?.split("_")[1] || "",
    name: attrs.name || `${baseObj.symbol || "?"} / ${quoteObj.symbol || "?"}`,
    dex: dexId || "solana-dex",
    baseMint: baseObj.address || (baseId.startsWith("solana_") ? baseId.slice(7) : ""),
    baseSymbol: baseObj.symbol || (attrs.name ? attrs.name.split(" / ")[0] : "TOKEN"),
    quoteSymbol: quoteObj.symbol || "SOL",
    basePriceUsd: num(attrs.base_token_price_usd),
    fdvUsd: num(attrs.fdv_usd),
    marketCapUsd: num(attrs.market_cap_usd),
    reserveUsd: num(attrs.reserve_in_usd),
    volume24hUsd: num(attrs.volume_usd?.h24),
    volume1hUsd: num(attrs.volume_usd?.h1),
    volume5mUsd: num(attrs.volume_usd?.m5),
    priceChange5m: num(attrs.price_change_percentage?.m5),
    priceChange1h: num(attrs.price_change_percentage?.h1),
    priceChange6h: num(attrs.price_change_percentage?.h6),
    priceChange24h: num(attrs.price_change_percentage?.h24),
    poolCreatedAt: attrs.pool_created_at || null,
    txns1h: {
      buys: num(txns.h1?.buys),
      sells: num(txns.h1?.sells),
      buyers: num(txns.h1?.buyers),
      sellers: num(txns.h1?.sellers),
    },
    txns24h: {
      buys: num(txns.h24?.buys),
      sells: num(txns.h24?.sells),
      buyers: num(txns.h24?.buyers),
      sellers: num(txns.h24?.sellers),
    },
  };
}

export function buildIncludedMap(included = []) {
  const m = new Map();
  for (const item of included || []) {
    if (item?.id) m.set(item.id, item);
  }
  return m;
}
