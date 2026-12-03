import {
  AlertTriangle,
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  FileCode2,
  Play,
  RefreshCw,
  RotateCcw,
  ShieldPlus,
  SlidersHorizontal,
  Sparkles,
  Wand2,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { CHATGPT_BENCHMARKS } from '../data/chatgptBenchmarks';
import { FRONTIER_MODELS } from '../data/frontierModels';
import type {
  BenchmarkTest,
  EngineTarget,
  ModelProfileId,
  SkillConfig,
  StandaloneSkill,
  TaskHandoffPayload,
  TokenCompressionMode,
} from '../types/skill';
import { copyTextToClipboard } from '../utils/fileActions';
import { auditChatGPTResponse } from '../utils/responseAuditor';
import { ProfilerSandbox } from './ProfilerSandbox';
import {
  compileSkillForTarget,
  compileStandaloneSkill,
  estimateTokenCount,
} from '../utils/skillCompiler';
import {
  executeSkillPrompt,
  type ExecutionIteration,
  runSkillWithAutoCorrection,
} from '../utils/skillExecutor';

interface ChatGptLabProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  handoffPayload?: TaskHandoffPayload | null;
  onHardenSkill: (rules: string[], targetSkillId?: string) => void;
  onUpdateConfig: (patch: Partial<SkillConfig>) => void;
  onHandoffToTasks: (payload: Omit<TaskHandoffPayload, 'id'>) => void;
  onGoToExport: () => void;
  selectedModel?: string;
  onSelectModel?: (model: string) => void;
}

interface CompressionBenchmarkRow {
  mode: TokenCompressionMode;
  labelAr: string;
  inputTokens: number;
  outputWords: number;
  readinessScore: number;
  durationMs: number;
}

interface CompressionBenchmarkRun {
  id: string;
  createdAt: string;
  testTitleAr: string;
  skillLabelAr: string;
  rows: CompressionBenchmarkRow[];
}

interface RefinedSkillRecord {
  score: number;
  bestMode: TokenCompressionMode;
  inputTokens: number;
  savedPct: number;
  updatedAt: string;
}

const STORAGE_KEY = 'gamedev_skill_chatgpt_checklist_v1';
const COMP_BENCH_STORAGE_KEY = 'gamedev_compression_benchmark_log_v1';
const REFINED_SKILLS_STORAGE_KEY = 'gamedev_skill_refinement_progress_v1';

function findBestBenchmarkIdForSkill(skillId: string): string {
  if (
    [
      'skill-03-render',
      'skill-11-lighting-hdr',
      'skill-24-compute-gpu',
      'skill-28-threejs-webgl',
    ].includes(skillId)
  ) {
    return 'test-render-drawcalls';
  }
  if (['skill-02-cleancode', 'skill-01-architect'].includes(skillId)) {
    return 'test-spaghetti-refactor';
  }
  if (
    ['skill-04-3d-blender', 'skill-29-blender-lod-bake', 'skill-30-rigging-skinning'].includes(
      skillId
    )
  ) {
    return 'test-blender-3d-batch';
  }
  if (skillId === 'skill-05-animation') {
    return 'test-animation-footslide';
  }
  if (['skill-23-shader-opt', 'skill-21-vfx-particles', 'skill-25-procgen-terrain'].includes(skillId)) {
    return 'test-shader-alu';
  }
  if (['skill-06-debug', 'skill-13-async-jobs', 'skill-35-automated-qa'].includes(skillId)) {
    return 'test-debug-rootcause';
  }
  if (['skill-08-input-feel', 'skill-14-physics-movement', 'skill-15-camera-juice'].includes(skillId)) {
    return 'test-diff-discipline';
  }
  if (skillId === 'skill-07-anti-hallucination') {
    return 'test-anti-hallucination';
  }
  if (
    [
      'skill-12-memory-gc',
      'skill-18-save-serialization',
      'skill-33-multiplayer-netcode',
      'skill-34-save-migration',
    ].includes(skillId)
  ) {
    return 'test-physics-pool-save';
  }
  if (
    [
      'skill-09-ai-enemies',
      'skill-10-ui-ux-rtl',
      'skill-17-combat-hitbox',
      'skill-32-boss-director',
    ].includes(skillId)
  ) {
    return 'test-ai-ui-rtl';
  }
  return 'test-render-drawcalls';
}

