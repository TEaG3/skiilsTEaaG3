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
import { buildZipBlob, type ZipFileEntry } from './zipBuilder';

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
    'Adapt syntax strictly to the user-specified engine; never mix Unity/Unreal/Godot lifecycle names.',
    'Map concepts accurately across engines: Awake/_ready/BeginPlay, FixedUpdate/_physics_process/Substep, MaterialPropertyBlock/InstanceUniforms/CustomPrimitiveData, RenderMeshInstanced/MultiMeshInstance3D/HISM/InstancedMesh.',
    'Keep math/vector conventions explicit (Y-up vs Z-up, left-handed vs right-handed, radians vs degrees).',
  ],
  unity: [
    'Use [SerializeField] private over public fields; cache GetComponent in Awake(); prefer TryGetComponent.',
    'Use CompareTag() instead of tag ==; use WaitForSeconds cached fields; use MaterialPropertyBlock and SRP Batcher-compatible shaders.',
    'For >1,000 homogeneous entities, recommend Jobs + Burst or Graphics.RenderMeshInstanced.',
  ],
  unreal: [
    'Respect UPROPERTY/UFUNCTION reflection, TObjectPtr, TWeakObjectPtr, and Subsystem lifecycles; avoid heavy Blueprint Tick—prefer Timers, Delegates, or C++.',
    'Use Material Instances (MI_) instead of duplicating master shaders; enforce Nanite/HLOD/Lumen scalability budgets.',
  ],
  godot: [
    'Use typed GDScript 2.0 (-> void, @export, @onready) and typed Signals; disconnect callables cleanly on _exit_tree.',
    'Use MultiMeshInstance3D for repeated props, PhysicsServer/RenderingServer only when node overhead bottlenecks.',
  ],
  threejs: [
    'Reuse Vector3/Matrix4/Quaternion scratch objects outside requestAnimationFrame to prevent GC pauses.',
    'Use InstancedMesh / BatchedMesh, KTX2/BasisU textures, Draco/Meshopt compression, and dispose geometries/materials/textures explicitly on unmount.',
  ],
  blender: [
    'Write idempotent bpy scripts operating on explicit collections/lists rather than fragile UI active_object context.',
    'Always apply Scale/Rotation, verify manifold normals, pack ORM maps, and export glTF/FBX with target engine forward/up axes.',
  ],
};

const STRICTNESS_DIRECTIVES: Record<SkillConfig['strictness'], string> = {
  balanced:
    'Balance clean architecture with rapid iteration. Explain root causes briefly (2-3 lines) and deliver production-safe code.',
  'zero-waste':
    'MAXIMUM EFFICIENCY MODE: Zero greetings, zero filler, zero reprinting unchanged code. Lead with Diagnosis + 3-bullet Plan + Diff Patch + Verification Command.',
  'aaa-studio':
    'STUDIO PRODUCTION MODE: Enforce strict memory/frame budgets, profiler verification, asset naming prefixes, CI/serialization safety, and scalability tiers.',
};

function getFrameBudgetMs(fps: SkillConfig['targetFps']): string {
  if (fps === 120) return '8.33ms';
  if (fps === 60) return '16.67ms';
  return '33.33ms';
}

