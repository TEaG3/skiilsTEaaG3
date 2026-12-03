import {
  AlertTriangle,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  Copy,
  FlaskConical,
  GitCompare,
  Layers,
  Play,
  RefreshCw,
  RotateCcw,
  Scissors,
  ShieldPlus,
  Sparkles,
  Undo2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { SkillConfig, StandaloneSkill, TaskHandoffPayload } from '../types/skill';
import {
  applyDeterministicQuickFixes,
  routeTaskToSkills,
  scanGameCode,
  sliceCodeContext,
} from '../utils/codeScanner';
import {
  computeLineDiff,
  extractPrimaryCodeFromResponse,
  formatUnifiedDiff,
} from '../utils/diffEngine';
import { copyTextToClipboard } from '../utils/fileActions';
import { auditChatGPTResponse } from '../utils/responseAuditor';
import {
  compileStandaloneSkill,
  estimateTokenCount,
  estimateTokenSavingsPct,
} from '../utils/skillCompiler';
import {
  executeSkillPrompt,
  type ExecutionIteration,
  runSkillWithAutoCorrection,
} from '../utils/skillExecutor';
import {
  GAMEDEV_PIPELINES,
  type PipelineStageResult,
  runSkillPipeline,
} from '../utils/skillPipelines';

interface TaskLauncherProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  handoffPayload?: TaskHandoffPayload | null;
  onHandoffToLab: (payload: Omit<TaskHandoffPayload, 'id'>) => void;
  onHardenSkill: (rules: string[], targetSkillId?: string) => void;
}

interface TaskRecipe {
  id: string;
  titleAr: string;
  skillId: string;
  taskSummaryEn: string;
  placeholderAr: string;
  sampleInput: string;
}

interface HandoffHistoryStep {
  skillId: string;
  skillIndex: string;
  skillNameAr: string;
  previousContext: string;
  previousOverrideId: string;
}

const AI_TOOLS = [
  'ChatGPT',
  'Claude',
  'Cursor',
  'Gemini',
  'Windsurf',
  'Codex CLI',
  'Aider',
  'Continue.dev',
  'JetBrains Junie',
  'DeepSeek / o3',
  'Ollama / Local',
] as const;

