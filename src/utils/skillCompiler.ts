import { GAMEDEV_ALGORITHMS } from '../data/algorithmPatterns';
import { SKILL_FEW_SHOT_EXAMPLES } from '../data/skillExamples';
import { SKILL_MODULES } from '../data/skillModules';
import { STANDALONE_SKILLS } from '../data/standaloneSkills';
import type {
  ExportTargetId,
  SkillConfig,
  StandaloneFormatId,
  StandaloneSkill,
} from '../types/skill';
import { packPriorityBlocks, type PriorityBlock } from './tokenBudgeter';

const ENGINE_LABELS: Record<SkillConfig['engine'], string> = {
  universal: 'Universal Multi-Engine (Unity C# / Unreal C++ / Godot 4 / Three.js / Blender)',
  unity: 'Unity 6 / LTS (C#, URP/HDRP, Burst/Jobs, Shader Graph)',
  unreal: 'Unreal Engine 5 (C++ / Blueprints, Lumen/Nanite, Niagara, HLSL)',
  godot: 'Godot 4.x (GDScript 2.0 / C#, Forward+ / Mobile Renderer)',
  threejs: 'Three.js / WebGL / WebGPU (TypeScript, GLSL, InstancedMesh, Draco/KTX2)',
  blender: 'Blender 4.x Pipeline (Python bpy, Geometry Nodes, PBR Baking, glTF/FBX)',
};

const ENGINE_SPECIFIC_RULES: Record<SkillConfig['engine'], string[]> = {
  universal: [
    'Match target engine strictly; never mix Unity/Unreal/Godot lifecycles.',
    'Map equivalents cleanly: Awake/_ready/BeginPlay, FixedUpdate/_physics_process/Substep, MaterialPropertyBlock/InstanceUniforms/CustomPrimitiveData, RenderMeshInstanced/MultiMesh/HISM/InstancedMesh.',
    'Keep coordinate axes explicit (Y-up vs Z-up, handedness, radians vs degrees).',
  ],
  unity: [
    '[SerializeField] private over public; cache GetComponent in Awake(); prefer TryGetComponent.',
    'Use CompareTag(), cached WaitForSeconds, MaterialPropertyBlock, SRP Batcher shaders.',
    'For >1,000 instances use Jobs+Burst or Graphics.RenderMeshInstanced.',
  ],
  unreal: [
    'Use UPROPERTY/UFUNCTION, TObjectPtr, TWeakObjectPtr, Subsystems; prefer Timers/Delegates/C++ over Blueprint Tick.',
    'Use Material Instances (MI_); enforce Nanite/HLOD/Lumen scalability budgets.',
  ],
  godot: [
    'Use typed GDScript 2.0 (-> void, @export, @onready) and typed Signals; disconnect on _exit_tree.',
    'Use MultiMeshInstance3D for repeated props; avoid per-frame get_node().',
  ],
  threejs: [
    'Hoist Vector3/Matrix4/Quaternion scratch objects outside requestAnimationFrame.',
    'Use InstancedMesh/BatchedMesh, KTX2/Draco, cap DPR<=2, call .dispose() on unmount.',
  ],
  blender: [
    'Write idempotent bpy scripts over explicit collection lists (never UI active_object).',
    'Apply Scale/Rotation, verify manifold normals, pack ORM, export glTF/FBX (+Y/+Z check).',
  ],
};

const STRICTNESS_DIRECTIVES: Record<SkillConfig['strictness'], string> = {
  balanced:
    'Clean modular code with brief root-cause notes (2 lines max).',
  'zero-waste':
    'MAX EFFICIENCY: Zero greetings/filler/unchanged code. Output: Diagnosis -> Plan (<=3 bullets) -> Diff -> Verify.',
  'aaa-studio':
    'STUDIO MODE: Enforce memory/frame budgets, profiler verification, naming prefixes, serialization safety.',
};

function getFrameBudgetMs(fps: SkillConfig['targetFps']): string {
  if (fps === 120) return '8.33ms';
  if (fps === 60) return '16.67ms';
  return '33.33ms';
}

