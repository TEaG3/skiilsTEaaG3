import { AlertTriangle, CheckCircle2, Download, RotateCcw, Upload, XCircle } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { SKILL_MODULES } from '../data/skillModules';
import { sanitizeSkillConfig } from '../hooks/useSkillWorkspace';
import type {
  EngineTarget,
  ModelProfileId,
  OutputLanguage,
  PlatformTarget,
  SkillConfig,
  StandaloneSkill,
  StrictnessMode,
  TokenCompressionMode,
} from '../types/skill';
import { downloadBlobFile } from '../utils/fileActions';
import { estimateTokenSavingsPct } from '../utils/skillCompiler';
import { analyzeSkillConfig } from '../utils/skillDiagnostics';

interface SkillConfiguratorProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  onChange: (next: SkillConfig) => void;
  onRemoveHardenedRule?: (skillId: string, ruleIndex: number) => void;
  onReset: () => void;
  onGoToExport: () => void;
  onGoToLab: () => void;
}

const ENGINES: { id: EngineTarget; label: string; sub: string }[] = [
  { id: 'universal', label: 'شامل لكل المحركات', sub: 'Unity · Unreal · Godot · Three.js · Blender' },
  { id: 'unity', label: 'Unity 6 / LTS', sub: 'C# · URP/HDRP · Burst' },
  { id: 'unreal', label: 'Unreal Engine 5', sub: 'C++ · Blueprints · Lumen' },
  { id: 'godot', label: 'Godot 4.x', sub: 'GDScript 2.0 · C# · MultiMesh' },
  { id: 'threejs', label: 'Three.js / WebGL', sub: 'TypeScript · GLSL · InstancedMesh' },
  { id: 'blender', label: 'Blender 4.x Pipeline', sub: 'Python bpy · PBR · glTF/FBX' },
];

const STRICTNESS_OPTIONS: { id: StrictnessMode; label: string; desc: string }[] = [
  {
    id: 'zero-waste',
    label: 'صارم لمنع الهدر (موصى به)',
    desc: 'يمنع المقدمات الإنشائية، يفرض Diff-First، ويختصر الرد إلى التشخيص والخطة والكود والتحقق.',
  },
  {
    id: 'balanced',
    label: 'متوازن للتطوير اليومي',
    desc: 'يوازن بين الشرح الهندسي المختصر وسرعة تسليم الأكواد وحلول الرسوميات.',
  },
  {
    id: 'aaa-studio',
    label: 'معايير إنتاج الاستوديو',
    desc: 'يضيف رقابة مشددة على ميزانية الذاكرة، تسمية الأصول، وتدرج الجودة.',
  },
];

const PLATFORMS: { id: PlatformTarget; label: string; defaultDrawCalls: number }[] = [
  { id: 'mobile', label: 'موبايل (iOS / Android)', defaultDrawCalls: 120 },
  { id: 'webgl', label: 'متصفح (WebGL / WebGPU)', defaultDrawCalls: 180 },
  { id: 'pc-console', label: 'حاسب ومنصات (PC / Console)', defaultDrawCalls: 1200 },
];

const LANGUAGES: { id: OutputLanguage; label: string }[] = [
  { id: 'en-canonical', label: 'إنجليزي قياسي (أعلى دقة للنماذج)' },
  { id: 'bilingual', label: 'ثنائي اللغة (إنجليزي + عربي)' },
  { id: 'ar-only', label: 'عربي بالكامل' },
];

const MODEL_PROFILES: { id: ModelProfileId; label: string; desc: string }[] = [
  {
    id: 'universal',
    label: 'شامل متوازن (GPT-4o/5 · Claude · Gemini)',
    desc: 'صياغة قياسية واضحة تناسب معظم النماذج السحابية وبرامج البرمجة.',
  },
  {
    id: 'reasoning',
    label: 'نماذج التفكير (o3/o4 · DeepSeek R1 · Thinking)',
    desc: 'قيود صلبة وعقد مخرجات محدد بدون أمثلة مطولة قد تشتت سلاسل التفكير.',
  },
  {
    id: 'coding-ide',
    label: 'محررات البرمجة والوكلاء (Cursor · Aider · Continue · Junie)',
    desc: 'مهيأ للتعديل الجزئي المباشر والبحث السريع داخل المستودعات الكبيرة.',
  },
  {
    id: 'compact-local',
    label: 'النماذج المحلية والخفيفة (Ollama · Qwen · Llama · Flash-Lite)',
    desc: 'لغة DSL فائقة الاختصار تحافظ على القواعد ضمن سياق محدود وتوفر ~70% من التوكنات.',
  },
];

