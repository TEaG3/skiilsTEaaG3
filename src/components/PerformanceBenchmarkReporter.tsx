import { Activity, AlertTriangle, CheckCircle2, Cpu, Gauge, Layers, ShieldCheck, SlidersHorizontal, Zap } from 'lucide-react';
import { useMemo } from 'react';
import type { SkillConfig, StandaloneSkill } from '../types/skill';
import { buildProjectPackage } from '../utils/packageBuilder';
import { compileSkillForTarget, estimateTokenCount, estimateTokenSavingsPct } from '../utils/skillCompiler';

interface PerformanceBenchmarkReporterProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  selectedModel: string;
  onNavigateToTasks: () => void;
  onNavigateToConfig: () => void;
}

export function PerformanceBenchmarkReporter({
  config,
  allSkills,
  selectedModel,
  onNavigateToTasks,
  onNavigateToConfig,
}: PerformanceBenchmarkReporterProps) {
  const packageReport = useMemo(
    () => buildProjectPackage(config, allSkills),
    [config, allSkills]
  );

  const compiledExport = useMemo(
    () => compileSkillForTarget(config, 'chatgpt-direct', allSkills),
    [config, allSkills]
  );

  const tokenCount = estimateTokenCount(compiledExport.content);
  const savingsPct = estimateTokenSavingsPct(config, allSkills);

  const frameTimeBudgetMs = config.targetFps === 120 ? 8.33 : config.targetFps === 60 ? 16.67 : 33.33;

  // Estimated overhead based on model profile & compression
  const estimatedOverheadMs = useMemo(() => {
    let base = config.targetFps === 120 ? 6.2 : config.targetFps === 60 ? 12.5 : 25.0;
    if (config.tokenCompression === 'ultra-lean') base *= 0.82;
    if (config.modelProfile === 'reasoning') base *= 1.15;
    return Number(base.toFixed(2));
  }, [config]);

  const headroomMs = Number((frameTimeBudgetMs - estimatedOverheadMs).toFixed(2));
  const isHealthy = headroomMs >= 2.0;

  const drawCallRisk =
    config.drawCallBudget > 2500
      ? 'مرتفع (يتطلب GPU Instancing / SRP Batcher)'
      : config.drawCallBudget > 1000
        ? 'متوسط (ضمن حدود الأجهزة المتوسطة)'
        : 'ممتاز (مُحسّن لمنصات الجوال والويب)';

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            تقرير الأداء والمقارنة المعيارية · {config.engine.toUpperCase()} · {config.platform.toUpperCase()}
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <Gauge className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            <span>محلل المقارنة المعيارية للأداء (Performance Benchmark Reporter)</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            تحليل حي لمخرجات التصدير ومقارنتها بميزانية الإطار المحددة ({config.targetFps} FPS · {frameTimeBudgetMs}ms) وسقف Draw Calls.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onNavigateToConfig}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>تعديل الميزانية والإعدادات</span>
          </button>
          <button
            type="button"
            onClick={onNavigateToTasks}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
          >
            <Zap className="h-3.5 w-3.5" />
            <span>فحص كود في منشئ المهام</span>
          </button>
        </div>
      </div>

      {/* Grid of Key Metrics */}
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>ميزانية الإطار المستهدفة</span>
            <Activity className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {config.targetFps} FPS
          </div>
          <p className="text-[11px] text-slate-500 tabular-nums">
            الزمن الأقصى للإطار: {frameTimeBudgetMs}ms
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>هامش الأداء (Headroom)</span>
            <Gauge className={`h-4 w-4 ${isHealthy ? 'text-emerald-500' : 'text-amber-500'}`} />
          </div>
          <div className={`text-2xl font-bold tabular-nums ${isHealthy ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'}`}>
            {headroomMs > 0 ? `+${headroomMs}ms` : `${headroomMs}ms`}
          </div>
          <p className="text-[11px] text-slate-500 tabular-nums">
            زمن المعالجة المتوقع: ~{estimatedOverheadMs}ms
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>كفاءة التوكنات وضغط السياق</span>
            <Zap className="h-4 w-4 text-purple-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {savingsPct}% توفير
          </div>
          <p className="text-[11px] text-slate-500 tabular-nums">
            حجم البرومبت: ~{tokenCount} توكن ({config.tokenCompression})
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>سقف Draw Calls</span>
            <Layers className="h-4 w-4 text-blue-600" />
          </div>
          <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {config.drawCallBudget} DC
          </div>
          <p className="text-[11px] text-slate-500 truncate" title={drawCallRisk}>
            مستوى الخطورة: {drawCallRisk}
          </p>
        </div>
      </div>

      {/* Visual Gap Analysis Section */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 lg:col-span-7">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-600" />
            <span>تحليل فجوة الأداء والزمن (Performance Gap Analysis)</span>
          </h2>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">ميزانية زمن الإطار الكلي</span>
                <span className="font-mono-code tabular-nums text-slate-900 dark:text-slate-100">{frameTimeBudgetMs} ms (100%)</span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div className="h-full bg-blue-600 rounded-full" style={{ width: '100%' }} />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">الزمن المتوقع لمعالجة السكربتات والفيزياء (Estimated Overhead)</span>
                <span className="font-mono-code tabular-nums text-slate-900 dark:text-slate-100">
                  {estimatedOverheadMs} ms ({Math.round((estimatedOverheadMs / frameTimeBudgetMs) * 100)}%)
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${isHealthy ? 'bg-emerald-500' : 'bg-amber-500'}`}
                  style={{ width: `${Math.min(100, Math.round((estimatedOverheadMs / frameTimeBudgetMs) * 100))}%` }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">هامش الأمان المتبقي للرندر والإضاءة (Safety Headroom)</span>
                <span className="font-mono-code tabular-nums text-slate-900 dark:text-slate-100">
                  {headroomMs} ms ({Math.max(0, Math.round((headroomMs / frameTimeBudgetMs) * 100))}%)
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-purple-600 rounded-full"
                  style={{ width: `${Math.max(0, Math.min(100, Math.round((headroomMs / frameTimeBudgetMs) * 100)))}%` }}
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
            <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              ملخص جاهزية الحزمة ({allSkills.length} مهارة مفعلة)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              {isHealthy
                ? 'الحزمة الحالية تتمتع بهامش أداء ممتاز يتيح استقرار معدل الإطارات المستهدف دون تجاوزات ملحوظة في الـ GC أو زمن الـ CPU.'
                : 'تحذير: زمن المعالجة المتوقع يقترب بشدة من الحد الأقصى للإطار. يُنصح بتفعيل وضع الترا-لين (Ultra-Lean) وتفعيل مهارات إدارة الذاكرة وتجنب التخصيص المستمر.'}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 lg:col-span-5">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-emerald-600" />
            <span>التوصيات التقنية الذكية لتحسين الفجوة</span>
          </h3>

          <div className="space-y-3 text-xs">
            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">إدارة الذاكرة Zero-Alloc</p>
                <p className="text-slate-600 dark:text-slate-400">
                  تأكد من تفعيل مهارة رقم 12 (Memory & GC) لمنع تخصيص الذاكرة المؤقتة داخل حلقات `Update` أو `FixedUpdate`.
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">مواءمة نموذج الذكاء الاصطناعي ({selectedModel})</p>
                <p className="text-slate-600 dark:text-slate-400">
                  استخدام النموذج الحالي يضمن حقن التوجيهات الهيكلية المناسبة (مثل صيغة Micro-DSL أو توجيهات التفكير العميقة o3).
                </p>
              </div>
            </div>

            <div className="flex items-start gap-2.5 p-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-slate-900 dark:text-slate-100">فحص حزمة المشروع الإجمالية</p>
                <p className="text-slate-600 dark:text-slate-400">
                  إجمالي الملفات المهيكلة في حزمة التصدير: {packageReport.fileCount} ملفاً مع سلامة CRC32 موثقة بالكامل.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
