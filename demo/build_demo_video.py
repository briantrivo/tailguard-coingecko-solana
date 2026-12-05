import asyncio
import os
import shutil
import subprocess
import time
import urllib.request
from pathlib import Path

import edge_tts
from PIL import Image, ImageDraw, ImageFont
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
DEMO_DIR = Path(__file__).resolve().parent
FRAMES_DIR = DEMO_DIR / "frames"
AUDIO_DIR = DEMO_DIR / "audio"
SCREENSHOTS_DIR = ROOT / "screenshots"
OUTPUT_MP4 = DEMO_DIR / "tailguard_ai_demo_1080p.mp4"
PORT = 18790
BASE_URL = f"http://127.0.0.1:{PORT}"

FONT_BOLD = "C:/Windows/Fonts/segoeuib.ttf"
FONT_REG = "C:/Windows/Fonts/segoeui.ttf"
FONT_MONO = "C:/Windows/Fonts/consola.ttf"


def get_font(path: str, size: int):
    if os.path.exists(path):
        return ImageFont.truetype(path, size)
    return ImageFont.load_default()


def draw_intro_card(path: Path):
    w, h = 1920, 1080
    img = Image.new("RGB", (w, h), (7, 17, 30))
    d = ImageDraw.Draw(img)

    for x in range(0, w, 80):
        d.line([(x, 0), (x, h)], fill=(13, 30, 50), width=1)
    for y in range(0, h, 80):
        d.line([(0, y), (w, y)], fill=(13, 30, 50), width=1)

    d.rounded_rectangle([90, 90, w - 90, h - 90], radius=28, fill=(14, 28, 47), outline=(34, 197, 94), width=3)

    d.rounded_rectangle([160, 165, 930, 225], radius=30, fill=(13, 46, 34), outline=(74, 222, 128), width=2)
    d.text((195, 179), "LONG-TAIL: A COINGECKO API HACKATHON ON SOLANA", font=get_font(FONT_BOLD, 22), fill=(74, 222, 128))

    d.text((160, 275), "TailGuard AI", font=get_font(FONT_BOLD, 96), fill=(248, 250, 252))
    d.text(
        (160, 398),
        "Zero-Hallucination Due Diligence, Move Attribution & Treasury Risk",
        font=get_font(FONT_BOLD, 38),
        fill=(56, 189, 248),
    )
    d.text(
        (160, 452),
        "Autonomous Solana Long-Tail Intelligence Powered by CoinGecko API & On-Chain RPC",
        font=get_font(FONT_REG, 32),
        fill=(203, 213, 225),
    )

    pillars = [
        ("1. Long-Tail Pool Scanner", "Streams trending & newly launched Solana DEX pairs via CoinGecko Onchain (GeckoTerminal)."),
        ("2. Token Due-Diligence Agent", "Combines FDV/reserves with live Solana mint/freeze authority & top-10 concentration."),
        ("3. Why Did It Move? Agent", "Correlates 5m/1h/24h DEX buy/sell order flow against CoinGecko SOL & BTC macro beta."),
        ("4. Squads Treasury + MCP/A2A", "Audits multisig stablecoin runway & exposes JSON-RPC 2.0 MCP tools with SHA-256 receipts."),
    ]
    bx, by = 160, 555
    bw, bh = 760, 150
    for idx, (title, desc) in enumerate(pillars):
        col = idx % 2
        row = idx // 2
        x0 = bx + col * (bw + 40)
        y0 = by + row * (bh + 28)
        d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=18, fill=(18, 36, 60), outline=(30, 59, 90), width=2)
        d.text((x0 + 28, y0 + 24), title, font=get_font(FONT_BOLD, 26), fill=(74, 222, 128))
        d.text((x0 + 28, y0 + 68), desc[:62], font=get_font(FONT_REG, 21), fill=(226, 232, 240))
        if len(desc) > 62:
            d.text((x0 + 28, y0 + 96), desc[62:], font=get_font(FONT_REG, 21), fill=(226, 232, 240))

    d.text(
        (160, 932),
        "Live App: https://briantrivo.github.io/tailguard-coingecko-solana/   |   Data powered by CoinGecko API",
        font=get_font(FONT_MONO, 22),
        fill=(148, 163, 184),
    )
    img.save(path)


