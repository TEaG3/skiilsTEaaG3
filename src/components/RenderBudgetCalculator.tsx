import { AlertTriangle, Check, CheckCircle2, Sliders, XCircle } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { PlatformTarget, SkillConfig } from '../types/skill';
import { ProfilerSandbox } from './ProfilerSandbox';

interface RenderBudgetCalculatorProps {
  config: SkillConfig;
  onApplyBudget: (patch: Partial<SkillConfig>) => void;
}

export function RenderBudgetCalculator({
  config,
  onApplyBudget,
}: RenderBudgetCalculatorProps) {
  const [platform, setPlatform] = useState<PlatformTarget>(config.platform);
  const [targetFps, setTargetFps] = useState<30 | 60 | 120>(config.targetFps);
  const [uniqueMeshes, setUniqueMeshes] = useState(45);
  const [instancesPerMesh, setInstancesPerMesh] = useState(14);
  const [gpuInstancing, setGpuInstancing] = useState(true);
  const [materialsPerMesh, setMaterialsPerMesh] = useState(2);
  const [shadowRatioPct, setShadowRatioPct] = useState(40);
  const [avgTriangles, setAvgTriangles] = useState(3200);
  const [lodReductionPct, setLodReductionPct] = useState(45);
  const [textureSets, setTextureSets] = useState(24);
  const [textureRes, setTextureRes] = useState<512 | 1024 | 2048 | 4096>(2048);
  const [ormPacked, setOrmPacked] = useState(true);
  const [compressedTextures, setCompressedTextures] = useState(true);
  const [applied, setApplied] = useState(false);

  const metrics = useMemo(() => {
    const totalInstances = uniqueMeshes * instancesPerMesh;
    const baseDrawCalls = gpuInstancing
      ? uniqueMeshes * materialsPerMesh
      : totalInstances * materialsPerMesh;
    const shadowCasterDraws = Math.round(
      baseDrawCalls * (shadowRatioPct / 100) * 1.4
    );
    const totalDrawCalls = baseDrawCalls + shadowCasterDraws;
    const unbatchedDrawCalls =
      totalInstances * materialsPerMesh +
      Math.round(totalInstances * materialsPerMesh * (shadowRatioPct / 100) * 1.4);

    const rawSceneTris = totalInstances * avgTriangles;
    const effectiveTris = Math.round(rawSceneTris * (1 - lodReductionPct / 100));

    // Texture VRAM math (Albedo + Normal + ORM packed [3 maps] vs unpacked [5 maps])
    const mapsPerMaterialSet = ormPacked ? 3 : 5;
    const bytesPerPixel = compressedTextures ? 1.0 : 4.0; // BC7/ASTC ~1 BPP vs RGBA8 4 BPP
    const mipFactor = 1.333;
    const bytesPerTexture = textureRes * textureRes * bytesPerPixel * mipFactor;
    const totalVramMb = Math.round(
      (textureSets * mapsPerMaterialSet * bytesPerTexture) / (1024 * 1024)
    );

    const frameBudgetMs = targetFps === 120 ? 8.33 : targetFps === 60 ? 16.67 : 33.33;

    const platformDrawCap =
      platform === 'mobile' ? 160 : platform === 'webgl' ? 240 : 1400;
    const platformVramCap =
      platform === 'mobile' ? 450 : platform === 'webgl' ? 600 : 2800;
    const platformTrisCap =
      platform === 'mobile' ? 650_000 : platform === 'webgl' ? 1_200_000 : 8_000_000;

    const overBudgetCount =
      (totalDrawCalls > platformDrawCap ? 1 : 0) +
      (totalVramMb > platformVramCap ? 1 : 0) +
      (effectiveTris > platformTrisCap ? 1 : 0);

    const status: 'pass' | 'warn' | 'fail' =
      overBudgetCount === 0 ? 'pass' : overBudgetCount === 1 ? 'warn' : 'fail';

    return {
      totalInstances,
      totalDrawCalls,
      unbatchedDrawCalls,
      effectiveTris,
      totalVramMb,
      frameBudgetMs,
      platformDrawCap,
      platformVramCap,
      platformTrisCap,
      status,
    };
  }, [
    platform,
    targetFps,
    uniqueMeshes,
    instancesPerMesh,
    gpuInstancing,
    materialsPerMesh,
    shadowRatioPct,
    avgTriangles,
    lodReductionPct,
    textureSets,
    textureRes,
    ormPacked,
    compressedTextures,
  ]);

  const handleApplyToSkill = () => {
    const budgetDirective = `Calculated Scene Budget (${platform.toUpperCase()} @ ${targetFps} FPS / ${metrics.frameBudgetMs}ms): Max Draw Calls <= ${metrics.totalDrawCalls}, Texture VRAM <= ${metrics.totalVramMb} MB (${ormPacked ? 'ORM Packed' : 'Unpacked'}, ${compressedTextures ? 'ASTC/BC7' : 'RGBA'}), Target LOD Reduction >= ${lodReductionPct}%.`;
    const existingLines = config.customStudioRule
      .split('\n')
      .filter((l) => l.trim() && !l.startsWith('Calculated Scene Budget'));
    onApplyBudget({
      platform,
      targetFps,
      drawCallBudget: Math.max(60, metrics.totalDrawCalls),
      customStudioRule: [...existingLines, budgetDirective].join('\n'),
    });
    setApplied(true);
    window.setTimeout(() => setApplied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            حاسبة الأداء الثلاثي الأبعاد · Draw Calls · VRAM · LOD
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            حاسبة ميزانية الريندر والأصول ثلاثية الأبعاد
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            احسب تأثير تجميع المجسمات، ضغط قنوات ORM، ونسبة الظلال و LOD على Draw Calls والذاكرة
            الرسومية، ثم اعتمد النتائج مباشرة داخل قواعد المهارة.
          </p>
        </div>

        <button
          type="button"
          onClick={handleApplyToSkill}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
        >
          {applied ? (
            <>
              <Check className="h-3.5 w-3.5" />
              <span>تم اعتماد الميزانية في المهارة</span>
            </>
          ) : (
            <>
              <Sliders className="h-3.5 w-3.5" />
              <span>اعتماد الميزانية داخل المهارة</span>
            </>
          )}
        </button>
      </div>

      {/* Live Computed Budget KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">تقدير Draw Calls</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {metrics.totalDrawCalls.toLocaleString()}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            الحد الموصى به: {metrics.platformDrawCap.toLocaleString()} · بدون Instancing:{' '}
            {metrics.unbatchedDrawCalls.toLocaleString()}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">ذاكرة الخامات (VRAM)</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {metrics.totalVramMb} MB
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            الحد الموصى به: {metrics.platformVramCap} MB · {ormPacked ? 'ORM مدمج' : 'غير مدمج'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1">
          <p className="text-xs text-slate-500 dark:text-slate-400">المثلثات الفعلية بالإطار</p>
          <p className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums">
            {(metrics.effectiveTris / 1_000_000).toFixed(2)}M
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {metrics.totalInstances.toLocaleString()} مجسم · تقليص LOD {lodReductionPct}%
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-1.5">
          <p className="text-xs text-slate-500 dark:text-slate-400">حالة ميزانية الإطار</p>
          <div className="flex items-center gap-2">
            {metrics.status === 'pass' ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : metrics.status === 'warn' ? (
              <AlertTriangle className="h-5 w-5 text-amber-600 dark:text-amber-400 shrink-0" />
            ) : (
              <XCircle className="h-5 w-5 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span className="text-base font-bold text-slate-900 dark:text-slate-100">
              {metrics.status === 'pass'
                ? 'ضمن الميزانية'
                : metrics.status === 'warn'
                  ? 'قريب من السقف'
                  : 'تجاوز للميزانية'}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {targetFps} FPS ({metrics.frameBudgetMs}ms / frame)
          </p>
        </div>
      </div>

      {/* Controls Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            01. هندسة المشهد والـ Draw Calls والظلال
          </h2>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                المنصة
              </label>
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value as PlatformTarget)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
              >
                <option value="mobile">Mobile (iOS / Android)</option>
                <option value="webgl">WebGL / WebGPU</option>
                <option value="pc-console">PC / Console</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                الإطارات المستهدفة
              </label>
              <select
                value={targetFps}
                onChange={(e) => setTargetFps(Number(e.target.value) as 30 | 60 | 120)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 tabular-nums"
              >
                <option value={30}>30 FPS (33.33ms)</option>
                <option value={60}>60 FPS (16.67ms)</option>
                <option value={120}>120 FPS (8.33ms)</option>
              </select>
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">أنواع المجسمات الفريدة</span>
                <span className="font-semibold tabular-nums">{uniqueMeshes}</span>
              </div>
              <input
                type="range"
                min={5}
                max={300}
                value={uniqueMeshes}
                onChange={(e) => setUniqueMeshes(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">متوسط النسخ لكل مجسم</span>
                <span className="font-semibold tabular-nums">{instancesPerMesh}</span>
              </div>
              <input
                type="range"
                min={1}
                max={120}
                value={instancesPerMesh}
                onChange={(e) => setInstancesPerMesh(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">متوسط الخامات لكل مجسم</span>
                <span className="font-semibold tabular-nums">{materialsPerMesh}</span>
              </div>
              <input
                type="range"
                min={1}
                max={6}
                value={materialsPerMesh}
                onChange={(e) => setMaterialsPerMesh(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">نسبة إسقاط الظلال (Shadow Casters)</span>
                <span className="font-semibold tabular-nums">{shadowRatioPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={100}
                step={5}
                value={shadowRatioPct}
                onChange={(e) => setShadowRatioPct(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          </div>

          <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
            <input
              type="checkbox"
              checked={gpuInstancing}
              onChange={(e) => setGpuInstancing(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-blue-700"
            />
            <span>تفعيل GPU Instancing / MaterialPropertyBlock لتجميع النسخ المتكررة</span>
          </label>
        </section>

        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            02. الخامات (PBR / VRAM) ومستويات LOD
          </h2>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                دقة الخامات القياسية
              </label>
              <select
                value={textureRes}
                onChange={(e) =>
                  setTextureRes(Number(e.target.value) as 512 | 1024 | 2048 | 4096)
                }
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 tabular-nums"
              >
                <option value={512}>512 × 512</option>
                <option value={1024}>1024 × 1024 (1K)</option>
                <option value={2048}>2048 × 2048 (2K)</option>
                <option value={4096}>4096 × 4096 (4K)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                عدد مجموعات المواد
              </label>
              <input
                type="number"
                min={1}
                max={200}
                value={textureSets}
                onChange={(e) => setTextureSets(Math.max(1, Number(e.target.value) || 1))}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-4">
            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">متوسط المثلثات لكل مجسم (LOD0)</span>
                <span className="font-semibold tabular-nums">{avgTriangles.toLocaleString()}</span>
              </div>
              <input
                type="range"
                min={200}
                max={30000}
                step={200}
                value={avgTriangles}
                onChange={(e) => setAvgTriangles(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-xs">
                <span className="text-slate-700 dark:text-slate-300">نسبة التقليص عبر LOD1–LOD3 و Culling</span>
                <span className="font-semibold tabular-nums">{lodReductionPct}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={80}
                step={5}
                value={lodReductionPct}
                onChange={(e) => setLodReductionPct(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={ormPacked}
                onChange={(e) => setOrmPacked(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>دمج قنوات Occlusion/Roughness/Metallic في خريطة ORM واحدة</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={compressedTextures}
                onChange={(e) => setCompressedTextures(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700"
              />
              <span>استخدام ضغط GPU أصلي (ASTC للموبايل / BC7 للحاسب)</span>
            </label>
          </div>
        </section>
      </div>

      <ProfilerSandbox
        config={config}
        estimatedVramMb={metrics.totalVramMb}
        estimatedDrawCalls={metrics.totalDrawCalls}
      />
    </div>
  );
}
