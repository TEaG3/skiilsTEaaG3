import { Check, Copy, Download, FolderArchive } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExportTargetId, SkillConfig, StandaloneSkill } from '../types/skill';
import {
  copyTextToClipboard,
  downloadBlobFile,
  downloadTextFile,
} from '../utils/fileActions';
import {
  buildProjectPackage,
  createProjectSkillsZipBlob,
} from '../utils/packageBuilder';
import {
  compileSkillForTarget,
  estimateTokenCount,
  estimateTokenSavingsPct,
} from '../utils/skillCompiler';

interface MultiAiExporterProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  onStartChatGptLab: () => void;
}

const EXPORT_TARGETS: {
  id: ExportTargetId;
  label: string;
  platformHint: string;
  installStepsAr: string[];
}[] = [
  {
    id: 'chatgpt-direct',
    label: 'ChatGPT (لصق فوري في أي محادثة)',
    platformHint: 'أسرع طريقة لبدء الفحص الآن',
    installStepsAr: [
      'اضغط "نسخ النص" ثم افتح محادثة جديدة في ChatGPT.',
      'الصق النص وأرسله — سيرد ChatGPT بتأكيد تفعيل المهارة فوراً.',
      'انتقل بعدها إلى تبويب "فحص ChatGPT" وجرّب اختبارات الضغط الـ 10.',
    ],
  },
  {
    id: 'chatgpt-custom-instructions',
    label: 'ChatGPT Custom Instructions (دائم لكل المحادثات)',
    platformHint: 'صندوقين بحد أقصى 1500 حرف لكل صندوق',
    installStepsAr: [
      'في ChatGPT افتح Settings ← Personalization ← Custom Instructions.',
      'انسخ الصندوق الأول في "What would you like ChatGPT to know about you?".',
      'انسخ الصندوق الثاني في "How would you like ChatGPT to respond?" واحفظ.',
    ],
  },
  {
    id: 'chatgpt-custom-gpt',
    label: 'ChatGPT Custom GPT / Projects',
    platformHint: 'نسخة كاملة بحد أقصى 8000 حرف',
    installStepsAr: [
      'افتح Explore GPTs ← Create ← Configure أو أنشئ ChatGPT Project جديد.',
      'الصق المحتوى بالكامل في خانة Instructions.',
    ],
  },
  {
    id: 'agents-md',
    label: 'AGENTS.md (موجه المهارات الذكي لـ Codex / Cursor / Agents)',
    platformHint: 'يوجه الوكيل للمهارة المتخصصة تلقائياً لتوفير التوكنات',
    installStepsAr: [
      'ضع AGENTS.md في جذر المشروع مع مجلد skills/ لتفعيل التوجيه التلقائي للمهارات.',
    ],
  },
  {
    id: 'universal-skill-md',
    label: 'ملف SKILL.md القياسي (كل الوكلاء و Gemini Gems)',
    platformHint: 'متوافق مع Gemini و OpenAI Codex و Cline و Antigravity',
    installStepsAr: [
      'حمّل ملف SKILL.md وضعه داخل مجلد المهارات في أداة البرمجة أو الصقه في Gemini Gems.',
    ],
  },
  {
    id: 'claude-md',
    label: 'Claude (CLAUDE.md / Claude Projects)',
    platformHint: 'مهيأ بوسوم XML لـ Claude Code و Claude Projects',
    installStepsAr: [
      'ضع الملف في جذر مشروع لعبتك باسم CLAUDE.md أو الصقه في Project Instructions في Claude.',
    ],
  },
  {
    id: 'cursor-rules',
    label: 'Cursor (.cursorrules + .cursor/rules/*.mdc)',
    platformHint: 'يُقرأ تلقائياً في كل تعديل داخل Cursor',
    installStepsAr: [
      'حمّل الملف باسم .cursorrules وضعه في المجلد الرئيسي لمشروع اللعبة.',
    ],
  },
  {
    id: 'windsurf-rules',
    label: 'Windsurf (.windsurfrules)',
    platformHint: 'متوافق مع Windsurf Cascade',
    installStepsAr: [
      'ضع الملف باسم .windsurfrules في المجلد الرئيسي لمشروعك.',
    ],
  },
  {
    id: 'gemini-md',
    label: 'Gemini (GEMINI.md / Gemini Gems)',
    platformHint: 'جاهز لـ Gemini CLI و Gemini Gems',
    installStepsAr: [
      'احفظ الملف باسم GEMINI.md في جذر المشروع أو الصق محتواه في تعليمات Gem.',
    ],
  },
  {
    id: 'copilot-instructions',
    label: 'GitHub Copilot (.github/copilot-instructions.md)',
    platformHint: 'تعليمات تلقائية لـ Copilot Chat و Edits في VS Code / Rider',
    installStepsAr: [
      'احفظ الملف داخل المسار .github/copilot-instructions.md في مستودع لعبتك.',
    ],
  },
  {
    id: 'clinerules',
    label: 'Cline / Roo Code (.clinerules)',
    platformHint: 'قواعد وكيل التحرير المستقل في VS Code',
    installStepsAr: [
      'احفظ الملف باسم .clinerules في المجلد الرئيسي للمشروع.',
    ],
  },
  {
    id: 'aider-conventions',
    label: 'Aider CLI (CONVENTIONS.md)',
    platformHint: 'يعمل مع Claude و GPT و DeepSeek و Qwen و Ollama',
    installStepsAr: [
      'ضع CONVENTIONS.md مع .aider.conf.yml في جذر المشروع وسيقرؤه Aider تلقائياً.',
    ],
  },
  {
    id: 'continue-rules',
    label: 'Continue.dev (.continue/rules/*.md)',
    platformHint: 'قواعد دائمة التفعيل في VS Code و JetBrains',
    installStepsAr: [
      'احفظ الملف في المسار .continue/rules/gamedev-architect.md داخل المشروع.',
    ],
  },
  {
    id: 'junie-guidelines',
    label: 'JetBrains Junie / Rider AI (.junie/guidelines.md)',
    platformHint: 'موجه لـ Rider (Unity C# / Unreal C++) وبيئات JetBrains',
    installStepsAr: [
      'احفظ الملف في المسار .junie/guidelines.md في المجلد الرئيسي للمشروع.',
    ],
  },
  {
    id: 'reasoning-o-system',
    label: 'نماذج التفكير (o3 / o4 / DeepSeek R1)',
    platformHint: 'قيود صلبة وعقد مخرجات دون حشو يشتت سلاسل التفكير',
    installStepsAr: [
      'الصق النص في System Prompt عند استخدام OpenAI o3/o4 أو DeepSeek R1 أو Thinking.',
    ],
  },
  {
    id: 'compact-local-system',
    label: 'النماذج المحلية والخفيفة (Ollama / Qwen / Llama)',
    platformHint: 'صيغة مضغوطة (~500–950 توكن) توفر حتى ~70% من السياق',
    installStepsAr: [
      'الصق النص في System Prompt لـ Ollama أو LM Studio أو Flash-Lite للحفاظ على السياق.',
    ],
  },
];

