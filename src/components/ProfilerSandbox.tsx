import { Activity, Cpu, HardDrive, Play, Zap } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { SkillConfig } from '../types/skill';

interface ProfilerSandboxProps {
  config: SkillConfig;
  sampleCode?: string;
  estimatedVramMb?: number;
  estimatedDrawCalls?: number;
}

export function ProfilerSandbox({
  config,
  sampleCode = '',
  estimatedVramMb = 320,
  estimatedDrawCalls = 420,
}: ProfilerSandboxProps) {
  const [running, setRunning] = useState(false);
  const [simulatedFps, setSimulatedFps] = useState<number>(config.targetFps);
  const [simulatedGcKb, setSimulatedGcKb] = useState<number>(0);
  const [simulatedDrawCalls, setSimulatedDrawCalls] = useState<number>(estimatedDrawCalls);
  const [simulatedVramMb, setSimulatedVramMb] = useState<number>(estimatedVramMb);
  const [optimized, setOptimized] = useState(true);

  useEffect(() => {
    const dc = optimized ? Math.round(estimatedDrawCalls * 0.5) : estimatedDrawCalls;
    const vram = optimized ? Math.round(estimatedVramMb * 0.8) : estimatedVramMb;
    setSimulatedDrawCalls(dc);
    setSimulatedVramMb(vram);
    setSimulatedGcKb(optimized ? 0 : 1650);
    setSimulatedFps(optimized ? config.targetFps : Math.max(20, config.targetFps - 25));
  }, [optimized, estimatedDrawCalls, estimatedVramMb, config.targetFps]);

  const handleRunSimulation = () => {
    setRunning(true);
    window.setTimeout(() => {
      setRunning(false);
    }, 500);
  };

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              محاكي الـ Profiler والذاكرة الافتراضي (In-Browser Profiler Sandbox)
            </h3>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            محاكاة حية تقديرية لاستهلاك الذاكرة (VRAM MB) وعدد استدعاءات الرسم (Draw Calls) بناءً على مدخلات الميزانية الحالية.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300">
            <input
              type="checkbox"
              checked={optimized}
              onChange={(e) => setOptimized(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
            />
            <span>وضع التحسين التلقائي (MPB / GPU Instancing)</span>
          </label>
          <button
            type="button"
            disabled={running}
            onClick={handleRunSimulation}
            className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-60 transition-all shadow-sm"
          >
            <Play className={`h-3.5 w-3.5 ${running ? 'animate-spin' : ''}`} />
            <span>{running ? 'جاري المحاكاة...' : 'تشغيل الاختبار'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>معدل الإطارات (FPS)</span>
            <Cpu className="h-4 w-4 text-blue-600 dark:text-blue-400" />
          </div>
          <p
            className={`text-2xl font-bold tabular-nums ${
              simulatedFps >= config.targetFps - 2
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {simulatedFps} <span className="text-xs font-normal text-slate-500">/ {config.targetFps} FPS</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>ذاكرة الخامات (VRAM MB)</span>
            <HardDrive className="h-4 w-4 text-indigo-600 dark:text-indigo-400" />
          </div>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {simulatedVramMb} <span className="text-xs font-normal text-slate-500">MB</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>استدعاءات الرسم (Draw Calls)</span>
            <Zap className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          </div>
          <p
            className={`text-2xl font-bold tabular-nums ${
              simulatedDrawCalls <= config.drawCallBudget
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {simulatedDrawCalls} <span className="text-xs font-normal text-slate-500">/ سقف {config.drawCallBudget}</span>
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
            <span>حجز ذاكرة الإطار (GC Alloc)</span>
            <Activity className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p
            className={`text-2xl font-bold tabular-nums ${
              simulatedGcKb === 0
                ? 'text-emerald-600 dark:text-emerald-400'
                : 'text-rose-600 dark:text-rose-400'
            }`}
          >
            {simulatedGcKb} <span className="text-xs font-normal text-slate-500">بايت</span>
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-4 py-3 text-xs text-slate-700 dark:text-slate-300">
        <span className="font-semibold">
          {optimized
            ? 'التقييم: الميزانية والحوسبة ضمن الحدود الآمنة للمنصة مع تفعيل التجميع (Zero-Alloc).'
            : 'تنبيه: تم رصد تجاوز محتمل في Draw Calls واستهلاك الذاكرة بدون تفعيل MaterialPropertyBlock.'}
        </span>
        <span className="font-mono tabular-nums text-slate-500">
          Engine: {config.engine.toUpperCase()} · Platform: {config.platform.toUpperCase()}
        </span>
      </div>
    </div>
  );
}