def draw_outro_card(path: Path):
    w, h = 1920, 1080
    img = Image.new("RGB", (w, h), (7, 17, 30))
    d = ImageDraw.Draw(img)

    d.rounded_rectangle([90, 90, w - 90, h - 90], radius=28, fill=(14, 28, 47), outline=(56, 189, 248), width=3)
    d.rounded_rectangle([160, 160, 680, 220], radius=30, fill=(13, 46, 34), outline=(74, 222, 128), width=2)
    d.text((195, 174), "VERIFIED COINGECKO x SOLANA STACK", font=get_font(FONT_BOLD, 22), fill=(74, 222, 128))

    d.text((160, 260), "Zero Hallucinations. Every Claim Cited.", font=get_font(FONT_BOLD, 66), fill=(248, 250, 252))

    boxes = [
        ("CoinGecko API + Onchain", "Real-time /simple/price beta alongside GeckoTerminal Solana pools, buys/sells & reserves."),
        ("Solana Mainnet-Beta RPC", "Live getAccountInfo mint/freeze authorities, SPL/Token-2022 balances & concentration checks."),
        ("10/10 Automated Tests", "Zero-dependency Node.js ESM suite with SHA-256 citation receipts & live probe verification."),
        ("MCP & A2A Ready", "Instant integration for Claude, Cursor, and autonomous Swarm agents via POST /mcp."),
    ]
    bx, by = 160, 410
    bw, bh = 760, 165
    for idx, (title, desc) in enumerate(boxes):
        col = idx % 2
        row = idx // 2
        x0 = bx + col * (bw + 40)
        y0 = by + row * (bh + 32)
        d.rounded_rectangle([x0, y0, x0 + bw, y0 + bh], radius=18, fill=(18, 36, 60), outline=(56, 189, 248), width=2)
        d.text((x0 + 28, y0 + 26), title, font=get_font(FONT_BOLD, 28), fill=(125, 211, 252))
        d.text((x0 + 28, y0 + 76), desc[:58], font=get_font(FONT_REG, 22), fill=(226, 232, 240))
        if len(desc) > 58:
            d.text((x0 + 28, y0 + 108), desc[58:], font=get_font(FONT_REG, 22), fill=(226, 232, 240))

    d.rounded_rectangle([160, 825, w - 160, 935], radius=18, fill=(12, 26, 44), outline=(74, 222, 128), width=2)
    d.text((195, 848), "GitHub Repo:   https://github.com/briantrivo/tailguard-coingecko-solana", font=get_font(FONT_MONO, 25), fill=(186, 230, 253))
    d.text((195, 888), "Live Console:  https://briantrivo.github.io/tailguard-coingecko-solana/", font=get_font(FONT_MONO, 25), fill=(74, 222, 128))
    img.save(path)