export function MultiAiExporter({
  config,
  allSkills,
  onStartChatGptLab,
}: MultiAiExporterProps) {
  const [activeTarget, setActiveTarget] = useState<ExportTargetId>('chatgpt-direct');
  const [copiedPrimary, setCopiedPrimary] = useState(false);
  const [copiedSecondary, setCopiedSecondary] = useState(false);
  const [inspectPath, setInspectPath] = useState<string>('skills-manifest.json');

  const packageReport = useMemo(
    () => buildProjectPackage(config, allSkills),
    [config, allSkills]
  );

  const inspectedEntry = useMemo(
    () =>
      packageReport.entries.find((e) => e.path === inspectPath) ??
      packageReport.entries.find((e) => e.path === 'skills-manifest.json') ??
      packageReport.entries[0],
    [packageReport, inspectPath]
  );

  const inspectedChecksum = useMemo(
    () => packageReport.checksums.find((c) => c.path === inspectedEntry?.path),
    [packageReport, inspectedEntry]
  );

  const compiled = useMemo(
    () => compileSkillForTarget(config, activeTarget, allSkills),
    [config, activeTarget, allSkills]
  );

  const targetMeta = EXPORT_TARGETS.find((t) => t.id === activeTarget)!;
  const tokenCount = estimateTokenCount(
    compiled.content + (compiled.secondaryContent ?? '')
  );
  const tokenSavingsPct = useMemo(
    () => estimateTokenSavingsPct(config, allSkills),
    [config, allSkills]
  );

  const copyText = async (text: string, isSecondary = false) => {
    const ok = await copyTextToClipboard(text);
    if (!ok) return;
    if (isSecondary) {
      setCopiedSecondary(true);
      window.setTimeout(() => setCopiedSecondary(false), 1800);
    } else {
      setCopiedPrimary(true);
      window.setTimeout(() => setCopiedPrimary(false), 1800);
    }
  };

  const downloadFile = () => {
    const fullText = compiled.secondaryContent
      ? `=== BOX 1 ===\n${compiled.content}\n\n=== BOX 2 ===\n${compiled.secondaryContent}`
      : compiled.content;
    downloadTextFile(compiled.filename, fullText);
  };

  const downloadZipPack = () => {
    const zipBlob = createProjectSkillsZipBlob(config, allSkills);
    downloadBlobFile('gamedev-ai-skills-pack.zip', zipBlob);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            التصدير المتعدد · ChatGPT / AGENTS.md / Claude / Cursor / Copilot
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            حزم التفعيل والتصدير (ملفات فردية أو ZIP كامل للمشروع)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            حمّل ملفاً واحداً للمنصة التي تستخدمها أو نزّل أرشيف ZIP يضع كل المهارات وقواعد Cursor و
            Copilot و Claude و ChatGPT في مجلد واحد.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={downloadZipPack}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <FolderArchive className="h-3.5 w-3.5" />
            <span>تنزيل حزمة المشروع (.zip)</span>
          </button>
          <button
            type="button"
            onClick={onStartChatGptLab}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            الانتقال لفحص ChatGPT
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Target Selector */}
        <aside className="space-y-2 lg:col-span-4">
          {EXPORT_TARGETS.map((target) => {
            const active = target.id === activeTarget;
            return (
              <button
                key={target.id}
                type="button"
                onClick={() => setActiveTarget(target.id)}
                className={`flex w-full flex-col items-start rounded-xl border p-4 text-right transition-colors ${
                  active
                    ? 'border-blue-700 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {target.label}
                </span>
                <span className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  {target.platformHint}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Output Preview & Copy */}
        <div className="space-y-4 lg:col-span-8">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {targetMeta.label}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  الملف: {compiled.filename} · الطول: {compiled.content.length} حرف · التقدير: ~{tokenCount} توكن
                  {tokenSavingsPct > 0 ? ` · توفير التوكن: ~${tokenSavingsPct}%` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={downloadFile}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تنزيل الملف</span>
                </button>
                <button
                  type="button"
                  onClick={() => copyText(compiled.content, false)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  {copiedPrimary ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>
                        {compiled.secondaryContent ? 'نسخ الصندوق الأول' : 'نسخ النص'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Install instructions */}
            <ol className="list-decimal list-inside space-y-1 text-xs text-slate-600 dark:text-slate-400">
              {targetMeta.installStepsAr.map((step, i) => (
                <li key={i}>{step}</li>
              ))}
            </ol>

            {/* Primary Code/Skill Block */}
            <div className="space-y-1.5">
              {compiled.secondaryContent && (
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <span className="font-semibold">
                    Box 1: What would you like ChatGPT to know about you?
                  </span>
                  <span className="tabular-nums">
                    {compiled.content.length} / {compiled.charLimit}
                  </span>
                </div>
              )}
              <pre
                dir="ltr"
                className="max-h-[420px] overflow-auto rounded-lg bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 p-4 text-xs leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
              >
                {compiled.content}
              </pre>
            </div>

            {/* Secondary Box for ChatGPT Custom Instructions */}
            {compiled.secondaryContent && (
              <div className="space-y-2 pt-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {compiled.secondaryLabel}
                  </span>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {compiled.secondaryContent.length} / {compiled.charLimit}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyText(compiled.secondaryContent!, true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
                    >
                      {copiedSecondary ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span>تم نسخ الصندوق الثاني</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>نسخ الصندوق الثاني</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
                <pre
                  dir="ltr"
                  className="max-h-[360px] overflow-auto rounded-lg bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 p-4 text-xs leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
                >
                  {compiled.secondaryContent}
                </pre>
              </div>
            )}
          </div>

          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  سلامة حزمة الـ ZIP الشاملة وفحص الملفات ({allSkills.length} مهارة)
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {packageReport.fileCount} ملفاً · {(packageReport.totalBytes / 1024).toFixed(1)} KB
                  · روابط التسليم المكسورة: {packageReport.brokenHandoffs.length} · CRC32 موثق لكل ملف
                </p>
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                يشمل .github/instructions/*.instructions.md و verify-skills.sh
              </span>
            </div>

            <div className="grid grid-cols-1 gap-2.5 text-xs text-slate-700 dark:text-slate-300 sm:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                <p className="font-mono-code font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  .agents/skills/*/SKILL.md
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  معيار الوكلاء القياسي + مجلد skills/ ({allSkills.length} ملف)
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                <p className="font-mono-code font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  .claude/skills/ & CLAUDE.md
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  مهارات Claude Code الكاملة + التعليمات الرئيسية
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                <p className="font-mono-code font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  .cursor/rules/*.mdc
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  قواعد Cursor المصنفة + .windsurf/rules/*.md
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                <p className="font-mono-code font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  .github/instructions/*.instructions.md
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  توجيهات Copilot التلقائية بوسوم applyTo لكل مهارة
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                <p className="font-mono-code font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  AGENTS.md & GEMINI.md
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  موجه اختيار المهارة لـ Codex و Gemini CLI و .clinerules
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                <p className="font-mono-code font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  CONVENTIONS.md & .continue/ & .junie/
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  توافق كامل مع Aider و Continue.dev و JetBrains Junie / Rider
                </p>
              </div>
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1">
                <p className="font-mono-code font-semibold text-slate-900 dark:text-slate-100" dir="ltr">
                  tools/skill-router.mjs & .mcp/
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  جسر التحميل عند الطلب + prompts + سكربت التثبيت والتحقق
                </p>
              </div>
            </div>

            {inspectedEntry && (
              <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <label
                      htmlFor="zip-file-inspector"
                      className="font-semibold text-slate-700 dark:text-slate-300"
                    >
                      معاينة ملف من داخل الـ ZIP:
                    </label>
                    <select
                      id="zip-file-inspector"
                      value={inspectedEntry.path}
                      onChange={(e) => setInspectPath(e.target.value)}
                      dir="ltr"
                      className="max-w-[300px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs font-mono-code text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
                    >
                      {packageReport.entries.map((entry) => (
                        <option key={entry.path} value={entry.path}>
                          {entry.path}
                        </option>
                      ))}
                    </select>
                  </div>
                  {inspectedChecksum && (
                    <span className="text-xs text-slate-500 dark:text-slate-400 font-mono-code tabular-nums" dir="ltr">
                      CRC32: {inspectedChecksum.crc32} · {inspectedChecksum.bytes} B
                    </span>
                  )}
                </div>
                <pre
                  dir="ltr"
                  className="max-h-[220px] overflow-auto rounded-lg bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 p-3.5 text-[11px] leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
                >
                  {inspectedEntry.content.slice(0, 6000)}
                </pre>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
