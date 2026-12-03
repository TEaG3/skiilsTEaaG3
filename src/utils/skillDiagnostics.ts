import { SKILL_MODULES } from '../data/skillModules';
import type { SkillConfig, SkillDiagnostic, StandaloneSkill } from '../types/skill';
import { compileSkillForTarget } from './skillCompiler';

export function analyzeSkillConfig(
  config: SkillConfig,
  allSkills: StandaloneSkill[]
): SkillDiagnostic[] {
  const diagnostics: SkillDiagnostic[] = [];

  // 1. Mobile + Draw Call Budget check
  if (config.platform === 'mobile' && config.drawCallBudget > 250) {
    diagnostics.push({
      id: 'diag-mobile-drawcalls',
      status: 'warn',
      titleAr: 'سقف Draw Calls مرتفع للموبايل',
      detailAr: `الحد الحالي (${config.drawCallBudget}) قد يسبب اختناقاً حرارياً على الهواتف المتوسطة. يُنصح بـ 100–200 للموبايل.`,
    });
  } else {
    diagnostics.push({
      id: 'diag-drawcalls',
      status: 'pass',
      titleAr: 'ميزانية Draw Calls متوافقة مع المنصة',
      detailAr: `الحد المحدد (${config.drawCallBudget}) مناسب لمنصة ${config.platform.toUpperCase()} عند ${config.targetFps} FPS.`,
    });
  }

  // 2. Anti-waste module & Diff-First check
  const hasAntiWaste = config.enabledModuleIds.includes('anti-waste-workflow');
  if (!hasAntiWaste || !config.diffFirstOnly) {
    diagnostics.push({
      id: 'diag-antiwaste',
      status: 'warn',
      titleAr: 'انخفاض صرامة منع هدر التوكنات',
      detailAr:
        'تفعيل وحدة منع الهدر + وضع Diff-First يمنع ChatGPT من إعادة طباعة ملفات كاملة دون داعٍ.',
    });
  } else {
    diagnostics.push({
      id: 'diag-antiwaste',
      status: 'pass',
      titleAr: 'حماية منع هدر الوقت والـ Diff-First مفعلة',
      detailAr: 'سيبدأ الذكاء الصناعي بالتشخيص والحل الجزئي مباشرة دون مقدمات إنشائية.',
    });
  }

  // 3. ChatGPT Custom Instructions 1500-char safety check
  const customInstr = compileSkillForTarget(
    config,
    'chatgpt-custom-instructions',
    allSkills
  );
  const box1Len = customInstr.content.length;
  const box2Len = customInstr.secondaryContent?.length ?? 0;
  if (box1Len > 1490 || box2Len > 1490) {
    diagnostics.push({
      id: 'diag-chatgpt-limit',
      status: 'warn',
      titleAr: 'اقتراب نص Custom Instructions من حد 1500 حرف',
      detailAr: `الصندوق 1: ${box1Len}/1500 · الصندوق 2: ${box2Len}/1500. إذا قصّت المنصة النص استخدم تبويب Custom GPT أو الحزمة الكاملة.`,
    });
  } else {
    diagnostics.push({
      id: 'diag-chatgpt-limit',
      status: 'pass',
      titleAr: 'توافق كامل مع حد ChatGPT Custom Instructions',
      detailAr: `الصندوق 1 (${box1Len}/1500) والصندوق 2 (${box2Len}/1500) ضمن الحد الآمن.`,
    });
  }

  // 4. Slug & multi-AI compatibility integrity check
  const slugCounts = new Map<string, number>();
  for (const s of allSkills) {
    slugCounts.set(s.slug, (slugCounts.get(s.slug) || 0) + 1);
  }
  const duplicateSlugs = Array.from(slugCounts.entries())
    .filter(([, count]) => count > 1)
    .map(([slug]) => slug);

  if (duplicateSlugs.length > 0) {
    diagnostics.push({
      id: 'diag-slug-integrity',
      status: 'warn',
      titleAr: 'تعارض أسماء مسارات في الحزمة المصدّرة',
      detailAr: `تم رصد slug مكرر (${duplicateSlugs.join(', ')})؛ عدّل اسم المهارة المخصصة لضمان عدم استبدالها في ZIP.`,
    });
  } else {
    diagnostics.push({
      id: 'diag-coverage',
      status: config.enabledModuleIds.length >= 7 ? 'pass' : 'warn',
      titleAr: `توافق 35+ مهارة عبر كل البرامج (${config.enabledModuleIds.length}/${SKILL_MODULES.length} محاور)`,
      detailAr:
        config.enabledModuleIds.length >= 7
          ? `جميع المهارات (${allSkills.length} مهارة) جاهزة للتصدير والتوجيه وتبادل المهام بين ChatGPT و Claude و Cursor و Gemini و Codex.`
          : 'تم تعطيل عدة محاور؛ تأكد أن المهام غير المغطاة لديها مهارة مستقلة من مكتبة المهارات.',
    });
  }

  return diagnostics;
}