const COMPRESSION_MODES: { id: TokenCompressionMode; label: string; desc: string }[] = [
  {
    id: 'standard',
    label: 'قياسي كامل',
    desc: 'تفصيل كامل للقواعد والأمثلة المرجعية وأكبر وضوح لغوي.',
  },
  {
    id: 'compact',
    label: 'مضغوط متوازن (موصى به)',
    desc: 'يحذف الحشو والتكرار مع حفظ جميع القواعد والخوارزميات ويوفر ~35–45% من التوكنات.',
  },
  {
    id: 'ultra-lean',
    label: 'توفير أقصى (Micro-DSL)',
    desc: 'أقل استهلاك ممكن للتوكنات في المدخلات والمخرجات للنماذج المحلية والجلسات الطويلة.',
  },
];

export function SkillConfigurator({
  config,
  allSkills,
  onChange,
  onRemoveHardenedRule,
  onReset,
  onGoToExport,
  onGoToLab,
}: SkillConfiguratorProps) {
  const diagnostics = useMemo(
    () => analyzeSkillConfig(config, allSkills),
    [config, allSkills]
  );

  const tokenSavingsPct = useMemo(
    () => estimateTokenSavingsPct(config, allSkills),
    [config, allSkills]
  );

  const toggleModule = (id: string) => {
    const exists = config.enabledModuleIds.includes(id);
    const nextIds = exists
      ? config.enabledModuleIds.filter((item) => item !== id)
      : [...config.enabledModuleIds, id];
    if (nextIds.length === 0) return;
    onChange({ ...config, enabledModuleIds: nextIds });
  };

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importStatus, setImportStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const handlePlatformChange = (platform: PlatformTarget) => {
    const found = PLATFORMS.find((p) => p.id === platform);
    onChange({
      ...config,
      platform,
      drawCallBudget: found ? found.defaultDrawCalls : config.drawCallBudget,
    });
  };

  const handleExportProfile = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    downloadBlobFile(`gamedev-skill-profile-${config.engine}.json`, blob);
  };

  const handleImportProfile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const sanitized = sanitizeSkillConfig(parsed);
      if (!sanitized || !parsed || typeof parsed !== 'object' || !Array.isArray(parsed.enabledModuleIds)) {
        setImportStatus({
          type: 'error',
          message: 'ملف الإعدادات لا يحتوي على بنية صالحة لمهارة الألعاب.',
        });
        return;
      }
      onChange(sanitized);
      setImportStatus({
        type: 'success',
        message: `تم استيراد ملف الإعدادات (${file.name}) وتطبيقه بعد التحقق من القيم.`,
      });
    } catch {
      setImportStatus({
        type: 'error',
        message: 'تعذر قراءة الملف: تأكد من أنه ملف JSON سليم وغير تالف.',
      });
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            البناء والتخصيص · جميع برامج الذكاء الصناعي
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 sm:text-3xl">
            ضبط المهارة الشاملة وميزانية الأداء
          </h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            اضبط بيئة مشروعك وميزانية الإطارات والأمثلة المرجعية، وتأكد من خلو الإعدادات من التعارضات
            عبر مدقق كفاءة المهارة قبل التصدير.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleImportProfile}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>استيراد JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportProfile}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Download className="h-3.5 w-3.5" />
            <span>نسخة احتياطية</span>
          </button>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>استعادة الافتراضي</span>
          </button>
          <button
            type="button"
            onClick={onGoToExport}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            التصدير والـ ZIP
          </button>
          <button
            type="button"
            onClick={onGoToLab}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            فحص ChatGPT
          </button>
        </div>
      </div>

      {importStatus && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
            importStatus.type === 'success'
              ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
              : 'border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/30 text-rose-900 dark:text-rose-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {importStatus.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            ) : (
              <XCircle className="h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
            )}
            <span>{importStatus.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setImportStatus(null)}
            className="font-semibold hover:underline whitespace-nowrap shrink-0"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* Live Diagnostics Strip */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3">
        <div className="flex items-baseline justify-between">
          <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            فحص كفاءة المهارة واكتشاف التعارضات
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">يتحدث تلقائياً مع أي تغيير</span>
        </div>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {diagnostics.map((d) => (
            <div
              key={d.id}
              className="flex items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3"
            >
              {d.status === 'pass' ? (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
              ) : (
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  {d.titleAr}
                </p>
                <p className="text-xs text-slate-600 dark:text-slate-400">{d.detailAr}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Engine & Strictness Grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              01. المحرك المستهدف
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              يضيف قواعد الصياغة والأداء الخاصة بالمحرك
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {ENGINES.map((eng) => {
              const selected = config.engine === eng.id;
              return (
                <button
                  key={eng.id}
                  type="button"
                  onClick={() => onChange({ ...config, engine: eng.id })}
                  className={`flex flex-col items-start rounded-xl border p-4 text-right transition-colors ${
                    selected
                      ? 'border-blue-700 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {eng.label}
                  </span>
                  <span
                    className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-code"
                    dir="ltr"
                  >
                    {eng.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5">
          <div className="flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              02. مستوى الانضباط
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              التحكم بحجم الرد ومنع الحشو
            </span>
          </div>
          <div className="space-y-3">
            {STRICTNESS_OPTIONS.map((opt) => {
              const selected = config.strictness === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChange({ ...config, strictness: opt.id })}
                  className={`flex w-full flex-col items-start rounded-xl border p-4 text-right transition-colors ${
                    selected
                      ? 'border-blue-700 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {opt.label}
                  </span>
                  <span className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {opt.desc}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Budgets & Output Controls */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6">
        <div className="mb-5 flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            03. ميزانية الريندر ولغة المهارة
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            تُحقن كحدود صارمة يلتزم بها الذكاء الصناعي عند اقتراح الشيدر والمشاهد
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              المنصة المستهدفة
            </label>
            <div className="flex flex-col gap-1.5">
              {PLATFORMS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => handlePlatformChange(p.id)}
                  className={`rounded-lg border px-3 py-2 text-right text-xs font-medium transition-colors ${
                    config.platform === p.id
                      ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              الإطارات المستهدفة (FPS)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([30, 60, 120] as const).map((fps) => (
                <button
                  key={fps}
                  type="button"
                  onClick={() => onChange({ ...config, targetFps: fps })}
                  className={`rounded-lg border py-2.5 text-center text-xs font-semibold tabular-nums transition-colors ${
                    config.targetFps === fps
                      ? 'border-blue-700 bg-blue-700 text-white'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {fps} FPS
                </button>
              ))}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              ميزانية الإطار: {config.targetFps === 120 ? '8.33ms' : config.targetFps === 60 ? '16.67ms' : '33.33ms'}
            </p>
          </div>

          <div className="space-y-2">
            <label
              htmlFor="draw-call-budget"
              className="block text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              الحد الأقصى لـ Draw Calls
            </label>
            <input
              id="draw-call-budget"
              type="number"
              min={30}
              max={5000}
              step={10}
              value={config.drawCallBudget}
              onChange={(e) =>
                onChange({
                  ...config,
                  drawCallBudget: Math.max(30, Number(e.target.value) || 120),
                })
              }
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-sm font-medium text-slate-900 dark:text-slate-100 tabular-nums focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
            />
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يُستخدم لتحذير النموذج عند كسر Batching
            </p>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
              لغة نص المهارة
            </label>
            <div className="flex flex-col gap-1.5">
              {LANGUAGES.map((lang) => (
                <button
                  key={lang.id}
                  type="button"
                  onClick={() => onChange({ ...config, language: lang.id })}
                  className={`rounded-lg border px-3 py-2 text-right text-xs font-medium transition-colors ${
                    config.language === lang.id
                      ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 text-blue-900 dark:text-blue-200'
                      : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-6 border-t border-slate-100 dark:border-slate-800 pt-5">
          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={config.diffFirstOnly}
              onChange={(e) => onChange({ ...config, diffFirstOnly: e.target.checked })}
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-700"
            />
            <span>تفعيل وضع التعديل الجزئي فقط (Diff-First)</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={config.includeEngineConventions}
              onChange={(e) =>
                onChange({ ...config, includeEngineConventions: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-700"
            />
            <span>تضمين قواعد المحرك التفصيلية (API & Lifecycles)</span>
          </label>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={config.includeFewShotExamples}
              onChange={(e) =>
                onChange({ ...config, includeFewShotExamples: e.target.checked })
              }
              className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 text-blue-700 focus:ring-blue-700"
            />
            <span>حقن أمثلة مرجعية (Few-Shot Good/Bad) لرفع التزام ChatGPT</span>
          </label>
        </div>
      </section>

      {/* Model Compatibility & Token Compression */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            04. توافق الموديلات وضغط استهلاك التوكنات
          </h2>
          <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
            {tokenSavingsPct > 0
              ? `توفير حالي: ~${tokenSavingsPct}% من التوكنات مقارنة بالوضع القياسي`
              : 'الوضع القياسي الكامل (بدون ضغط)'}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="space-y-2.5 lg:col-span-7">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              ملف الموديل المستهدف
            </p>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {MODEL_PROFILES.map((profile) => {
                const selected = config.modelProfile === profile.id;
                return (
                  <button
                    key={profile.id}
                    type="button"
                    onClick={() => onChange({ ...config, modelProfile: profile.id })}
                    className={`flex flex-col items-start rounded-xl border p-3.5 text-right transition-colors ${
                      selected
                        ? 'border-blue-700 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {profile.label}
                    </span>
                    <span className="mt-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {profile.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 lg:col-span-5">
            <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
              مستوى ضغط التوكنات
            </p>
            <div className="space-y-2">
              {COMPRESSION_MODES.map((mode) => {
                const selected = config.tokenCompression === mode.id;
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onChange({ ...config, tokenCompression: mode.id })}
                    className={`flex w-full flex-col items-start rounded-xl border p-3 text-right transition-colors ${
                      selected
                        ? 'border-blue-700 dark:border-blue-500 bg-blue-50/50 dark:bg-blue-950/30'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {mode.label}
                    </span>
                    <span className="mt-0.5 text-[11px] leading-relaxed text-slate-600 dark:text-slate-400">
                      {mode.desc}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Active Modules Toggle */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            05. الوحدات المفعلة داخل المهارة
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {config.enabledModuleIds.length} من {SKILL_MODULES.length} وحدات مفعلة
          </span>
        </div>

        <div className="divide-y divide-slate-200 dark:divide-slate-800 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          {SKILL_MODULES.map((mod) => {
            const active = config.enabledModuleIds.includes(mod.id);
            return (
              <div
                key={mod.id}
                className="flex flex-col gap-3 p-4 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/50 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
                    <span className="font-mono-code text-xs text-slate-400 dark:text-slate-500">
                      {mod.index}
                    </span>
                    <span>{mod.nameAr}</span>
                  </div>
                  <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {mod.summaryAr}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {mod.rules.length} قواعد · {mod.timeSavedEstimate}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => toggleModule(mod.id)}
                  className={`rounded-lg border px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'border-emerald-700 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-950/60'
                      : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {active ? 'مفعلة في المهارة' : 'تفعيل الوحدة'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* Custom Studio Rule */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-3">
        <div className="flex items-baseline justify-between">
          <label
            htmlFor="custom-studio-rule"
            className="text-base font-semibold text-slate-900 dark:text-slate-100"
          >
            06. قواعد إضافية خاصة بمشروعك (تُحدّث تلقائياً من مختبر الفحص)
          </label>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            تُحقن في نهاية المهارة المولدة
          </span>
        </div>
        <textarea
          id="custom-studio-rule"
          rows={4}
          value={config.customStudioRule}
          onChange={(e) => onChange({ ...config, customStudioRule: e.target.value })}
          placeholder="مثال: نستخدم Unity 6 URP مع New Input System فقط، ونمنع استخدام أي أصول تتجاوز 5,000 مثلث للشخصيات..."
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none"
        />

        {Object.keys(config.perSkillHardening).length > 0 && (
          <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-4">
            <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              قواعد التقسية الموجهة لكل مهارة (تُحقن في المهارة المعنية فقط لتوفير التوكن)
            </p>
            <div className="space-y-2">
              {Object.entries(config.perSkillHardening).map(([skillId, rules]) => {
                const skillObj = allSkills.find((s) => s.id === skillId);
                return (
                  <div
                    key={skillId}
                    className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-1.5"
                  >
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      {skillObj ? `${skillObj.index}. ${skillObj.nameAr}` : skillId}
                    </p>
                    {rules.map((rule, rIdx) => (
                      <div
                        key={rIdx}
                        className="flex items-center justify-between gap-2 text-[11px] text-slate-700 dark:text-slate-300"
                      >
                        <span dir="ltr" className="font-mono-code">
                          {rule}
                        </span>
                        {onRemoveHardenedRule && (
                          <button
                            type="button"
                            onClick={() => onRemoveHardenedRule(skillId, rIdx)}
                            className="text-rose-700 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
                          >
                            حذف
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
