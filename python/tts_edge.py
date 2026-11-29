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
    "vi-VN": ("vi", "com.vn"),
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

    lang, tld = GTTS_LANG_MAP.get(lang_code, ("vi", "com.vn"))
    tts = gTTS(text=text, lang=lang, tld=tld)
    tts.save(str(out_path))


async def synth_scene(
    scene: dict,
    index: int,
    out_dir: Path,
    voice: str,
    lang_code: str,
    base_rate: int,
    base_pitch: int,
) -> dict:
    import edge_tts

    emotion = scene.get("emotion", "neutral")
    d_rate, d_pitch = EMOTION_OFFSETS.get(emotion, (0, 0))
    final_rate = max(-40, min(40, base_rate + d_rate))
    final_pitch = max(-20, min(20, base_pitch + d_pitch))

    text = clean_narration_for_edge(scene.get("narration", ""))
    if not text:
        text = "Let's take a closer look at this moment."

    out_path = out_dir / f"scene_{index}_raw.mp3"
    last_error: Exception | None = None

    for attempt in range(1, 5):
        rate_str = "+0%" if attempt >= 3 else format_offset(final_rate, "%")
        pitch_str = "+0Hz" if attempt >= 3 else format_offset(final_pitch, "Hz")
        audio_buf = bytearray()
        words = []
        try:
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
            await asyncio.sleep(0.75 * attempt)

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
        raise RuntimeError(
            f"Cả Edge TTS và gTTS đều thất bại (cảnh {index + 1}): {last_error} | {gtts_exc}"
        )


async def run_all(args: argparse.Namespace) -> dict:
    with open(args.input_json, "r", encoding="utf-8") as f:
        scenes = json.load(f)

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    base_rate = parse_offset(args.rate)
    base_pitch = parse_offset(args.pitch)

    results = []
    for idx, scene in enumerate(scenes):
        res = await synth_scene(
            scene,
            idx,
            out_dir,
            args.voice,
            args.lang,
            base_rate,
            base_pitch,
        )
        results.append(res)
        if idx < len(scenes) - 1:
            await asyncio.sleep(0.45)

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
