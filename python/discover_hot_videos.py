import argparse
import json
import sys
import urllib.request

try:
    sys.stdout.reconfigure(encoding="utf-8")
    sys.stderr.reconfigure(encoding="utf-8")
except Exception:
    pass


TOPIC_QUERIES = {
    "tech": {
        "CN": "黑科技 测评 数码 新品",
        "VN": "review công nghệ đồ chơi mới nhất shorts",
        "JP": "最新 ガジェット レビュー",
        "KR": "인기 테크 가젯 리뷰",
        "US": "viral futuristic tech gadget review shorts",
        "EU": "innovative tech gadget review",
        "GLOBAL": "viral tech gadget review",
    },
    "food": {
        "CN": "中国 街头 美食 探店",
        "VN": "review món ngon đường phố độc lạ shorts",
        "JP": "日本 グルメ 屋台 レビュー",
        "KR": "한국 길거리 음식 맛집",
        "US": "viral street food review shorts",
        "EU": "european street food viral",
        "GLOBAL": "viral amazing street food",
    },
    "gadget": {
        "CN": "抖音 好物 实用 神器",
        "VN": "kiểm chứng đồ gia dụng thông minh hot",
        "JP": "便利グッズ ライフハック",
        "KR": "꿀템 생활용품 리뷰",
        "US": "viral amazon tiktok gadgets tested",
        "EU": "useful smart home gadgets",
        "GLOBAL": "viral smart gadgets tested",
    },
    "movie": {
        "CN": "高分 电影 解说 短剧",
        "VN": "tóm tắt review phim hay kịch tính",
        "JP": "映画 解説 名シーン",
        "KR": "한국 영화 드라마 리뷰",
        "US": "mind blowing movie scene breakdown",
        "EU": "best cinema scenes breakdown",
        "GLOBAL": "best movie scene explanation",
    },
    "lifestyle": {
        "CN": "中国 城市 生活 Vlog",
        "VN": "khám phá cuộc sống độc đáo shorts",
        "JP": "日本 日常 生活 Vlog",
        "KR": "서울 일상 브이로그",
        "US": "aesthetic lifestyle minimal room tour",
        "EU": "europe lifestyle aesthetic vlog",
        "GLOBAL": "inspiring lifestyle routine",
    },
    "story": {
        "CN": "感人 故事 社会 热点",
        "VN": "câu chuyện ý nghĩa cảm động viral",
        "JP": "感動 ストーリー 実話",
        "KR": "감동 실화 스토리",
        "US": "heartwarming viral true story",
        "EU": "inspiring real story",
        "GLOBAL": "viral inspiring story",
    },
    "ai_science": {
        "CN": "人工智能 机器人 科普",
        "VN": "công nghệ AI robot tương lai",
        "JP": "AI ロボット 最新技術",
        "KR": "인공지능 로봇 신기술",
        "US": "mind blowing AI robotics breakthrough",
        "EU": "future science robotics innovation",
        "GLOBAL": "AI robotics science breakthrough",
    },
    "gaming": {
        "CN": "热门 游戏 实况 测评",
        "VN": "review game hot đồ họa đỉnh",
        "JP": "新作 ゲーム 実況 レビュー",
        "KR": "인기 게임 리뷰 하이라이트",
        "US": "insane gaming moments review",
        "EU": "next gen gaming showcase",
        "GLOBAL": "viral gaming moments",
    },
    "travel": {
        "CN": "中国 绝美 风景 旅游",
        "VN": "địa điểm du lịch đẹp như mơ",
        "JP": "日本 絶景 旅行 Vlog",
        "KR": "여행 브이로그 명소",
        "US": "hidden travel paradise cinematic",
        "EU": "stunning europe travel destination",
        "GLOBAL": "breathtaking travel destinations",
    },
    "fashion": {
        "CN": "穿搭 潮流 时尚",
        "VN": "phối đồ thời trang xu hướng",
        "JP": "ファッション コーデ トレンド",
        "KR": "패션 코디 트렌드",
        "US": "viral streetwear fashion outfit",
        "EU": "minimalist fashion lookbook",
        "GLOBAL": "viral fashion style guide",
    },
    "auto": {
        "CN": "新能源汽车 跑车 测评",
        "VN": "review siêu xe ô tô điện công nghệ",
        "JP": "新型車 EV レビュー",
        "KR": "신차 전기차 리뷰",
        "US": "insane supercar electric car review",
        "EU": "luxury supercar review",
        "GLOBAL": "futuristic electric car review",
    },
    "sports": {
        "CN": "体育 高燃 瞬间 技巧",
        "VN": "khoảnh khắc thể thao đỉnh cao",
        "JP": "スポーツ スーパープレイ",
        "KR": "스포츠 명장면 하이라이트",
        "US": "unbelievable sports highlights",
        "EU": "amazing football sports skills",
        "GLOBAL": "insane sports highlights",
    },
}


