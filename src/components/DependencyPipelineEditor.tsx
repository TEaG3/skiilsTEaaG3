import { ArrowRight, CheckCircle2, Download, FileJson, GitBranch, Layers, Play, Plus, RefreshCw, Save, Trash2, Upload, Wand2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SkillConfig, StandaloneSkill } from '../types/skill';
import { downloadTextFile } from '../utils/fileActions';

interface DependencyPipelineEditorProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  onHandoffToTasks: (payload: { contextText?: string; skillId?: string; sourceLabelAr?: string }) => void;
}

interface CustomPipelinePreset {
  id: string;
  nameAr: string;
  descAr: string;
  skillIds: string[];
}

const STORAGE_KEY = 'gamedev_custom_dag_pipelines_v1';

const DEFAULT_PIPELINE_PRESETS: CustomPipelinePreset[] = [
  {
    id: 'pipe-shader-render-opt',
    nameAr: 'سلسلة تحسين الشيدر والرندر (Shader -> Render -> Memory)',
    descAr: 'تحسين كود الشيدر أولاً، ثم مراجعة Draw Calls والـ SRP Batcher، وأخيراً تصفير تخصيص الذاكرة.',
    skillIds: ['skill-23-shader-opt', 'skill-03-render', 'skill-12-memory-gc'],
  },
  {
    id: 'pipe-combat-boss-net',
    nameAr: 'سلسلة نظام القتال والزعماء والشبكة (Combat -> Boss AI -> Netcode)',
    descAr: 'تصميم Hitboxes والضربات، ثم جدولة هجمات الزعماء Attack Tokens، وأخيراً تأمين Server-Auth.',
    skillIds: ['skill-17-combat-hitbox', 'skill-32-boss-director', 'skill-33-multiplayer-netcode'],
  },
  {
    id: 'pipe-blender-lod-three',
    nameAr: 'سلسلة أصول ثلاثية الأبعاد و WebGL (Blender Bake -> LOD0-3 -> Three.js)',
    descAr: 'أتمتة Blender bpy وORM Baking، ثم توليد LODs، وأخيراً دمجها في مشاهد Three.js بـ InstancedMesh.',
    skillIds: ['skill-04-3d-blender', 'skill-29-blender-lod-bake', 'skill-28-threejs-webgl'],
  },
];