def capture_live_screenshots():
    FRAMES_DIR.mkdir(parents=True, exist_ok=True)
    SCREENSHOTS_DIR.mkdir(parents=True, exist_ok=True)
    draw_intro_card(FRAMES_DIR / "00_intro.png")
    draw_outro_card(FRAMES_DIR / "05_outro.png")

    env = os.environ.copy()
    env["PORT"] = str(PORT)
    print("  -> launching local TailGuard AI server...", flush=True)
    server = subprocess.Popen(
        ["node", "src/server.mjs"],
        cwd=str(ROOT),
        env=env,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )

    opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
    try:
        for _ in range(40):
            if server.poll() is not None:
                raise RuntimeError(f"Local TailGuard server exited early with code {server.returncode}")
            try:
                with opener.open(f"{BASE_URL}/api/health", timeout=2) as resp:
                    if resp.status == 200:
                        break
            except Exception:
                time.sleep(0.25)
        else:
            raise RuntimeError(f"Local TailGuard server failed to start on port {PORT}")
        print("  -> server ready, launching Playwright...", flush=True)

        with sync_playwright() as p:
            browser = None
            for channel in ("msedge", "chrome", None):
                try:
                    kwargs = {"headless": True, "timeout": 15000}
                    if channel:
                        kwargs["channel"] = channel
                    print(f"  -> trying browser channel={channel}", flush=True)
                    browser = p.chromium.launch(**kwargs)
                    break
                except Exception as exc:
                    print(f"  -> channel={channel} failed: {exc}", flush=True)
                    continue
            if browser is None:
                raise RuntimeError("No Chromium/Chrome/Edge browser available for Playwright")

            page = browser.new_page(viewport={"width": 1280, "height": 720}, device_scale_factor=1.5)
            page.set_default_timeout(35000)
            print("  -> loading UI...", flush=True)
            page.goto(BASE_URL, wait_until="domcontentloaded")

            # 01: Live Pool Scanner (wait for real CoinGecko Onchain rows)
            print("  -> waiting for 01_pool_scanner...", flush=True)
            page.wait_for_function("() => document.querySelectorAll('#poolsBody tr').length >= 3 && !document.querySelector('#poolsBody').innerText.includes('Loading')")
            page.wait_for_timeout(500)
            page.evaluate("window.scrollTo(0, 0)")
            p1 = FRAMES_DIR / "01_pool_scanner.png"
            page.screenshot(path=str(p1))
            shutil.copy2(p1, SCREENSHOTS_DIR / "01_pool_scanner.png")

            # 02: Token Due Diligence Agent
            print("  -> waiting for 02_token_dd...", flush=True)
            page.evaluate("switchTab('dd', document.getElementById('tabBtn-dd')); runDueDiligence();")
            page.wait_for_function("() => document.querySelectorAll('#ddKpis .kpi').length >= 4")
            page.wait_for_timeout(500)
            page.evaluate("window.scrollTo(0, 0)")
            p2 = FRAMES_DIR / "02_token_dd.png"
            page.screenshot(path=str(p2))
            shutil.copy2(p2, SCREENSHOTS_DIR / "02_token_dd.png")

            # 03: Why Did It Move? Agent
            print("  -> waiting for 03_why_moved...", flush=True)
            page.evaluate("switchTab('moved', document.getElementById('tabBtn-moved')); runWhyMoved();")
            page.wait_for_function("() => document.querySelectorAll('#movedKpis .kpi').length >= 4")
            page.wait_for_timeout(500)
            page.evaluate("window.scrollTo(0, 0)")
            p3 = FRAMES_DIR / "03_why_moved.png"
            page.screenshot(path=str(p3))
            shutil.copy2(p3, SCREENSHOTS_DIR / "03_why_moved.png")

            # 04: Squads Treasury Risk + MCP
            print("  -> waiting for 04_treasury_mcp...", flush=True)
            page.evaluate("switchTab('treasury', document.getElementById('tabBtn-treasury')); runTreasury(); runMcpInspect();")
            page.wait_for_function("() => document.querySelectorAll('#treasuryKpis .kpi').length >= 4 && document.getElementById('outMcp').innerText.includes('scan_solana_long_tail_pools')")
            page.wait_for_timeout(500)
            page.evaluate("window.scrollTo(0, 0)")
            p4 = FRAMES_DIR / "04_treasury_mcp.png"
            page.screenshot(path=str(p4))
            shutil.copy2(p4, SCREENSHOTS_DIR / "04_treasury_mcp.png")

            browser.close()
            print("  -> browser closed", flush=True)
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()


