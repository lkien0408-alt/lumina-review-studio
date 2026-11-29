import argparse
import json
import os
import re
import subprocess
import sys
import urllib.parse
import urllib.request
from pathlib import Path

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass

CHROME_UA = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


class SilentLogger:
    def debug(self, _msg: str) -> None:
        pass

    def info(self, _msg: str) -> None:
        pass

    def warning(self, _msg: str) -> None:
        pass

    def error(self, _msg: str) -> None:
        pass


def emit(payload: dict) -> None:
    print(json.dumps(payload, ensure_ascii=False))


def extract_url(raw: str) -> str:
    txt = (raw or "").strip()
    m = re.search(r"https?://[^\s<>\"'\u3000]+", txt, flags=re.I)
    if m:
        return m.group(0).rstrip(").,;!?\"'")
    return txt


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
    if "tiktok.com" in low:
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


def clean_partial_files(out_dir: Path) -> None:
    for p in out_dir.iterdir():
        if p.is_file() and (p.name.startswith("source.") or p.suffix in {".part", ".ytdl"}):
            try:
                p.unlink()
            except Exception:
                pass


def download_binary(url: str, out_path: Path, referer: str = "", timeout: int = 45) -> int:
    headers = {"User-Agent": CHROME_UA}
    if referer:
        headers["Referer"] = referer
    req = urllib.request.Request(url, headers=headers)
    total = 0
    with urllib.request.urlopen(req, timeout=timeout) as resp, open(out_path, "wb") as f:
        ctype = (resp.headers.get("Content-Type") or "").lower()
        if "text/html" in ctype or "application/json" in ctype:
            raise RuntimeError(f"URL trả về {ctype}, không phải luồng video MP4.")
        while True:
            chunk = resp.read(1024 * 256)
            if not chunk:
                break
            total += len(chunk)
            if total > 95 * 1024 * 1024:
                raise RuntimeError("Video vượt quá giới hạn 95 MB.")
            f.write(chunk)
    if total < 4096:
        raise RuntimeError("File video tải về quá nhỏ hoặc rỗng.")
    return total


def normalize_to_mp4(filepath: Path, out_dir: Path, ffmpeg_bin: str) -> Path:
    target_mp4 = out_dir / "source.mp4"
    if filepath == target_mp4 and target_mp4.exists() and target_mp4.stat().st_size >= 4096:
        return target_mp4
    if filepath.suffix.lower() == ".mp4" and filepath.exists() and filepath.stat().st_size >= 4096:
        if filepath != target_mp4:
            filepath.replace(target_mp4)
        return target_mp4
    if ffmpeg_bin and os.path.exists(ffmpeg_bin) and filepath.exists():
        try:
            res = subprocess.run(
                [
                    ffmpeg_bin,
                    "-y",
                    "-i",
                    str(filepath),
                    "-c:v",
                    "copy",
                    "-c:a",
                    "aac",
                    "-movflags",
                    "+faststart",
                    str(target_mp4),
                ],
                stdout=subprocess.DEVNULL,
                stderr=subprocess.DEVNULL,
                timeout=35,
            )
            if res.returncode == 0 and target_mp4.exists() and target_mp4.stat().st_size >= 4096:
                try:
                    if filepath != target_mp4:
                        filepath.unlink()
                except Exception:
                    pass
                return target_mp4
        except Exception:
            pass
    return filepath