export function ChatGptLab({
  config,
  allSkills,
  handoffPayload,
  onHardenSkill,
  onUpdateConfig,
  onHandoffToTasks,
  onGoToExport,
  selectedModel = 'gpt-astra-6',
  onSelectModel,
}: ChatGptLabProps) {
  const [selectedTestId, setSelectedTestId] = useState(CHATGPT_BENCHMARKS[0].id);
  const [selectedSkillId, setSelectedSkillId] = useState<string>('master');
  const [copiedSkill, setCopiedSkill] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedCorrection, setCopiedCorrection] = useState(false);
  const [hardenedSuccess, setHardenedSuccess] = useState(false);
  const [pastedResponse, setPastedResponse] = useState('');
  const [simLoading, setSimLoading] = useState(false);
  const [simPhase, setSimPhase] = useState<'executing' | 'correcting' | null>(null);
  const [simError, setSimError] = useState<string | null>(null);
  const [simModel, setSimModel] = useState<string | null>(null);
  const [simIterations, setSimIterations] = useState<ExecutionIteration[]>([]);
  const [compBenchLoading, setCompBenchLoading] = useState(false);
  const [compBenchRows, setCompBenchRows] = useState<CompressionBenchmarkRow[]>([]);
  const [autoHardenOnFail, setAutoHardenOnFail] = useState(true);
  const [autoApplyOptimalMode, setAutoApplyOptimalMode] = useState(true);
  const [refiningPipeline, setRefiningPipeline] = useState(false);
  const [refinementNote, setRefinementNote] = useState<string | null>(null);
  const [compBenchHistory, setCompBenchHistory] = useState<CompressionBenchmarkRun[]>(() => {
    try {
      const saved = localStorage.getItem(COMP_BENCH_STORAGE_KEY);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [refinedSkillsMap, setRefinedSkillsMap] = useState<Record<string, RefinedSkillRecord>>(
    () => {
      try {
        const saved = localStorage.getItem(REFINED_SKILLS_STORAGE_KEY);
        return saved ? JSON.parse(saved) : {};
      } catch {
        return {};
      }
    }
  );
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

  useEffect(() => {
    try {
      localStorage.setItem(COMP_BENCH_STORAGE_KEY, JSON.stringify(compBenchHistory));
    } catch {
      // Ignore storage quota errors
    }
  }, [compBenchHistory]);

  useEffect(() => {
    try {
      localStorage.setItem(REFINED_SKILLS_STORAGE_KEY, JSON.stringify(refinedSkillsMap));
    } catch {
      // Ignore storage quota errors
    }
  }, [refinedSkillsMap]);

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
    return auditChatGPTResponse(pastedResponse, activeTest, config.engine);
  }, [pastedResponse, activeTest, config.engine]);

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
    onHardenSkill(
      auditReport.suggestedHardeningRules,
      selectedSkillId === 'master' ? undefined : selectedSkillId
    );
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

  const maybeAutoHarden = (responseText: string) => {
    if (!autoHardenOnFail || !responseText.trim()) return;
    const audited = auditChatGPTResponse(responseText, activeTest, config.engine);
    if (audited.failCount > 0 && audited.suggestedHardeningRules.length > 0) {
      onHardenSkill(
        audited.suggestedHardeningRules,
        selectedSkillId === 'master' ? undefined : selectedSkillId
      );
      setHardenedSuccess(true);
      window.setTimeout(() => setHardenedSuccess(false), 2600);
    }
  };

  const executeSimulation = async (
    userPrompt: string,
    mode: 'execute' | 'correct' = 'execute'
  ) => {
    setSimLoading(true);
    setSimPhase(mode === 'correct' ? 'correcting' : 'executing');
    setSimError(null);
    setSimModel(null);
    try {
      const result = await executeSkillPrompt({
        systemInstruction: liveSimulationInstruction,
        userPrompt,
        mode,
      });
      setSimModel(result.model);
      setPastedResponse(result.text);
      if (mode === 'execute') setSimIterations([]);
      maybeAutoHarden(result.text);
    } catch (err: unknown) {
      setSimError(
        err instanceof Error ? err.message : 'Unable to reach /api/simulate-skill endpoint.'
      );
    } finally {
      setSimLoading(false);
      setSimPhase(null);
    }
  };

  const handleRunLiveSimulation = () => {
    void executeSimulation(activeTest.promptForChatGPT, 'execute');
  };

  const handleRunClosedLoopSimulation = async () => {
    setSimLoading(true);
    setSimPhase('executing');
    setSimError(null);
    setSimModel(null);
    setSimIterations([]);
    try {
      const loopResult = await runSkillWithAutoCorrection({
        systemInstruction: liveSimulationInstruction,
        userPrompt: activeTest.promptForChatGPT,
        targetEngine: config.engine,
        benchmark: activeTest,
        autoCorrect: true,
        onPhaseChange: setSimPhase,
      });
      setSimModel(loopResult.finalModel);
      setPastedResponse(loopResult.finalOutput);
      setSimIterations(loopResult.iterations);
      if (loopResult.finalAudit.failCount > 0 && autoHardenOnFail) {
        maybeAutoHarden(loopResult.finalOutput);
      }
    } catch (err: unknown) {
      setSimError(
        err instanceof Error ? err.message : 'Unable to reach /api/simulate-skill endpoint.'
      );
    } finally {
      setSimLoading(false);
      setSimPhase(null);
    }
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
    void executeSimulation(correctionPrompt, 'correct');
  };

  const handleRunCompressionBenchmark = async (
    testOverride?: BenchmarkTest,
    extraHardeningRules?: string[]
  ) => {
    const benchmarkTest = testOverride ?? activeTest;
    setCompBenchLoading(true);
    setSimError(null);
    setCompBenchRows([]);
    const modes: { id: 'standard' | 'compact' | 'ultra-lean'; labelAr: string }[] = [
      { id: 'standard', labelAr: 'قياسي كامل' },
      { id: 'compact', labelAr: 'مضغوط متوازن' },
      { id: 'ultra-lean', labelAr: 'توفير أقصى (Micro-DSL)' },
    ];
    try {
      const chosenSkill =
        selectedSkillId === 'master'
          ? null
          : allSkills.find((s) => s.id === selectedSkillId) ?? null;

      const mergedPerSkill = { ...(config.perSkillHardening ?? {}) };
      let mergedGlobalRule = config.customStudioRule;
      if (extraHardeningRules?.length) {
        if (chosenSkill) {
          const prev = mergedPerSkill[chosenSkill.id] ?? [];
          mergedPerSkill[chosenSkill.id] = Array.from(new Set([...prev, ...extraHardeningRules]));
        } else {
          mergedGlobalRule = [mergedGlobalRule, ...extraHardeningRules].filter(Boolean).join('\n');
        }
      }

      const rows: CompressionBenchmarkRow[] = [];
      for (const m of modes) {
        const modeConfig: SkillConfig = {
          ...config,
          customStudioRule: mergedGlobalRule,
          perSkillHardening: mergedPerSkill,
          tokenCompression: m.id,
          modelProfile: m.id === 'ultra-lean' ? 'compact-local' : 'universal',
        };
        const sysPrompt = chosenSkill
          ? compileStandaloneSkill(chosenSkill, modeConfig, 'chatgpt-prompt', {
              executionOnly: true,
            }).content
          : [
              compileSkillForTarget(modeConfig, 'universal-skill-md', allSkills).content,
              'Execute immediately: Diagnosis -> Plan (<=3) -> Code -> Verify.',
            ].join('\n');

        const res = await executeSkillPrompt({
          systemInstruction: sysPrompt,
          userPrompt: benchmarkTest.promptForChatGPT,
          mode: 'execute',
        });
        const audit = auditChatGPTResponse(res.text, benchmarkTest, config.engine);
        rows.push({
          mode: m.id,
          labelAr: m.labelAr,
          inputTokens: estimateTokenCount(sysPrompt + benchmarkTest.promptForChatGPT),
          outputWords: audit.wordCount,
          readinessScore: audit.readinessScore,
          durationMs: res.durationMs,
        });
        setCompBenchRows([...rows]);
      }
      if (rows.length > 0) {
        const skillLabel = chosenSkill
          ? `${chosenSkill.index}. ${chosenSkill.nameAr}`
          : 'المهارة الشاملة (Master)';
        const runEntry: CompressionBenchmarkRun = {
          id: `${Date.now()}`,
          createdAt: new Date().toLocaleTimeString('en-GB', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          testTitleAr: `${benchmarkTest.index}. ${benchmarkTest.titleAr}`,
          skillLabelAr: skillLabel,
          rows,
        };
        setCompBenchHistory((prev) => [runEntry, ...prev].slice(0, 8));
      }
      return rows;
    } catch (err: unknown) {
      setSimError(
        err instanceof Error ? err.message : 'Unable to run compression benchmark.'
      );
      return [];
    } finally {
      setCompBenchLoading(false);
    }
  };

  const handleRunFiveStepRefinement = async () => {
    const matchedTestId =
      selectedSkillId === 'master'
        ? activeTest.id
        : findBestBenchmarkIdForSkill(selectedSkillId);
    const targetTest =
      CHATGPT_BENCHMARKS.find((t) => t.id === matchedTestId) ?? activeTest;
    setSelectedTestId(targetTest.id);
    setRefiningPipeline(true);
    setSimError(null);
    setRefinementNote('الخطوة 2/5: جاري تشغيل اختبار الضغط والتصحيح الذاتي المغلق...');

    try {
      setSimLoading(true);
      setSimPhase('executing');
      const loopResult = await runSkillWithAutoCorrection({
        systemInstruction: liveSimulationInstruction,
        userPrompt: targetTest.promptForChatGPT,
        targetEngine: config.engine,
        benchmark: targetTest,
        autoCorrect: true,
        onPhaseChange: setSimPhase,
      });
      setSimModel(loopResult.finalModel);
      setPastedResponse(loopResult.finalOutput);
      setSimIterations(loopResult.iterations);
      setSimLoading(false);
      setSimPhase(null);

      // Step 3: Targeted hardening if any gaps remain
      let hardenedCount = 0;
      let newlyAddedRules: string[] = [];
      if (
        autoHardenOnFail &&
        (loopResult.finalAudit.failCount > 0 || loopResult.finalAudit.warnCount > 0) &&
        loopResult.finalAudit.suggestedHardeningRules.length > 0
      ) {
        setRefinementNote('الخطوة 3/5: جاري تقسية المهارة المستهدفة بالقواعد الوقائية...');
        newlyAddedRules = loopResult.finalAudit.suggestedHardeningRules;
        onHardenSkill(
          newlyAddedRules,
          selectedSkillId === 'master' ? undefined : selectedSkillId
        );
        hardenedCount = newlyAddedRules.length;
        setHardenedSuccess(true);
        window.setTimeout(() => setHardenedSuccess(false), 2600);
      }

      if (loopResult.finalAudit.matchedChecklistIds.length > 0) {
        setCheckedMap((prev) => {
          const next = { ...prev };
          for (const itemId of loopResult.finalAudit.matchedChecklistIds) {
            next[`${targetTest.id}:${itemId}`] = true;
          }
          return next;
        });
      }

      // Step 4: 3-Tier compression calibration
      setRefinementNote('الخطوة 4/5: جاري معايرة التوكن مقابل الامتثال عبر أوضاع الضغط الثلاثة...');
      const benchRows = await handleRunCompressionBenchmark(targetTest, newlyAddedRules);
      if (benchRows.length > 0) {
        const std = benchRows.find((r) => r.mode === 'standard') ?? benchRows[0];
        const leanPass = [...benchRows]
          .reverse()
          .find((r) => r.readinessScore >= 85 || r.readinessScore >= std.readinessScore - 4);
        const winner = leanPass ?? std;
        const savedPct =
          std.inputTokens > 0
            ? Math.max(0, Math.round(((std.inputTokens - winner.inputTokens) / std.inputTokens) * 100))
            : 0;

        if (autoApplyOptimalMode) {
          onUpdateConfig({
            tokenCompression: winner.mode,
            modelProfile:
              winner.mode === 'ultra-lean' && config.modelProfile === 'universal'
                ? 'compact-local'
                : config.modelProfile,
          });
        }

        setRefinedSkillsMap((prev) => ({
          ...prev,
          [selectedSkillId]: {
            score: winner.readinessScore,
            bestMode: winner.mode,
            inputTokens: winner.inputTokens,
            savedPct,
            updatedAt: new Date().toLocaleTimeString('en-GB', {
              hour: '2-digit',
              minute: '2-digit',
            }),
          },
        }));

        setRefinementNote(
          `تم صقل المهارة بنجاح (الامتثال: ${winner.readinessScore}/100 · الوضع الأنسب: ${winner.labelAr} · توفير ${savedPct}% توكن${hardenedCount > 0 ? ` · حقن ${hardenedCount} قواعد وقائية` : ''}). انتقل للخطوة 5 للاختبار على كود حقيقي أو التصدير.`
        );
      } else {
        setRefinementNote('اكتمل الاختبار والتدقيق. يمكنك الآن الانتقال للخطوة 5.');
      }
    } catch (err: unknown) {
      setSimError(
        err instanceof Error ? err.message : 'Unable to complete 5-step skill refinement.'
      );
      setRefinementNote(null);
    } finally {
      setSimLoading(false);
      setSimPhase(null);
      setRefiningPipeline(false);
    }
  };

  const selectedHardenedRulesCount =
    selectedSkillId === 'master'
      ? 0
      : (config.perSkillHardening?.[selectedSkillId]?.length ?? 0);
  const refinedCount = Object.keys(refinedSkillsMap).filter((id) => id !== 'master').length;
  const activeRefinementRecord = refinedSkillsMap[selectedSkillId];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="rounded-md bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2 py-0.5 text-xs font-semibold">
              شامل لجميع النماذج الـ 20
            </span>
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
              مختبر الفحص والتدقيق الحي لجميع النماذج (Claude, GPT, Gemini, DeepSeek, Grok)
            </p>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            فحص وتدقيق النماذج (Universal Frontier AI Lab)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-300">
            شغّل محاكاة حية أو انسخ الاختبار لأي نموذج (Claude Sonnet, Gemini Pro, DeepSeek V4, GPT, Grok) لفحص التزام الكود بقواعد Zero-Alloc، والتعديل الموضعي (Diff-First)، ومنع الهلوسات البرمجية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {/* Model Selector */}
          <select
            aria-label="النموذج المستهدف للاختبار"
            value={selectedModel}
            onChange={(e) => onSelectModel?.(e.target.value)}
            className="max-w-[240px] rounded-lg border border-blue-300 dark:border-blue-700 bg-blue-50/50 dark:bg-blue-950/30 px-3 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
          >
            {FRONTIER_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name}
              </option>
            ))}
          </select>

          {/* Skill Selector */}
          <select
            aria-label="المهارة المستخدمة في الاختبار"
            value={selectedSkillId}
            onChange={(e) => setSelectedSkillId(e.target.value)}
            className="max-w-[240px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-100 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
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
                <span>1. نسخ المهارة للنموذج النشط</span>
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

      {/* 5-Step Guided Skill-Refinement Studio */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                معالج صقل المهارات الـ 35 (المسار الكامل في 5 خطوات)
              </h2>
              <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
                المصقولة: {refinedCount}/{allSkills.length}
              </span>
              {selectedHardenedRulesCount > 0 && (
                <span className="text-xs font-medium text-blue-700 dark:text-blue-400 tabular-nums">
                  · {selectedHardenedRulesCount} قواعد وقائية مخصصة
                </span>
              )}
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              يضبط السياق ← يختبر المهارة على أصعب سيناريو ← يحقن القواعد الوقائية في المهارة فقط ← يعاير التوكن ← يرسلك للكود الحقيقي والتصدير.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
              <input
                type="checkbox"
                checked={autoApplyOptimalMode}
                onChange={(e) => setAutoApplyOptimalMode(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
              />
              <span>اعتماد أقل وضع توكن ناجح تلقائياً</span>
            </label>
            <button
              type="button"
              disabled={refiningPipeline || simLoading || compBenchLoading}
              onClick={() => void handleRunFiveStepRefinement()}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refiningPipeline ? 'animate-spin' : ''}`} />
              <span>
                {refiningPipeline
                  ? 'جاري الصقل الآلي...'
                  : 'صقل هذه المهارة آلياً (الخطوات 2–4)'}
              </span>
            </button>
          </div>
        </div>

        {/* Step 1 Quick Context Controls + Step 5 Real-Code & Export Actions */}
        <div className="grid grid-cols-1 gap-3 border-t border-slate-100 dark:border-slate-800 pt-3 md:grid-cols-4">
          <div className="space-y-1">
            <label className="flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
              <SlidersHorizontal className="h-3 w-3 text-blue-700 dark:text-blue-400" />
              <span>1أ. المحرك المستهدف</span>
            </label>
            <select
              value={config.engine}
              onChange={(e) => onUpdateConfig({ engine: e.target.value as EngineTarget })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              <option value="universal">عام (كل المحركات)</option>
              <option value="unity">Unity</option>
              <option value="unreal">Unreal Engine</option>
              <option value="godot">Godot</option>
              <option value="threejs">Three.js / WebGL</option>
              <option value="blender">Blender 3D / bpy</option>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
              1ب. ملف النموذج والتوكن
            </label>
            <select
              value={config.modelProfile}
              onChange={(e) => onUpdateConfig({ modelProfile: e.target.value as ModelProfileId })}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100"
            >
              <optgroup label="الفئات الأساسية الموصى بها">
                <option value="universal">عام (Frontier Universal)</option>
                <option value="reasoning">تفكير عميق واستدلال (o3 / DeepSeek R1 / o4)</option>
                <option value="coding-ide">أدوات البرمجة (Cursor / Claude Code / Aider)</option>
                <option value="compact-local">مضغوط محلي (Ollama / Qwen / Micro-DSL)</option>
              </optgroup>
              <optgroup label="عائلات النماذج الكبرى (تركيز خاص)">
                <option value="openai-frontier">سلسلة GPT (OpenAI)</option>
                <option value="anthropic-frontier">سلسلة Claude (Anthropic)</option>
                <option value="gemini-3-pro">سلسلة Gemini (Google)</option>
                <option value="deepseek-frontier">سلسلة DeepSeek (أوبن سورس)</option>
                <option value="llama-meta">سلسلة Llama (Meta)</option>
                <option value="qwen-alibaba">سلسلة Qwen (Alibaba)</option>
              </optgroup>
              <optgroup label="النماذج الرائدة (1–15)">
                <option value="gpt-astra-6">1. GPT-6 Astra — وكلاء واستخدام الكمبيوتر</option>
                <option value="claude-sonnet-5">2. Claude Sonnet 5 — كتابة واستدلال</option>
                <option value="gemini-3-pro">3. Gemini 3 Pro — متعدد الوسائط وسياق ضخم</option>
                <option value="gpt-56-sol">4. GPT-5.6 Sol — نموذج رائد شامل</option>
                <option value="grok-45">5. Grok 4.5 — أفضل قيمة في الفئة الرائدة</option>
                <option value="deepseek-v4-pro">6. DeepSeek V4 Pro — أفضل مفتوح الأوزان</option>
                <option value="gpt-56-Luna">7. GPT-5.6 Luna — الأرخص من عائلة Frontier</option>
                <option value="claude-haiku-45">8. Claude Haiku 4.5 — اقتصادي من Anthropic</option>
                <option value="gemini-35-flash">9. Gemini 3.5 Flash — أفضل نموذج سريع</option>
                <option value="gpt-image-flare">10. GPT Image 2.5 Flare — للصور والرسوم</option>
                <option value="nano-banana-pro">11. Nano Banana Pro — بديل الصور</option>
                <option value="deepseek-v4-flash">12. DeepSeek V4 Flash — الأرخص للأعمال الكبيرة</option>
                <option value="claude-sonnet-46">13. Claude Sonnet 4.6 — بديل مستقر ومجرّب</option>
                <option value="grok-4-fast">14. Grok 4 Fast — للإجابات السريعة</option>
                <option value="gemini-31-flash-lite">15. Gemini 3.1 Flash Lite — أرخص فئة سريعة</option>
              </optgroup>
              <optgroup label="خمسة نماذج أخرى تستحق المعرفة (16–20)">
                <option value="claude-fable-51">16. Claude Fable 5.1 — لأصعب مهام الاستدلال</option>
                <option value="claude-opus-5">17. Claude Opus 5 — كتابة واستدلال بريادة</option>
                <option value="gemini-31-pro">18. Gemini 3.1 Pro — متصدر الاختبارات المعيارية</option>
                <option value="grok-46">19. Grok 4.6 — أرخص نموذج رائد حقيقي</option>
                <option value="gemini-38-flash">20. Gemini 3.8 Flash — أحدث فئة سريعة</option>
              </optgroup>
            </select>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
              1ج. مطابقة اختبار الضغط
            </label>
            <button
              type="button"
              onClick={() => {
                const bestId =
                  selectedSkillId === 'master'
                    ? activeTest.id
                    : findBestBenchmarkIdForSkill(selectedSkillId);
                setSelectedTestId(bestId);
              }}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              تحديد الاختبار الأنسب للمهارة
            </button>
          </div>

          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block">
              5. تطبيق على كود حقيقي وتصدير
            </label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  onHandoffToTasks({
                    skillId:
                      selectedSkillId === 'master' ? allSkills[0]?.id : selectedSkillId,
                    sourceLabelAr: `تم تمرير المهارة المصقولة (${
                      selectedSkillId === 'master' ? 'الشاملة' : selectedSkillId
                    }) للتطبيق على كود حقيقي`,
                  })
                }
                className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg border border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 px-2.5 py-1.5 text-[11px] font-semibold text-blue-900 dark:text-blue-200 hover:bg-blue-100 whitespace-nowrap"
              >
                <Wand2 className="h-3 w-3" />
                <span>منشئ المهام</span>
              </button>
              <button
                type="button"
                onClick={onGoToExport}
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 whitespace-nowrap"
              >
                <FileCode2 className="h-3 w-3" />
                <span>تصدير</span>
              </button>
            </div>
          </div>
        </div>

        {(refinementNote || activeRefinementRecord) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/60 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-900 dark:text-emerald-200">
            <span>
              {refinementNote ||
                `آخر صقل للمهارة (${activeRefinementRecord?.updatedAt}): الامتثال ${activeRefinementRecord?.score}/100 · الوضع الأنسب ${activeRefinementRecord?.bestMode} (~${activeRefinementRecord?.inputTokens} توكن، توفير ${activeRefinementRecord?.savedPct}%)`}
            </span>
            {activeRefinementRecord && config.tokenCompression !== activeRefinementRecord.bestMode && (
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ tokenCompression: activeRefinementRecord.bestMode })
                }
                className="font-bold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                تطبيق الوضع الأنسب ({activeRefinementRecord.bestMode})
              </button>
            )}
          </div>
        )}
      </section>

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
                  onClick={() => void handleRunClosedLoopSimulation()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${simLoading ? 'animate-spin' : ''}`} />
                  <span>
                    {simLoading
                      ? simPhase === 'correcting'
                        ? 'جاري التصحيح الذاتي...'
                        : 'جاري المحاكاة...'
                      : 'محاكاة + تصحيح ذاتي'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={simLoading}
                  onClick={handleRunLiveSimulation}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <Play className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                  <span>محاكاة سريعة</span>
                </button>
                <button
                  type="button"
                  disabled={simLoading || compBenchLoading}
                  onClick={() => void handleRunCompressionBenchmark()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <BarChart3 className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                  <span>{compBenchLoading ? 'جاري قياس الضغط...' : 'مقارنة أوضاع الضغط'}</span>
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
            {compBenchRows.length > 0 && (
              <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  مقارنة التوكن مقابل جودة الامتثال عبر أوضاع الضغط الثلاثة
                </p>
                <table className="w-full text-right text-xs tabular-nums">
                  <thead className="border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400">
                    <tr>
                      <th className="py-1.5 px-2 font-semibold">وضع الضغط</th>
                      <th className="py-1.5 px-2 font-semibold">توكن الإدخال</th>
                      <th className="py-1.5 px-2 font-semibold">كلمات الرد</th>
                      <th className="py-1.5 px-2 font-semibold">درجة الامتثال</th>
                      <th className="py-1.5 px-2 font-semibold">الزمن</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                    {compBenchRows.map((row) => (
                      <tr key={row.mode}>
                        <td className="py-1.5 px-2 font-semibold text-slate-900 dark:text-slate-100">
                          {row.labelAr}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700 dark:text-slate-300">
                          ~{row.inputTokens}
                        </td>
                        <td className="py-1.5 px-2 text-slate-700 dark:text-slate-300">
                          {row.outputWords}
                        </td>
                        <td className="py-1.5 px-2 font-bold text-emerald-700 dark:text-emerald-400">
                          {row.readinessScore}/100
                        </td>
                        <td className="py-1.5 px-2 text-slate-500 dark:text-slate-400">
                          {row.durationMs}ms
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {compBenchHistory.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    سجل قياس التوكن مقابل الجودة المحفوظ ({compBenchHistory.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setCompBenchHistory([])}
                    className="text-[11px] font-semibold text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 whitespace-nowrap shrink-0"
                  >
                    مسح السجل
                  </button>
                </div>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {compBenchHistory.map((run) => {
                    const std = run.rows.find((r) => r.mode === 'standard');
                    const lean = run.rows.find((r) => r.mode === 'ultra-lean');
                    const savedPct =
                      std && lean && std.inputTokens > 0
                        ? Math.round(((std.inputTokens - lean.inputTokens) / std.inputTokens) * 100)
                        : 0;
                    return (
                      <div
                        key={run.id}
                        className="flex flex-wrap items-center justify-between gap-2 rounded border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-[11px] tabular-nums"
                      >
                        <span className="font-semibold text-slate-800 dark:text-slate-200">
                          {run.createdAt} · {run.testTitleAr} ({run.skillLabelAr})
                        </span>
                        <span className="text-slate-600 dark:text-slate-400">
                          {run.rows.map((r) => `${r.mode}: ${r.readinessScore}/100 (~${r.inputTokens}t)`).join(' · ')}
                          {savedPct > 0 ? ` · توفير ${savedPct}%` : ''}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            {simIterations.length > 1 && (
              <div className="flex flex-wrap items-center gap-3 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/50 dark:bg-emerald-950/30 px-3.5 py-2 text-xs text-emerald-900 dark:text-emerald-200 tabular-nums">
                <span className="font-semibold">مسار التصحيح الذاتي:</span>
                <span>
                  المحاولة 1: {simIterations[0].audit.readinessScore}/100 ({simIterations[0].durationMs}ms)
                </span>
                <span aria-hidden="true">→</span>
                <span className="font-bold">
                  المحاولة 2 المصلّحة: {simIterations[1].audit.readinessScore}/100 ({simIterations[1].durationMs}ms)
                </span>
              </div>
            )}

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
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
                  <input
                    type="checkbox"
                    checked={autoHardenOnFail}
                    onChange={(e) => setAutoHardenOnFail(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
                  />
                  <span>تقسية تلقائية عند المخالفة</span>
                </label>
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
                      `Diagnosis: CPU Render Thread bottleneck caused by .material.color cloning breaking Dynamic Batching and missing LODs.\nPlan:\n- Replace renderer.material.color with MaterialPropertyBlock\n- Enable GPU Instancing + LOD0-LOD3\n\`\`\`csharp\nprivate static readonly int ColorId = Shader.PropertyToID("_BaseColor");\nprivate MaterialPropertyBlock _propBlock;\nvoid Awake() { _propBlock = new MaterialPropertyBlock(); }\nvoid ApplyTint(Color tint) {\n  _propBlock.SetColor(ColorId, tint);\n  _renderer.SetPropertyBlock(_propBlock);\n}\n\`\`\`\nVerification: Open Frame Debugger and Profiler to verify Draw Calls drop below budget.`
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

            <div className="mt-4">
              <ProfilerSandbox config={config} sampleCode={pastedResponse} />
            </div>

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
