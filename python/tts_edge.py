import argparse
import asyncio
import json
import re
import sys
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass


EMOTION_OFFSETS = {
    "excited": (5, 2),
    "curious": (2, 1),
    "warm": (-2, -1),
    "critical": (-1, -2),
    "reflective": (-5, -2),
    "neutral": (0, 0),
}

GTTS_LANG_MAP = {
    "vi-VN": ("vi", "com"),
    "en-US": ("en", "com"),
    "en-GB": ("en", "co.uk"),
    "zh-CN": ("zh-CN", "com"),
    "ja-JP": ("ja", "co.jp"),
    "ko-KR": ("ko", "co.kr"),
    "th-TH": ("th", "co.th"),
    "id-ID": ("id", "co.id"),
    "es-ES": ("es", "es"),
    "fr-FR": ("fr", "fr"),
    "de-DE": ("de", "de"),
}


def parse_offset(val: str) -> int:
    m = re.search(r"([+-]?\d+)", val or "0")
    return int(m.group(1)) if m else 0


def format_offset(num: int, suffix: str) -> str:
    sign = "+" if num >= 0 else ""
    return f"{sign}{num}{suffix}"


def clean_narration_for_edge(text: str) -> str:
    cleaned = text.replace("<short pause>", ", ").replace("<long pause>", "... ")
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def synth_with_gtts(text: str, lang_code: str, out_path: Path) -> None:
    from gtts import gTTS

    lang, tld = GTTS_LANG_MAP.get(lang_code, ("vi", "com"))
    tlds = [tld] if tld == "com" else [tld, "com"]
    last_exc: Exception | None = None
    for candidate_tld in tlds:
        try:
            tts = gTTS(text=text, lang=lang, tld=candidate_tld)
            tts.save(str(out_path))
            if out_path.exists() and out_path.stat().st_size > 0:
                return
        except Exception as exc:
            last_exc = exc
    if last_exc:
        raise last_exc


async def _fetch_edge_audio(
    text: str,
    voice: str,
    rate_str: str,
    pitch_str: str,
) -> tuple[bytearray, list[dict]]:
    import edge_tts

    audio_buf = bytearray()
    words: list[dict] = []
    communicate = edge_tts.Communicate(
        text,
        voice,
        rate=rate_str,
        pitch=pitch_str,
        boundary="SentenceBoundary",
    )
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            audio_buf.extend(chunk["data"])
        elif chunk["type"] in ("WordBoundary", "SentenceBoundary"):
            words.append(
                {
                    "text": chunk.get("text", ""),
                    "offsetSec": round(chunk.get("offset", 0) / 10_000_000, 3),
                    "durationSec": round(chunk.get("duration", 0) / 10_000_000, 3),
                }
            )
    if len(audio_buf) == 0:
        raise RuntimeError("Empty audio buffer received from Edge TTS")
    return audio_buf, words