function compressDirective(text: string): string {
  return text
    .replace(/\b(Always make sure to|Please ensure that you|In order to|Whenever possible,?)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getEngineAnchorExample(engine: SkillConfig['engine']): string {
  switch (engine) {
    case 'unreal':
      return `BAD: Rewriting entire AMyCharacter.cpp...
GOOD:
Diagnosis: TickComponent runs GetAllActorsOfClass every frame on GameThread.
Plan: (1) Timer delegate 0.25s, (2) Cache Subsystem in BeginPlay().
Patch: bCanEverTick = false; GetWorldTimerManager().SetTimer(...);
Verify: "stat game" < 0.05ms.`;

    case 'godot':
      return `BAD: Reprinting 180-line GDScript file...
GOOD:
Diagnosis: _process() get_node() + instantiate() spikes GC.
Plan: (1) @onready cache, (2) ObjectPool bullets.
Patch: @onready var _muzzle: Marker3D = $Muzzle
Verify: Debugger -> Profiler 0 frame drops.`;

    case 'threejs':
      return `BAD: new THREE.Vector3() inside animate() + missing dispose().
GOOD:
Diagnosis: Per-frame Vector3 allocs + unfreed geometries leak VRAM.
Plan: (1) Module scratch vectors, (2) InstancedMesh + dispose().
Patch: const _tmp = new THREE.Vector3();
Verify: renderer.info.memory.geometries flat.`;

    case 'blender':
      return `BAD: Manual Ctrl+A on 60 meshes.
GOOD:
Diagnosis: Unapplied scales break engine normals/physics.
Plan: (1) Iterate collection via bpy, (2) Apply scale + base Z pivot.
Verify: glTF scale == (1,1,1).`;

    default:
      return SKILL_FEW_SHOT_EXAMPLES['skill-01-master'];
  }
}

function escapeYamlDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

// Expands brace patterns like **/{Scripts,Source}/**/*.{cs,cpp} into explicit comma-separated globs
// for strict Cursor .mdc and VS Code applyTo compatibility across all OS/IDE versions.
export function formatCursorGlobs(raw: string): string {
  const expandOnce = (pattern: string): string[] => {
    const match = pattern.match(/\{([^{}]+)\}/);
    if (!match) return [pattern];
    const parts = match[1].split(',').map((s) => s.trim()).filter(Boolean);
    const results: string[] = [];
    for (const part of parts) {
      const replaced =
        pattern.slice(0, match.index!) +
        part +
        pattern.slice((match.index ?? 0) + match[0].length);
      results.push(...expandOnce(replaced));
    }
    return results;
  };

  const expanded = raw
    .split(',')
    .map((chunk) => chunk.trim())
    .filter(Boolean)
    .flatMap((chunk) => expandOnce(chunk));

  return Array.from(new Set(expanded)).join(', ');
}

function compileCoreBodyUltraLean(config: SkillConfig): string {
  const activeModules = SKILL_MODULES.filter((m) => config.enabledModuleIds.includes(m.id));
  const frameBudget = getFrameBudgetMs(config.targetFps);
  const isArabic = config.language === 'ar-only';

  const moduleBlocks: PriorityBlock[] = activeModules.map((mod, idx) => {
    const denseRules = mod.rules
      .map((r) => (isArabic ? r.titleAr : compressDirective(r.titleEn)))
      .join('; ');
    return {
      id: `mod-${mod.id}`,
      tier: (idx < 3 ? 1 : idx < 7 ? 2 : 3) as 1 | 2 | 3,
      text: `${mod.index}.${isArabic ? mod.nameAr : mod.nameEn.split('&')[0].trim()}: ${denseRules}`,
    };
  });

  const packedModules = packPriorityBlocks(
    moduleBlocks,
    config.modelProfile === 'compact-local' ? 950 : 1450
  );

  const lines: string[] = [
    `[ENV] ${config.engine} | ${config.platform} | ${config.targetFps}FPS(${frameBudget}) | <=${config.drawCallBudget}DC | DiffFirst:${config.diffFirstOnly}`,
    `[OUT] No fluff. Format: Diagnosis(1-2L)->Plan(<=3 bullets)->${config.diffFirstOnly ? 'MinimalDiff' : 'CleanCode'}->Verify(Profiler/RenderDoc).`,
    `[BAN] O(N^2) in Tick; Find/GetComponent/LINQ/allocs in Update; .material clone; GetData(); shader if(); empty catch; fake APIs.`,
  ];

  if (config.includeEngineConventions) {
    lines.push(`[ENG] ${ENGINE_SPECIFIC_RULES[config.engine].join(' | ')}`);
  }

  lines.push(
    `[ALGS] ${GAMEDEV_ALGORITHMS.map((a) => `${a.nameEn.split(' ')[0]}(${a.complexityBefore}->${a.complexityAfter})`).join('; ')}`
  );
  lines.push(`[RULES]\n${packedModules.text}`);

  if (config.customStudioRule.trim()) {
    lines.push(`[STUDIO] ${config.customStudioRule.trim()}`);
  }
  lines.push(`[HANDOFF] Goal | Files&Signatures | Risks | VerifyGate`);

  return lines.join('\n');
}

function compileCoreBodyReasoning(config: SkillConfig): string {
  const activeModules = SKILL_MODULES.filter((m) => config.enabledModuleIds.includes(m.id));
  const frameBudget = getFrameBudgetMs(config.targetFps);
  const isGpt = config.modelProfile.includes('gpt') || config.modelProfile === 'openai-frontier';
  const isClaude = config.modelProfile.includes('claude') || config.modelProfile === 'anthropic-frontier';
  const isGemini = config.modelProfile.includes('gemini');
  const isDeepSeek = config.modelProfile.includes('deepseek');
  const modelName = isGpt
    ? 'GPT-6 Astra / Sol Frontier'
    : isClaude
      ? 'Claude Sonnet 5 / Fable 5.1 / Opus 5'
      : isGemini
        ? 'Gemini 3 Pro / 3.8 Flash'
        : isDeepSeek
          ? 'DeepSeek V4 Pro / Flash'
          : 'Frontier Reasoning Engine';

  const constraints = activeModules.flatMap((mod) =>
    mod.rules.map((r) => `- ${r.titleEn}: ${compressDirective(r.directiveEn)}`)
  );

  const lines = [
    `## Optimized Protocol for ${modelName} (${ENGINE_LABELS[config.engine]})`,
    `- Target Budget: ${config.platform.toUpperCase()} | ${config.targetFps} FPS (${frameBudget}) | Max ${config.drawCallBudget} Draw Calls`,
    `- Output Rules: Fast start line 1 with "Diagnosis:". Plan (<=3 bullets) -> ${config.diffFirstOnly ? 'Diff-First patch (changed lines only)' : 'Clean modular code'} -> Verification metric.`,
    `- Guardrails: No greetings, no fabricated APIs, zero O(N^2) loops, zero Find/GetComponent/LINQ/heap allocations in per-frame ticks.`,
    ...(config.includeEngineConventions ? ENGINE_SPECIFIC_RULES[config.engine].map((r) => `- ${r}`) : []),
    ``,
    `## Invariants`,
    ...constraints.slice(0, 16),
    ``,
    `## Algorithms: ${GAMEDEV_ALGORITHMS.map((a) => `${a.nameEn} (${a.complexityAfter})`).join(' | ')}`,
  ];

  if (config.customStudioRule.trim()) {
    lines.push(``, `## Studio Override`, config.customStudioRule.trim());
  }

  return lines.join('\n');
}

function compileCoreBodyCompact(config: SkillConfig): string {
  const activeModules = SKILL_MODULES.filter((m) => config.enabledModuleIds.includes(m.id));
  const frameBudget = getFrameBudgetMs(config.targetFps);
  const useArabic = config.language === 'ar-only';

  const lines: string[] = [
    `## Target & Budgets`,
    `- Engine: ${ENGINE_LABELS[config.engine]} | ${config.platform.toUpperCase()} | ${config.targetFps} FPS (${frameBudget}) | Max ${config.drawCallBudget} DC`,
    `- Mode: ${STRICTNESS_DIRECTIVES[config.strictness]}${config.diffFirstOnly ? ' | Diff-First ONLY (unchanged lines omitted).' : ''}`,
    ``,
    useArabic
      ? `## التسلسل الإلزامي: التشخيص (سطرين) -> الخطة (<=3 نقاط) -> التنفيذ الجزئي -> خطوة التحقق.`
      : `## Sequence: Diagnosis (1-2 lines) -> Plan (<=3 bullets) -> ${config.diffFirstOnly ? 'Diff-First Patch' : 'Clean Code'} -> Verify (Profiler/RenderDoc).`,
  ];

  if (config.includeEngineConventions) {
    lines.push(``, `## Engine Guardrails`, ...ENGINE_SPECIFIC_RULES[config.engine].map((r) => `- ${r}`));
  }

  lines.push(
    ``,
    `## Core Algorithms`,
    ...GAMEDEV_ALGORITHMS.map(
      (a) => `- ${a.nameEn} (${a.complexityBefore}->${a.complexityAfter}): ${compressDirective(a.ruleForAiEn)}`
    ),
    ``
  );

  for (const mod of activeModules) {
    const compactRules = mod.rules
      .map((r) =>
        useArabic
          ? `${r.titleAr}: ${r.directiveAr}`
          : `${r.titleEn}: ${compressDirective(r.directiveEn)}`
      )
      .join(' | ');
    lines.push(`### ${mod.index}. ${useArabic ? mod.nameAr : mod.nameEn}`);
    lines.push(`- ${compactRules}`);
  }

  if (config.includeFewShotExamples) {
    lines.push(``, `## Reference`, '```text', getEngineAnchorExample(config.engine), '```');
  }

  if (config.customStudioRule.trim()) {
    lines.push(``, `## Studio Constraints`, config.customStudioRule.trim());
  }

  lines.push(
    ``,
    `## Gate & Handoff: Zero fluff, zero fake APIs, zero hot-path allocs/O(N^2). Handoff = Goal | Files&Signatures | Risks | Verify.`
  );

  return lines.join('\n');
}

function compileCoreBody(config: SkillConfig): string {
  if (config.modelProfile === 'compact-local' || config.tokenCompression === 'ultra-lean') {
    return compileCoreBodyUltraLean(config);
  }
  if (config.modelProfile === 'reasoning') {
    return compileCoreBodyReasoning(config);
  }
  if (config.tokenCompression === 'compact') {
    return compileCoreBodyCompact(config);
  }

  const activeModules = SKILL_MODULES.filter((m) => config.enabledModuleIds.includes(m.id));
  const frameBudget = getFrameBudgetMs(config.targetFps);
  const lines: string[] = [];

  lines.push(`## Target Environment & Hard Budgets`);
  lines.push(`- Engine Focus: ${ENGINE_LABELS[config.engine]}`);
  lines.push(`- Target Platform: ${config.platform.toUpperCase()} | Frame Budget: ${config.targetFps} FPS (${frameBudget}/frame) | Max Draw Calls: ${config.drawCallBudget}`);
  lines.push(`- Operating Mode: ${STRICTNESS_DIRECTIVES[config.strictness]}`);
  if (config.diffFirstOnly) {
    lines.push(`- Patch Discipline: Diff-First ONLY. Output changed lines/functions with exact context anchors. Do not reprint unchanged code unless explicitly requested.`);
  }
  lines.push('');

  lines.push(`## Mandatory Response Sequence (Anti-Waste Protocol)`);
  if (config.language === 'ar-only') {
    lines.push(`1. **التشخيص / السبب الجذري** (سطر إلى سطرين — اذكر هل العنق في CPU أم GPU أم البنية).`);
    lines.push(`2. **خطة التنفيذ** (3 نقاط كحد أقصى قبل كتابة أي كود متعدد الملفات).`);
    lines.push(`3. **التنفيذ / التعديل الدقيق** (كود نظيف مفصول المسؤوليات، أو Diff جزئي، أو سكربت أتمتة).`);
    lines.push(`4. **التحقق والقياس** (خطوة عملية في المحرك أو Profiler أو RenderDoc للتأكد من الحل).`);
  } else {
    lines.push(`1. **Diagnosis / Root Cause** (1-2 lines; specify CPU, GPU/Render, Memory, or Architecture bottleneck).`);
    lines.push(`2. **Execution Plan** (Max 3 concise bullets before multi-file edits).`);
    lines.push(`3. **Implementation / Minimal Diff** (Clean modular code, shader/rig fix, or Editor/bpy automation script).`);
    lines.push(`4. **Verification Step** (Exact Profiler, Frame Debugger, RenderDoc, or unit check to prove the fix).`);
  }
  lines.push('');

  if (config.includeEngineConventions) {
    lines.push(`## Engine-Specific & Cross-Engine Guardrails`);
    for (const rule of ENGINE_SPECIFIC_RULES[config.engine]) {
      lines.push(`- ${rule}`);
    }
    lines.push('');
  }

  lines.push(`## Core Algorithms & Complexity Discipline`);
  for (const alg of GAMEDEV_ALGORITHMS) {
    lines.push(`- **${alg.nameEn}** (${alg.complexityBefore} -> ${alg.complexityAfter}): ${alg.ruleForAiEn}`);
  }
  lines.push('');

  for (const mod of activeModules) {
    lines.push(`## ${mod.index}. ${mod.nameEn}${config.language !== 'en-canonical' ? ` (${mod.nameAr})` : ''}`);
    for (const rule of mod.rules) {
      if (config.language === 'ar-only') {
        lines.push(`- **${rule.titleAr}**: ${rule.directiveAr}`);
      } else if (config.language === 'bilingual') {
        lines.push(`- **${rule.titleEn}**: ${rule.directiveEn}`);
        lines.push(`  - *توجيه بالعربية*: ${rule.directiveAr}`);
      } else {
        lines.push(`- **${rule.titleEn}**: ${rule.directiveEn}`);
      }
    }
    lines.push('');
  }

  if (config.includeFewShotExamples) {
    lines.push(`## Anchor Format Example (Zero-Waste Reference)`);
    lines.push('```text');
    lines.push(getEngineAnchorExample(config.engine));
    lines.push('```');
    lines.push('');
  }

  if (config.customStudioRule.trim()) {
    lines.push(`## Custom Studio Constraints`);
    lines.push(config.customStudioRule.trim());
    lines.push('');
  }

  lines.push(`## Self-Audit Gate & Task Handoff Discipline`);
  lines.push(
    `Verify silently before outputting: (a) No conversational fluff, (b) No invented engine APIs, (c) No O(N^2) loops, GetComponent, Find, or Allocations inside per-frame ticks, (d) Render/Draw-Call/LOD impact addressed when touching visuals, (e) Minimal diff delivered.`
  );
  lines.push(
    `When handing off work to another AI tool or specialist, append a 4-line Handoff Packet: Goal | Touched Files & Locked Signatures | Open Risks | Verification Gate.`
  );

  return lines.join('\n');
}

export function compileAgentsMd(
  config: SkillConfig,
  skills: StandaloneSkill[] = STANDALONE_SKILLS
): string {
  const frameBudget = getFrameBudgetMs(config.targetFps);
  const isArabicOnly = config.language === 'ar-only';
  const isCompact = config.tokenCompression !== 'standard' || config.modelProfile === 'compact-local';

  const routingRows = skills.map((s) => {
    const label = isArabicOnly ? s.nameAr : s.nameEn;
    if (isCompact) {
      return `${s.index}|${s.slug}|${s.triggersAr.slice(0, 3).join(',')}`;
    }
    return `| ${s.index} | ${label} | \`.agents/skills/${s.slug}/SKILL.md\` | ${s.triggersAr.join(', ')} |`;
  });

  if (isCompact) {
    return [
      `# AGENTS.md — GameDev Skill Router (${skills.length} Skills, Token-Optimized)`,
      `Engine: ${config.engine} | ${config.platform.toUpperCase()} | ${config.targetFps}FPS(${frameBudget}) | <=${config.drawCallBudget}DC`,
      `Rules: Diagnosis(2L)->Plan(<=3)->${config.diffFirstOnly ? 'Diff-First' : 'Modular'}->Verify | Zero fluff/fake APIs/Update-allocs/O(N^2).`,
      `Load ONLY matching skill from .agents/skills/<slug>/SKILL.md:`,
      `#|slug|triggers`,
      ...routingRows,
      config.customStudioRule.trim() ? `Studio: ${config.customStudioRule.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  if (isArabicOnly) {
    return [
      `# AGENTS.md — موجه مهارات تطوير الألعاب (${skills.length} مهارة مبرمج وفني)`,
      ``,
      `المحرك: ${ENGINE_LABELS[config.engine]} | الميزانية: ${config.targetFps} FPS (${frameBudget}) | سقف Draw Calls: ${config.drawCallBudget}`,
      ``,
      `## القواعد العالمية الإلزامية`,
      `- ابدأ كل رد مباشرة بـ: التشخيص (سطرين) -> الخطة (3 نقاط كحد أقصى) -> ${config.diffFirstOnly ? 'تعديل جزئي Diff-First' : 'كود مفصول النظافة'} -> خطوة التحقق.`,
      `- يُمنع اختلاق دوال المحرك أو إعادة طباعة الملفات السليمة. أتمت أي عمل يتكرر أكثر من 5 مرات.`,
      `- يُمنع O(N^2) أو Find أو GetComponent أو LINQ أو حجز الذاكرة داخل Update/Tick/_process.`,
      `- عند تبادل المهام بين أدوات الذكاء أو المبرمجين، أخرج حزمة تسليم (الهدف | الملفات والعقود المثبتة | المخاطر المفتوحة | بوابة الفحص).`,
      ``,
      `## جدول التوجيه الآلي للمهارات (${skills.length} مهارة)`,
      `حمّل فقط ملف المهارة المطابق قبل تعديل الكود أو الأصول:`,
      ``,
      `| # | المهارة | المسار القياسي | كلمات التفعيل |`,
      `| :--- | :--- | :--- | :--- |`,
      ...routingRows,
      config.customStudioRule.trim() ? `\n## قواعد الاستوديو المخصصة\n${config.customStudioRule.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  return [
    `# AGENTS.md — GameDev Zero-Waste Skill Router (${skills.length} Skills)`,
    ``,
    `Engine: ${ENGINE_LABELS[config.engine]} | Budget: ${config.targetFps} FPS (${frameBudget}) | Max Draw Calls: ${config.drawCallBudget}`,
    ``,
    `## Global Rules (Always Active)`,
    `- Start every reply with: Diagnosis (1-2 lines) -> Plan (max 3 bullets) -> ${config.diffFirstOnly ? 'Diff-First Patch' : 'Modular Code'} -> Verification Step.`,
    `- Never invent engine APIs or reprint unchanged files. Automate workflows repeated >5 times.`,
    `- Forbid O(N^2) loops, Find/GetComponent/LINQ/heap allocations inside Update/Tick/_process.`,
    `- On multi-AI or cross-discipline handoff, emit a compact Handoff Packet: Goal | Files & Locked Signatures | Open Risks | Verification Gate.`,
    ``,
    `## Automatic Skill Routing Table (${skills.length} Skills)`,
    `Load ONLY the matching specialized skill file (mirrors also exist under \`skills/\` and \`.claude/skills/\`):`,
    ``,
    `| # | Skill | Standard Path | Trigger Keywords |`,
    `| :--- | :--- | :--- | :--- |`,
    ...routingRows,
    config.customStudioRule.trim() ? `\n## Studio Rules\n${config.customStudioRule.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export function compileSkillForTarget(
  config: SkillConfig,
  target: ExportTargetId,
  allSkills: StandaloneSkill[] = STANDALONE_SKILLS
): {
  filename: string;
  content: string;
  secondaryLabel?: string;
  secondaryContent?: string;
  charLimit?: number;
  droppedBlocksCount?: number;
} {
  const effectiveConfig: SkillConfig =
    target === 'reasoning-o-system'
      ? { ...config, modelProfile: 'reasoning', tokenCompression: 'compact', includeFewShotExamples: false }
      : target === 'compact-local-system'
        ? { ...config, modelProfile: 'compact-local', tokenCompression: 'ultra-lean', includeFewShotExamples: false }
        : config;

  const coreBody = compileCoreBody(effectiveConfig);
  const frameBudget = getFrameBudgetMs(effectiveConfig.targetFps);

  switch (target) {
    case 'universal-skill-md': {
      return {
        filename: 'SKILL.md',
        content: [
          `---`,
          `name: "gamedev-zero-waste-architect"`,
          `description: >`,
          `  Universal game development, 3D graphics, rendering, animation, shader,`,
          `  algorithms, and debugging skill engineered across ${allSkills.length} specialist modules`,
          `  for Unity, Unreal, Godot, Three.js, and Blender.`,
          `---`,
          ``,
          `# Universal GameDev Zero-Waste Architect Skill (${allSkills.length} Modules)`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'agents-md': {
      return {
        filename: 'AGENTS.md',
        content: compileAgentsMd(effectiveConfig, allSkills),
      };
    }

    case 'gemini-md': {
      return {
        filename: 'GEMINI.md',
        content: [
          `# GEMINI.md — GameDev Zero-Waste Architect (${allSkills.length} Skills)`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'copilot-instructions': {
      return {
        filename: 'copilot-instructions.md',
        content: [
          `# GitHub Copilot Instructions — GameDev Zero-Waste Architect`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'windsurf-rules': {
      return {
        filename: '.windsurfrules',
        content: [
          `# .windsurfrules — GameDev Zero-Waste Architect`,
          `# Compatible with Windsurf Cascade across Unity, Unreal, Godot, Three.js, and Blender`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'clinerules': {
      return {
        filename: '.clinerules',
        content: [
          `# .clinerules — GameDev Zero-Waste Architect`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'aider-conventions': {
      return {
        filename: 'CONVENTIONS.md',
        content: [
          `# CONVENTIONS.md — Aider GameDev Zero-Waste Architecture`,
          `# Works with Claude, GPT, DeepSeek, Qwen, and Ollama via Aider`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'continue-rules': {
      return {
        filename: 'gamedev-architect.md',
        content: [
          `---`,
          `name: GameDev Zero-Waste Architect`,
          `description: Multi-engine GameDev, 3D, Shaders & Zero-Alloc Rules`,
          `alwaysApply: true`,
          `---`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'junie-guidelines': {
      return {
        filename: 'guidelines.md',
        content: [
          `# .junie/guidelines.md — JetBrains Junie / Rider GameDev Rules`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'reasoning-o-system': {
      return {
        filename: 'system-prompt-reasoning.txt',
        content: [
          `SYSTEM SPEC (OpenAI o3/o4, DeepSeek R1, Claude/Gemini Thinking):`,
          coreBody,
        ].join('\n'),
      };
    }

    case 'compact-local-system': {
      return {
        filename: 'system-prompt-compact.txt',
        content: coreBody,
      };
    }

    case 'chatgpt-direct': {
      const confirmRule =
        effectiveConfig.language === 'ar-only'
          ? `أكّد التفعيل بجملة عربية قصيرة: "المهارة مفعّلة (${effectiveConfig.engine} · ${effectiveConfig.targetFps} FPS). أرسل مهمتك."`
          : `Reply ONLY: "Skill active (${effectiveConfig.engine} · ${effectiveConfig.targetFps} FPS / ${frameBudget}). Send task."`;

      const content = [
        `SYSTEM SKILL (${allSkills.length} modules · ${effectiveConfig.tokenCompression.toUpperCase()}):`,
        coreBody,
        ``,
        confirmRule,
      ].join('\n');
      return {
        filename: 'chatgpt-activation-prompt.txt',
        content,
      };
    }

    case 'chatgpt-custom-instructions': {
      const activeNames = SKILL_MODULES.filter((m) =>
        effectiveConfig.enabledModuleIds.includes(m.id)
      )
        .map((m) =>
          effectiveConfig.language === 'ar-only' ? m.nameAr : m.nameEn.split('&')[0].trim()
        )
        .join(', ');

      const isArOnly = effectiveConfig.language === 'ar-only';

      const box1Blocks: PriorityBlock[] = isArOnly
        ? [
            { id: 'b1-role', tier: 1, essential: true, text: `أنا مطور ألعاب أعمل على ${ENGINE_LABELS[effectiveConfig.engine]}.` },
            { id: 'b1-budget', tier: 1, essential: true, text: `المنصة: ${effectiveConfig.platform.toUpperCase()} | ${effectiveConfig.targetFps} FPS (${frameBudget}) | <=${effectiveConfig.drawCallBudget} DC.` },
            { id: 'b1-domains', tier: 2, text: `التخصصات (${allSkills.length}): ${activeNames}.` },
            { id: 'b1-goal', tier: 2, text: `وقتي ثمين: كود نظيف، O(1)/O(log N)، خط 3D سليم، وحزم تسليم مختصرة.` },
            ...(effectiveConfig.customStudioRule.trim()
              ? [{ id: 'b1-custom', tier: 3 as const, text: `قيود المشروع: ${effectiveConfig.customStudioRule.trim()}` }]
              : []),
          ]
        : [
            { id: 'b1-role', tier: 1, essential: true, text: `Game Developer using ${ENGINE_LABELS[effectiveConfig.engine]}.` },
            { id: 'b1-budget', tier: 1, essential: true, text: `Target: ${effectiveConfig.platform.toUpperCase()} | ${effectiveConfig.targetFps} FPS (${frameBudget}) | <=${effectiveConfig.drawCallBudget} Draw Calls.` },
            { id: 'b1-domains', tier: 2, text: `Domains (${allSkills.length}): ${activeNames}.` },
            { id: 'b1-goal', tier: 2, text: `Zero-waste: modular code, O(1)/O(log N) algorithms, 3D/shader/anim pipelines, concise Handoff packets.` },
            ...(effectiveConfig.customStudioRule.trim()
              ? [{ id: 'b1-custom', tier: 3 as const, text: `Studio constraint: ${effectiveConfig.customStudioRule.trim()}` }]
              : []),
          ];

      const box2Blocks: PriorityBlock[] = isArOnly
        ? [
            { id: 'b2-head', tier: 1, essential: true, text: `بروتوكول GameDev Zero-Waste:` },
            { id: 'b2-fluff', tier: 1, essential: true, text: `1. بلا حشو: التشخيص (سطرين) -> الخطة (<=3) -> التنفيذ -> التحقق.` },
            { id: 'b2-diff', tier: 1, essential: true, text: `2. ${effectiveConfig.diffFirstOnly ? 'DIFF-FIRST: الدوال المعدلة فقط بدون ملفات كاملة.' : 'كود مفصول النظافة.'}` },
            { id: 'b2-api', tier: 1, essential: true, text: `3. يمنع اختلاق دوال المحرك؛ اسأل سؤالين كحد أقصى عند النقص.` },
            { id: 'b2-arch', tier: 2, text: `4. فصل الأحداث و FSM و Data Assets بلا أرقام سحرية.` },
            { id: 'b2-perf', tier: 2, text: `5. منع O(N^2)/Find/GetComponent/LINQ في Tick؛ استخدم NonAlloc و Instancing و MPB.` },
            { id: 'b2-3d', tier: 3, text: `6. شيدرات step/lerp، خرائط ORM، سكربتات bpy، ومنع انزلاق الأقدام.` },
            { id: 'b2-debug', tier: 3, text: `7. عالج السبب الجذري بلا catch صامت، واختم بحزمة تسليم عند الطلب.` },
          ]
        : [
            { id: 'b2-head', tier: 1, essential: true, text: `Obey GameDev Zero-Waste protocol:` },
            { id: 'b2-fluff', tier: 1, essential: true, text: `1. ZERO FLUFF: Diagnosis (1-2L) -> Plan (<=3 bullets) -> Implementation -> Verify.` },
            { id: 'b2-diff', tier: 1, essential: true, text: `2. ${effectiveConfig.diffFirstOnly ? 'DIFF-FIRST: Changed lines/functions only; never reprint unchanged code.' : 'MODULAR CODE: Small decoupled files.'}` },
            { id: 'b2-api', tier: 1, essential: true, text: `3. NO HALLUCINATIONS: Never invent engine APIs. Max 2 clarifying questions.` },
            { id: 'b2-arch', tier: 2, text: `4. CLEAN CODE: Events/Signals, explicit FSM, immutable Data Assets.` },
            { id: 'b2-perf', tier: 2, text: `5. PERF/ALGS: No O(N^2)/Find/GetComponent/LINQ in Tick. Use NonAlloc, SpatialHash, SwapRemove, Instancing, MPB.` },
            { id: 'b2-3d', tier: 3, text: `6. 3D/SHADERS/ANIM: Manifold topology, ORM packing, step/lerp shaders, bpy scripts, Foot IK.` },
            { id: 'b2-debug', tier: 3, text: `7. DEBUG/HANDOFF: Root cause (no silent catch), split UI canvases, time-slice AI, 4-line Handoff.` },
            {
              id: 'b2-lang',
              tier: 4,
              text:
                effectiveConfig.language === 'bilingual'
                  ? `Technical terms in EN with concise Arabic guidance.`
                  : `Match user language (AR/EN) keeping API identifiers exact.`,
            },
          ];

      const packed1 = packPriorityBlocks(box1Blocks, 1500);
      const packed2 = packPriorityBlocks(box2Blocks, 1500);

      return {
        filename: 'chatgpt-custom-instructions.txt',
        content: packed1.text,
        secondaryLabel: 'Box 2: How would you like ChatGPT to respond? (1500 char max)',
        secondaryContent: packed2.text,
        charLimit: 1500,
        droppedBlocksCount: packed1.droppedCount + packed2.droppedCount,
      };
    }

    case 'chatgpt-custom-gpt': {
      const blocks: PriorityBlock[] = [
        {
          id: 'gpt-role',
          tier: 1,
          essential: true,
          text: `# Role\nPrincipal Game Engineer & Technical Artist (${allSkills.length} modules, ${effectiveConfig.tokenCompression} mode).`,
        },
        ...coreBody.split('\n\n').map((section, idx) => ({
          id: `gpt-sec-${idx}`,
          tier: (idx < 4 ? 1 : idx < 8 ? 2 : 3) as 1 | 2 | 3,
          text: section,
        })),
      ];
      const packed = packPriorityBlocks(blocks, 8000, '\n\n');
      return {
        filename: 'chatgpt-custom-gpt-instructions.md',
        content: packed.text,
        charLimit: 8000,
        droppedBlocksCount: packed.droppedCount,
      };
    }

    case 'claude-md': {
      return {
        filename: 'CLAUDE.md',
        content: [
          `# CLAUDE.md — GameDev Zero-Waste Architect (${allSkills.length} Skills)`,
          ``,
          `<skill_instructions>`,
          coreBody,
          `</skill_instructions>`,
        ].join('\n'),
      };
    }

    case 'cursor-rules': {
      return {
        filename: '.cursorrules',
        content: [
          `# .cursorrules — GameDev Zero-Waste Architect`,
          `# Generated for ${ENGINE_LABELS[effectiveConfig.engine]} (${allSkills.length} Skills)`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }
  }
}

export function estimateTokenCount(text: string): number {
  return Math.ceil(text.length / 3.8);
}

export function estimateTokenSavingsPct(
  config: SkillConfig,
  allSkills: StandaloneSkill[] = STANDALONE_SKILLS
): number {
  const baselineText = compileSkillForTarget(
    { ...config, modelProfile: 'universal', tokenCompression: 'standard', includeFewShotExamples: true },
    'chatgpt-direct',
    allSkills
  ).content;
  const activeText = compileSkillForTarget(config, 'chatgpt-direct', allSkills).content;
  const baseTokens = estimateTokenCount(baselineText);
  const activeTokens = estimateTokenCount(activeText);
  if (baseTokens <= 0 || activeTokens >= baseTokens) return 0;
  return Math.round(((baseTokens - activeTokens) / baseTokens) * 100);
}

export interface CompileStandaloneOptions {
  // Set true when injecting into an AI prompt that must immediately solve the user task without printing an activation ack line.
  executionOnly?: boolean;
}

export function compileStandaloneSkill(
  skill: StandaloneSkill,
  config: SkillConfig,
  format: StandaloneFormatId,
  options?: CompileStandaloneOptions
): { filename: string; content: string } {
  const frameBudget = getFrameBudgetMs(config.targetFps);
  const useArabic = config.language === 'ar-only';
  const isBilingual = config.language === 'bilingual';
  const isUltraLean =
    config.tokenCompression === 'ultra-lean' || config.modelProfile === 'compact-local';
  const isCompact = config.tokenCompression === 'compact' || config.modelProfile === 'reasoning';

  const skillHardenedRules = config.perSkillHardening?.[skill.id] ?? [];

  let body: string;
  if (isUltraLean) {
    const workflow = (useArabic ? skill.workflowAr : skill.workflowEn)
      .map((w) => compressDirective(w))
      .join('; ');
    const checks = (useArabic ? skill.checklistAr : skill.checklistEn).join('; ');
    const bans = (useArabic ? skill.antiPatternsAr : skill.antiPatternsEn).join('; ');
    body = [
      `[${skill.index}:${skill.slug}] ${config.engine}|${config.platform}|${config.targetFps}FPS(${frameBudget})|<=${config.drawCallBudget}DC`,
      `[FLOW] ${workflow}`,
      `[CHECK] ${checks}`,
      `[BAN] ${bans}`,
      `[OUT] Diagnosis(1L)->Plan(<=3)->${config.diffFirstOnly ? 'DiffOnly' : 'Code'}->Verify`,
      skillHardenedRules.length > 0 ? `[HARDEN] ${skillHardenedRules.join(' | ')}` : '',
      config.customStudioRule.trim() ? `[STUDIO] ${config.customStudioRule.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  } else if (isCompact) {
    const workflowLines = (useArabic ? skill.workflowAr : skill.workflowEn).map(
      (w, i) => `${i + 1}. ${compressDirective(w)}`
    );
    const checklistLines = (useArabic ? skill.checklistAr : skill.checklistEn).map((c) => `- ${c}`);
    const antiPatternLines = (useArabic ? skill.antiPatternsAr : skill.antiPatternsEn).join(' | ');
    const exampleSnippet =
      config.includeFewShotExamples && config.modelProfile !== 'reasoning'
        ? SKILL_FEW_SHOT_EXAMPLES[skill.id]
        : '';

    body = [
      `# ${skill.index}. ${skill.nameEn}`,
      `Budget: ${config.engine} | ${config.platform.toUpperCase()} | ${config.targetFps}FPS(${frameBudget}) | <=${config.drawCallBudget}DC | ${config.diffFirstOnly ? 'Diff-First' : 'Modular'}`,
      `## Workflow`,
      ...workflowLines,
      `## Checks`,
      ...checklistLines,
      `## Avoid: ${antiPatternLines}`,
      exampleSnippet ? `## Example\n\`\`\`text\n${exampleSnippet}\n\`\`\`` : '',
      skill.handoffNextIds?.length
        ? `## Handoff: 4-line packet if handing to ${skill.handoffNextIds.join(', ')}`
        : '',
      skillHardenedRules.length > 0
        ? `## Skill Hardening Rules\n${skillHardenedRules.map((r) => `- ${r}`).join('\n')}`
        : '',
      config.customStudioRule.trim() ? `## Studio\n${config.customStudioRule.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  } else {
    const workflowLines = useArabic
      ? skill.workflowAr.map((w, i) => `${i + 1}. ${w}`)
      : isBilingual
        ? skill.workflowEn.map(
            (w, i) =>
              `${i + 1}. ${w}${skill.workflowAr[i] ? `\n   - *توجيه بالعربية*: ${skill.workflowAr[i]}` : ''}`
          )
        : skill.workflowEn.map((w, i) => `${i + 1}. ${w}`);

    const checklistLines = (useArabic ? skill.checklistAr : skill.checklistEn).map(
      (c) => `- [ ] ${c}`
    );
    const antiPatternLines = (useArabic ? skill.antiPatternsAr : skill.antiPatternsEn).map(
      (a) => `- AVOID: ${a}`
    );

    const exampleSnippet = SKILL_FEW_SHOT_EXAMPLES[skill.id];
    const handoffChain =
      skill.handoffNextIds && skill.handoffNextIds.length > 0
        ? `\n## Recommended Handoff Chain\nAfter finishing, emit a 4-line Handoff Packet if transitioning to: ${skill.handoffNextIds.join(', ')}`
        : '';

    body = [
      `# ${skill.nameEn}${config.language !== 'en-canonical' ? ` (${skill.nameAr})` : ''}`,
      ``,
      `## Scope & Hard Budgets`,
      `- Engine Focus: ${ENGINE_LABELS[config.engine]}`,
      `- Target Platform: ${config.platform.toUpperCase()} | Frame Budget: ${config.targetFps} FPS (${frameBudget}) | Max Draw Calls: ${config.drawCallBudget}`,
      `- Response Format: Diagnosis (1-2 lines) -> Plan (max 3 bullets) -> ${config.diffFirstOnly ? 'Diff-First Minimal Patch' : 'Clean Modular Implementation'} -> Verification Step`,
      ``,
      `## Mandatory Workflow`,
      ...workflowLines,
      ``,
      `## Verification Checklist`,
      ...checklistLines,
      ``,
      `## Banned Anti-Patterns`,
      ...antiPatternLines,
      config.includeFewShotExamples && exampleSnippet
        ? `\n## Golden Reference Example\n\`\`\`text\n${exampleSnippet}\n\`\`\``
        : '',
      handoffChain,
      skillHardenedRules.length > 0
        ? `\n## Skill-Specific Hardening Rules\n${skillHardenedRules.map((r) => `- ${r}`).join('\n')}`
        : '',
      config.customStudioRule.trim() ? `\n## Studio Override\n${config.customStudioRule.trim()}` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  switch (format) {
    case 'skill-md':
      return {
        filename: `${skill.slug}.SKILL.md`,
        content: [
          `---`,
          `name: "${escapeYamlDoubleQuoted(skill.slug)}"`,
          `description: >`,
          `  ${skill.descriptionEn.replace(/\r?\n/g, ' ')}`,
          `---`,
          ``,
          body,
        ].join('\n'),
      };

    case 'chatgpt-prompt': {
      const footerLine = options?.executionOnly
        ? `Execute task immediately: Diagnosis -> Plan (<=3 bullets) -> ${config.diffFirstOnly ? 'Diff-First patch' : 'Clean code'} -> Verify. No confirmation message.`
        : `Confirm activation in 1 short line and wait for task.`;

      return {
        filename: `${skill.slug}-chatgpt.txt`,
        content: [
          `SKILL: ${skill.nameEn}`,
          ``,
          body,
          ``,
          footerLine,
        ].join('\n'),
      };
    }

    case 'cursor-mdc': {
      const safeGlobs = formatCursorGlobs(skill.cursorGlobs);
      return {
        filename: `${skill.slug}.mdc`,
        content: [
          `---`,
          `description: "${escapeYamlDoubleQuoted(skill.descriptionEn)}"`,
          `globs: ${safeGlobs}`,
          `alwaysApply: ${skill.index === '01' ? 'true' : 'false'}`,
          `---`,
          ``,
          body,
        ].join('\n'),
      };
    }

    case 'claude-xml':
      return {
        filename: `${skill.slug}-claude.xml.md`,
        content: [
          `<skill name="${escapeYamlDoubleQuoted(skill.slug)}" engine="${config.engine}" fps="${config.targetFps}">`,
          body,
          `</skill>`,
        ].join('\n'),
      };
  }
}

export function compileAllSkillsBundle(
  config: SkillConfig,
  skills: StandaloneSkill[] = STANDALONE_SKILLS
): string {
  const sections = skills.map((skill) => {
    const compiled = compileStandaloneSkill(skill, config, 'skill-md');
    return `<!-- FILE: .agents/skills/${skill.slug}/SKILL.md -->\n${compiled.content}`;
  });

  return [
    `# GameDev AI Skills Suite — ${skills.length} Specialist Skills (${ENGINE_LABELS[config.engine]})`,
    `# Target: ${config.platform.toUpperCase()} · ${config.targetFps} FPS · Max ${config.drawCallBudget} Draw Calls · Compression: ${config.tokenCompression}`,
    ``,
    sections.join('\n\n================================================================================\n\n'),
  ].join('\n');
}

export interface ExportTargetOption {
  id: ExportTargetId;
  label: string;
  filename: string;
  description: string;
  installStepsAr: string[];
}

export const EXPORT_TARGETS: ExportTargetOption[] = [
  {
    id: 'chatgpt-direct',
    label: 'ChatGPT Direct Prompt',
    filename: 'chatgpt-prompt.txt',
    description: 'Optimized system prompt for direct pasting into ChatGPT custom instructions or chat.',
    installStepsAr: [
      'انقر على زر "نسخ النص" أدناه.',
      'الصق النص مباشرة في نافذة دردشة ChatGPT الجديدة لتبدأ العمل فوراً كخبير هندسة ألعاب.',
    ],
  },
  {
    id: 'chatgpt-custom-instructions',
    label: 'ChatGPT Custom Instructions',
    filename: 'custom-instructions.txt',
    description: 'About you / How you want ChatGPT to respond.',
    installStepsAr: [
      'انقر على صورة حسابك في ChatGPT ثم اختر "Customize ChatGPT" (تخصيص ChatGPT).',
      'انسخ الصندوق الأول والصقّه في قسم "What would you like ChatGPT to know about you?".',
      'انسخ الصندوق الثاني والصقّه في قسم "How would you like ChatGPT to respond?".',
    ],
  },
  {
    id: 'chatgpt-custom-gpt',
    label: 'Custom GPT Knowledge File',
    filename: 'instructions.md',
    description: 'Full system instructions file for configuring a custom GPT.',
    installStepsAr: [
      'أنشئ Custom GPT جديد من إعدادات ChatGPT.',
      'ارفع هذا الملف في قسم "Knowledge" أو انسخه في صندوق "Instructions".',
    ],
  },
  {
    id: 'agents-md',
    label: 'AGENTS.md / Cursor / Windsurf',
    filename: 'AGENTS.md',
    description: 'Multi-agent system instruction file.',
    installStepsAr: [
      'احفظ الملف باسم AGENTS.md في المجلد الجذر لمشروع الألعاب الخاص بك.',
      'سيتعرف مساعد الذكاء الاصطناعي (مثل Cursor أو Windsurf) على القواعد تلقائياً.',
    ],
  },
  {
    id: 'universal-skill-md',
    label: 'SKILL.md (Standard)',
    filename: 'SKILL.md',
    description: 'Standard AI skill file with YAML frontmatter.',
    installStepsAr: [
      'احفظ الملف في المجلد `.agents/skills/gamedev-architect/SKILL.md`.',
      'يمكن استدعاؤه كمهارة موحدة عبر بروتوكول السياق النموذجي (MCP).',
    ],
  },
  {
    id: 'claude-md',
    label: 'CLAUDE.md (Anthropic)',
    filename: 'CLAUDE.md',
    description: 'Claude project instruction file.',
    installStepsAr: [
      'احفظ الملف باسم CLAUDE.md في المجلد الجذر لمشروعك لتوجيه Claude Sonnet بدقة فائقة.',
    ],
  },
  {
    id: 'cursor-rules',
    label: '.cursor/rules/gamedev.mdc',
    filename: '.cursor/rules/gamedev.mdc',
    description: 'Cursor AI rule file with glob pattern matching.',
    installStepsAr: [
      'أنشئ مجلد `.cursor/rules/` في مشروعك.',
      'احفظ الملف باسم `gamedev.mdc` داخله مع تفعيل النمط المستهدف.',
    ],
  },
  {
    id: 'windsurf-rules',
    label: '.windsurfrules',
    filename: '.windsurfrules',
    description: 'Windsurf IDE rule file.',
    installStepsAr: [
      'احفظ الملف باسم `.windsurfrules` في المجلد الجذر لمشروعك.',
    ],
  },
  {
    id: 'gemini-md',
    label: 'GEMINI.md (Google)',
    filename: 'GEMINI.md',
    description: 'Google Gemini developer instruction file.',
    installStepsAr: [
      'احفظ الملف باسم GEMINI.md في الجذر للاستفادة من نافذة السياق الضخمة لـ Gemini.',
    ],
  },
  {
    id: 'copilot-instructions',
    label: 'GitHub Copilot Instructions',
    filename: 'copilot-instructions.md',
    description: 'GitHub Copilot workspace instructions.',
    installStepsAr: [
      'احفظ الملف في `.github/copilot-instructions.md` لتوجيه مساعد GitHub Copilot.',
    ],
  },
  {
    id: 'clinerules',
    label: '.clinerules',
    filename: '.clinerules',
    description: 'Cline / Roo Code assistant rules.',
    installStepsAr: [
      'احفظ الملف باسم `.clinerules` في الجذر.',
    ],
  },
  {
    id: 'aider-conventions',
    label: '.aider.conventions.md',
    filename: '.aider.conventions.md',
    description: 'Aider coding assistant convention file.',
    installStepsAr: [
      'احفظ الملف باسم `.aider.conventions.md` في المجلد الجذر.',
    ],
  },
  {
    id: 'continue-rules',
    label: 'continue.config.json / rules',
    filename: 'rules.md',
    description: 'Continue.dev extension rules.',
    installStepsAr: [
      'استخدم هذا الملف مع إضافة Continue.dev في بيئة التطوير.',
    ],
  },
  {
    id: 'junie-guidelines',
    label: 'Junie AI Guidelines',
    filename: 'junie-guidelines.md',
    description: 'Junie agent guidelines.',
    installStepsAr: [
      'احفظ الملف لتوجيه وكيل Junie.',
    ],
  },
  {
    id: 'reasoning-o-system',
    label: 'Reasoning o3/R1 System Prompt',
    filename: 'reasoning-prompt.txt',
    description: 'Ultra-concise constraint-driven prompt for reasoning models.',
    installStepsAr: [
      'انسخ هذا الموجه البنيوي لنماذج التفكير العميقة (مثل o3 و DeepSeek-R1).',
    ],
  },
  {
    id: 'compact-local-system',
    label: 'Local / Flash Micro-DSL',
    filename: 'micro-dsl.txt',
    description: 'Token-optimized micro-DSL prompt for local or fast flash models.',
    installStepsAr: [
      'انسخ هذا الموجه المضغوط (Micro-DSL) للنماذج السريعة ذات الرموز المحدودة.',
    ],
  },
];