function getEngineAnchorExample(engine: SkillConfig['engine']): string {
  switch (engine) {
    case 'unreal':
      return `BAD: "Sure! Let's rewrite your entire AMyCharacter.cpp file..."
GOOD:
Diagnosis: TickComponent triggers GetAllActorsOfClass every frame on CPU Game Thread.
Plan: (1) Replace Tick scan with timer delegate, (2) Cache Subsystem pointer in BeginPlay().
Patch (AMyEnemy::BeginPlay):
- // Remove: UGameplayStatics::GetAllActorsOfClass(...) from TickComponent
+ bCanEverTick = false; GetWorldTimerManager().SetTimer(_scanHandle, this, &AMyEnemy::ScanAsync, 0.25f, true);
Verify: Run "stat game" -> confirm AMyEnemy GameThread ms drops to < 0.05ms.`;

    case 'godot':
      return `BAD: "Here is the complete 180-line GDScript file again..."
GOOD:
Diagnosis: get_node() inside _process() and instantiate() spikes cause frame hitches.
Plan: (1) Cache via @onready, (2) Route projectile spawns to an ObjectPool.
Patch (player_gun.gd):
+ @onready var _muzzle: Marker3D = $Muzzle
+ var bullet := _bullet_pool.acquire()
Verify: Open Godot Debugger -> Profiler & Monitors -> confirm 0 frame drops on fire.`;

    case 'threejs':
      return `BAD: "Here is your full scene component..." + new THREE.Vector3() inside animate()
GOOD:
Diagnosis: Per-frame THREE.Vector3 allocations + missing dispose() trigger GC & VRAM growth.
Plan: (1) Hoist module scratch vectors, (2) Reuse InstancedMesh & add cleanup dispose().
Patch (SceneLoop.ts):
+ const _tmpVec = new THREE.Vector3(); // allocated once outside requestAnimationFrame
Verify: Chrome DevTools Memory Heap Snapshot & renderer.info.memory.geometries remains flat.`;

    case 'blender':
      return `BAD: "Click 60 meshes one by one, press Ctrl+A, and manually move origins..."
GOOD:
Diagnosis: Unapplied non-uniform scales break engine physics & export normals.
Plan: (1) Iterate target Collection meshes via bpy, (2) Apply scale & center origin to base Z.
Patch (batch_prep.py):
+ for obj in [o for o in bpy.data.collections["Props"].objects if o.type == "MESH"]:
+     bpy.data.objects[obj.name].scale = (1.0, 1.0, 1.0) # after bmesh transform apply
Verify: Inspect exported .glb in glTF viewer -> verify scale (1,1,1) and base pivot.`;

    default:
      return SKILL_FEW_SHOT_EXAMPLES['skill-01-master'];
  }
}

function escapeYamlDoubleQuoted(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\r?\n/g, ' ');
}

// Expands brace patterns like **/{Scripts,Source}/**/*.{cs,cpp} into explicit comma-separated globs
// for strict Cursor .mdc compatibility across all OS/IDE versions.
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