async def synth_scene(
    scene: dict,
    index: int,
    out_dir: Path,
    voice: str,
    lang_code: str,
    base_rate: int,
    base_pitch: int,
    edge_state: dict,
    fast: bool = False,
) -> dict:
    emotion = scene.get("emotion", "neutral")
    d_rate, d_pitch = EMOTION_OFFSETS.get(emotion, (0, 0))
    final_rate = max(-40, min(40, base_rate + d_rate))
    final_pitch = max(-20, min(20, base_pitch + d_pitch))

    text = clean_narration_for_edge(scene.get("narration", ""))
    if not text:
        text = "Let's take a closer look at this moment."

    out_path = out_dir / f"scene_{index}_raw.mp3"
    last_error: Exception | None = None

    if not edge_state.get("disabled"):
        max_attempts = 1 if fast else 2
        edge_timeout = 3.5 if fast else 8.0
        for attempt in range(1, max_attempts + 1):
            rate_str = "+0%" if (attempt == 2 or fast) else format_offset(final_rate, "%")
            pitch_str = "+0Hz" if (attempt == 2 or fast) else format_offset(final_pitch, "Hz")
            try:
                audio_buf, words = await asyncio.wait_for(
                    _fetch_edge_audio(text, voice, rate_str, pitch_str),
                    timeout=edge_timeout,
                )
                with open(out_path, "wb") as f:
                    f.write(audio_buf)
                return {
                    "sceneId": scene.get("id"),
                    "index": index,
                    "rawPath": str(out_path),
                    "cleanText": text,
                    "provider": "edge",
                    "words": words,
                }
            except Exception as exc:
                last_error = exc
                if attempt < max_attempts:
                    await asyncio.sleep(0.35)
        edge_state["disabled"] = True

    # Tier 2 multi-language fallback via gTTS
    try:
        await asyncio.to_thread(synth_with_gtts, text, lang_code, out_path)
        if not out_path.exists() or out_path.stat().st_size == 0:
            raise RuntimeError("gTTS created an empty file")
        return {
            "sceneId": scene.get("id"),
            "index": index,
            "rawPath": str(out_path),
            "cleanText": text,
            "provider": "gtts",
            "words": [],
        }
    except Exception as gtts_exc:
        detail = last_error or "Edge TTS skipped via circuit breaker"
        raise RuntimeError(
            f"Cả Edge TTS và gTTS đều thất bại (cảnh {index + 1}): {detail} | {gtts_exc}"
        )


async def run_all(args: argparse.Namespace) -> dict:
    with open(args.input_json, "r", encoding="utf-8") as f:
        scenes = json.load(f)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    base_rate = parse_offset(args.rate)
    base_pitch = parse_offset(args.pitch)

    if not scenes:
        return {"ok": True, "scenes": [], "gttsFallbackCount": 0}

    edge_state = {"disabled": False}
    fast_mode = bool(getattr(args, "fast", False))
    res0 = await synth_scene(
        scenes[0],
        0,
        out_dir,
        args.voice,
        args.lang,
        base_rate,
        base_pitch,
        edge_state,
        fast=fast_mode,
    )

    if len(scenes) > 1:
        sem = asyncio.Semaphore(3)

        async def run_indexed(idx: int, sc: dict) -> dict:
            async with sem:
                return await synth_scene(
                    sc,
                    idx,
                    out_dir,
                    args.voice,
                    args.lang,
                    base_rate,
                    base_pitch,
                    edge_state,
                    fast=fast_mode,
                )

        rest = await asyncio.gather(
            *(run_indexed(idx, sc) for idx, sc in enumerate(scenes[1:], start=1))
        )
        results = [res0, *rest]
    else:
        results = [res0]

    gtts_count = sum(1 for r in results if r.get("provider") == "gtts")
    return {"ok": True, "scenes": results, "gttsFallbackCount": gtts_count}


def main() -> None:
    parser = argparse.ArgumentParser(description="Synthesize natural multi-language Edge TTS per scene")
    parser.add_argument("--input-json", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--voice", default="vi-VN-HoaiMyNeural")
    parser.add_argument("--lang", default="vi-VN")
    parser.add_argument("--rate", default="+0%")
    parser.add_argument("--pitch", default="+0Hz")
    parser.add_argument("--fast", action="store_true")
    args = parser.parse_args()

    try:
        import edge_tts  # noqa: F401
    except ImportError:
        print(
            json.dumps(
                {
                    "ok": False,
                    "message": "Chưa cài đặt edge-tts trong Python. Hãy chạy: pip install edge-tts",
                },
                ensure_ascii=False,
            )
        )
        return

    try:
        out = asyncio.run(run_all(args))
        print(json.dumps(out, ensure_ascii=False))
    except Exception as exc:
        print(json.dumps({"ok": False, "message": f"Lỗi TTS: {exc}"}, ensure_ascii=False))


if __name__ == "__main__":
    main()
