import type { ComplianceCheck, ComplianceReport, Project } from '../types.js';

const REVIEW_KEYWORDS = [
  // Vietnamese
  'review', 'đánh giá', 'nhận xét', 'điểm', 'ưu điểm', 'nhược điểm', 'cảm nhận',
  'góc nhìn', 'phân tích', 'trải nghiệm', 'thực tế', 'theo mình', 'nói thật',
  'chất lượng', 'đáng tiền', 'đáng xem', 'chi tiết', 'so sánh', 'kết luận', 'chấm',
  // English & International
  'honest', 'breakdown', 'pros', 'cons', 'verdict', 'overall', 'actually', 'opinion',
  'worth', 'detail', 'compare', 'notice', 'standout', 'catch', 'score', 'rate',
  // CJK / SEA
  '评价', '测评', '优缺点', '总结', 'レビュー', '評価', '리뷰', '평가', 'รีวิว',
];

export function evaluateCompliance(project: Project): ComplianceReport {
  const checks: ComplianceCheck[] = [];

  // 1. Clip segment duration check (<= 6.0s per continuous clip window)
  const scenes = project.scenes || [];
  const longScenes = scenes.filter((s) => Math.max(0, s.clipEnd - s.clipStart) > 6.0);
  const segPassed = scenes.length > 0 && longScenes.length === 0;
  checks.push({
    id: 'clipSegmentLength',
    label: 'Cắt nhịp cảnh ngắn (<= 6s/đoạn)',
    passed: segPassed,
    score: segPassed ? 20 : scenes.length > 0 ? Math.max(5, 20 - longScenes.length * 5) : 0,
    maxScore: 20,
    detail:
      scenes.length === 0
        ? 'Chưa có kịch bản phân cảnh.'
        : segPassed
          ? `Tất cả ${scenes.length} đoạn trích đều <= 6 giây, tránh reup nguyên đoạn dài.`
          : `Có ${longScenes.length} cảnh trích vượt quá 6 giây dễ bị quét Reused Content.`,
    fixHint: 'Tự động cắt mỗi phân đoạn video gốc xuống tối đa 5.5 giây.',
  });

  // 2. Transformative narration depth (supports Latin, Vietnamese & CJK scripts)
  const isCjkLang = ['zh-CN', 'ja-JP', 'ko-KR', 'th-TH'].includes(project.outputLanguage || 'vi-VN');
  const fullNarration = scenes
    .map((s) => (s.narration || '').replace(/<[^>]+>/g, '').trim())
    .join(' ');
  const wordCount = isCjkLang
    ? Math.round(fullNarration.replace(/\s+/g, '').length / 2.2)
    : fullNarration.split(/\s+/).filter(Boolean).length;
  const totalVoiceDur =
    project.fullVoiceoverDuration ||
    scenes.reduce((sum, s) => sum + (s.audioDuration || Math.max(3, s.clipEnd - s.clipStart)), 0) ||
    Math.max(10, project.mediaInfo.duration);
  const wordsPerSec = totalVoiceDur > 0 ? wordCount / totalVoiceDur : 0;
  const lower = fullNarration.toLowerCase();
  const analyticalHits = REVIEW_KEYWORDS.filter((kw) => lower.includes(kw)).length;
  const scriptPassed = scenes.length >= 3 && wordCount >= 35 && wordsPerSec >= 1.5 && analyticalHits >= 2;

  checks.push({
    id: 'transformativeScript',
    label: 'Kịch bản bình luận & phân tích gốc',
    passed: scriptPassed,
    score: scriptPassed ? 25 : scenes.length > 0 ? 12 : 0,
    maxScore: 25,
    detail: scriptPassed
      ? `${wordCount} đơn vị từ bình luận chuyên sâu (${wordsPerSec.toFixed(1)} từ/giây), mang góc nhìn đánh giá rõ rệt.`
      : `Cần thêm nội dung bình luận, nhận xét ưu/nhược điểm (hiện có ${wordCount} từ, ${analyticalHits} từ khóa nhận xét).`,
    fixHint: 'Viết lại kịch bản nhấn mạnh nhận xét ưu/nhược điểm thay vì dịch thô.',
  });

  // 3. Original audio muted / cleared to avoid Content ID music claims
  const origVol = project.mixConfig?.originalAudioVolume ?? 0;
  const origAudioPassed = origVol <= 0.08;
  checks.push({
    id: 'originalAudioCleared',
    label: 'Loại bỏ âm thanh/nhạc video gốc',
    passed: origAudioPassed,
    score: origAudioPassed ? 20 : 0,
    maxScore: 20,
    detail: origAudioPassed
      ? `Âm lượng gốc ở mức ${Math.round(origVol * 100)}% — an toàn trước Content ID nhạc bản quyền.`
      : `Âm lượng video gốc đang là ${Math.round(origVol * 100)}%. Nhạc gốc rất dễ dính bản quyền tự động.`,
    fixHint: 'Tắt âm thanh video gốc xuống 0% và dùng giọng lồng tiếng + nhạc nền sạch.',
  });

  // 4. Visual transformation (Editorial frame + subtitles + overlay headlines/memes)
  const vc = project.visualConfig;
  const visualPassed = Boolean(vc?.editorialFrame && vc?.burnSubtitles && vc?.showSceneHeadline);
  const visualPartial = [vc?.editorialFrame, vc?.burnSubtitles, vc?.showSceneHeadline].filter(Boolean).length;
  checks.push({
    id: 'visualTransformation',
    label: 'Biến đổi hình ảnh, Phụ đề & Meme',
    passed: visualPassed,
    score: visualPassed ? 15 : visualPartial * 5,
    maxScore: 15,
    detail: visualPassed
      ? 'Đã bật khung biên tập Apple Glass, phụ đề đồng bộ và thẻ tiêu đề/meme từng cảnh.'
      : 'Nên bật đủ Khung biên tập, Phụ đề và Tiêu đề phân tích để tăng giá trị biến đổi.',
    fixHint: 'Bật toàn bộ lớp biên tập hình ảnh & phụ đề.',
  });

  // 5. Royalty-free BGM check
  const bgmSafe =
    project.mixConfig?.bgmPreset === 'none' || Boolean(project.mixConfig?.bgmIsRoyaltyFree);
  checks.push({
    id: 'royaltyFreeBgm',
    label: 'Nhạc nền sạch (Royalty-Free / Lyria AI)',
    passed: bgmSafe,
    score: bgmSafe ? 10 : 0,
    maxScore: 10,
    detail: bgmSafe
      ? `Đang dùng: ${project.mixConfig?.bgmLabel || 'Không nhạc nền'} (an toàn bản quyền).`
      : 'Nhạc nền tùy chỉnh chưa xác nhận bản quyền.',
    fixHint: 'Chọn nhạc nền tích hợp hoặc tạo nhạc gốc bằng Lyria 3.5 AI.',
  });

  // 6. Metadata & AI Synthetic Disclosure
  const hasMeta = Boolean(
    project.seo?.youtubeTitle?.trim() &&
      project.seo?.youtubeDescription?.trim().length >= 25 &&
      project.complianceConfig?.discloseSyntheticMedia,
  );
  checks.push({
    id: 'aiDisclosureAndMetadata',
    label: 'SEO chuẩn & Minh bạch nội dung AI',
    passed: hasMeta,
    score: hasMeta ? 10 : project.seo?.youtubeTitle ? 5 : 0,
    maxScore: 10,
    detail: hasMeta
      ? 'Đã có tiêu đề, mô tả giá trị review và bật cờ minh bạch giọng đọc AI cho YouTube/TikTok.'
      : 'Hãy hoàn thiện Tiêu đề/Mô tả SEO và bật tùy chọn khai báo nội dung tổng hợp AI.',
    fixHint: 'Bật khai báo Synthetic Media & bổ sung mô tả review có nguồn tham chiếu.',
  });

  const score = checks.reduce((acc, c) => acc + c.score, 0);
  const grade: ComplianceReport['grade'] =
    score >= 85 ? 'Sẵn sàng kiếm tiền' : score >= 60 ? 'Cần tinh chỉnh' : 'Rủi ro cao';

  const summary =
    score >= 85
      ? 'Video đáp ứng tốt các yếu tố sáng tạo biến đổi (Transformative Value), âm thanh sạch và cấu trúc review để nộp xét duyệt bật kiếm tiền YouTube Partner Program.'
      : 'Còn một số điểm cần tinh chỉnh để tránh bị quét Nội dung sử dụng lại (Reused Content) hoặc bản quyền nhạc. Bấm "Tối ưu chuẩn YPP" để khắc phục nhanh.';

  return {
    score,
    grade,
    summary,
    checks,
    disclaimer:
      'Lưu ý minh bạch: Công cụ tối ưu cấu trúc bình luận biến đổi, âm thanh sạch và khai báo đúng chuẩn YouTube/TikTok. Người sáng tạo vẫn chịu trách nhiệm về quyền sử dụng hợp lý (Fair Use) hoặc cấp phép với nguồn video gốc.',
  };
}