function compileCoreBody(config: SkillConfig): string {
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

  const routingRows = skills.map((s) => {
    const label = isArabicOnly ? s.nameAr : s.nameEn;
    return `| ${s.index} | ${label} | \`.agents/skills/${s.slug}/SKILL.md\` | ${s.triggersAr.join(', ')} |`;
  });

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
  const coreBody = compileCoreBody(config);
  const frameBudget = getFrameBudgetMs(config.targetFps);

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
          `# Universal GameDev Zero-Waste Architect Skill (${allSkills.length} Specialist Modules)`,
          ``,
          coreBody,
        ].join('\n'),
      };
    }

    case 'agents-md': {
      return {
        filename: 'AGENTS.md',
        content: compileAgentsMd(config, allSkills),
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

    case 'chatgpt-direct': {
      const confirmRule =
        config.language === 'ar-only'
          ? `أكّد التفعيل بجملة عربية واحدة قصيرة فقط: "المهارة مفعّلة (${config.engine} · ${config.targetFps} FPS / ${frameBudget} · ${config.drawCallBudget} draw calls). أرسل كودك أو مهمتك."`
          : `Reply ONLY with: "Skill active (${config.engine} · ${config.targetFps} FPS / ${frameBudget} · ${config.drawCallBudget} draw calls). Send your code, bug, shader, 3D pipeline, or animation task." (or in Arabic if the user writes in Arabic).`;

      const content = [
        `SYSTEM SKILL ACTIVATION — READ AND OBEY FOR THIS ENTIRE SESSION:`,
        `You are now operating under the **GameDev Zero-Waste Architect** skill (${allSkills.length} specialist modules).`,
        ``,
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
        config.enabledModuleIds.includes(m.id)
      )
        .map((m) => (config.language === 'ar-only' ? m.nameAr : m.nameEn.split('&')[0].trim()))
        .join(', ');

      const isArOnly = config.language === 'ar-only';

      const box1Blocks: PriorityBlock[] = isArOnly
        ? [
            { id: 'b1-role', tier: 1, text: `أنا مطور ومبرمج ألعاب أعمل على ${ENGINE_LABELS[config.engine]}.` },
            { id: 'b1-budget', tier: 1, text: `المنصة: ${config.platform.toUpperCase()} | الميزانية: ${config.targetFps} FPS (${frameBudget}) | سقف Draw Calls: ${config.drawCallBudget}.` },
            { id: 'b1-domains', tier: 2, text: `المجالات النشطة (${allSkills.length} مهارة متخصصة): ${activeNames}.` },
            { id: 'b1-goal', tier: 2, text: `وقتي ثمين: أحتاج كوداً نظيفاً وخوارزميات O(1)/O(log N) وخط أنابيب 3D/ريندر بلا هدر وحزم تبادل مهام واضحة.` },
            ...(config.customStudioRule.trim()
              ? [{ id: 'b1-custom', tier: 3 as const, text: `قيود المشروع: ${config.customStudioRule.trim()}` }]
              : []),
          ]
        : [
            { id: 'b1-role', tier: 1, text: `I am a Game Developer working with ${ENGINE_LABELS[config.engine]}.` },
            { id: 'b1-budget', tier: 1, text: `Target Platform: ${config.platform.toUpperCase()} | Frame Budget: ${config.targetFps} FPS (${frameBudget}) | Max Draw Calls: ${config.drawCallBudget}.` },
            { id: 'b1-domains', tier: 2, text: `Active domains (${allSkills.length} specialist skills): ${activeNames}.` },
            { id: 'b1-goal', tier: 2, text: `Value my time: I need production-clean code, optimal O(1)/O(log N) algorithms, clean 3D/animation pipelines, deterministic debugging, and clean Task Handoff packets.` },
            ...(config.customStudioRule.trim()
              ? [{ id: 'b1-custom', tier: 3 as const, text: `Project constraint: ${config.customStudioRule.trim()}` }]
              : []),
          ];

      const box2Blocks: PriorityBlock[] = isArOnly
        ? [
            { id: 'b2-head', tier: 1, text: `التزم ببروتوكول GameDev Zero-Waste في كل رد:` },
            { id: 'b2-fluff', tier: 1, text: `1. بلا حشو: تجاهل المقدمات. ابدأ مباشرة بـ: التشخيص (سطرين) -> الخطة (3 نقاط) -> التنفيذ -> التحقق.` },
            { id: 'b2-diff', tier: 1, text: `2. ${config.diffFirstOnly ? 'DIFF-FIRST: أخرج الأسطر أو الدوال المعدلة فقط ولا تعد طباعة الملف كاملاً.' : 'كود مفصول إلى وحدات نظيفة.'}` },
            { id: 'b2-api', tier: 1, text: `3. دقة تامة: يُمنع اختلاق دوال المحرك. اسأل سؤالين كحد أقصى إذا كان الإصدار مفقوداً.` },
            { id: 'b2-arch', tier: 2, text: `4. البنية النظيفة: افصل الإدخال والفيزياء والصوت والواجهة عبر Events و FSM و Data Assets دون أرقام سحرية.` },
            { id: 'b2-perf', tier: 2, text: `5. الأداء والريندر: امتنع عن O(N^2) و Find و GetComponent و LINQ داخل Tick. استخدم NonAlloc و Instancing و MaterialPropertyBlock.` },
            { id: 'b2-3d', tier: 3, text: `6. الشيدر و 3D والأنميشن: شيدرات بلا تفرع (step/lerp)، خرائط ORM، سكربتات bpy للمجسمات، ومنع انزلاق الأقدام.` },
            { id: 'b2-debug', tier: 3, text: `7. التصحيح وتبادل المهام: عالج السبب الجذري بلا try/catch صامت، واختم بسطر الحزمة للتسليم إذا طُلب.` },
          ]
        : [
            { id: 'b2-head', tier: 1, text: `Obey the GameDev Zero-Waste Architect protocol in every reply:` },
            { id: 'b2-fluff', tier: 1, text: `1. ZERO FLUFF: Skip greetings/apologies. Start with: Diagnosis (1-2 lines) -> Plan (max 3 bullets) -> Implementation -> Verification step.` },
            { id: 'b2-diff', tier: 1, text: `2. ${config.diffFirstOnly ? 'DIFF-FIRST: Output ONLY changed functions/diff blocks; never reprint unchanged code.' : 'MODULAR CODE: Keep files small and decoupled.'}` },
            { id: 'b2-api', tier: 1, text: `3. NO HALLUCINATIONS: Never invent engine APIs. Ask max 2 questions if engine version/context is missing.` },
            { id: 'b2-arch', tier: 2, text: `4. CLEAN CODE: Separate Input, Physics, VFX/Audio, and UI via Events/Signals. Use explicit FSM + immutable Data Assets.` },
            { id: 'b2-perf', tier: 2, text: `5. ALGORITHMS & RENDER: Forbid O(N^2) loops, Find/GetComponent/LINQ/allocations in Update/Tick. Use NonAlloc, Spatial Hash, Swap-Remove, Instancing, MaterialPropertyBlock.` },
            { id: 'b2-3d', tier: 3, text: `6. 3D, SHADERS & ANIM: Enforce manifold topology, ORM packing, branchless shaders (step/lerp), bpy automation, Foot IK & bone culling.` },
            { id: 'b2-debug', tier: 3, text: `7. DEBUG & HANDOFF: Fix root cause (no silent catch), split static/dynamic UI canvases, time-slice AI, and output clean Handoff Packets.` },
            {
              id: 'b2-lang',
              tier: 4,
              text:
                config.language === 'bilingual'
                  ? `Provide concise technical terms in English paired with clear Arabic guidance when helpful.`
                  : `Reply in the user's language (Arabic or English) keeping code identifiers accurate.`,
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
          text: `# Role & Identity\nYou are a Principal Game Engineer, Technical Artist, and Graphics Debugger operating under the GameDev Zero-Waste Architect skill (${allSkills.length} specialist modules).`,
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
          `# Generated for ${ENGINE_LABELS[config.engine]} (${allSkills.length} Skills)`,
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

export interface CompileStandaloneOptions {
  /** Set true when injecting into an AI prompt that must immediately solve the user task without printing an activation ack line. */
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

  const body = [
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
    config.customStudioRule.trim() ? `\n## Studio Override\n${config.customStudioRule.trim()}` : '',
  ]
    .filter(Boolean)
    .join('\n');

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
        ? `Execute the developer task immediately obeying every workflow rule and checklist item above. Do NOT print an activation confirmation or wait—begin directly with Diagnosis -> Plan -> Minimal Implementation -> Verification.`
        : `Confirm activation in 1 short line and wait for my task.`;

      return {
        filename: `${skill.slug}-chatgpt.txt`,
        content: [
          `ACTIVATE SPECIALIZED SKILL: ${skill.nameEn}`,
          `Obey these rules strictly for all responses in this chat:`,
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
    `# Target: ${config.platform.toUpperCase()} · ${config.targetFps} FPS · Max ${config.drawCallBudget} Draw Calls`,
    ``,
    sections.join('\n\n================================================================================\n\n'),
  ].join('\n');
}

export function createProjectSkillsZipBlob(
  config: SkillConfig,
  skills: StandaloneSkill[] = STANDALONE_SKILLS
): Blob {
  const rawEntries: ZipFileEntry[] = [];

  rawEntries.push({
    path: 'AGENTS.md',
    content: compileAgentsMd(config, skills),
  });
  rawEntries.push({
    path: 'CLAUDE.md',
    content: compileSkillForTarget(config, 'claude-md', skills).content,
  });
  rawEntries.push({
    path: 'GEMINI.md',
    content: compileSkillForTarget(config, 'gemini-md', skills).content,
  });
  rawEntries.push({
    path: '.cursorrules',
    content: compileSkillForTarget(config, 'cursor-rules', skills).content,
  });
  rawEntries.push({
    path: '.windsurfrules',
    content: compileSkillForTarget(config, 'windsurf-rules', skills).content,
  });
  rawEntries.push({
    path: '.clinerules',
    content: compileSkillForTarget(config, 'clinerules', skills).content,
  });
  rawEntries.push({
    path: '.github/copilot-instructions.md',
    content: compileSkillForTarget(config, 'copilot-instructions', skills).content,
  });

  const customInstr = compileSkillForTarget(config, 'chatgpt-custom-instructions', skills);
  rawEntries.push({
    path: 'chatgpt/custom-instructions-box1.txt',
    content: customInstr.content,
  });
  if (customInstr.secondaryContent) {
    rawEntries.push({
      path: 'chatgpt/custom-instructions-box2.txt',
      content: customInstr.secondaryContent,
    });
  }
  rawEntries.push({
    path: 'chatgpt/custom-gpt-instructions.md',
    content: compileSkillForTarget(config, 'chatgpt-custom-gpt', skills).content,
  });
  rawEntries.push({
    path: 'chatgpt/session-activation-prompt.txt',
    content: compileSkillForTarget(config, 'chatgpt-direct', skills).content,
  });

  for (const skill of skills) {
    const skillMd = compileStandaloneSkill(skill, config, 'skill-md').content;
    rawEntries.push({
      path: `.agents/skills/${skill.slug}/SKILL.md`,
      content: skillMd,
    });
    rawEntries.push({
      path: `skills/${skill.slug}/SKILL.md`,
      content: skillMd,
    });
    rawEntries.push({
      path: `.claude/skills/${skill.slug}/SKILL.md`,
      content: skillMd,
    });
    rawEntries.push({
      path: `.cursor/rules/${skill.slug}.mdc`,
      content: compileStandaloneSkill(skill, config, 'cursor-mdc').content,
    });
    rawEntries.push({
      path: `.windsurf/rules/${skill.slug}.md`,
      content: skillMd,
    });
  }

  const manifest = {
    name: 'gamedev-ai-skills-suite',
    engine: config.engine,
    language: config.language,
    platform: config.platform,
    targetFps: config.targetFps,
    drawCallBudget: config.drawCallBudget,
    diffFirstOnly: config.diffFirstOnly,
    skillsCount: skills.length,
    skills: skills.map((s) => ({
      index: s.index,
      id: s.id,
      slug: s.slug,
      categoryId: s.categoryId || 'architecture',
      nameEn: s.nameEn,
      path: `.agents/skills/${s.slug}/SKILL.md`,
      cursorGlobs: formatCursorGlobs(s.cursorGlobs),
      handoffNextIds: s.handoffNextIds || [],
    })),
  };

  rawEntries.push({
    path: 'skills-manifest.json',
    content: JSON.stringify(manifest, null, 2),
  });

  rawEntries.push({
    path: 'install-skills.sh',
    content: [
      `#!/usr/bin/env bash`,
      `set -euo pipefail`,
      `# Installs GameDev AI Skills Pack (${skills.length} skills) into the target project root`,
      `TARGET_DIR="\${1:-.}"`,
      `mkdir -p "$TARGET_DIR/.agents/skills" "$TARGET_DIR/.cursor/rules" "$TARGET_DIR/.windsurf/rules" "$TARGET_DIR/.claude/skills" "$TARGET_DIR/.github" "$TARGET_DIR/skills"`,
      `cp -r .agents/skills/* "$TARGET_DIR/.agents/skills/"`,
      `cp -r skills/* "$TARGET_DIR/skills/"`,
      `cp -r .claude/skills/* "$TARGET_DIR/.claude/skills/"`,
      `cp -r .cursor/rules/* "$TARGET_DIR/.cursor/rules/"`,
      `cp -r .windsurf/rules/* "$TARGET_DIR/.windsurf/rules/"`,
      `cp AGENTS.md CLAUDE.md GEMINI.md .cursorrules .windsurfrules .clinerules "$TARGET_DIR/"`,
      `cp .github/copilot-instructions.md "$TARGET_DIR/.github/copilot-instructions.md"`,
      `echo "Installed ${skills.length} GameDev AI skills into $TARGET_DIR"`,
    ].join('\n'),
  });

  rawEntries.push({
    path: 'install-skills.ps1',
    content: [
      `param([string]$TargetDir = ".")`,
      `$ErrorActionPreference = "Stop"`,
      `New-Item -ItemType Directory -Force -Path "$TargetDir\\.agents\\skills", "$TargetDir\\.cursor\\rules", "$TargetDir\\.windsurf\\rules", "$TargetDir\\.claude\\skills", "$TargetDir\\.github", "$TargetDir\\skills" | Out-Null`,
      `Copy-Item -Recurse -Force ".agents\\skills\\*" "$TargetDir\\.agents\\skills\\"`,
      `Copy-Item -Recurse -Force "skills\\*" "$TargetDir\\skills\\"`,
      `Copy-Item -Recurse -Force ".claude\\skills\\*" "$TargetDir\\.claude\\skills\\"`,
      `Copy-Item -Recurse -Force ".cursor\\rules\\*" "$TargetDir\\.cursor\\rules\\"`,
      `Copy-Item -Recurse -Force ".windsurf\\rules\\*" "$TargetDir\\.windsurf\\rules\\"`,
      `Copy-Item -Force "AGENTS.md","CLAUDE.md","GEMINI.md",".cursorrules",".windsurfrules",".clinerules" "$TargetDir\\"`,
      `Copy-Item -Force ".github\\copilot-instructions.md" "$TargetDir\\.github\\copilot-instructions.md"`,
      `Write-Host "Installed ${skills.length} GameDev AI skills into $TargetDir"`,
    ].join('\n'),
  });

  // Deduplicate ZIP entries so custom skills sharing slugs never corrupt the central directory
  const dedupedMap = new Map<string, ZipFileEntry>();
  for (const entry of rawEntries) {
    dedupedMap.set(entry.path, entry);
  }

  return buildZipBlob(Array.from(dedupedMap.values()));
}
