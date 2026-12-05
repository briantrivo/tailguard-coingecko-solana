import dns from "node:dns";
import { TailGuardAgents } from "../src/agents.mjs";

dns.setDefaultResultOrder("ipv4first");

const JUP_MINT = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";

async function main() {
  const agents = new TailGuardAgents();

  console.log("[1/3] Scanning live CoinGecko Onchain Solana trending pools...");
  const scan = await agents.scanLongTailPools({ mode: "trending" });
  console.log(`Pools found: ${scan.poolCount} | Lead pool: ${scan.pools[0]?.name} (${fmt(scan.pools[0]?.reserveUsd)} reserve)`);

  await new Promise((r) => setTimeout(r, 1200));
  console.log("\n[2/3] Running live Token Due-Diligence on JUP...");
  const dd = await agents.runTokenDueDiligence(JUP_MINT);
  console.log(dd.memo);

  await new Promise((r) => setTimeout(r, 1200));
  console.log("\n[3/3] Running live Why-Did-It-Move attribution on JUP...");
  const moved = await agents.runWhyDidItMove(JUP_MINT);
  console.log(moved.narrative);
  console.log(`\nTotal SHA-256 live citations: DD=${dd.citations.length}, Moved=${moved.citations.length}`);
}

function fmt(n) {
  return `$${Number(n || 0).toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

main().catch((e) => {
  console.error("LIVE PROBE ERR:", e);
  process.exit(1);
});
