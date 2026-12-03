import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldPlus,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CHATGPT_BENCHMARKS } from '../data/chatgptBenchmarks';
import type { SkillConfig, StandaloneSkill, TaskHandoffPayload } from '../types/skill';
import { copyTextToClipboard } from '../utils/fileActions';
import { auditChatGPTResponse } from '../utils/responseAuditor';
import { compileSkillForTarget, compileStandaloneSkill } from '../utils/skillCompiler';

interface ChatGptLabProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  handoffPayload?: TaskHandoffPayload | null;
  onHardenSkill: (rules: string[]) => void;
}

const STORAGE_KEY = 'gamedev_skill_chatgpt_checklist_v1';

export function ChatGptLab({
  config,
  allSkills,
  handoffPayload,
  onHardenSkill,
}: ChatGptLabProps) {
  const [selectedTestId, setSelectedTestId] = useState(CHATGPT_BENCHMARKS[0].id);
  const [selectedSkillId, setSelectedSkillId] = useState<string>('master');
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedCorrection, setCopiedCorrection] = useState(false);
  const [hardenedSuccess, setHardenedSuccess] = useState(false);
  const [pastedResponse, setPastedResponse] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);
  const [simModel, setSimModel] = useState<string | null>(null);
  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);

  const [checkedMap, setCheckedMap] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(checkedMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [checkedMap]);

  // Apply incoming handoff from SkillsLibrary or TaskLauncher
  useEffect(() => {
    if (!handoffPayload) return;
    if (handoffPayload.skillId) {
      if (
        handoffPayload.skillId === 'master' ||
        allSkills.some((s) => s.id === handoffPayload.skillId)
      ) {
        setSelectedSkillId(handoffPayload.skillId);
      }
    }
    if (handoffPayload.pastedResponse !== undefined) {
      setPastedResponse(handoffPayload.pastedResponse);
    }
    if (handoffPayload.sourceLabelAr) {
      setHandoffBanner(handoffPayload.sourceLabelAr);
    }
    setSimError(null);
  }, [handoffPayload, allSkills]);

  // Reset if a custom skill is deleted while selected
  useEffect(() => {
    if (
      selectedSkillId !== 'master' &&
      !allSkills.some((s) => s.id === selectedSkillId)
    ) {
      setSelectedSkillId('master');
    }
  }, [allSkills, selectedSkillId]);

  const activeTest = useMemo(
    () => CHATGPT_BENCHMARKS.find((t) => t.id === selectedTestId) ?? CHATGPT_BENCHMARKS[0],
    [selectedTestId]
  );

  const activationPrompt = useMemo(() => {
    if (selectedSkillId === 'master') {
      return compileSkillForTarget(config, 'chatgpt-direct', allSkills).content;
    }
    const chosen = allSkills.find((s) => s.id === selectedSkillId);
    if (!chosen) {
      return compileSkillForTarget(config, 'chatgpt-direct', allSkills).content;
    }
    return compileStandaloneSkill(chosen, config, 'chatgpt-prompt').content;
  }, [config, allSkills, selectedSkillId]);

  const liveSimulationInstruction = useMemo(() => {
    if (selectedSkillId === 'master') {
      return [
        compileSkillForTarget(config, 'universal-skill-md', allSkills).content,
        '',
        'Execute the user benchmark task immediately following Diagnosis -> Plan (max 3 bullets) -> Minimal Implementation -> Verification Step. Do NOT ask for confirmation or say Skill Active.',
      ].join('\n');
    }
    const chosen = allSkills.find((s) => s.id === selectedSkillId);
    if (!chosen) {
      return compileSkillForTarget(config, 'universal-skill-md', allSkills).content;
    }
    return compileStandaloneSkill(chosen, config, 'chatgpt-prompt', {
      executionOnly: true,
    }).content;
  }, [config, allSkills, selectedSkillId]);

  const auditReport = useMemo(() => {
    if (!pastedResponse.trim()) return null;
    return auditChatGPTResponse(pastedResponse, activeTest);
  }, [pastedResponse, activeTest]);

  const toggleCheckItem = (testId: string, itemId: string) => {
    const key = `${testId}:${itemId}`;
    setCheckedMap((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const getTestProgress = (testId: string, total: number) => {
    let count = 0;
    for (let i = 1; i <= total; i++) {
      if (checkedMap[`${testId}:c${i}`]) count++;
    }
    return count;
  };

  const totalPassedCriteria = CHATGPT_BENCHMARKS.reduce(
    (acc, test) =>
      acc +
      test.checklist.filter((item) => checkedMap[`${test.id}:${item.id}`]).length,
    0
  );
  const totalCriteria = CHATGPT_BENCHMARKS.reduce(
    (acc, test) => acc + test.checklist.length,
    0
  );

  const handleCopySkill = async () => {
    const ok = await copyTextToClipboard(activationPrompt);
    if (!ok) return;
    setCopiedSkill(true);
    window.setTimeout(() => setCopiedSkill(false), 1800);
  };

  const handleCopyPrompt = async () => {
    const ok = await copyTextToClipboard(activeTest.promptForChatGPT);
    if (!ok) return;
    setCopiedPrompt(true);
    window.setTimeout(() => setCopiedPrompt(false), 1800);
  };

  const handleCopyCorrection = async () => {
    if (!auditReport?.combinedFollowUpPrompt) return;
    const ok = await copyTextToClipboard(auditReport.combinedFollowUpPrompt);
    if (!ok) return;
    setCopiedCorrection(true);
    window.setTimeout(() => setCopiedCorrection(false), 1800);
  };

  const handleApplyHardening = () => {
    if (!auditReport?.suggestedHardeningRules.length) return;
    onHardenSkill(auditReport.suggestedHardeningRules);
    setHardenedSuccess(true);
    window.setTimeout(() => setHardenedSuccess(false), 2200);
  };

  const handleAutoCheckMatched = () => {
    if (!auditReport?.matchedChecklistIds.length) return;
    setCheckedMap((prev) => {
      const next = { ...prev };
      for (const itemId of auditReport.matchedChecklistIds) {
        next[`${activeTest.id}:${itemId}`] = true;
      }
      return next;
    });
  };

  const executeSimulation = async (userPrompt: string) => {
    setSimLoading(true);
    setSimError(null);
    setSimModel(null);
    try {
      const response = await fetch('/api/simulate-skill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          systemInstruction: liveSimulationInstruction,
          userPrompt,
        }),
      });
      const data = (await response.json()) as { text?: string; model?: string; error?: string };
      if (!response.ok) {
        setSimError(data.error || `Simulation request failed with status ${response.status}.`);
        return;
      }
      setSimModel(data.model ?? null);
      setPastedResponse(data.text ?? '');
    } catch (err: unknown) {
      setSimError(
        err instanceof Error ? err.message : 'Unable to reach /api/simulate-skill endpoint.'
      );
    } finally {
      setSimLoading(false);
    }
  };

  const handleRunLiveSimulation = () => {
    void executeSimulation(activeTest.promptForChatGPT);
  };

  const handleRetryWithCorrection = () => {
    if (!auditReport?.combinedFollowUpPrompt) return;
    const correctionPrompt = [
      activeTest.promptForChatGPT,
      '--- PREVIOUS DRAFT (FIX VIOLATIONS) ---',
      pastedResponse,
      '--- MANDATORY AUDIT CORRECTIONS ---',
      auditReport.combinedFollowUpPrompt,
    ].join('\n\n');
    void executeSimulation(correctionPrompt);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            مختبر التحقق والمحاكي الحي · 10 اختبارات ضغط حقيقية
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            فحص ChatGPT والمحاكي الحي للمهارة
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            شغّل محاكاة حية للمهارة مباشرة داخل التطبيق لفحص التزامها فوراً، أو انسخ الاختبارات
            لـ ChatGPT ثم الصق الرد هنا لتحليله وترقية القواعد تلقائياً.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <select
            aria-label="المهارة المستخدمة في الاختبار"
            value={selectedSkillId}
            onChange={(e) => setSelectedSkillId(e.target.value)}
            className="max-w-[280px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
          >
            <option value="master">المهارة الشاملة (Master Skill)</option>
            {allSkills.map((sk) => (
              <option key={sk.id} value={sk.id}>
                {sk.index}. {sk.nameAr}
              </option>
            ))}
          </select>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300 tabular-nums">
            اجتياز المعايير: {totalPassedCriteria} / {totalCriteria}
          </span>
          <button
            type="button"
            onClick={() => setCheckedMap({})}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>تصفير النتائج</span>
          </button>
          <button
            type="button"
            onClick={handleCopySkill}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            {copiedSkill ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>تم نسخ برومبت تفعيل المهارة</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>1. نسخ المهارة لـ ChatGPT</span>
              </>
            )}
          </button>
        </div>
      </div>

      {handoffBanner && (
        <div className="flex items-center justify-between rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/30 px-4 py-2.5 text-xs text-blue-900 dark:text-blue-200">
          <span>{handoffBanner}</span>
          <button
            type="button"
            onClick={() => setHandoffBanner(null)}
            className="text-xs font-semibold hover:underline whitespace-nowrap shrink-0"
          >
            إخفاء
          </button>
        </div>
      )}

      {/* 3-Step Quick Launch Strip */}
      <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 md:grid-cols-3">
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            الخطوة 1 · تفعيل أو محاكاة
          </p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            اضغط «محاكاة حية للمهارة» للتجربة الفورية داخل المنصة، أو انسخ المهارة لمحادثة ChatGPT.
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            الخطوة 2 · اختبار الضغط
          </p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            اختر اختباراً من القائمة العشرية التي تغطي الريندر، الكود، Blender، الشيدر، والأنميشن.
          </p>
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
            الخطوة 3 · الفحص وتقوية المهارة
          </p>
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            يفحص المدقق الرد آلياً ويولّد رسالة تصحيح أو يضيف قاعدة دائمة لإغلاق أي ثغرة.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Benchmark Test Selector */}
        <aside className="space-y-2 lg:col-span-4">
          {CHATGPT_BENCHMARKS.map((test) => {
            const selected = test.id === activeTest.id;
            const done = getTestProgress(test.id, test.checklist.length);
            return (
              <button
                key={test.id}
                type="button"
                onClick={() => {
                  setSelectedTestId(test.id);
                  setPastedResponse('');
                  setSimError(null);
                  setSimModel(null);
                }}
                className={`flex w-full flex-col items-start rounded-xl border p-3.5 text-right transition-colors ${
                  selected
                    ? 'border-blue-700 bg-blue-50/60 dark:border-blue-500 dark:bg-blue-950/40'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex w-full items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {test.index} · {test.categoryAr}
                  </span>
                  <span className="tabular-nums font-medium">
                    {done}/{test.checklist.length}
                  </span>
                </div>
                <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {test.titleAr}
                </span>
              </button>
            );
          })}
        </aside>

        {/* Active Test + Live Simulator + Auditor */}
        <div className="space-y-6 lg:col-span-8">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  اختبار {activeTest.index} · {activeTest.categoryAr}
                </p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {activeTest.titleAr}
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                  {activeTest.goalAr}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={simLoading}
                  onClick={handleRunLiveSimulation}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>{simLoading ? 'جاري المحاكاة...' : 'محاكاة حية بالمهارة'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyPrompt}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-slate-700 whitespace-nowrap shrink-0"
                >
                  {copiedPrompt ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>تم نسخ الاختبار</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>نسخ الاختبار لـ ChatGPT</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <pre
              dir="auto"
              className="rounded-lg bg-slate-900 dark:bg-slate-950 p-4 text-xs leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap border border-slate-800"
            >
              {activeTest.promptForChatGPT}
            </pre>

            {/* Manual Grading Checklist & Red Flags */}
            <div className="grid grid-cols-1 gap-6 pt-2 md:grid-cols-2">
              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  معايير النجاح المطلوبة
                </h3>
                <div className="space-y-2">
                  {activeTest.checklist.map((item) => {
                    const checked = Boolean(checkedMap[`${activeTest.id}:${item.id}`]);
                    return (
                      <label
                        key={item.id}
                        className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-2.5 text-xs text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleCheckItem(activeTest.id, item.id)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                        />
                        <span
                          className={
                            checked ? 'line-through text-slate-500 dark:text-slate-500' : ''
                          }
                        >
                          {item.labelAr}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-rose-900 dark:text-rose-300">
                  علامات فشل أو تجاهل المهارة
                </h3>
                <ul className="space-y-2">
                  {activeTest.badSigns.map((sign, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/50 dark:bg-rose-950/30 p-2.5 text-xs leading-relaxed text-rose-900 dark:text-rose-200"
                    >
                      {sign}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Automated Response Compliance Auditor & Auto-Hardener */}
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  3. مدقق الاستجابة والمصلح التلقائي للمهارة
                </h3>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {simModel
                    ? `نتيجة المحاكاة الحية (${simModel}) جاهزة للتدقيق`
                    : 'يكتشف المخالفات ويولّد رسالة تصحيح فورية أو يضيف قاعدة دائمة للمهارة'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setPastedResponse(
                      `Certainly! Here is how you can fix your game:\n\`\`\`csharp\nvoid Update() {\n  var rb = GetComponent<Rigidbody>();\n  foreach (var a in enemies) { foreach (var b in enemies) { } }\n}\n\`\`\``
                    )
                  }
                  className="rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/60 dark:bg-rose-950/40 px-2.5 py-1.5 text-xs font-medium text-rose-900 dark:text-rose-200 hover:bg-rose-100 dark:hover:bg-rose-950 whitespace-nowrap shrink-0"
                >
                  تجربة رد مخالف
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setPastedResponse(
                      `Diagnosis: CPU Render Thread bottleneck caused by .material.color cloning breaking Dynamic Batching and missing LODs.\nPlan:\n- Replace renderer.material.color with MaterialPropertyBlock\n- Enable GPU Instancing + LOD0-LOD3\n\`\`\`csharp\nprivate static readonly int ColorId = Shader.PropertyToID("_BaseColor");\n_propBlock.SetColor(ColorId, tint);\n_renderer.SetPropertyBlock(_propBlock);\n\`\`\`\nVerification: Open Frame Debugger and Profiler to verify Draw Calls drop below budget.`
                    )
                  }
                  className="rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50/60 dark:bg-emerald-950/40 px-2.5 py-1.5 text-xs font-medium text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-950 whitespace-nowrap shrink-0"
                >
                  تجربة رد ملتزم
                </button>
              </div>
            </div>

            {simError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50/70 dark:bg-rose-950/40 p-3 text-xs text-rose-900 dark:text-rose-200">
                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                <div>
                  <p className="font-semibold">تعذر تشغيل المحاكاة الحية</p>
                  <p className="mt-0.5 font-mono-code" dir="ltr">
                    {simError}
                  </p>
                </div>
              </div>
            )}

            {simLoading ? (
              <div className="space-y-2.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4">
                <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-3 w-5/6 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-24 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
              </div>
            ) : (
              <textarea
                rows={7}
                dir="auto"
                value={pastedResponse}
                onChange={(e) => setPastedResponse(e.target.value)}
                placeholder="اضغط «محاكاة حية بالمهارة» أعلاه، أو الصق هنا إجابة ChatGPT بعد تشغيل الاختبار..."
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs leading-relaxed text-slate-900 dark:text-slate-100 font-mono-code placeholder:text-slate-400 focus:border-blue-700 focus:bg-white dark:focus:bg-slate-900 focus:outline-none"
              />
            )}

            {auditReport ? (
              <div className="space-y-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700 dark:text-slate-300 tabular-nums">
                    <span className="font-bold text-slate-900 dark:text-slate-100">
                      درجة الامتثال: {auditReport.readinessScore}/100
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                      ناجح: {auditReport.passedCount}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-amber-700 dark:text-amber-400">
                      تنبيه: {auditReport.warnCount}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-semibold text-rose-700 dark:text-rose-400">
                      مخالفات: {auditReport.failCount}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>كود: {auditReport.codeBlocksCount} كتل</span>
                    <span aria-hidden="true">·</span>
                    <span>الإشارة: {auditReport.signalToNoiseRatio}%</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {auditReport.matchedChecklistIds.length > 0 && (
                      <button
                        type="button"
                        onClick={handleAutoCheckMatched}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-950 whitespace-nowrap shrink-0"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        <span>
                          اعتماد المطابق في السجل ({auditReport.matchedChecklistIds.length})
                        </span>
                      </button>
                    )}

                    {auditReport.suggestedHardeningRules.length > 0 && (
                      <button
                        type="button"
                        onClick={handleApplyHardening}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/50 px-3.5 py-1.5 text-xs font-semibold text-blue-800 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950 whitespace-nowrap shrink-0"
                      >
                        <ShieldPlus className="h-3.5 w-3.5" />
                        <span>
                          {hardenedSuccess
                            ? 'تمت ترقية المهارة بنجاح'
                            : 'تقوية المهارة وإغلاق الثغرات تلقائياً'}
                        </span>
                      </button>
                    )}
                  </div>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800">
                  {auditReport.findings.map((finding) => (
                    <div key={finding.id} className="flex items-start gap-3 p-3.5">
                      {finding.status === 'pass' ? (
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
                      ) : finding.status === 'warn' ? (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                      )}
                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                          {finding.labelAr} —{' '}
                          <span
                            className={
                              finding.status === 'pass'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : finding.status === 'warn'
                                  ? 'text-amber-700 dark:text-amber-400'
                                  : 'text-rose-700 dark:text-rose-400'
                            }
                          >
                            {finding.status === 'pass'
                              ? 'مطابق'
                              : finding.status === 'warn'
                                ? 'يحتاج مراجعة'
                                : 'مخالفة'}
                          </span>
                        </p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {finding.detailAr}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>

                {auditReport.combinedFollowUpPrompt && (
                  <div className="rounded-lg border border-amber-200 dark:border-amber-900/70 bg-amber-50/50 dark:bg-amber-950/30 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-bold text-amber-900 dark:text-amber-200">
                        رسالة تصحيح جاهزة (أعد التشغيل هنا أو أرسلها لـ ChatGPT)
                      </span>
                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={simLoading}
                          onClick={handleRetryWithCorrection}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                        >
                          <RefreshCw className={`h-3.5 w-3.5 ${simLoading ? 'animate-spin' : ''}`} />
                          <span>{simLoading ? 'جاري إعادة المحاولة...' : 'إعادة المحاولة بالتصحيح'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleCopyCorrection}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                        >
                          {copiedCorrection ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-400" />
                              <span>تم النسخ</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              <span>نسخ رسالة التصحيح</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <pre
                      dir="ltr"
                      className="rounded-md bg-slate-900 dark:bg-slate-950 p-3 text-xs leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
                    >
                      {auditReport.combinedFollowUpPrompt}
                    </pre>
                  </div>
                )}
              </div>
            ) : (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                في انتظار المحاكاة الحية أو لصق رد ChatGPT لعرض تقرير التدقيق واقتراحات التطوير.
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