export function applyComplianceAutoFix(project: Project): Project {
  const maxDur = Math.max(6, project.mediaInfo.duration || 18);
  const cap = Math.min(5.5, Math.max(2.0, project.proRender?.clipCapSec || 5.5));
  const fixedScenes = (project.scenes || []).map((s) => {
    const start = Math.max(0, Math.min(s.clipStart, maxDur - 1));
    const end = Math.min(maxDur, Math.max(start + 1.5, Math.min(s.clipEnd, start + cap)));
    return {
      ...s,
      clipStart: Math.round(start * 100) / 100,
      clipEnd: Math.round(end * 100) / 100,
    };
  });

  return {
    ...project,
    scenes: fixedScenes,
    mixConfig: {
      ...project.mixConfig,
      originalAudioVolume: 0,
      autoDucking: true,
      bgmPreset:
        project.mixConfig.bgmPreset === 'custom' && !project.mixConfig.bgmIsRoyaltyFree
          ? 'apple-minimal'
          : project.mixConfig.bgmPreset || 'apple-minimal',
      bgmIsRoyaltyFree: true,
    },
    visualConfig: {
      ...project.visualConfig,
      editorialFrame: true,
      burnSubtitles: true,
      showTopPill: true,
      showSceneHeadline: true,
    },
    complianceConfig: {
      ...project.complianceConfig,
      discloseSyntheticMedia: true,
    },
  };
}