def fetch_bilibili_popular(topic: str, limit: int = 8) -> list[dict]:
    items = []
    try:
        req = urllib.request.Request(
            "https://api.bilibili.com/x/web-interface/popular?ps=20&pn=1",
            headers={
                "User-Agent": (
                    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
                    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
                ),
                "Referer": "https://www.bilibili.com/",
            },
        )
        with urllib.request.urlopen(req, timeout=8) as resp:
            data = json.loads(resp.read().decode("utf-8"))
        for v in (data.get("data") or {}).get("list") or []:
            bvid = v.get("bvid")
            if not bvid:
                continue
            stat = v.get("stat") or {}
            views = int(stat.get("view") or 0)
            dur = float(v.get("duration") or 0)
            items.append(
                {
                    "id": bvid,
                    "title": v.get("title") or "Bilibili Trending",
                    "url": f"https://www.bilibili.com/video/{bvid}",
                    "platform": "bilibili",
                    "region": "CN",
                    "topic": topic,
                    "uploader": (v.get("owner") or {}).get("name") or "Bilibili Creator",
                    "duration": dur,
                    "viewCount": views,
                    "thumbnail": (v.get("pic") or "").replace("http://", "https://"),
                    "heatScore": min(99, max(70, int(views / 15000))),
                }
            )
            if len(items) >= limit:
                break
    except Exception:
        pass
    return items


def search_yt_dlp(query: str, topic: str, region: str, limit: int = 4) -> list[dict]:
    import yt_dlp

    ydl_opts = {
        "quiet": True,
        "no_warnings": True,
        "extract_flat": True,
        "skip_download": True,
    }
    items = []
    try:
        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            res = ydl.extract_info(f"ytsearch{limit}:{query}", download=False)
        for e in (res or {}).get("entries") or []:
            vid_url = e.get("url") or e.get("webpage_url")
            if not vid_url:
                continue
            if not vid_url.startswith("http"):
                vid_url = f"https://www.youtube.com/watch?v={vid_url}"
            views = int(e.get("view_count") or 0)
            dur = float(e.get("duration") or 0)
            thumbs = e.get("thumbnails") or []
            thumb = e.get("thumbnail") or (thumbs[-1].get("url") if thumbs else "")
            items.append(
                {
                    "id": e.get("id") or vid_url,
                    "title": e.get("title") or query,
                    "url": vid_url,
                    "platform": "youtube",
                    "region": region,
                    "topic": topic,
                    "uploader": e.get("uploader") or e.get("channel") or "Creator",
                    "duration": dur,
                    "viewCount": views,
                    "thumbnail": thumb or "",
                    "heatScore": min(99, max(65, int(views / 120000) + 65)),
                }
            )
    except Exception:
        pass
    return items


def main() -> None:
    parser = argparse.ArgumentParser(description="Discover trending hot videos across topics & regions")
    parser.add_argument("--topics", default="tech,food,gadget")
    parser.add_argument("--regions", default="CN,GLOBAL,VN")
    parser.add_argument("--keywords", default="")
    parser.add_argument("--duration-filter", default="any")
    parser.add_argument("--limit", type=int, default=12)
    args = parser.parse_args()

    topics = [t.strip() for t in args.topics.split(",") if t.strip()] or ["tech"]
    regions = [r.strip().upper() for r in args.regions.split(",") if r.strip()] or ["GLOBAL"]
    extra_kw = args.keywords.strip()

    raw_items: list[dict] = []

    if "CN" in regions:
        raw_items.extend(fetch_bilibili_popular(topics[0], limit=6))

    per_pair = max(2, min(4, args.limit // max(1, len(topics) * len(regions)) + 1))
    for t in topics[:4]:
        qmap = TOPIC_QUERIES.get(t, TOPIC_QUERIES["tech"])
        for reg in regions[:3]:
            base_q = qmap.get(reg) or qmap.get("GLOBAL") or t
            full_q = f"{base_q} {extra_kw}".strip()
            if args.duration_filter == "short" and reg != "CN" and "shorts" not in full_q.lower():
                full_q = f"{full_q} shorts"
            raw_items.extend(search_yt_dlp(full_q, t, reg, limit=per_pair))

    # Filter & deduplicate
    seen = set()
    filtered = []
    for item in raw_items:
        u = item.get("url")
        if not u or u in seen:
            continue
        dur = float(item.get("duration") or 0)
        if args.duration_filter == "short" and dur > 150:
            continue
        if args.duration_filter == "long" and 0 < dur <= 150:
            continue
        seen.add(u)
        filtered.append(item)

    filtered.sort(key=lambda x: (x.get("viewCount") or 0, x.get("heatScore") or 0), reverse=True)
    print(json.dumps({"ok": True, "items": filtered[: args.limit]}, ensure_ascii=False))


if __name__ == "__main__":
    main()