const TASK_RECIPES: TaskRecipe[] = [
  {
    id: 'recipe-autoscan',
    titleAr: 'الفحص التلقائي للكود/الشيدر وتحديد المهارة',
    skillId: 'auto',
    taskSummaryEn: 'Diagnose and fix every detected issue in this snippet cleanly.',
    placeholderAr:
      'الصق أي كود (C# / C++ / GDScript / TS / GLSL / HLSL / Blender bpy) ليتم فحصه وتوجيهه للمهارة المناسبة تلقائياً...',
    sampleInput: `void Update() {
  var rb = GetComponent<Rigidbody>();
  GameObject.Find("Boss").GetComponent<Renderer>().material.color = Color.red;
  if (Input.GetKeyDown(KeyCode.Space)) {
    Instantiate(bulletPrefab, transform.position, Quaternion.identity);
  }
}`,
  },
  {
    id: 'recipe-memory-gc',
    titleAr: 'تصفير حجز الذاكرة ومنع تقطيع GC (Zero-Alloc)',
    skillId: 'skill-12-memory-gc',
    taskSummaryEn:
      'Eliminate per-frame heap allocations, LINQ, boxing, and allocating physics queries using NonAlloc buffers and 0 B GC Alloc verification.',
    placeholderAr: 'الصق دالة Update / FixedUpdate / Tick التي تسبب تقطيع الـ GC...',
    sampleInput: `void Update() {
  var nearby = Physics.OverlapSphere(transform.position, 12f).Where(c => c.CompareTag("Enemy")).ToList();
  statusText.text = "Targets: " + nearby.Count;
}`,
  },
  {
    id: 'recipe-render',
    titleAr: 'تشخيص هبوط FPS أو ارتفاع Draw Calls',
    skillId: 'skill-03-render',
    taskSummaryEn:
      'Diagnose whether this scene is CPU or GPU bound, preserve batching/GPU instancing, check LOD/shadows, and give a minimal fix + Profiler check.',
    placeholderAr: 'اكتب عدد الـ Draw Calls، نوع الإضاءة/الظلال، أو الصق كود الشيدر/المشهد...',
    sampleInput:
      'Unity URP Mobile: 380 Draw Calls, 28 FPS on Snapdragon 778G. 500 trees with wind shader and real-time shadows enabled.',
  },
  {
    id: 'recipe-shader',
    titleAr: 'تحسين Fragment Shader ثقيل (GLSL / HLSL)',
    skillId: 'skill-23-shader-opt',
    taskSummaryEn:
      'Offload math to Vertex Shader, eliminate dynamic branching with step/mix, pack ORM channels, and stay SRP Batcher compliant.',
    placeholderAr: 'الصق كود الشيدر الحالي هنا...',
    sampleInput: `void main() {
  vec4 tex = texture(u_Tex, v_UV);
  if (length(u_CamPos - v_WorldPos) > 40.0) { gl_FragColor = tex * 0.4; }
  else { gl_FragColor = tex; }
}`,
  },
  {
    id: 'recipe-compute',
    titleAr: 'تسريع Compute Shader و Indirect Instancing',
    skillId: 'skill-24-compute-gpu',
    taskSummaryEn:
      'Keep culling on GPU, eliminate synchronous GetData() stalls, align 16-byte StructuredBuffers, and release buffers deterministically.',
    placeholderAr: 'الصق كود Compute Shader أو نظام الرسم غير المباشر...',
    sampleInput:
      'Drawing 25,000 foliage/debris instances: calling computeBuffer.GetData(cpuList) every Update() stalls Render Thread by 6ms.',
  },
  {
    id: 'recipe-threejs',
    titleAr: 'تحسين مشهد Three.js / WebGL / WebGPU ومنع تسرب VRAM',
    skillId: 'skill-28-threejs-webgl',
    taskSummaryEn:
      'Hoist scratch Three.js math objects outside animate(), switch repeated meshes to InstancedMesh, cap DPR, and add full .dispose() cleanup.',
    placeholderAr: 'الصق كود Three.js / React Three Fiber أو حلقة requestAnimationFrame...',
    sampleInput: `function animate() {
  const delta = new THREE.Vector3().subVectors(targetPos, mesh.position);
  mesh.position.addScaledVector(delta, 0.1);
}`,
  },
  {
    id: 'recipe-refactor',
    titleAr: 'تفكيك وترتيب سكربت مكدس (Refactor to FSM)',
    skillId: 'skill-02-cleancode',
    taskSummaryEn:
      'Refactor this script into clean decoupled modules (FSM + Events/Signals + Data config) without over-engineering.',
    placeholderAr: 'الصق هنا السكربت الذي تريد ترتيبه...',
    sampleInput:
      'PlayerController.cs (340 lines) mixing movement, dash booleans, AudioSource.Play, and HUD text updates inside Update().',
  },
  {
    id: 'recipe-combat',
    titleAr: 'بناء نظام قتال و Hitboxes و Hitstop بدون تكرار الضربة',
    skillId: 'skill-17-combat-hitbox',
    taskSummaryEn:
      'Model Startup/Active/Recovery windows, per-swing HashSet hit deduplication, unified IDamageable context, i-frames, and safe Hitstop.',
    placeholderAr: 'صف مشكلة نظام الضرر أو تكرار إصابة العدو بنفس الضربة...',
    sampleInput:
      'Sword trigger hits the same enemy 4 times during one slash animation and ignores shield parry frames.',
  },
  {
    id: 'recipe-blender',
    titleAr: 'توليد سكربت أتمتة Blender Python (bpy)',
    skillId: 'skill-04-3d-blender',
    taskSummaryEn:
      'Write a safe, idempotent Blender Python (bpy) script for batch mesh hygiene, UV/ORM setup, or glTF/FBX export.',
    placeholderAr: 'صف ما تريد تنفيذه على المجسمات أو الخامات في Blender...',
    sampleInput:
      'Batch process 40 props in collection "Env_Props": apply scale, move origin to bottom center, triangulate, and export each as glTF (+Y up).',
  },
  {
    id: 'recipe-lod-orm',
    titleAr: 'توليد LOD0-LOD3 آلياً ودمج قنوات ORM',
    skillId: 'skill-29-blender-lod-bake',
    taskSummaryEn:
      'Automate LOD0-LOD3 generation via bpy Decimate, bake High-to-Low with 16px padding, and pack AO/Roughness/Metallic into Linear ORM.',
    placeholderAr: 'صف المجسمات والخامات المطلوب خبزها وضغطها...',
    sampleInput:
      'Prop set uses 4 separate 4K PNG textures (AO, Roughness, Metallic, Albedo) all marked sRGB with no LOD chain.',
  },
  {
    id: 'recipe-animation',
    titleAr: 'إصلاح انزلاق الأقدام و Blend Tree والـ Foot IK',
    skillId: 'skill-05-animation',
    taskSummaryEn:
      'Fix locomotion foot-sliding, transition lag, or upper/lower body layering with concrete Blend Tree and Avatar Mask settings.',
    placeholderAr: 'صف مشكلة الأنميشن، إعدادات Blend Tree، أو سرعة الشخصية...',
    sampleInput:
      'Character slides feet during diagonal strafe and jump animation waits 0.4s before starting.',
  },
  {
    id: 'recipe-boss-ai',
    titleAr: 'تنسيق هجوم الأعداء وتصميم أطوار الزعماء (Attack Tokens)',
    skillId: 'skill-32-boss-director',
    taskSummaryEn:
      'Implement an AttackTokenCoordinator, clear audiovisual Telegraph windows, HP-threshold phase transitions, and anti-stunlock poise rules.',
    placeholderAr: 'صف سلوك الأعداء الجماعي أو معركة الزعيم...',
    sampleInput:
      '10 melee skeletons surround player and strike simultaneously with zero warning while Boss repeats charge 5 times.',
  },
  {
    id: 'recipe-netcode-save',
    titleAr: 'تأمين اللعب الجماعي (Server-Auth) وأنظمة الحفظ (Save DTO)',
    skillId: 'skill-33-multiplayer-netcode',
    taskSummaryEn:
      'Enforce Server/Host authority, buffered client prediction & reconciliation, and atomic versioned SaveDTO migrations.',
    placeholderAr: 'صف مشكلة الشبكة / الغش / تزامن المواقع أو تلف ملفات الحفظ...',
    sampleInput:
      'Clients send DealDamageServerRpc(targetId, damage) directly; old v1.0 saves crash when new inventory slots load.',
  },
  {
    id: 'recipe-debug-qa',
    titleAr: 'تتبع الأخطاء، تسرب الذاكرة، واختبارات QA الآلية',
    skillId: 'skill-06-debug',
    taskSummaryEn:
      'Apply 4-step root-cause debugging (Reproduce, Isolate, Root Cause, Minimal Patch), add leak guards, and specify unit/soak verification.',
    placeholderAr: 'الصق رسالة الخطأ (Stacktrace) أو وصف وقت حدوث الانهيار/التسرب...',
    sampleInput:
      'MissingReferenceException in OnDamageTaken after reloading level 2. RAM increases by 55MB per reload.',
  },
];

