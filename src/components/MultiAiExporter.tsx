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
  EXPORT_TARGETS,
} from '../utils/skillCompiler';

interface MultiAiExporterProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  selectedModel: string;
  onSelectModel: (model: string) => void;
  onStartChatGptLab: () => void;
  onHandoffToTasks?: (payload: { contextText?: string; targetModel?: string; sourceLabelAr?: string }) => void;
}

const FRONTIER_MODELS_FOR_EXPORT = [
  { id: 'gpt-astra-6', name: '1. GPT-6 Astra (Agents & Computer Use)' },
  { id: 'claude-sonnet-5', name: '2. Claude Sonnet 5 (Reasoning & Code)' },
  { id: 'gemini-3-pro', name: '3. Gemini 3 Pro (Multimodal & Massive Context)' },
  { id: 'gpt-56-sol', name: '4. GPT-5.6 Sol (Frontier Flagship)' },
  { id: 'grok-45', name: '5. Grok 4.5 (Best Value Frontier)' },
  { id: 'deepseek-v4-pro', name: '6. DeepSeek V4 Pro (Open-Weight Logic)' },
  { id: 'gpt-56-Luna', name: '7. GPT-5.6 Luna (Cheapest Frontier)' },
  { id: 'claude-haiku-45', name: '8. Claude Haiku 4.5 (Economy Anthropic)' },
  { id: 'gemini-35-flash', name: '9. Gemini 3.5 Flash (Fast & Lean)' },
  { id: 'gpt-image-flare', name: '10. GPT Image 2.5 Flare (Image & Vision)' },
  { id: 'nano-banana-pro', name: '11. Nano Banana Pro (Image Alternative)' },
  { id: 'deepseek-v4-flash', name: '12. DeepSeek V4 Flash (High-Volume Cheap)' },
  { id: 'claude-sonnet-46', name: '13. Claude Sonnet 4.6 (Stable & Proven)' },
  { id: 'grok-4-fast', name: '14. Grok 4 Fast (Ultra-Fast)' },
  { id: 'gemini-31-flash-lite', name: '15. Gemini 3.1 Flash Lite (Cheapest Gemini)' },
  { id: 'claude-fable-51', name: '16. Claude Fable 5.1 (Advanced Reasoning)' },
  { id: 'claude-opus-5', name: '17. Claude Opus 5 (Flagship Writing & Code)' },
  { id: 'gemini-31-pro', name: '18. Gemini 3.1 Pro (Benchmark Leader)' },
  { id: 'grok-46', name: '19. Grok 4.6 (Affordable Flagship)' },
  { id: 'gemini-38-flash', name: '20. Gemini 3.8 Flash (Latest Fast)' },
];

export function MultiAiExporter({
  config,
  allSkills,
  selectedModel,
  onSelectModel,
  onStartChatGptLab,
  onHandoffToTasks,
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

  const compiledBase = useMemo(
    () => compileSkillForTarget(config, activeTarget, allSkills),
    [config, activeTarget, allSkills]
  );

  const modelHeaderNotice = useMemo(() => {
    return [
      `=== TARGET MODEL INJECTION: ${selectedModel.toUpperCase()} ===`,
      selectedModel.includes('astra') || selectedModel.includes('sol')
        ? 'INSTRUCTION: Enforce strict agentic tool-use, autonomous file patching, and zero-fluff diagnostics.'
        : selectedModel.includes('sonnet') || selectedModel.includes('opus') || selectedModel.includes('fable')
          ? 'INSTRUCTION: Enforce maximum code readability, functional decoupling, and rigorous semantic analysis.'
          : selectedModel.includes('gemini')
            ? 'INSTRUCTION: Leverage full multimodal context window, spatial hierarchy, and structured handoff state.'
            : selectedModel.includes('deepseek')
              ? 'INSTRUCTION: Execute rigorous mathematical performance reasoning and zero-allocation math optimization.'
              : 'INSTRUCTION: Maintain strict zero-waste protocol, diff-first patching, and budget verification.',
      `---`,
      ``,
    ].join('\n');
  }, [selectedModel]);

  const compiled = useMemo(() => {
    return {
      ...compiledBase,
      content: modelHeaderNotice + compiledBase.content,
    };
  }, [compiledBase, modelHeaderNotice]);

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

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-3 py-1.5">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">النموذج:</span>
            <select
              value={selectedModel}
              onChange={(e) => onSelectModel(e.target.value)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:outline-none"
            >
              {FRONTIER_MODELS_FOR_EXPORT.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          {onHandoffToTasks && (
            <button
              type="button"
              onClick={() =>
                onHandoffToTasks({
                  contextText: compiled.content,
                  targetModel: selectedModel,
                  sourceLabelAr: `تصدير متعدد لنموذج ${selectedModel}`,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 bg-blue-50 dark:bg-blue-950/40 px-3.5 py-2 text-xs font-semibold text-blue-900 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950 whitespace-nowrap shrink-0"
            >
              <span>تمرير التصدير لمنشئ المهام</span>
            </button>
          )}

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
                  {target.description}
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