SCENES = [
    (
        "00_intro.png",
        "Welcome to TailGuard AI, built for Long Tail: A CoinGecko API Hackathon on Solana. "
        "We solve long-tail token hallucination by grounding autonomous Solana agents in CoinGecko data and cryptographic citations.",
    ),
    (
        "01_pool_scanner.png",
        "First, our Long-Tail Pool Scanner streams live trending and newly launched Solana DEX pools directly from CoinGecko Onchain, "
        "computing real-time buy ratios, reserve depth, and twenty-four hour turnover.",
    ),
    (
        "02_token_dd.png",
        "Second, the Token Due-Diligence Agent cross-checks CoinGecko liquidity and fully diluted valuation against live Solana JSON-RPC mint and freeze authorities, "
        "attaching SHA-256 citation receipts to every verdict.",
    ),
    (
        "03_why_moved.png",
        "Third, our Why Did It Move Agent correlates token order-flow imbalance and thin pool reserves against CoinGecko Solana and Bitcoin beta, "
        "separating macro moves from idiosyncratic DEX demand.",
    ),
    (
        "04_treasury_mcp.png",
        "Finally, the Squads Treasury Risk Agent prices live SOL and SPL holdings via CoinGecko to flag stablecoin buffer deficits and propose rebalances, "
        "while exposing every agent over JSON-RPC 2.0 MCP and A2A discovery.",
    ),
    (
        "05_outro.png",
        "TailGuard AI ships with zero external runtime dependencies, passes all ten verification tests, and is live today on GitHub Pages. "
        "Thank you for watching.",
    ),
]


async def synth_audio():
    AUDIO_DIR.mkdir(parents=True, exist_ok=True)
    for idx, (_, script_text) in enumerate(SCENES):
        mp3_path = AUDIO_DIR / f"scene_{idx:02d}.mp3"
        comm = edge_tts.Communicate(script_text, "en-US-AndrewNeural", rate="+5%")
        await comm.save(str(mp3_path))


def ffprobe_duration(path: Path) -> float:
    out = subprocess.check_output(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-of",
            "default=noprint_wrappers=1:nokey=1",
            str(path),
        ],
        text=True,
    ).strip()
    return float(out)


def render_video():
    seg_files = []
    for idx, (img_name, _) in enumerate(SCENES):
        img_path = FRAMES_DIR / img_name
        mp3_path = AUDIO_DIR / f"scene_{idx:02d}.mp3"
        seg_path = FRAMES_DIR / f"seg_{idx:02d}.mp4"
        dur = ffprobe_duration(mp3_path) + 0.5

        cmd = [
            "ffmpeg",
            "-y",
            "-loop",
            "1",
            "-i",
            str(img_path),
            "-i",
            str(mp3_path),
            "-t",
            f"{dur:.2f}",
            "-vf",
            "scale=1920:1080:force_original_aspect_ratio=decrease,pad=1920:1080:(ow-iw)/2:(oh-ih)/2,setsar=1,format=yuv420p",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-profile:v",
            "high",
            "-tune",
            "stillimage",
            "-r",
            "30",
            "-video_track_timescale",
            "30000",
            "-c:a",
            "aac",
            "-ar",
            "48000",
            "-ac",
            "2",
            "-b:a",
            "192k",
            "-shortest",
            str(seg_path),
        ]
        subprocess.run(cmd, check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        seg_files.append(seg_path)

    # Concatenate with filter_complex so H.264 SPS/PPS and AAC audio timestamps are continuous across scenes
    inputs = []
    fc_parts = []
    for i, seg in enumerate(seg_files):
        inputs.extend(["-i", str(seg)])
        fc_parts.append(f"[{i}:v:0][{i}:a:0]")
    fc = "".join(fc_parts) + f"concat=n={len(seg_files)}:v=1:a=1[outv][outa]"

    subprocess.run(
        [
            "ffmpeg",
            "-y",
            *inputs,
            "-filter_complex",
            fc,
            "-map",
            "[outv]",
            "-map",
            "[outa]",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-b:a",
            "192k",
            "-movflags",
            "+faststart",
            str(OUTPUT_MP4),
        ],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )


if __name__ == "__main__":
    print("[1/3] Capturing live UI screenshots + title/outro cards...")
    capture_live_screenshots()
    print("[2/3] Synthesizing AI narration (en-US-AndrewNeural)...")
    asyncio.run(synth_audio())
    print("[3/3] Rendering 1080p MP4 with ffmpeg...")
    render_video()
    total_dur = ffprobe_duration(OUTPUT_MP4)
    size_mb = OUTPUT_MP4.stat().st_size / (1024 * 1024)
    print(f"DONE: {OUTPUT_MP4} | duration={total_dur:.2f}s | size={size_mb:.2f} MB")
