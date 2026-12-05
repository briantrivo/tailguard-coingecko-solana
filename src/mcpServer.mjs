const TOOLS = [
  {
    name: "scan_solana_long_tail_pools",
    description:
      "Scan live trending or newly created Solana DEX pools from CoinGecko Onchain (GeckoTerminal) with buy-ratio, liquidity/FDV, and turnover signals plus SHA-256 citation receipts.",
    inputSchema: {
      type: "object",
      properties: {
        mode: { type: "string", enum: ["trending", "new"], default: "trending" },
        page: { type: "number", default: 1 },
      },
    },
  },
  {
    name: "due_diligence_solana_token",
    description:
      "Run zero-hallucination Token Due-Diligence combining CoinGecko Onchain token/pool metrics with live Solana RPC supply, mint/freeze authority, and top-10 holder concentration.",
    inputSchema: {
      type: "object",
      properties: {
        mintAddress: {
          type: "string",
          description: "Solana SPL token mint address (Base58)",
        },
      },
      required: ["mintAddress"],
    },
  },
  {
    name: "explain_token_move",
    description:
      "Explain why a Solana token moved by cross-referencing 5m/1h/24h DEX order flow (buys vs sells), pool liquidity depth, and CoinGecko SOL/BTC macro changes.",
    inputSchema: {
      type: "object",
      properties: {
        mintAddress: {
          type: "string",
          description: "Solana SPL token mint address (Base58)",
        },
      },
      required: ["mintAddress"],
    },
  },
  {
    name: "audit_solana_treasury",
    description:
      "Audit any Solana wallet or Squads multisig vault against stablecoin runway, single-asset caps, and illiquid long-tail risk, producing an actionable rebalance proposal.",
    inputSchema: {
      type: "object",
      properties: {
        walletAddress: { type: "string", description: "Solana wallet or Squads vault pubkey" },
        minStablePct: { type: "number", default: 20 },
        maxSingleAssetPct: { type: "number", default: 50 },
        monthlyBurnUsd: { type: "number", default: 5000 },
      },
      required: ["walletAddress"],
    },
  },
];

export function buildA2AAgentCard(baseUrl = "http://localhost:8790") {
  return {
    name: "TailGuard AI — CoinGecko x Solana Long-Tail Agent",
    description:
      "Zero-hallucination Solana token due-diligence, causal price-move explainer, and Squads treasury risk agent backed by verifiable CoinGecko API + Solana RPC citations.",
    url: baseUrl,
    version: "1.0.0",
    protocols: ["MCP-2024-11-05", "A2A-v1"],
    capabilities: {
      streaming: false,
      citationReceipts: true,
      zeroHallucinationGrounding: true,
    },
    endpoints: {
      mcp: `${baseUrl}/mcp`,
      poolScanner: `${baseUrl}/api/pools/trending`,
      tokenDueDiligence: `${baseUrl}/api/dd/{mint}`,
      whyDidItMove: `${baseUrl}/api/why-moved/{mint}`,
      treasuryAudit: `${baseUrl}/api/treasury/audit`,
    },
    skills: TOOLS.map((t) => ({ id: t.name, description: t.description })),
  };
}

export class McpServerHandler {
  constructor({ agents }) {
    this.agents = agents;
  }

  async handleJsonRpc(payload) {
    const { id = null, method, params = {} } = payload || {};
    if (!method) {
      return { jsonrpc: "2.0", id, error: { code: -32600, message: "Invalid JSON-RPC request: missing method" } };
    }

    if (method === "initialize") {
      return {
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2024-11-05",
          serverInfo: { name: "tailguard-coingecko-solana-mcp", version: "1.0.0" },
          capabilities: { tools: {} },
        },
      };
    }

    if (method === "tools/list") {
      return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
    }

    if (method === "tools/call") {
      const toolName = params.name;
      const args = params.arguments || {};
      try {
        let output;
        if (toolName === "scan_solana_long_tail_pools") {
          output = await this.agents.scanLongTailPools({ mode: args.mode || "trending", page: args.page || 1 });
        } else if (toolName === "due_diligence_solana_token") {
          output = await this.agents.runTokenDueDiligence(args.mintAddress);
        } else if (toolName === "explain_token_move") {
          output = await this.agents.runWhyDidItMove(args.mintAddress);
        } else if (toolName === "audit_solana_treasury") {
          output = await this.agents.runTreasuryAudit(args.walletAddress, {
            minStablePct: args.minStablePct ?? 20,
            maxSingleAssetPct: args.maxSingleAssetPct ?? 50,
            monthlyBurnUsd: args.monthlyBurnUsd ?? 5000,
          });
        } else {
          return { jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown MCP tool: ${toolName}` } };
        }

        return {
          jsonrpc: "2.0",
          id,
          result: {
            content: [{ type: "text", text: JSON.stringify(output, null, 2) }],
            structuredContent: output,
          },
        };
      } catch (err) {
        return { jsonrpc: "2.0", id, error: { code: -32000, message: err.message } };
      }
    }

    return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
  }
}