export function TaskLauncher({
  config,
  allSkills,
  handoffPayload,
  onHandoffToLab,
  onHardenSkill,
}: TaskLauncherProps) {
  const [selectedRecipeId, setSelectedRecipeId] = useState(TASK_RECIPES[0].id);
  const [skillOverrideId, setSkillOverrideId] = useState<string>('auto');
  const [userContext, setUserContext] = useState(TASK_RECIPES[0].sampleInput);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [copiedFix, setCopiedFix] = useState(false);
  const [copiedHandoff, setCopiedHandoff] = useState(false);
  const [hardenedSuccess, setHardenedSuccess] = useState(false);
  const [fixLoading, setFixLoading] = useState(false);
  const [fixPhase, setFixPhase] = useState<'executing' | 'correcting' | null>(null);
  const [fixError, setFixError] = useState<string | null>(null);
  const [liveFixOutput, setLiveFixOutput] = useState('');
  const [liveFixModel, setLiveFixModel] = useState<string | null>(null);
  const [fixIterations, setFixIterations] = useState<ExecutionIteration[]>([]);
  const [copiedQuickFixId, setCopiedQuickFixId] = useState<string | null>(null);
  const [sourceAi, setSourceAi] = useState<string>('ChatGPT');
  const [targetAi, setTargetAi] = useState<string>('Cursor');
  const [nextHandoffSkillId, setNextHandoffSkillId] = useState<string>('');
  const [handoffBanner, setHandoffBanner] = useState<string | null>(null);
  const [handoffHistory, setHandoffHistory] = useState<HandoffHistoryStep[]>([]);
  const [useContextSlicer, setUseContextSlicer] = useState(false);
  const [prePatchNotice, setPrePatchNotice] = useState<string | null>(null);
  const [preApplyBackup, setPreApplyBackup] = useState<string | null>(null);
  const [autoHardenOnFail, setAutoHardenOnFail] = useState(true);
  const [liveViewMode, setLiveViewMode] = useState<'full' | 'diff'>('full');
  const [copiedDiff, setCopiedDiff] = useState(false);
  const [selectedPipelineId, setSelectedPipelineId] = useState(GAMEDEV_PIPELINES[0].id);
  const [pipelineRunning, setPipelineRunning] = useState(false);
  const [pipelineActiveStage, setPipelineActiveStage] = useState<string | null>(null);
  const [pipelineResults, setPipelineResults] = useState<PipelineStageResult[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Sync incoming handoff from Library or external trigger
  useEffect(() => {
    if (!handoffPayload) return;
    if (handoffPayload.skillId && allSkills.some((s) => s.id === handoffPayload.skillId)) {
      setSkillOverrideId(handoffPayload.skillId);
      const matchingRecipe = TASK_RECIPES.find((r) => r.skillId === handoffPayload.skillId);
      setSelectedRecipeId(matchingRecipe ? matchingRecipe.id : TASK_RECIPES[0].id);
    }
    if (handoffPayload.contextText !== undefined) {
      setUserContext(handoffPayload.contextText);
    }
    if (handoffPayload.sourceLabelAr) {
      setHandoffBanner(handoffPayload.sourceLabelAr);
    }
    setHandoffHistory([]);
    setLiveFixOutput('');
    setFixError(null);
    setHardenedSuccess(false);
  }, [handoffPayload, allSkills]);

  // Guard stale custom skill IDs when a custom skill is deleted
  useEffect(() => {
    if (skillOverrideId !== 'auto' && !allSkills.some((s) => s.id === skillOverrideId)) {
      setSkillOverrideId('auto');
    }
  }, [allSkills, skillOverrideId]);

  const activeRecipe = useMemo(
    () => TASK_RECIPES.find((r) => r.id === selectedRecipeId) ?? TASK_RECIPES[0],
    [selectedRecipeId]
  );

  const codeScan = useMemo(() => scanGameCode(userContext), [userContext]);

  const routeCandidates = useMemo(
    () => routeTaskToSkills(userContext, codeScan, allSkills, config.engine),
    [userContext, codeScan, allSkills, config.engine]
  );

  const matchedSkillId =
    skillOverrideId !== 'auto'
      ? skillOverrideId
      : activeRecipe.skillId === 'auto'
        ? routeCandidates[0]?.skill.id ?? codeScan.recommendedSkillId
        : activeRecipe.skillId;

  const matchedSkill = useMemo(
    () => allSkills.find((s) => s.id === matchedSkillId) ?? allSkills[0],
    [allSkills, matchedSkillId]
  );

  useEffect(() => {
    const suggested =
      matchedSkill?.handoffNextIds?.find((id) => allSkills.some((s) => s.id === id)) ??
      allSkills.find((s) => s.id !== matchedSkill?.id)?.id ??
      matchedSkill?.id ??
      '';
    setNextHandoffSkillId(suggested);
  }, [matchedSkill, allSkills]);

  const compiledSkillSystem = useMemo(
    () =>
      compileStandaloneSkill(matchedSkill, config, 'chatgpt-prompt', {
        executionOnly: true,
      }).content,
    [matchedSkill, config]
  );

  const liveFixAudit = useMemo(
    () => (liveFixOutput.trim() ? auditChatGPTResponse(liveFixOutput, undefined, config.engine) : null),
    [liveFixOutput, config.engine]
  );

  const sliceResult = useMemo(() => sliceCodeContext(userContext), [userContext]);

  const contextForAi = useMemo(() => {
    const raw = userContext.trim() || activeRecipe.sampleInput;
    if (useContextSlicer && sliceResult.wasSliced) {
      return sliceResult.slicedCode;
    }
    return raw;
  }, [userContext, activeRecipe.sampleInput, useContextSlicer, sliceResult]);

  const userTaskPayload = useMemo(() => {
    const objective =
      codeScan.summaryEn && activeRecipe.skillId === 'auto' && skillOverrideId === 'auto'
        ? codeScan.summaryEn
        : activeRecipe.taskSummaryEn;

    const triageHeader = [
      `[STATIC_TRIAGE]`,
      `BOTTLENECK: ${codeScan.triage.bottleneck}`,
      `HYPOTHESIS: ${codeScan.triage.hypothesisEn}`,
      codeScan.hotPathFunctions.length > 0
        ? `HOT_PATHS: ${codeScan.hotPathFunctions.join(', ')}`
        : '',
      codeScan.triage.lockedSignatures.length > 0
        ? `LOCKED_SIGNATURES: ${codeScan.triage.lockedSignatures.join(', ')}`
        : '',
    ]
      .filter(Boolean)
      .join('\n');

    const detectedHints =
      codeScan.issues.length > 0
        ? `\nPRE-SCAN FINDINGS (${codeScan.detectedLanguage}):\n${codeScan.issues
            .map((iss) => `- Line ${iss.line}: ${iss.titleAr}`)
            .join('\n')}\n`
        : '';

    const isUltraCompact =
      config.tokenCompression === 'ultra-lean' || config.modelProfile === 'compact-local';

    return [
      `TASK: ${objective}`,
      triageHeader,
      detectedHints,
      `CONTEXT:`,
      contextForAi,
      isUltraCompact
        ? `FORMAT: Diagnosis->Plan(<=3)->${config.diffFirstOnly ? 'DiffOnly' : 'Code'}->Verify. Zero fluff.`
        : `\nRemember: Zero greetings. Follow Diagnosis -> Plan (max 3 bullets) -> Minimal Diff/Script -> Verification Step.`,
    ]
      .filter(Boolean)
      .join('\n');
  }, [activeRecipe, contextForAi, codeScan, skillOverrideId, config]);

  const liveFixExtractedCode = useMemo(
    () => (liveFixOutput ? extractPrimaryCodeFromResponse(liveFixOutput) : ''),
    [liveFixOutput]
  );

  const liveFixDiffLines = useMemo(() => {
    if (!liveFixExtractedCode) return [];
    return computeLineDiff(userContext.trim() || activeRecipe.sampleInput, liveFixExtractedCode);
  }, [userContext, activeRecipe.sampleInput, liveFixExtractedCode]);

  const combinedPrompt = useMemo(
    () =>
      config.tokenCompression === 'ultra-lean' || config.modelProfile === 'compact-local'
        ? [compiledSkillSystem, `---`, userTaskPayload].join('\n')
        : [`APPLY THIS SKILL STRICTLY:`, compiledSkillSystem, ``, `---`, userTaskPayload].join('\n'),
    [compiledSkillSystem, userTaskPayload, config.tokenCompression, config.modelProfile]
  );

  const nextSkillObj = useMemo(
    () => allSkills.find((s) => s.id === nextHandoffSkillId) ?? allSkills[0],
    [allSkills, nextHandoffSkillId]
  );

  const handoffPacketText = useMemo(() => {
    const scanSummary =
      codeScan.issues.length > 0
        ? codeScan.issues.map((i) => `Line ${i.line}: ${i.titleAr}`).join(' | ')
        : 'No static blocker patterns detected';

    const snippetPreview = (liveFixOutput.trim() || userContext.trim())
      .split('\n')
      .slice(0, 18)
      .join('\n');

    return [
      `=== MULTI-AI TASK HANDOFF PACKET ===`,
      `From Tool: ${sourceAi} (${matchedSkill.index}. ${matchedSkill.nameEn})`,
      `To Tool: ${targetAi} (${nextSkillObj.index}. ${nextSkillObj.nameEn})`,
      `Engine Budget: ${config.engine} | ${config.platform.toUpperCase()} | ${config.targetFps} FPS | Max ${config.drawCallBudget} Draw Calls`,
      ``,
      `1. Goal & Scope: ${activeRecipe.taskSummaryEn}`,
      `2. Static Scan Notes (${codeScan.detectedLanguage}): ${scanSummary}`,
      `3. Locked Context / Latest Output Snapshot:`,
      snippetPreview,
      ``,
      `4. Next Verification Gate: Execute ${nextSkillObj.index} (${nextSkillObj.slug}) checklist strictly with Diff-First patching and verify in Profiler/Tests.`,
    ].join('\n');
  }, [
    sourceAi,
    targetAi,
    matchedSkill,
    nextSkillObj,
    config,
    activeRecipe.taskSummaryEn,
    codeScan,
    liveFixOutput,
    userContext,
  ]);

  const tokens = estimateTokenCount(combinedPrompt);
  const tokenSavingsPct = useMemo(
    () => estimateTokenSavingsPct(config, allSkills),
    [config, allSkills]
  );

  const handleCopy = async () => {
    if (await copyTextToClipboard(combinedPrompt)) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleCopyFix = async () => {
    if (await copyTextToClipboard(liveFixOutput)) {
      setCopiedFix(true);
      window.setTimeout(() => setCopiedFix(false), 1800);
    }
  };

  const handleCopyHandoffPacket = async () => {
    if (await copyTextToClipboard(handoffPacketText)) {
      setCopiedHandoff(true);
      window.setTimeout(() => setCopiedHandoff(false), 1800);
    }
  };

  const handleAdvanceToNextSkill = () => {
    if (!nextSkillObj) return;
    setHandoffHistory((prev) => [
      ...prev,
      {
        skillId: matchedSkill.id,
        skillIndex: matchedSkill.index,
        skillNameAr: matchedSkill.nameAr,
        previousContext: userContext,
        previousOverrideId: skillOverrideId,
      },
    ]);
    setUserContext(handoffPacketText);
    setSkillOverrideId(nextSkillObj.id);
    setHandoffBanner(
      `تم تبادل المهمة من ${matchedSkill.index} إلى المهارة ${nextSkillObj.index}. ${nextSkillObj.nameAr}`
    );
    setLiveFixOutput('');
    setFixError(null);
    setUploadedFileName(null);
    setHardenedSuccess(false);
  };

  const handleUndoHandoff = () => {
    setHandoffHistory((prev) => {
      if (prev.length === 0) return prev;
      const lastStep = prev[prev.length - 1];
      setUserContext(lastStep.previousContext);
      setSkillOverrideId(lastStep.previousOverrideId);
      setHandoffBanner(`تم التراجع إلى الخطوة ${lastStep.skillIndex}. ${lastStep.skillNameAr}`);
      setLiveFixOutput('');
      setFixError(null);
      return prev.slice(0, -1);
    });
  };

  const maybeAutoHardenLive = (responseText: string) => {
    if (!autoHardenOnFail || !responseText.trim()) return;
    const audited = auditChatGPTResponse(responseText, undefined, config.engine);
    if (audited.failCount > 0 && audited.suggestedHardeningRules.length > 0) {
      onHardenSkill(audited.suggestedHardeningRules, matchedSkill.id);
      setHardenedSuccess(true);
      window.setTimeout(() => setHardenedSuccess(false), 2600);
    }
  };

  const runSimulation = async (
    customPromptOverride?: string,
    autoCorrect = false
  ) => {
    setFixLoading(true);
    setFixPhase('executing');
    setFixError(null);
    setLiveFixModel(null);
    setHardenedSuccess(false);
    try {
      if (autoCorrect && !customPromptOverride) {
        const loop = await runSkillWithAutoCorrection({
          systemInstruction: compiledSkillSystem,
          userPrompt: userTaskPayload,
          targetEngine: config.engine,
          autoCorrect: true,
          onPhaseChange: setFixPhase,
        });
        setLiveFixModel(loop.finalModel);
        setLiveFixOutput(loop.finalOutput);
        setFixIterations(loop.iterations);
        if (loop.finalAudit.failCount > 0 && autoHardenOnFail) {
          maybeAutoHardenLive(loop.finalOutput);
        }
      } else {
        const result = await executeSkillPrompt({
          systemInstruction: compiledSkillSystem,
          userPrompt: customPromptOverride ?? userTaskPayload,
          mode: customPromptOverride ? 'correct' : 'execute',
        });
        setLiveFixModel(result.model);
        setLiveFixOutput(result.text);
        setFixIterations([]);
        maybeAutoHardenLive(result.text);
      }
    } catch (err: unknown) {
      setFixError(
        err instanceof Error ? err.message : 'Unable to reach /api/simulate-skill endpoint.'
      );
    } finally {
      setFixLoading(false);
      setFixPhase(null);
    }
  };

  const handleRetryWithCorrection = () => {
    if (!liveFixAudit?.combinedFollowUpPrompt) return;
    const retryPayload = [
      userTaskPayload,
      '',
      '--- PREVIOUS DRAFT TO FIX ---',
      liveFixOutput,
      '',
      liveFixAudit.combinedFollowUpPrompt,
    ].join('\n');
    void runSimulation(retryPayload, false);
  };

  const handleHardenFromLiveFix = () => {
    if (!liveFixAudit?.suggestedHardeningRules.length) return;
    onHardenSkill(liveFixAudit.suggestedHardeningRules, matchedSkill.id);
    setHardenedSuccess(true);
    window.setTimeout(() => setHardenedSuccess(false), 2200);
  };

  const handleApplyPrePatch = () => {
    const res = applyDeterministicQuickFixes(userContext);
    if (res.appliedCount === 0) return;
    setPreApplyBackup(userContext);
    setUserContext(res.patchedCode);
    setPrePatchNotice(
      `تم تطبيق ${res.appliedCount} إصلاح حتمي محلياً (0 توكن): ${res.appliedTitles.join(' · ')}`
    );
  };

  const handleApplyLivePatchToContext = () => {
    if (!liveFixExtractedCode) return;
    setPreApplyBackup(userContext);
    setUserContext(liveFixExtractedCode);
    setPrePatchNotice(
      `تم تطبيق الرقعة النظيفة من ${matchedSkill.index}. ${matchedSkill.nameAr} على الكود مع حفظ نسخة للتراجع.`
    );
  };

  const handleUndoApplyPatch = () => {
    if (preApplyBackup === null) return;
    setUserContext(preApplyBackup);
    setPreApplyBackup(null);
    setPrePatchNotice('تم التراجع عن آخر تطبيق واستعادة الكود السابق.');
  };

  const handleCopyUnifiedDiff = async () => {
    if (!liveFixExtractedCode) return;
    const patch = formatUnifiedDiff(userContext.trim() || activeRecipe.sampleInput, liveFixExtractedCode);
    if (await copyTextToClipboard(patch)) {
      setCopiedDiff(true);
      window.setTimeout(() => setCopiedDiff(false), 1800);
    }
  };

  const handleRunSelectedPipeline = async (
    startStageIndex = 0,
    resumeContext?: string
  ) => {
    const preset =
      GAMEDEV_PIPELINES.find((p) => p.id === selectedPipelineId) ?? GAMEDEV_PIPELINES[0];
    setPipelineRunning(true);
    if (startStageIndex === 0) {
      setPipelineResults([]);
    } else {
      setPipelineResults((prev) => prev.filter((r) => r.stageIndex < startStageIndex));
    }
    setFixError(null);
    try {
      await runSkillPipeline({
        skillIds: preset.skillIds,
        allSkills,
        config,
        initialContext: resumeContext ?? contextForAi,
        startStageIndex,
        onStageStart: (idx, sk) => {
          setPipelineActiveStage(`المرحلة ${idx + 1}/${preset.skillIds.length}: ${sk.nameAr}`);
        },
        onStageComplete: (stageRes) => {
          setPipelineResults((prev) => [...prev, stageRes]);
        },
      });
    } catch (err: unknown) {
      setFixError(
        err instanceof Error ? err.message : 'Unable to complete multi-skill pipeline.'
      );
    } finally {
      setPipelineRunning(false);
      setPipelineActiveStage(null);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const content = await file.text();
      setSelectedRecipeId('recipe-autoscan');
      setSkillOverrideId('auto');
      setUserContext(content);
      setUploadedFileName(file.name);
      setHandoffBanner(null);
      setHandoffHistory([]);
      setLiveFixOutput('');
      setFixError(null);
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            {TASK_RECIPES.length} مسار عمل · فحص ثابت وتصحيح آلي وتبادل سياق متسلسل
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            منشئ المهام وفاحص الأكواد وتبادل السياق
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            الصق كودك أو ارفع ملفاً (.cs / .cpp / .gd / .ts / .py / .glsl / .hlsl) ليتم توجيهه لأدق
            مهارة من الـ {allSkills.length} مهارة، مع إصلاح فوري وإعادة تصحيح أو تمرير للمهارة التالية.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 whitespace-nowrap shrink-0">
            <input
              type="checkbox"
              checked={autoHardenOnFail}
              onChange={(e) => setAutoHardenOnFail(e.target.checked)}
              className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-700"
            />
            <span>تقسية تلقائية للمهارة</span>
          </label>
          <button
            type="button"
            disabled={fixLoading}
            onClick={() => void runSimulation(undefined, true)}
            className="inline-flex items-center gap-2 rounded-lg border border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 px-3.5 py-2 text-xs font-semibold text-blue-900 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${fixLoading ? 'animate-spin' : ''}`} />
            <span>
              {fixLoading
                ? fixPhase === 'correcting'
                  ? 'جاري التصحيح الذاتي...'
                  : 'جاري التنفيذ...'
                : 'تنفيذ + تصحيح ذاتي'}
            </span>
          </button>
          <button
            type="button"
            disabled={fixLoading}
            onClick={() => void runSimulation(undefined, false)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            <Play className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
            <span>توليد سريع هنا</span>
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>تم نسخ برومبت المهمة</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>نسخ البرومبت الجاهز لـ ChatGPT</span>
              </>
            )}
          </button>
        </div>
      </div>

      {(handoffBanner || handoffHistory.length > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/50 dark:bg-blue-950/30 px-4 py-2.5 text-xs text-blue-900 dark:text-blue-200">
          <div className="flex flex-wrap items-center gap-2">
            {handoffHistory.length > 0 && (
              <span className="font-mono-code font-semibold tabular-nums" dir="ltr">
                {handoffHistory.map((h) => h.skillIndex).join(' -> ')} -&gt; {matchedSkill.index}
              </span>
            )}
            {handoffBanner && <span>{handoffBanner}</span>}
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {handoffHistory.length > 0 && (
              <button
                type="button"
                onClick={handleUndoHandoff}
                className="inline-flex items-center gap-1 font-semibold hover:underline whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5" />
                <span>تراجع خطوة</span>
              </button>
            )}
            {handoffBanner && (
              <button
                type="button"
                onClick={() => setHandoffBanner(null)}
                className="font-semibold hover:underline whitespace-nowrap"
              >
                إخفاء
              </button>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <aside className="max-h-[760px] overflow-y-auto space-y-2 lg:col-span-4 pl-1">
          {TASK_RECIPES.map((recipe) => {
            const active = recipe.id === activeRecipe.id;
            return (
              <button
                key={recipe.id}
                type="button"
                onClick={() => {
                  setSelectedRecipeId(recipe.id);
                  setSkillOverrideId('auto');
                  setUserContext(recipe.sampleInput);
                  setUploadedFileName(null);
                  setHandoffBanner(null);
                  setHandoffHistory([]);
                  setLiveFixOutput('');
                  setFixError(null);
                }}
                className={`flex w-full flex-col items-start rounded-xl border p-3.5 text-right transition-colors ${
                  active
                    ? 'border-blue-700 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {recipe.titleAr}
                </span>
                <span
                  className="mt-1 text-xs text-slate-500 dark:text-slate-400 font-mono-code"
                  dir="ltr"
                >
                  {recipe.skillId === 'auto' ? 'auto-route via static scan' : recipe.skillId}
                </span>
              </button>
            );
          })}
        </aside>

        <div className="space-y-4 lg:col-span-8">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="task-context-input"
                className="text-sm font-bold text-slate-900 dark:text-slate-100"
              >
                1. الصق الكود أو ارفع ملفاً من مشروعك
              </label>

              <div className="flex flex-wrap items-center gap-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".cs,.cpp,.h,.gd,.ts,.tsx,.py,.glsl,.hlsl,.shader,.gdshader,.txt"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>رفع ملف كود / شيدر</span>
                </button>
                {codeScan.quickFixes.length > 0 && (
                  <button
                    type="button"
                    onClick={handleApplyPrePatch}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-700 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 px-3 py-1.5 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-950 whitespace-nowrap shrink-0"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>تطبيق {codeScan.quickFixes.length} إصلاح محلياً (0 توكن)</span>
                  </button>
                )}
                {sliceResult.wasSliced && (
                  <button
                    type="button"
                    onClick={() => setUseContextSlicer((v) => !v)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                      useContextSlicer
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Scissors className="h-3.5 w-3.5" />
                    <span>
                      {useContextSlicer
                        ? `تقطيع السياق مفعل (وفر ${sliceResult.savingsPct}%)`
                        : `تقطيع السياق الذكي (وفر ${sliceResult.savingsPct}%)`}
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setUserContext(activeRecipe.sampleInput);
                    setUploadedFileName(null);
                    setPrePatchNotice(null);
                    setHandoffHistory([]);
                    setLiveFixOutput('');
                    setFixError(null);
                  }}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  تعبئة مثال تجريبي
                </button>
              </div>
            </div>

            {(prePatchNotice || preApplyBackup !== null) && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                <span>{prePatchNotice || 'تم تعديل الكود محلياً مع حفظ نسخة سابقة.'}</span>
                <div className="flex items-center gap-3 shrink-0">
                  {preApplyBackup !== null && (
                    <button
                      type="button"
                      onClick={handleUndoApplyPatch}
                      className="inline-flex items-center gap-1 font-semibold hover:underline whitespace-nowrap"
                    >
                      <Undo2 className="h-3.5 w-3.5" />
                      <span>تراجع عن التطبيق</span>
                    </button>
                  )}
                  {prePatchNotice && (
                    <button
                      type="button"
                      onClick={() => setPrePatchNotice(null)}
                      className="font-semibold hover:underline whitespace-nowrap"
                    >
                      إخفاء
                    </button>
                  )}
                </div>
              </div>
            )}

            {uploadedFileName && (
              <div className="flex items-center justify-between rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/30 px-3 py-2 text-xs text-blue-900 dark:text-blue-300">
                <span className="font-mono-code" dir="ltr">
                  {uploadedFileName}
                </span>
                <span className="tabular-nums">{codeScan.lineCount} سطر</span>
              </div>
            )}

            <textarea
              id="task-context-input"
              rows={7}
              dir="auto"
              value={userContext}
              onChange={(e) => {
                setUserContext(e.target.value);
                if (uploadedFileName) setUploadedFileName(null);
              }}
              placeholder={activeRecipe.placeholderAr}
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-3 text-xs leading-relaxed text-slate-900 dark:text-slate-100 font-mono-code placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none"
            />

            {/* Skill Override Selector + Live Pre-Scan Findings */}
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900 dark:text-slate-100">
                    نتيجة الفحص الفوري ({codeScan.detectedLanguage})
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                    {codeScan.lineCount} سطر · {codeScan.issues.length} ملاحظات
                  </span>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="task-skill-override"
                    className="text-xs font-medium text-slate-600 dark:text-slate-400 whitespace-nowrap"
                  >
                    المهارة المطبقة:
                  </label>
                  <select
                    id="task-skill-override"
                    value={skillOverrideId}
                    onChange={(e) => setSkillOverrideId(e.target.value)}
                    className="max-w-[280px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
                  >
                    <option value="auto">
                      تلقائي ({matchedSkill.index}: {matchedSkill.nameAr})
                    </option>
                    {allSkills.map((sk) => (
                      <option key={sk.id} value={sk.id}>
                        {sk.index}. {sk.nameAr}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-200 dark:border-slate-800 pt-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                <span>
                  <strong className="text-slate-900 dark:text-slate-100">تشخيص الاختناق:</strong>{' '}
                  {codeScan.triage.bottleneckLabelAr}{' '}
                  <span className="font-mono-code text-slate-500" dir="ltr">
                    ({codeScan.triage.bottleneck})
                  </span>
                </span>
                {codeScan.hotPathFunctions.length > 0 && (
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">المسار الساخن:</strong>{' '}
                    <span className="font-mono-code" dir="ltr">
                      {codeScan.hotPathFunctions.join(', ')}
                    </span>
                  </span>
                )}
                {codeScan.triage.lockedSignatures.length > 0 && (
                  <span>
                    <strong className="text-slate-900 dark:text-slate-100">التوقيعات المقفلة:</strong>{' '}
                    <span className="font-mono-code" dir="ltr">
                      {codeScan.triage.lockedSignatures.slice(0, 5).join(', ')}
                    </span>
                  </span>
                )}
              </div>

              {routeCandidates.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-slate-200 dark:border-slate-800 pt-3 text-xs">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    أعلى المهارات المرشحة:
                  </span>
                  {routeCandidates.map((cand) => {
                    const isSelected = matchedSkill.id === cand.skill.id;
                    return (
                      <button
                        key={cand.skill.id}
                        type="button"
                        onClick={() => setSkillOverrideId(cand.skill.id)}
                        title={cand.reasonsAr.join(' · ')}
                        className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                          isSelected
                            ? 'border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/50 text-blue-900 dark:text-blue-200'
                            : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {cand.skill.index}. {cand.skill.nameAr} ({cand.confidencePct}%)
                      </button>
                    );
                  })}
                </div>
              )}

              {codeScan.issues.length > 0 ? (
                <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
                  {codeScan.issues.map((issue) => (
                    <div key={issue.id} className="flex items-start gap-2.5 p-3 text-xs">
                      {issue.severity === 'critical' ? (
                        <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                      ) : (
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                      )}
                      <div className="space-y-0.5">
                        <p className="font-semibold text-slate-900 dark:text-slate-100">
                          سطر {issue.line}: {issue.titleAr}
                        </p>
                        <p className="text-slate-600 dark:text-slate-400">{issue.suggestionAr}</p>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  لم تُرصد مخالفات نمطية مباشرة في النص المدخل — تم تجهيز البرومبت بالمهارة المناسبة.
                </p>
              )}

              {codeScan.quickFixes.length > 0 && (
                <div className="space-y-2 border-t border-slate-200 dark:border-slate-800 pt-3">
                  <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                    تصحيحات فورية حتمية جاهزة للنسخ (بدون انتظار نموذج):
                  </p>
                  <div className="space-y-2">
                    {codeScan.quickFixes.map((fix) => (
                      <div
                        key={fix.id}
                        className="rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-white dark:bg-slate-900 p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                            سطر {fix.line}: {fix.titleAr}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              if (await copyTextToClipboard(fix.afterSnippet)) {
                                setCopiedQuickFixId(fix.id);
                                window.setTimeout(() => setCopiedQuickFixId(null), 1600);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            {copiedQuickFixId === fix.id ? (
                              <>
                                <Check className="h-3 w-3 text-emerald-600" />
                                <span>تم النسخ</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3 w-3" />
                                <span>نسخ البديل</span>
                              </>
                            )}
                          </button>
                        </div>
                        <pre
                          dir="ltr"
                          className="overflow-x-auto rounded bg-slate-900 dark:bg-slate-950 p-2.5 text-[11px] leading-relaxed text-emerald-300 font-mono-code whitespace-pre-wrap"
                        >
                          {fix.afterSnippet}
                        </pre>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Live Fix Result Section (if executed or loading or error) */}
            {(fixLoading || fixError || liveFixOutput) && (
              <div className="rounded-xl border border-blue-200 dark:border-blue-900/70 bg-blue-50/30 dark:bg-blue-950/20 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                      نتيجة الإصلاح الفوري بالمهارة
                      {liveFixModel ? ` (${liveFixModel})` : ''}
                    </p>
                    {liveFixAudit && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        درجة الامتثال: {liveFixAudit.readinessScore}/100 · نسبة الإشارة:{' '}
                        {liveFixAudit.signalToNoiseRatio}% · الكود: {liveFixAudit.codeBlocksCount}{' '}
                        كتل
                        {fixIterations.length > 1
                          ? ` · تحسّن حلقة التصحيح: ${fixIterations[0].audit.readinessScore} → ${fixIterations[1].audit.readinessScore}/100`
                          : ''}
                      </p>
                    )}
                  </div>

                  {liveFixOutput && (
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {liveFixAudit?.combinedFollowUpPrompt && (
                        <button
                          type="button"
                          disabled={fixLoading}
                          onClick={handleRetryWithCorrection}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-amber-600 dark:border-amber-500 bg-amber-50 dark:bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-900 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-950 whitespace-nowrap shrink-0"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                          <span>إعادة المحاولة بالتصحيح</span>
                        </button>
                      )}
                      {liveFixAudit && liveFixAudit.suggestedHardeningRules.length > 0 && (
                        <button
                          type="button"
                          onClick={handleHardenFromLiveFix}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-blue-700 dark:border-blue-500 bg-blue-50 dark:bg-blue-950/40 px-3 py-1.5 text-xs font-semibold text-blue-900 dark:text-blue-200 hover:bg-blue-100 dark:hover:bg-blue-950 whitespace-nowrap shrink-0"
                        >
                          <ShieldPlus className="h-3.5 w-3.5" />
                          <span>
                            {hardenedSuccess ? 'تمت تقوية المهارة' : 'تقوية المهارة من الملاحظات'}
                          </span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onHandoffToLab({
                            skillId: matchedSkill.id,
                            pastedResponse: liveFixOutput,
                            sourceLabelAr: `تم تمرير نتيجة ${matchedSkill.index}. ${matchedSkill.nameAr} للفحص`,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        <FlaskConical className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                        <span>فحص النتيجة في المختبر</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyFix}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
                      >
                        {copiedFix ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-400" />
                            <span>تم نسخ الحل</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            <span>نسخ الحل المصلّح</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>

                {fixError && (
                  <div className="flex items-start gap-2 rounded-lg border border-rose-200 dark:border-rose-900 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs text-rose-900 dark:text-rose-200">
                    <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700 dark:text-rose-400" />
                    <span dir="ltr" className="font-mono-code">
                      {fixError}
                    </span>
                  </div>
                )}

                {fixLoading ? (
                  <div className="space-y-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
                    <div className="h-3 w-1/2 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-20 w-full rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                    <div className="h-3 w-2/3 rounded bg-slate-200 dark:bg-slate-800 animate-pulse" />
                  </div>
                ) : (
                  liveFixOutput && (
                    <>
                      {liveFixExtractedCode && (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-0.5 text-xs">
                            <button
                              type="button"
                              onClick={() => setLiveViewMode('full')}
                              className={`rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                                liveViewMode === 'full'
                                  ? 'bg-slate-900 dark:bg-blue-700 text-white'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                              }`}
                            >
                              الرد الكامل
                            </button>
                            <button
                              type="button"
                              onClick={() => setLiveViewMode('diff')}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-semibold transition-colors whitespace-nowrap ${
                                liveViewMode === 'diff'
                                  ? 'bg-slate-900 dark:bg-blue-700 text-white'
                                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900'
                              }`}
                            >
                              <GitCompare className="h-3 w-3" />
                              <span>معاينة الفروقات (Diff)</span>
                            </button>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={handleApplyLivePatchToContext}
                              className="inline-flex items-center gap-1 rounded-md border border-emerald-700 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 px-2.5 py-1 text-xs font-semibold text-emerald-900 dark:text-emerald-200 hover:bg-emerald-100 dark:hover:bg-emerald-950 whitespace-nowrap shrink-0"
                            >
                              <Sparkles className="h-3 w-3" />
                              <span>تطبيق التعديل على الكود</span>
                            </button>
                            <button
                              type="button"
                              onClick={handleCopyUnifiedDiff}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                            >
                              {copiedDiff ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-600" />
                                  <span>تم نسخ Diff</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>نسخ Unified Diff</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>
                      )}

                      {liveViewMode === 'diff' && liveFixExtractedCode ? (
                        <div
                          dir="ltr"
                          className="max-h-[360px] overflow-auto rounded-lg border border-slate-800 bg-slate-950 p-3 text-[11px] leading-relaxed font-mono-code"
                        >
                          {liveFixDiffLines.map((line, dIdx) => (
                            <div
                              key={dIdx}
                              className={`px-2 py-0.5 whitespace-pre-wrap ${
                                line.kind === 'add'
                                  ? 'bg-emerald-950/70 text-emerald-300'
                                  : line.kind === 'del'
                                    ? 'bg-rose-950/70 text-rose-300'
                                    : 'text-slate-400'
                              }`}
                            >
                              <span className="inline-block w-5 select-none opacity-70">
                                {line.kind === 'add' ? '+' : line.kind === 'del' ? '-' : ' '}
                              </span>
                              {line.text}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <pre
                          dir="auto"
                          className="max-h-[360px] overflow-auto rounded-lg bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 p-4 text-xs leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
                        >
                          {liveFixOutput}
                        </pre>
                      )}
                      {liveFixAudit && (
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          {liveFixAudit.findings.map((f) => (
                            <span
                              key={f.id}
                              className={`inline-flex items-center gap-1 ${
                                f.status === 'pass'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : f.status === 'warn'
                                    ? 'text-amber-700 dark:text-amber-400'
                                    : 'text-rose-700 dark:text-rose-400'
                              }`}
                            >
                              {f.status === 'pass' ? (
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              ) : (
                                <AlertTriangle className="h-3.5 w-3.5" />
                              )}
                              <span>{f.labelAr}</span>
                            </span>
                          ))}
                        </div>
                      )}
                    </>
                  )
                )}
              </div>
            )}

            {/* Multi-Skill Automated DAG Pipeline */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                  <Layers className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <span>تشغيل سلسلة مهارات تلقائية (Multi-Skill Pipeline)</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  يمرر عقد تسليم مضغوط تلقائياً من كل مهارة للتالية مع تصحيح ذاتي
                </span>
              </div>

              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <select
                  aria-label="اختيار سلسلة المهارات"
                  value={selectedPipelineId}
                  onChange={(e) => setSelectedPipelineId(e.target.value)}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
                >
                  {GAMEDEV_PIPELINES.map((pipe) => (
                    <option key={pipe.id} value={pipe.id}>
                      {pipe.titleAr}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={pipelineRunning || fixLoading}
                  onClick={() => void handleRunSelectedPipeline()}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${pipelineRunning ? 'animate-spin' : ''}`} />
                  <span>{pipelineRunning ? pipelineActiveStage || 'جاري التنفيذ...' : 'تشغيل السلسلة كاملة'}</span>
                </button>
              </div>

              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {GAMEDEV_PIPELINES.find((p) => p.id === selectedPipelineId)?.descAr}
              </p>

              {pipelineResults.length > 0 && (
                <div className="space-y-2 border-t border-slate-100 dark:border-slate-800 pt-3">
                  {pipelineResults.map((stage) => {
                    const activePipe =
                      GAMEDEV_PIPELINES.find((p) => p.id === selectedPipelineId) ??
                      GAMEDEV_PIPELINES[0];
                    const hasNextStage = stage.stageIndex + 1 < activePipe.skillIds.length;
                    return (
                      <div
                        key={stage.stageIndex}
                        className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-900 dark:text-slate-100">
                            المرحلة {stage.stageIndex + 1}: {stage.skill.index}. {stage.skill.nameAr}
                          </span>
                          <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                            <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                              الامتثال: {stage.audit.readinessScore}/100
                            </span>
                            <span className="text-slate-500 dark:text-slate-400">
                              {stage.durationMs}ms
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setLiveFixOutput(stage.output);
                                setSkillOverrideId(stage.skill.id);
                              }}
                              className="font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                            >
                              عرض النتيجة الكاملة
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setPreApplyBackup(userContext);
                                const extracted = extractPrimaryCodeFromResponse(stage.output);
                                setUserContext(extracted || stage.handoffState);
                                setSkillOverrideId(stage.skill.id);
                                setPrePatchNotice(
                                  `تمت استعادة مخرجات المرحلة ${stage.stageIndex + 1} (${stage.skill.nameAr}) كسياق حالي.`
                                );
                              }}
                              className="font-semibold text-slate-700 dark:text-slate-300 hover:underline whitespace-nowrap shrink-0"
                            >
                              استعادة كسياق
                            </button>
                            {hasNextStage && (
                              <button
                                type="button"
                                disabled={pipelineRunning || fixLoading}
                                onClick={() =>
                                  void handleRunSelectedPipeline(
                                    stage.stageIndex + 1,
                                    stage.handoffState
                                  )
                                }
                                className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline disabled:opacity-50 whitespace-nowrap shrink-0"
                              >
                                استكمال السلسلة من هنا
                              </button>
                            )}
                          </div>
                        </div>
                        <pre
                          dir="ltr"
                          className="max-h-28 overflow-auto rounded bg-slate-900 p-2 text-[10px] leading-relaxed text-slate-200 font-mono-code whitespace-pre-wrap"
                        >
                          {stage.handoffState}
                        </pre>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Multi-AI & Skill Handoff Protocol Bar */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold text-slate-900 dark:text-slate-100">
                  <ArrowLeftRight className="h-4 w-4 text-blue-700 dark:text-blue-400" />
                  <span>بروتوكول تبادل المهام بين المهارات والبرامج (Task Handoff)</span>
                </div>
                <span className="text-[11px] text-slate-500 dark:text-slate-400">
                  يحافظ على أسماء الدوال والعقود مع سجل تراجع لكل خطوة
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    من برنامج الذكاء
                  </label>
                  <select
                    value={sourceAi}
                    onChange={(e) => setSourceAi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
                  >
                    {AI_TOOLS.map((tool) => (
                      <option key={tool} value={tool}>
                        {tool}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    إلى برنامج الذكاء
                  </label>
                  <select
                    value={targetAi}
                    onChange={(e) => setTargetAi(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
                  >
                    {AI_TOOLS.map((tool) => (
                      <option key={tool} value={tool}>
                        {tool}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400">
                    المهارة المستقبِلة التالية
                  </label>
                  <select
                    value={nextHandoffSkillId}
                    onChange={(e) => setNextHandoffSkillId(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
                  >
                    {allSkills.map((sk) => {
                      const isSuggested = matchedSkill.handoffNextIds?.includes(sk.id);
                      return (
                        <option key={sk.id} value={sk.id}>
                          {isSuggested ? '★ ' : ''}
                          {sk.index}. {sk.nameAr}
                        </option>
                      );
                    })}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleAdvanceToNextSkill}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <ArrowLeftRight className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                  <span>تمرير المهمة للمهارة التالية</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyHandoffPacket}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  {copiedHandoff ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>تم نسخ حزمة التسليم</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>نسخ حزمة التسليم لـ {targetAi}</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2">
              <span className="text-sm font-bold text-slate-900 dark:text-slate-100">
                2. البرومبت النهائي المحقون بالمهارة ونتائج الفحص
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                ~{tokens} توكن{tokenSavingsPct > 0 ? ` (وفر ${tokenSavingsPct}%)` : ''}
              </span>
            </div>

            <pre
              dir="ltr"
              className="max-h-[380px] overflow-auto rounded-lg bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 p-4 text-xs leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
            >
              {combinedPrompt}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
}
