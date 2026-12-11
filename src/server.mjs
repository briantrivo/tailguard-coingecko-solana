import http from "node:http";
import dns from "node:dns";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

dns.setDefaultResultOrder("ipv4first");
import { CoinGeckoClient } from "./coingeckoClient.mjs";
import { SolanaClient } from "./solanaClient.mjs";
import { TailGuardAgents } from "./agents.mjs";
import { McpServerHandler, buildA2AAgentCard } from "./mcpServer.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_DIR = path.resolve(__dirname, "..", "web");

async function readJsonBody(req) {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString("utf8").trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

function sendJson(res, status, data) {
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  });
  res.end(JSON.stringify(data, null, 2));
}

export function createApp({
  fetchImpl = globalThis.fetch,
  baseUrl = "http://localhost:8790",
  apiKey = process.env.COINGECKO_API_KEY || "",
  usePro = process.env.COINGECKO_PRO === "1",
  vaultMode = process.env.COINGECKO_VAULT === "1",
  vaultSurrogateProvider = undefined,
  solanaRpcUrl = process.env.SOLANA_RPC_URL || "https://api.mainnet-beta.solana.com",
} = {}) {
  const coingecko = new CoinGeckoClient({ fetchImpl, apiKey, usePro, vaultMode, vaultSurrogateProvider });
  const solana = new SolanaClient({ fetchImpl, rpcUrl: solanaRpcUrl });
  const agents = new TailGuardAgents({ coingecko, solana });
  const mcpHandler = new McpServerHandler({ agents });

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || "/", `http://${req.headers.host || "localhost"}`);
      const p = url.pathname;

      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
        });
        return res.end();
      }

      if (req.method === "GET" && p === "/api/health") {
        return sendJson(res, 200, {
          ok: true,
          service: "tailguard-coingecko-solana",
          agents: ["PoolScanner", "TokenDueDiligenceAgent", "WhyDidItMoveAgent", "TreasuryRiskAgent"],
          protocols: ["REST", "MCP-2024-11-05", "A2A-v1"],
        });
      }

      if (req.method === "GET" && p === "/.well-known/agent.json") {
        return sendJson(res, 200, buildA2AAgentCard(baseUrl));
      }

      if (req.method === "GET" && p === "/api/pools/trending") {
        const mode = url.searchParams.get("mode") === "new" ? "new" : "trending";
        const page = Number(url.searchParams.get("page") || 1);
        const result = await agents.scanLongTailPools({ mode, page });
        return sendJson(res, 200, result);
      }

      if (req.method === "GET" && p.startsWith("/api/dd/")) {
        const mint = decodeURIComponent(p.slice("/api/dd/".length));
        const result = await agents.runTokenDueDiligence(mint);
        return sendJson(res, 200, result);
      }

      if (req.method === "GET" && p.startsWith("/api/why-moved/")) {
        const mint = decodeURIComponent(p.slice("/api/why-moved/".length));
        const result = await agents.runWhyDidItMove(mint);
        return sendJson(res, 200, result);
      }

      if (req.method === "POST" && p === "/api/treasury/audit") {
        const body = await readJsonBody(req);
        if (!body.walletAddress) {
          return sendJson(res, 400, { error: "walletAddress is required" });
        }
        const result = await agents.runTreasuryAudit(body.walletAddress, {
          minStablePct: body.minStablePct ?? 20,
          maxSingleAssetPct: body.maxSingleAssetPct ?? 50,
          monthlyBurnUsd: body.monthlyBurnUsd ?? 5000,
        });
        return sendJson(res, 200, result);
      }

      if (req.method === "POST" && p === "/mcp") {
        const payload = await readJsonBody(req);
        const rpcResponse = await mcpHandler.handleJsonRpc(payload);
        return sendJson(res, rpcResponse.error ? 400 : 200, rpcResponse);
      }

      if (req.method === "GET" && (p === "/" || p === "/index.html")) {
        const html = fs.readFileSync(path.join(WEB_DIR, "index.html"), "utf8");
        res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        return res.end(html);
      }

      return sendJson(res, 404, { error: `Route not found: ${req.method} ${p}` });
    } catch (err) {
      return sendJson(res, 500, { error: err.message });
    }
  });

  return { server, coingecko, solana, agents, mcpHandler };
}

const argvPath = process.argv[1] ? path.resolve(process.argv[1]) : "";
const modulePath = fileURLToPath(import.meta.url);
const isMain =
  Boolean(argvPath) &&
  (process.platform === "win32" ? argvPath.toLowerCase() === modulePath.toLowerCase() : argvPath === modulePath);

if (isMain) {
  const port = Number(process.env.PORT || 8790);
  const baseUrl = process.env.BASE_URL || `http://localhost:${port}`;
  const { server } = createApp({ baseUrl });
  server.listen(port, () => {
    console.log(`TailGuard AI (CoinGecko x Solana) running on ${baseUrl}`);
  });
}
