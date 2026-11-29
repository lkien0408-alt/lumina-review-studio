import argparse
import json
import os
import re
import sys
import urllib.request
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass


def detect_platform_and_region(url: str) -> tuple[str, str]:
    low = url.lower()
    if "douyin.com" in low or "iesdouyin.com" in low:
        return ("douyin", "CN")
    if "bilibili.com" in low or "b23.tv" in low:
        return ("bilibili", "CN")
    if "xiaohongshu.com" in low or "xhslink.com" in low:
        return ("xiaohongshu", "CN")
    if "ixigua.com" in low:
        return ("ixigua", "CN")
    if "youku.com" in low:
        return ("youku", "CN")
    if "nicovideo.jp" in low or "nico.ms" in low:
        return ("niconico", "JP")
    if "naver.com" in low:
        return ("naver", "KR")
    if "tiktok.com" in low or "vm.tiktok.com" in low:
        return ("tiktok", "GLOBAL")
    if "youtube.com" in low or "youtu.be" in low:
        return ("youtube", "GLOBAL")
    if "instagram.com" in low:
        return ("instagram", "GLOBAL")
    if "facebook.com" in low or "fb.watch" in low:
        return ("facebook", "GLOBAL")
    if "twitter.com" in low or "x.com" in low:
        return ("x", "US")
    if "reddit.com" in low or "v.redd.it" in low:
        return ("reddit", "US")
    if "vimeo.com" in low:
        return ("vimeo", "EU")
    if "twitch.tv" in low:
        return ("twitch", "GLOBAL")
    if re.search(r"\.(mp4|mov|webm|mkv)(\?|$)", low):
        return ("direct", "GLOBAL")
    return ("web", "GLOBAL")


def emit(payload: dict) -> None:
    print(json.dumps(payload, ensure_ascii=False))


def download_direct(url: str, out_dir: Path) -> dict:
    out_path = out_dir / "source.mp4"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": (
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
            )
        },
    )
    with urllib.request.urlopen(req, timeout=60) as resp, open(out_path, "wb") as f:
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            f.write(chunk)
    return {
        "ok": True,
        "filepath": str(out_path),
        "title": Path(url.split("?")[0]).stem or "Video Nhập Từ URL",
        "uploader": "Direct Media",
        "duration": 0,
        "platform": "direct",
        "region": "GLOBAL",
        "description": "",
        "thumbnail": "",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch global/Chinese video via yt-dlp")
    parser.add_argument("--url", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--ffmpeg", default="")
    parser.add_argument("--cookies", default="")
    args = parser.parse_args()

    url = args.url.strip()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    platform, region = detect_platform_and_region(url)

    if platform == "direct":
        try:
            emit(download_direct(url, out_dir))
            return
        except Exception as exc:
            emit(
                {
                    "ok": False,
                    "code": "ERROR",
                    "platform": platform,
                    "region": region,
                    "message": f"Không tải được link video trực tiếp: {exc}",
                }
            )
            return

    try:
        import yt_dlp
    except ImportError:
        emit(
            {
                "ok": False,
                "code": "MISSING_YTDLP",
                "platform": platform,
                "region": region,
                "message": "Chưa cài đặt yt-dlp trong Python. Hãy chạy: pip install -U yt-dlp",
            }
        )
        return

    out_tmpl = str(out_dir / "source.%(ext)s")
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
        )
    }
    if platform == "bilibili":
        headers["Referer"] = "https://www.bilibili.com/"
    ydl_opts = {
        "format": "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]/best",
        "merge_output_format": "mp4",
        "outtmpl": out_tmpl,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "max_filesize": 85 * 1024 * 1024,
        "socket_timeout": 25,
        "retries": 2,
        "http_headers": headers,
    }
    if args.ffmpeg and os.path.exists(args.ffmpeg):
        ydl_opts["ffmpeg_location"] = args.ffmpeg
    if args.cookies and os.path.exists(args.cookies):
        ydl_opts["cookiefile"] = args.cookies

    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            info = ydl.extract_info(url, download=True)
            if not info:
                emit(
                    {
                        "ok": False,
                        "code": "ERROR",
                        "platform": platform,
                        "region": region,
                        "message": "Không lấy được thông tin video từ URL này.",
                    }
                )
                return

            if "entries" in info and info["entries"]:
                info = info["entries"][0]

            filepath = ydl.prepare_filename(info)
            mp4_candidate = out_dir / "source.mp4"
            if mp4_candidate.exists():
                filepath = str(mp4_candidate)
            elif not os.path.exists(filepath):
                files = [
                    p
                    for p in out_dir.iterdir()
                    if p.is_file() and p.suffix.lower() in {".mp4", ".mov", ".webm", ".mkv"}
                ]
                if files:
                    filepath = str(files[0])

            emit(
                {
                    "ok": True,
                    "filepath": filepath,
                    "title": info.get("title") or "Video Nguồn Quốc Tế",
                    "uploader": info.get("uploader") or info.get("channel") or "",
                    "duration": float(info.get("duration") or 0),
                    "platform": platform,
                    "region": region,
                    "description": (info.get("description") or "")[:1200],
                    "thumbnail": info.get("thumbnail") or "",
                }
            )
    except Exception as exc:
        err_text = str(exc)
        low = err_text.lower()
        is_auth_or_bot = any(
            k in low
            for k in [
                "cookie",
                "login",
                "sign in",
                "fresh cookies",
                "captcha",
                "verify",
                "403",
                "401",
                "robot",
                "blocked",
                "unauthorized",
            ]
        )
        if is_auth_or_bot:
            emit(
                {
                    "ok": False,
                    "code": "AUTH_OR_ANTIBOT",
                    "platform": platform,
                    "region": region,
                    "message": (
                        f"Nền tảng {platform.upper()} đang yêu cầu đăng nhập/cookies hoặc xác minh chống bot. "
                        "Bạn vui lòng nạp Cookies lên Server trong phần Cài đặt (Hệ Thống) "
                        "hoặc kéo thả / tải file MP4 trực tiếp lên Server để tiếp tục."
                    ),
                    "detail": err_text,
                }
            )
        else:
            emit(
                {
                    "ok": False,
                    "code": "ERROR",
                    "platform": platform,
                    "region": region,
                    "message": f"Không tải được video từ {platform}: {err_text}",
                }
            )


if __name__ == "__main__":
    main()