def download_via_tikwm(url: str, out_dir: Path, platform: str, region: str) -> dict | None:
    api_url = f"https://www.tikwm.com/api/?url={urllib.parse.quote(url, safe='')}&hd=1"
    req = urllib.request.Request(
        api_url,
        headers={
            "User-Agent": CHROME_UA,
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8", errors="ignore"))
    if data.get("code") != 0 or not isinstance(data.get("data"), dict):
        return None
    item = data["data"]
    play_url = item.get("hdplay") or item.get("play") or item.get("wmplay")
    if not play_url:
        return None
    out_path = out_dir / "source.mp4"
    download_binary(play_url, out_path, referer="https://www.tikwm.com/")
    author = item.get("author") if isinstance(item.get("author"), dict) else {}
    return {
        "ok": True,
        "filepath": str(out_path),
        "title": (item.get("title") or f"Video {platform.upper()}").strip()[:180] or f"Video {platform.upper()}",
        "uploader": author.get("nickname") or author.get("unique_id") or "",
        "duration": float(item.get("duration") or 0),
        "platform": platform,
        "region": region,
        "description": (item.get("title") or "")[:1200],
        "thumbnail": item.get("cover") or item.get("origin_cover") or "",
    }


def extract_youtube_id(url: str) -> str:
    patterns = [
        r"(?:v=|youtu\.be/|shorts/|embed/)([A-Za-z0-9_-]{11})",
    ]
    for pat in patterns:
        m = re.search(pat, url)
        if m:
            return m.group(1)
    return ""


def download_youtube_via_piped(url: str, out_dir: Path) -> dict | None:
    vid = extract_youtube_id(url)
    if not vid:
        return None
    mirrors = [
        "https://pipedapi.kavin.rocks",
        "https://api.piped.private.coffee",
        "https://pipedapi.adminforge.de",
    ]
    for base in mirrors:
        try:
            req = urllib.request.Request(
                f"{base}/streams/{vid}",
                headers={"User-Agent": CHROME_UA, "Accept": "application/json"},
            )
            with urllib.request.urlopen(req, timeout=8) as resp:
                info = json.loads(resp.read().decode("utf-8", errors="ignore"))
            streams = [
                s
                for s in (info.get("videoStreams") or [])
                if not s.get("videoOnly") and s.get("url") and "mp4" in str(s.get("mimeType") or "").lower()
            ]
            if not streams:
                streams = [
                    s
                    for s in (info.get("videoStreams") or [])
                    if not s.get("videoOnly") and s.get("url")
                ]
            if not streams:
                continue
            streams.sort(key=lambda s: int(s.get("height") or 0), reverse=True)
            chosen = next((s for s in streams if int(s.get("height") or 0) <= 720), streams[0])
            out_path = out_dir / "source.mp4"
            download_binary(chosen["url"], out_path)
            return {
                "ok": True,
                "filepath": str(out_path),
                "title": (info.get("title") or "YouTube Video")[:180],
                "uploader": info.get("uploader") or "",
                "duration": float(info.get("duration") or 0),
                "platform": "youtube",
                "region": "GLOBAL",
                "description": (info.get("description") or "")[:1200],
                "thumbnail": info.get("thumbnailUrl") or "",
            }
        except Exception:
            continue
    return None


def download_via_html_og_video(url: str, out_dir: Path, platform: str, region: str) -> dict | None:
    req = urllib.request.Request(url, headers={"User-Agent": CHROME_UA, "Accept-Language": "vi,en;q=0.9"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        html = resp.read(512 * 1024).decode("utf-8", errors="ignore")
    m = (
        re.search(r'<meta[^>]+property=["\']og:video(?::url|:secure_url)?["\'][^>]+content=["\']([^"\']+)["\']', html, re.I)
        or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:video(?::url|:secure_url)?["\']', html, re.I)
        or re.search(r'<video[^>]+src=["\']([^"\']+)["\']', html, re.I)
    )
    if not m:
        return None
    video_url = urllib.parse.urljoin(url, m.group(1).replace("&amp;", "&"))
    out_path = out_dir / "source.mp4"
    download_binary(video_url, out_path, referer=url)
    title_m = re.search(r"<title>([^<]+)</title>", html, re.I)
    return {
        "ok": True,
        "filepath": str(out_path),
        "title": (title_m.group(1).strip() if title_m else "Web Video")[:180],
        "uploader": "",
        "duration": 0,
        "platform": platform,
        "region": region,
        "description": "",
        "thumbnail": "",
    }


def run_ytdlp_attempt(
    yt_dlp_mod,
    url: str,
    out_dir: Path,
    ffmpeg_bin: str,
    cookies_path: str,
    platform: str,
    region: str,
    extractor_args: dict | None = None,
    prefer_progressive: bool = False,
    use_impersonate: bool = False,
) -> dict:
    clean_partial_files(out_dir)
    headers = {"User-Agent": CHROME_UA}
    if platform == "bilibili":
        headers["Referer"] = "https://www.bilibili.com/"
    elif platform == "douyin":
        headers["Referer"] = "https://www.douyin.com/"
    elif platform == "tiktok":
        headers["Referer"] = "https://www.tiktok.com/"

    has_ffmpeg = bool(ffmpeg_bin and os.path.exists(ffmpeg_bin))
    if has_ffmpeg and not prefer_progressive:
        fmt = "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best[height<=720]/best"
    else:
        fmt = "best[height<=720][ext=mp4]/best[ext=mp4]/best"

    ydl_opts: dict = {
        "format": fmt,
        "outtmpl": str(out_dir / "source.%(ext)s"),
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
        "noprogress": True,
        "logger": SilentLogger(),
        "max_filesize": 88 * 1024 * 1024,
        "socket_timeout": 20,
        "retries": 2,
        "http_headers": headers,
        "js_runtimes": {"node": {}},
        "remote_components": ["ejs:github"],
    }
    if has_ffmpeg and not prefer_progressive:
        ydl_opts["merge_output_format"] = "mp4"
        ydl_opts["ffmpeg_location"] = ffmpeg_bin
    if cookies_path and os.path.exists(cookies_path):
        ydl_opts["cookiefile"] = cookies_path
    if extractor_args:
        ydl_opts["extractor_args"] = extractor_args
    if use_impersonate:
        try:
            from yt_dlp.networking.impersonate import ImpersonateTarget
            ydl_opts["impersonate"] = ImpersonateTarget(client="chrome")
        except Exception:
            pass

    with yt_dlp_mod.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(url, download=True)
        if not info:
            raise RuntimeError("Không lấy được metadata video từ URL này.")
        if "entries" in info and info["entries"]:
            info = info["entries"][0]

        prepared = Path(ydl.prepare_filename(info))
        candidates = [
            out_dir / "source.mp4",
            prepared,
            *[
                p
                for p in out_dir.iterdir()
                if p.is_file() and p.suffix.lower() in {".mp4", ".mov", ".webm", ".mkv"}
            ],
        ]
        found = next((p for p in candidates if p.exists() and p.stat().st_size >= 4096), None)
        if not found:
            raise RuntimeError("Không tìm thấy file video sau khi tải.")
        final_path = normalize_to_mp4(found, out_dir, ffmpeg_bin)
        return {
            "ok": True,
            "filepath": str(final_path),
            "title": (info.get("title") or f"Video {platform.upper()}")[:180],
            "uploader": info.get("uploader") or info.get("channel") or "",
            "duration": float(info.get("duration") or 0),
            "platform": platform,
            "region": region,
            "description": (info.get("description") or "")[:1200],
            "thumbnail": info.get("thumbnail") or "",
        }


def main() -> None:
    parser = argparse.ArgumentParser(description="Fetch global/Chinese video cleanly")
    parser.add_argument("--url", required=True)
    parser.add_argument("--out-dir", required=True)
    parser.add_argument("--ffmpeg", default="")
    parser.add_argument("--cookies", default="")
    args = parser.parse_args()

    url = extract_url(args.url)
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)
    platform, region = detect_platform_and_region(url)

    if platform == "direct":
        try:
            out_path = out_dir / "source.mp4"
            download_binary(url, out_path)
            emit(
                {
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
            )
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
                "message": "Chưa cài đặt yt-dlp trong Python.",
            }
        )
        return

    has_curl_cffi = False
    try:
        import curl_cffi  # noqa: F401
        has_curl_cffi = True
    except Exception:
        has_curl_cffi = False

    errors: list[str] = []

    if platform == "youtube":
        strategies = [
            {"extractor_args": None, "prog": False},
            {"extractor_args": {"youtube": {"player_client": ["tv_embedded", "web"]}}, "prog": False},
            {"extractor_args": {"youtube": {"player_client": ["tv_embedded", "mweb"]}}, "prog": True},
        ]
        for st in strategies:
            try:
                res = run_ytdlp_attempt(
                    yt_dlp,
                    url,
                    out_dir,
                    args.ffmpeg,
                    args.cookies,
                    platform,
                    region,
                    extractor_args=st["extractor_args"],
                    prefer_progressive=st["prog"],
                    use_impersonate=False,
                )
                emit(res)
                return
            except Exception as exc:
                errors.append(str(exc))

        piped_res = download_youtube_via_piped(url, out_dir)
        if piped_res:
            emit(piped_res)
            return

    elif platform in {"tiktok", "douyin"}:
        # Try yt-dlp first (with TLS impersonation when curl_cffi is available), then TikWM API fallback
        for imp in ([True, False] if has_curl_cffi else [False]):
            try:
                res = run_ytdlp_attempt(
                    yt_dlp,
                    url,
                    out_dir,
                    args.ffmpeg,
                    args.cookies,
                    platform,
                    region,
                    prefer_progressive=True,
                    use_impersonate=imp,
                )
                emit(res)
                return
            except Exception as exc:
                errors.append(str(exc))

        try:
            tikwm_res = download_via_tikwm(url, out_dir, platform, region)
            if tikwm_res:
                emit(tikwm_res)
                return
        except Exception as exc:
            errors.append(f"TikWM fallback: {exc}")

    else:
        for imp in ([True, False] if has_curl_cffi else [False]):
            try:
                res = run_ytdlp_attempt(
                    yt_dlp,
                    url,
                    out_dir,
                    args.ffmpeg,
                    args.cookies,
                    platform,
                    region,
                    prefer_progressive=False,
                    use_impersonate=imp,
                )
                emit(res)
                return
            except Exception as exc:
                errors.append(str(exc))

        try:
            og_res = download_via_html_og_video(url, out_dir, platform, region)
            if og_res:
                emit(og_res)
                return
        except Exception as exc:
            errors.append(f"OG HTML fallback: {exc}")

    err_text = errors[0] if errors else "Không tải được video."
    low = " ".join(errors).lower()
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
            "bot",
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
                    f"Nền tảng {platform.upper()} đang chặn IP máy chủ hoặc yêu cầu đăng nhập cookies. "
                    "Hãy nạp cookies.txt ở phần đính kèm (hoặc Admin cấu hình Cookies Server), hoặc tải thẳng file MP4 lên Studio."
                ),
                "detail": err_text[:500],
            }
        )
    else:
        emit(
            {
                "ok": False,
                "code": "ERROR",
                "platform": platform,
                "region": region,
                "message": f"Không tải được video từ {platform.upper()}: {err_text[:320]}",
            }
        )


if __name__ == "__main__":
    main()