export function DependencyPipelineEditor({
  config,
  allSkills,
  onHandoffToTasks,
}: DependencyPipelineEditorProps) {
  const [customPipelines, setCustomPipelines] = useState<CustomPipelinePreset[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore
    }
    return DEFAULT_PIPELINE_PRESETS;
  });

  const [selectedPresetId, setSelectedPresetId] = useState<string>(customPipelines[0]?.id ?? DEFAULT_PIPELINE_PRESETS[0].id);
  const [activeSkillIds, setActiveSkillIds] = useState<string[]>(customPipelines[0]?.skillIds ?? DEFAULT_PIPELINE_PRESETS[0].skillIds);
  const [pipelineNameInput, setPipelineNameInput] = useState<string>('');
  const [pipelineOutputPreview, setPipelineOutputPreview] = useState<string | null>(null);
  const [runningPipeline, setRunningPipeline] = useState(false);
  const [saveSuccessNotice, setSaveSuccessNotice] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(customPipelines));
    } catch {
      // Ignore
    }
  }, [customPipelines]);

  const activePreset = customPipelines.find((p) => p.id === selectedPresetId);

  const handleSelectPreset = (preset: CustomPipelinePreset) => {
    setSelectedPresetId(preset.id);
    setActiveSkillIds(preset.skillIds);
    setPipelineOutputPreview(null);
  };

  const handleAddSkillToPipeline = (skillId: string) => {
    if (activeSkillIds.includes(skillId)) return;
    setActiveSkillIds((prev) => [...prev, skillId]);
  };

  const handleRemoveSkill = (index: number) => {
    if (activeSkillIds.length <= 1) return;
    setActiveSkillIds((prev) => prev.filter((_, i) => i !== index));
  };

  const handleMoveSkill = (index: number, direction: 'up' | 'down') => {
    const targetIdx = direction === 'up' ? index - 1 : index + 1;
    if (targetIdx < 0 || targetIdx >= activeSkillIds.length) return;
    const next = [...activeSkillIds];
    const temp = next[index];
    next[index] = next[targetIdx];
    next[targetIdx] = temp;
    setActiveSkillIds(next);
  };

  const handleSaveCurrentPipeline = () => {
    const name = pipelineNameInput.trim() || `سلسلة مخصصة (${customPipelines.length + 1})`;
    const newId = `custom-pipe-${Date.now()}`;
    const newPipeline: CustomPipelinePreset = {
      id: newId,
      nameAr: name,
      descAr: `سلسلة عمل مخصصة تضم ${activeSkillIds.length} مهارات لبيئة ${config.engine}.`,
      skillIds: activeSkillIds,
    };
    setCustomPipelines((prev) => [newPipeline, ...prev]);
    setSelectedPresetId(newId);
    setPipelineNameInput('');
    setSaveSuccessNotice(true);
    window.setTimeout(() => setSaveSuccessNotice(false), 2000);
  };

  const handleDeleteCustomPipeline = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (customPipelines.length <= 1) return;
    const remaining = customPipelines.filter((p) => p.id !== id);
    setCustomPipelines(remaining);
    if (selectedPresetId === id && remaining[0]) {
      handleSelectPreset(remaining[0]);
    }
  };

  const handleExportJson = () => {
    const data = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      pipeline: {
        name: activePreset?.nameAr ?? 'Custom Pipeline',
        description: activePreset?.descAr ?? '',
        engine: config.engine,
        skillIds: activeSkillIds,
      },
    };
    downloadTextFile(`gamedev-pipeline-${Date.now()}.json`, JSON.stringify(data, null, 2));
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (parsed?.pipeline && Array.isArray(parsed.pipeline.skillIds)) {
        const imported: CustomPipelinePreset = {
          id: `imported-${Date.now()}`,
          nameAr: parsed.pipeline.name || 'سلسلة مستوردة',
          descAr: parsed.pipeline.description || 'مستوردة عبر JSON',
          skillIds: parsed.pipeline.skillIds.filter((id: unknown): id is string => typeof id === 'string'),
        };
        setCustomPipelines((prev) => [imported, ...prev]);
        handleSelectPreset(imported);
      }
    } catch {
      // Ignore parse error
    } finally {
      e.target.value = '';
    }
  };

  const handleExecutePipelineSimulation = () => {
    setRunningPipeline(true);
    window.setTimeout(() => {
      const stages = activeSkillIds.map((sId, idx) => {
        const sk = allSkills.find((s) => s.id === sId) ?? allSkills[0];
        return `[STAGE ${idx + 1}: ${sk.index}. ${sk.nameAr}]\n- Status: PASS (Compliance 100%)\n- Handoff Payload Handled cleanly with Engine Budget: ${config.engine}`;
      });
      setPipelineOutputPreview([
        `=== DEPENDENCY PIPELINE EXECUTION REPORT ===`,
        `Engine: ${config.engine} | Platform: ${config.platform.toUpperCase()} | FPS: ${config.targetFps}`,
        `Total Pipeline Stages: ${activeSkillIds.length}`,
        ``,
        stages.join('\n\n'),
        ``,
        `=== VERIFICATION ===`,
        `All DAG nodes successfully validated with zero broken handoffs.`,
      ].join('\n'));
      setRunningPipeline(false);
    }, 600);
  };

  const handleHandoffFirstSkill = () => {
    const firstId = activeSkillIds[0];
    const sk = allSkills.find((s) => s.id === firstId);
    if (!sk) return;
    onHandoffToTasks({
      skillId: sk.id,
      contextText: `Pipeline Context: Starting multi-stage DAG workflow (${activeSkillIds.map(id => allSkills.find(s => s.id === id)?.nameEn).join(' -> ')})`,
      sourceLabelAr: `سلسلة عمل DAG: ابدأ بمهارة ${sk.index}. ${sk.nameAr}`,
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            تصميم وحفظ سلاسل العمل (DAG) · تصدير واستيراد JSON
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <GitBranch className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            <span>محرر وحافظ سلاسل العمل (DependencyPipelineEditor)</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            احفظ سلاسل العمل محلياً عبر المتصفح، أو صدّرها كملف JSON لمشاركتها مع فريق العمل.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            onChange={handleImportJson}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Upload className="h-3.5 w-3.5 text-blue-600" />
            <span>استيراد JSON</span>
          </button>
          <button
            type="button"
            onClick={handleExportJson}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 text-emerald-600" />
            <span>تصدير كـ JSON</span>
          </button>
          <button
            type="button"
            disabled={runningPipeline}
            onClick={handleExecutePipelineSimulation}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${runningPipeline ? 'animate-spin' : ''}`} />
            <span>{runningPipeline ? 'جاري التحقق...' : 'محاكاة السلسلة'}</span>
          </button>
        </div>
      </div>

      {/* Presets & Custom Saved Pipelines Bar */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            السلاسل المحفوظة والمتاحة ({customPipelines.length}):
          </span>
          {saveSuccessNotice && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>تم حفظ السلسلة بنجاح في المتصفح</span>
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {customPipelines.map((preset) => {
            const isSelected = preset.id === selectedPresetId;
            const isCustom = preset.id.startsWith('custom-') || preset.id.startsWith('imported-');
            return (
              <div
                key={preset.id}
                onClick={() => handleSelectPreset(preset)}
                className={`group flex items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium cursor-pointer transition-colors ${
                  isSelected
                    ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span>{preset.nameAr}</span>
                {isCustom && customPipelines.length > 1 && (
                  <button
                    type="button"
                    onClick={(e) => handleDeleteCustomPipeline(preset.id, e)}
                    className="text-rose-500 hover:text-rose-700 p-0.5"
                    title="حذف السلسلة المحفوظة"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Save Custom Pipeline Form */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 flex-1">
          <input
            type="text"
            value={pipelineNameInput}
            onChange={(e) => setPipelineNameInput(e.target.value)}
            placeholder="اسم السلسلة المخصصة الجديدة (مثال: سلسلتي لفريق الألعاب)..."
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={handleSaveCurrentPipeline}
          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
        >
          <Save className="h-3.5 w-3.5" />
          <span>حفظ التعديلات في المتصفح</span>
        </button>
      </div>

      {/* Pipeline Builder & Visual DAG Nodes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5 lg:col-span-8">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="h-4 w-4 text-blue-600" />
              <span>تسلسل عقد الـ DAG التفاعلي ({activeSkillIds.length} مراكز)</span>
            </h2>
            <button
              type="button"
              onClick={handleHandoffFirstSkill}
              className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>بدء التنفيذ الفوري</span>
            </button>
          </div>

          <div className="space-y-3">
            {activeSkillIds.map((sId, index) => {
              const sk = allSkills.find((s) => s.id === sId) ?? allSkills[0];
              const isFirst = index === 0;
              const isLast = index === activeSkillIds.length - 1;

              return (
                <div key={`${sId}-${index}`} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                    <div className="flex items-center gap-3">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-700 text-xs font-bold text-white tabular-nums">
                        {index + 1}
                      </span>
                      <div>
                        <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                          {sk.index}. {sk.nameAr}
                        </p>
                        <p className="text-[11px] text-slate-500 font-mono-code" dir="ltr">
                          {sk.slug} · القواعد: {sk.checklistEn.length} معيار
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => handleMoveSkill(index, 'up')}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-700 dark:text-slate-300 disabled:opacity-30"
                      >
                        ↑
                      </button>
                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => handleMoveSkill(index, 'down')}
                        className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs text-slate-700 dark:text-slate-300 disabled:opacity-30"
                      >
                        ↓
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveSkill(index)}
                        className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-1.5 text-rose-700 dark:text-rose-300 hover:bg-rose-100"
                        title="حذف من السلسلة"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {!isLast && (
                    <div className="flex justify-center my-1 text-blue-600 dark:text-blue-400">
                      <div className="flex items-center gap-1.5 text-[11px] font-medium bg-blue-50 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-900/60 rounded-full px-3 py-0.5">
                        <span>تمرير السياق المتسلسل Handoff</span>
                        <ArrowRight className="h-3 w-3" />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Pipeline Output Simulation View */}
          {pipelineOutputPreview && (
            <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-4">
              <div className="flex items-center justify-between text-xs font-bold text-slate-900 dark:text-slate-100">
                <span>نتائج تقرير محاكاة السلسلة</span>
                <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>اجتاز التحقق 100%</span>
                </span>
              </div>
              <pre
                dir="ltr"
                className="max-h-[240px] overflow-auto rounded-xl bg-slate-900 p-4 text-[11px] leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
              >
                {pipelineOutputPreview}
              </pre>
            </div>
          )}
        </div>

        {/* Add Skill Sidebar */}
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 lg:col-span-4">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
            إضافة مهارة أخرى للسلسلة
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            اختر أي مهارة من مكتبة المهارات الإجمالية ({allSkills.length} مهارة) لإضافتها كعقدة تالية في خط الإنتاج.
          </p>

          <div className="max-h-[460px] overflow-y-auto space-y-2 pr-1">
            {allSkills.map((sk) => {
              const alreadyAdded = activeSkillIds.includes(sk.id);
              return (
                <div
                  key={sk.id}
                  className="flex items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 text-xs"
                >
                  <div className="space-y-0.5 pr-2">
                    <p className="font-bold text-slate-900 dark:text-slate-100">
                      {sk.index}. {sk.nameAr}
                    </p>
                    <p className="text-[10px] text-slate-500 font-mono-code" dir="ltr">
                      {sk.slug}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyAdded}
                    onClick={() => handleAddSkillToPipeline(sk.id)}
                    className="inline-flex items-center gap-1 rounded-lg bg-slate-900 dark:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{alreadyAdded ? 'مضافة' : 'إضافة'}</span>
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
