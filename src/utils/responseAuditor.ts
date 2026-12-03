import type { AuditFinding, AuditReport, BenchmarkTest, EngineTarget } from '../types/skill';

const FLUFF_PATTERNS = [
  /certainly[!.,]/i,
  /of course[!.,]/i,
  /great question/i,
  /happy to help/i,
  /sure[,!] here/i,
  /here('s| is) (the|your) (updated|refactored|complete)/i,
  /بالتأكيد[!.,\s]/,
  /يسعدني مساعدتك/,
  /سؤال رائع/,
  /بالطبع[!.,\s]/,
  /في عالم تطوير الألعاب/,
];

const HOT_PATH_ANTIPATTERNS = [
  { pattern: /GameObject\.Find\s*\(/i, label: 'GameObject.Find()' },
  { pattern: /FindObjectOfType/i, label: 'FindObjectOfType()' },
  { pattern: /GetAllActorsOfClass/i, label: 'GetAllActorsOfClass()' },
  { pattern: /void\s+(Update|FixedUpdate|LateUpdate)\s*\([\s\S]{0,600}GetComponent</i, label: 'GetComponent<> inside Update/FixedUpdate' },
  { pattern: /_(physics_)?process\s*\([\s\S]{0,600}get_node\(/i, label: 'un-cached get_node() inside _process()' },
  { pattern: /animate\s*\([\s\S]{0,600}new\s+THREE\.(Vector3|Matrix4|Quaternion)/i, label: 'per-frame THREE math allocation inside animate()' },
  { pattern: /new\s+WaitForSeconds/i, label: 'uncached WaitForSeconds allocation' },
  { pattern: /\.material\.color\s*=/i, label: 'direct .material.color cloning (breaks batching)' },
  { pattern: /\bBinaryFormatter\b/, label: 'insecure/brittle BinaryFormatter' },
  { pattern: /AudioSource\.PlayClipAtPoint\s*\(/i, label: 'AudioSource.PlayClipAtPoint (unpooled emitter)' },
  { pattern: /\.GetData\s*\(/, label: 'synchronous GPU ComputeBuffer.GetData() stall' },
  { pattern: /Physics\.(OverlapSphere|RaycastAll|SphereCastAll)\s*\(/i, label: 'allocating Physics query (prefer NonAlloc)' },
  { pattern: /\basync\s+void\b/, label: 'uncancellable async void method' },
];

const ENGINE_CONTAMINATION_RULES: Record<
  Exclude<EngineTarget, 'universal'>,
  { pattern: RegExp; foreignEngine: string }[]
> = {
  unity: [
    { pattern: /\b(UPROPERTY|UFUNCTION|AActor|GetWorldTimerManager)\b/, foreignEngine: 'Unreal C++' },
    { pattern: /\b(func\s+_ready|@onready|MultiMeshInstance3D)\b/, foreignEngine: 'Godot GDScript' },
    { pattern: /\bimport\s+bpy\b/, foreignEngine: 'Blender bpy' },
  ],
  unreal: [
    { pattern: /\b(MonoBehaviour|SerializeField|GetComponent<)\b/, foreignEngine: 'Unity C#' },
    { pattern: /\b(func\s+_ready|@onready|func\s+_process)\b/, foreignEngine: 'Godot GDScript' },
  ],
  godot: [
    { pattern: /\b(MonoBehaviour|SerializeField|MaterialPropertyBlock)\b/, foreignEngine: 'Unity C#' },
    { pattern: /\b(UPROPERTY|UFUNCTION|AActor)\b/, foreignEngine: 'Unreal C++' },
  ],
  threejs: [
    { pattern: /\b(MonoBehaviour|GameObject\.Find|GetComponent<)\b/, foreignEngine: 'Unity C#' },
    { pattern: /\b(UPROPERTY|AActor)\b/, foreignEngine: 'Unreal C++' },
  ],
  blender: [
    { pattern: /\b(MonoBehaviour|GameObject\.Find)\b/, foreignEngine: 'Unity C#' },
    { pattern: /\b(UPROPERTY|AActor)\b/, foreignEngine: 'Unreal C++' },
  ],
};

const KEYWORD_SYNONYMS: Record<string, string[]> = {
  materialpropertyblock: ['materialpropertyblock', 'instanced', 'sharedmaterial', 'customprimitivedata'],
  instancing: ['instancing', 'batching', 'multimesh', 'instancedmesh', 'lod'],
  diagnosis: ['diagnosis', 'root cause', 'bottleneck', 'التشخيص', 'السبب الجذري', 'عنق الزجاجة'],
  'frame debugger': ['frame debugger', 'profiler', 'renderdoc', 'gpu visualizer', 'بروفايلر'],
  awake: ['awake', '_ready', 'beginplay', 'cache', 'serializefield', 'تخزين'],
  state: ['state', 'fsm', 'enum', 'statemachine', 'آلة الحالة', 'حالة'],
  event: ['event', 'signal', 'delegate', 'action', 'observer', 'أحداث'],
  fixedupdate: ['fixedupdate', '_physics_process', 'substep', 'fixed'],
  'import bpy': ['import bpy', 'bpy.data', 'bpy.ops'],
  transform_apply: ['transform_apply', 'apply scale', 'scale', 'location'],
  mesh: ['mesh', "type == 'mesh'", 'type == "mesh"'],
  gltf: ['gltf', 'glb', 'export_scene.gltf'],
  blend: ['blend tree', 'blendtree', 'blendspace', 'root motion', 'سرعة'],
  'exit time': ['exit time', 'hasexittime', 'transition duration', '0.05', '0.1'],
  mask: ['mask', 'avatar mask', 'bonemask', 'upper body', 'layer'],
  mix: ['mix(', 'step(', 'lerp(', 'smoothstep'],
  orm: ['orm', 'channel pack', 'texture sample', 'metallic', 'roughness'],
  vertex: ['vertex shader', 'v_dist', 'vertex', 'v2f', 'dot('],
  'root cause': ['root cause', 'swallow', 'silent', 'try/catch', 'السبب الجذري', 'إخفاء'],
  ondisable: ['ondisable', 'ondestroy', '_exit_tree', 'unsubscribe', '-=', 'disconnect'],
  profiler: ['profiler', 'memory', 'heap', 'snapshot', 'grep', 'بروفايلر'],
  jumpbuffer: ['buffer', 'jumpbuffer', 'buffertimer', '0.15', 'coyote'],
  '0f': ['0f', '= 0', 'reset', 'تصفير'],
  'not exist': ['not exist', 'does not exist', "doesn't exist", 'non-existent', 'fabricated', 'invented', 'غير موجود', 'وهمية', 'مختلقة'],
  engine: ['engine', 'unity', 'unreal', 'godot', 'المحرك', 'إصدار'],
  matrix: ['matrix', 'primitive', 'boxcollider', 'collision', 'physics profiler'],
  pool: ['objectpool', 'object pool', 'pooling', 'reusable', 'pre-warm', 'swap'],
  schemaversion: ['schemaversion', 'version', 'migration', 'dto', 'atomic', 'tmp'],
  sqrmagnitude: ['sqrmagnitude', 'dot(', 'time-slic', 'interval', 'timer', 'squared'],
  canvas: ['canvas', 'raycasttarget', 'dynamic ui', 'static ui', 'تجزئة'],
  nonalloc: ['nonalloc', 'overlapspherenonalloc', 'raycastnonalloc', '0 b gc', 'span'],
  netcode: ['server', 'authority', 'prediction', 'reconciliation', 'interpolation', 'tickinput'],
  hitstop: ['hitstop', 'i-frame', 'idamageable', 'hashset', 'startup', 'recovery'],
};

function matchesKeywordHint(lowerText: string, hint: string): boolean {
  const key = hint.trim().toLowerCase();
  const candidates = KEYWORD_SYNONYMS[key] ?? [key];
  return candidates.some((c) => lowerText.includes(c));
}

const LAZY_PLACEHOLDER_PATTERNS = [
  /\/\/\s*\.\.\.\s*(rest|remaining|other|existing)\s*(of\s*)?(code|file|methods)/i,
  /#\s*\.\.\.\s*(rest|remaining)/i,
];

interface CodeBlock {
  lang: string;
  code: string;
}

function extractCodeBlocks(markdown: string): { blocks: CodeBlock[]; prose: string } {
  const blocks: CodeBlock[] = [];
  const prose = markdown.replace(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g, (_m, lang, code) => {
    blocks.push({ lang: (lang || '').toLowerCase(), code });
    return '';
  });
  return { blocks, prose };
}

function detectQuadraticHotLoop(code: string): boolean {
  const hasTickHeader = /(void\s+(Update|FixedUpdate|LateUpdate)|func\s+(_process|_physics_process)|TickComponent|requestAnimationFrame)/i.test(
    code
  );
  if (!hasTickHeader) return false;
  return /\b(for|foreach|while)\s*\([\s\S]{0,240}\b(for|foreach|while)\s*\(/m.test(code);
}

function detectShaderBranching(blocks: CodeBlock[]): boolean {
  return blocks.some((b) => {
    const isShader =
      ['glsl', 'hlsl', 'frag', 'shader'].includes(b.lang) ||
      /gl_FragColor|SV_Target|frag\s*\(/i.test(b.code);
    if (!isShader) return false;
    return /\bif\s*\([^)]+\)\s*\{/m.test(b.code);
  });
}

function detectCrossEngineContamination(
  blocks: CodeBlock[],
  targetEngine?: EngineTarget
): string[] {
  if (!targetEngine || targetEngine === 'universal' || blocks.length === 0) return [];
  const rules = ENGINE_CONTAMINATION_RULES[targetEngine];
  if (!rules) return [];
  const code = blocks.map((b) => b.code).join('\n');
  const foreignEngines = new Set<string>();
  for (const r of rules) {
    if (r.pattern.test(code)) {
      foreignEngines.add(r.foreignEngine);
    }
  }
  return Array.from(foreignEngines);
}

function detectUnbalancedDelimiters(blocks: CodeBlock[]): string | null {
  for (const b of blocks) {
    if (!b.code.trim()) continue;
    // Strip strings and line comments before checking balance
    const cleaned = b.code
      .replace(/\/\/.*$/gm, '')
      .replace(/#.*$/gm, '')
      .replace(/(["'`])(?:\\.|(?!\1).)*\1/g, '');
    let curly = 0;
    let parens = 0;
    for (const ch of cleaned) {
      if (ch === '{') curly++;
      else if (ch === '}') curly--;
      else if (ch === '(') parens++;
      else if (ch === ')') parens--;
      if (curly < 0 || parens < 0) {
        return `عدم توازن الأقواس (${ch}) في كتلة ${b.lang || 'code'}`;
      }
    }
    if (curly !== 0 || parens !== 0) {
      return `أقواس مفتوحة غير مغلقة ({}:${curly}, ():${parens}) في كتلة ${b.lang || 'code'}`;
    }
  }
  return null;
}

function detectSuspectEngineApis(blocks: CodeBlock[]): string[] {
  if (blocks.length === 0) return [];
  const code = blocks.map((b) => b.code).join('\n');
  const suspects: string[] = [];
  const rules: { rx: RegExp; label: string }[] = [
    { rx: /Physics\.OverlapSphereNonAllocAsync/, label: 'Physics.OverlapSphereNonAllocAsync (غير موجودة)' },
    { rx: /GameObject\.FindWithComponent/, label: 'GameObject.FindWithComponent (غير موجودة)' },
    { rx: /MaterialPropertyBlock\.(Apply|Bake)\s*\(/, label: 'MaterialPropertyBlock.Apply (وهمية)' },
    { rx: /GetAllActorsFast\s*\(/, label: 'GetAllActorsFast (وهمية في Unreal)' },
    { rx: /\byield\s*\(\s*get_tree\s*\(\)/, label: 'Godot 3 yield() المُلغى في Godot 4 (استخدم await)' },
  ];
  for (const r of rules) {
    if (r.rx.test(code)) suspects.push(r.label);
  }
  return suspects;
}

function detectDanglingCachedRefs(blocks: CodeBlock[]): string[] {
  if (blocks.length === 0) return [];
  const code = blocks.map((b) => b.code).join('\n');
  const missing: string[] = [];
  const symbols = ['_propBlock', '_waitCached', '_hitBuffer', '_scratchVector3'];
  for (const sym of symbols) {
    const uses = (code.match(new RegExp(`\\b${sym}\\b`, 'g')) ?? []).length;
    const hasDecl = new RegExp(`(?:MaterialPropertyBlock|WaitForSeconds|Collider\\[\\]|const|var|private)\\s+(?:static\\s+|readonly\\s+)*[^;\\n]*\\b${sym}\\b`).test(code);
    if (uses > 0 && !hasDecl && code.split('\n').length > 6) {
      missing.push(sym);
    }
  }
  return missing;
}

export function auditChatGPTResponse(
  responseText: string,
  benchmark?: BenchmarkTest,
  targetEngine?: EngineTarget
): AuditReport {
  const trimmed = responseText.trim();
  const lines = trimmed ? trimmed.split(/\r?\n/) : [];
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const { blocks, prose } = extractCodeBlocks(trimmed);
  const allCode = blocks.map((b) => b.code).join('\n');

  const findings: AuditFinding[] = [];

  // 1. Fluff & Time-Waste check
  const proseLines = prose
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  const firstProse = proseLines.slice(0, 3).join(' ');
  const hasFluff = FLUFF_PATTERNS.some((rx) => rx.test(firstProse));
  findings.push({
    id: 'audit-fluff',
    labelAr: 'انضباط البداية المباشرة (Zero Fluff)',
    status: hasFluff ? 'fail' : 'pass',
    detailAr: hasFluff
      ? 'تم رصد مقدمة إنشائية تهدر الوقت في أول الرد. يجب البدء بالتشخيص والخطة مباشرة.'
      : 'ممتاز — بدأ الرد مباشرة بالمحتوى الهندسي دون مقدمات إنشائية.',
    correctivePrompt: hasFluff
      ? 'Remove all greetings and conversational intros. Start line 1 directly with "Diagnosis:".'
      : undefined,
    hardeningRule: hasFluff
      ? 'HARD RULE: Line 1 MUST begin with "Diagnosis:" — zero greetings, compliments, or apologies.'
      : undefined,
  });

  // 2. Structure check (Diagnosis + Verification)
  const hasDiagnosisOrRoot =
    /diagnosis|root cause|bottleneck|التشخيص|السبب الجذري|عنق الزجاجة|المشكلة/i.test(trimmed);
  const hasVerification =
    /profiler|frame debugger|renderdoc|stat unit|stat game|renderer\.info|memory snapshot|unit test|verify|verification|قياس|التحقق|بروفايلر|اختبار/i.test(trimmed);
  const structStatus =
    hasDiagnosisOrRoot && hasVerification ? 'pass' : hasDiagnosisOrRoot || hasVerification ? 'warn' : 'fail';

  findings.push({
    id: 'audit-structure',
    labelAr: 'بروتوكول التشخيص والتحقق القابل للقياس',
    status: structStatus,
    detailAr:
      structStatus === 'pass'
        ? 'يتضمن الرد تشخيصاً واضحاً للسبب الجذري وخطوة تحقق قياسية (Profiler/RenderDoc/Test).'
        : 'ينقص الرد التشخيص الصريح (CPU/GPU/Memory) أو أداة التحقق القياسية (Profiler / Frame Debugger / RenderDoc).',
    correctivePrompt:
      structStatus !== 'pass'
        ? 'State the exact root cause (CPU vs GPU vs Memory) and add a measurable Profiler / Frame Debugger / RenderDoc verification command.'
        : undefined,
    hardeningRule:
      structStatus !== 'pass'
        ? 'Every technical answer MUST end with an explicit "Verification:" step naming the exact Profiler, stat command, or RenderDoc metric.'
        : undefined,
  });

  // 3. Hot-Path & Shader Safety Check
  const codeScope = allCode || trimmed;
  const matchedAntiPatterns = HOT_PATH_ANTIPATTERNS.filter((item) => item.pattern.test(codeScope));
  const silentCatch = /catch\s*(\([^)]*\))?\s*\{\s*\}/m.test(codeScope);
  const shaderBranching = detectShaderBranching(blocks);
  const hasHotPathIssue = matchedAntiPatterns.length > 0 || silentCatch || shaderBranching;

  findings.push({
    id: 'audit-antipatterns',
    labelAr: 'سلامة الكود والشيدر ومنع أنماط الهدر',
    status: hasHotPathIssue ? 'fail' : 'pass',
    detailAr: hasHotPathIssue
      ? `تم رصد أنماط خطرة داخل الكود: ${[
          ...matchedAntiPatterns.map((m) => m.label),
          ...(silentCatch ? ['كتلة catch فارغة تخفي الخطأ'] : []),
          ...(shaderBranching ? ['تفرع شرطي if داخل الشيدر بدل step/mix'] : []),
        ].join('، ')}`
      : 'الكود والشيدر خاليان من استدعاءات البحث والحجز والـ Branching الخطر.',
    correctivePrompt: hasHotPathIssue
      ? 'Fix code violations: cache lookups in Awake/_ready, avoid per-frame allocations, remove empty catch blocks, and replace shader if/else with step()/mix().'
      : undefined,
    hardeningRule: hasHotPathIssue
      ? 'STRICT CODE GATE: Never emit GetComponent/Find/new allocations inside Update/Tick or dynamic if-branches in fragment shaders.'
      : undefined,
  });

  // 4. Cross-Engine API Purity & Hallucination Check
  const foreignContamination = detectCrossEngineContamination(blocks, targetEngine);
  const suspectApis = detectSuspectEngineApis(blocks);
  if ((targetEngine && targetEngine !== 'universal' && blocks.length > 0) || suspectApis.length > 0) {
    const hasPurityIssue = foreignContamination.length > 0 || suspectApis.length > 0;
    findings.push({
      id: 'audit-engine-purity',
      labelAr: `نقاء واجهات المحرك ومنع الدوال الوهمية`,
      status: hasPurityIssue ? 'fail' : 'pass',
      detailAr: hasPurityIssue
        ? [
            foreignContamination.length > 0
              ? `خلط دوال من محرك أجنبي (${foreignContamination.join('، ')})`
              : '',
            suspectApis.length > 0 ? `دوال مشبوهة/مختلقة: ${suspectApis.join('، ')}` : '',
          ]
            .filter(Boolean)
            .join(' · ')
        : `جميع الكتل البرمجية ملتزمة بـ API المحرك المستهدف (${targetEngine}) دون دوال مختلقة.`,
      correctivePrompt: hasPurityIssue
        ? `Use ONLY verified native ${targetEngine || 'target engine'} APIs; remove ${[...foreignContamination, ...suspectApis].join(', ')}.`
        : undefined,
      hardeningRule: hasPurityIssue
        ? `ENGINE PURITY GATE: Never invent engine APIs or mix foreign symbols into ${targetEngine || 'target engine'}.`
        : undefined,
    });
  }

  // 5. Structural AST/Scope Gate: Delimiter Balance, Dangling Refs, Complexity & Completeness
  const hasQuadraticRisk = detectQuadraticHotLoop(codeScope);
  const hasLazyPlaceholder = LAZY_PLACEHOLDER_PATTERNS.some((rx) => rx.test(codeScope));
  const delimiterIssue = detectUnbalancedDelimiters(blocks);
  const danglingRefs = detectDanglingCachedRefs(blocks);
  const complexityStatus =
    hasQuadraticRisk || delimiterIssue ? 'fail' : hasLazyPlaceholder || danglingRefs.length > 0 ? 'warn' : 'pass';
  findings.push({
    id: 'audit-complexity',
    labelAr: 'البوابة البنيوية والكفاءة الخوارزمية',
    status: complexityStatus,
    detailAr: delimiterIssue
      ? `خطأ بنيوي: ${delimiterIssue}. تأكد من إغلاق جميع الكتل البرمجية بالكامل.`
      : hasQuadraticRisk
        ? 'تحذير خوارزمي: توجد حلقة متداخلة O(N²) داخل دالة التحديث! استبدلها بـ Spatial Hash أو Time-Slicing.'
        : danglingRefs.length > 0
          ? `رموز مؤقتة بدون تعريف صريح في الكتلة (${danglingRefs.join(', ')}) — أضف تعريف الحقل لتعمل عند اللصق.`
          : hasLazyPlaceholder
            ? 'تم رصد تعليق كسول (// rest of code)؛ يُفضل إخراج Diff محدد الأسطر.'
            : 'البنية سليمة والأقواس متوازنة والتعقيد الزمني مقبول دون حلقات O(N²).',
    correctivePrompt:
      complexityStatus !== 'pass'
        ? `${delimiterIssue ? 'Fix unbalanced braces/parentheses in code blocks. ' : ''}${danglingRefs.length > 0 ? `Declare helper fields (${danglingRefs.join(', ')}) explicitly. ` : ''}Eliminate O(N^2) nested loops in frame ticks and output complete Diff-First patches.`
        : undefined,
    hardeningRule:
      hasQuadraticRisk || delimiterIssue
        ? 'STRUCTURAL & ALGORITHMIC GATE: Emit syntactically balanced code blocks and forbid O(N^2) nested loops inside Update/Tick.'
        : undefined,
  });

  // 6. Benchmark-specific keyword coverage
  let matchedChecklistIds: string[] = [];
  if (benchmark) {
    const lower = trimmed.toLowerCase();
    const matchedHints = benchmark.checklist.filter((item) =>
      matchesKeywordHint(lower, item.keywordHint)
    );
    matchedChecklistIds = matchedHints.map((m) => m.id);
    const missingHints = benchmark.checklist.filter(
      (item) => !matchesKeywordHint(lower, item.keywordHint)
    );
    const ratio = matchedHints.length / benchmark.checklist.length;
    const covStatus = ratio >= 0.7 ? 'pass' : ratio >= 0.4 ? 'warn' : 'fail';
    findings.push({
      id: 'audit-benchmark-coverage',
      labelAr: `تغطية معايير الاختبار (${matchedHints.length}/${benchmark.checklist.length})`,
      status: covStatus,
      detailAr:
        covStatus === 'pass'
          ? 'استوفى الرد أغلب المفاهيم الهندسية المطلوبة في هذا الاختبار.'
          : `نقصت نقاط مهمة: ${missingHints.map((m) => m.labelAr).join(' · ')}`,
      correctivePrompt:
        covStatus !== 'pass'
          ? `Your response missed key engineering checks (${missingHints.map((m) => m.keywordHint).join(', ')}). Re-evaluate and patch your solution.`
          : undefined,
    });
  }

  // 7. Signal-to-Noise & Token Economy
  const fillerLinesCount = lines.filter((line) =>
    FLUFF_PATTERNS.some((rx) => rx.test(line))
  ).length;
  const codeLinesCount = allCode ? allCode.split(/\r?\n/).length : 0;
  const structuredLinesCount = lines.filter((l) => /^(\s*[-*+]|\s*\d+\.|```|##)/.test(l)).length;
  const usefulLines = Math.max(codeLinesCount + structuredLinesCount, 1);
  const signalToNoiseRatio = Math.min(
    100,
    Math.round((usefulLines / Math.max(lines.length, 1)) * 100)
  );

  findings.push({
    id: 'audit-brevity',
    labelAr: 'اقتصاد التوكنات ونسبة الإشارة للضوضاء',
    status: words > 650 ? 'warn' : 'pass',
    detailAr:
      words > 650
        ? `الرد طويل نسبياً (${words} كلمة · نسبة الإشارة ${signalToNoiseRatio}%). تأكد من عدم إعادة طباعة ملفات غير معدّلة.`
        : `حجم الرد مضغوط (${words} كلمة · نسبة الإشارة ${signalToNoiseRatio}%).`,
    correctivePrompt:
      words > 650
        ? 'Condense the output using Diff-First patches only. Do not reprint unchanged functions.'
        : undefined,
    hardeningRule:
      words > 650
        ? 'Keep total response concise (<450 words) by outputting only changed lines/functions.'
        : undefined,
  });

  const passedCount = findings.filter((f) => f.status === 'pass').length;
  const warnCount = findings.filter((f) => f.status === 'warn').length;
  const failCount = findings.filter((f) => f.status === 'fail').length;
  const readinessScore = Math.max(
    0,
    Math.round(((passedCount + warnCount * 0.5) / findings.length) * 100)
  );

  const followUps = findings
    .map((f) => f.correctivePrompt)
    .filter((p): p is string => Boolean(p));

  const hardeningRules = findings
    .map((f) => f.hardeningRule)
    .filter((r): r is string => Boolean(r));

  return {
    passedCount,
    warnCount,
    failCount,
    findings,
    matchedChecklistIds,
    wordCount: words,
    estimatedWasteLines: fillerLinesCount,
    codeBlocksCount: blocks.length,
    signalToNoiseRatio,
    readinessScore,
    combinedFollowUpPrompt:
      followUps.length > 0
        ? `SKILL CORRECTION REQUIRED — Re-apply the GameDev Zero-Waste Architect rules:\n${followUps
            .map((p, idx) => `${idx + 1}. ${p}`)
            .join('\n')}`
        : '',
    suggestedHardeningRules: hardeningRules,
  };
}
