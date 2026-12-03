import type { AuditFinding, AuditReport, BenchmarkTest } from '../types/skill';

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
  { pattern: /void\s+Update\s*\([\s\S]{0,600}GetComponent</i, label: 'GetComponent<> inside Update()' },
  { pattern: /_process\s*\([\s\S]{0,600}get_node\(/i, label: 'un-cached get_node() inside _process()' },
  { pattern: /animate\s*\([\s\S]{0,600}new\s+THREE\.(Vector3|Matrix4|Quaternion)/i, label: 'per-frame THREE math allocation inside animate()' },
  { pattern: /new\s+WaitForSeconds/i, label: 'uncached WaitForSeconds allocation' },
  { pattern: /\.material\.color\s*=/i, label: 'direct .material.color cloning (breaks batching)' },
  { pattern: /\bBinaryFormatter\b/, label: 'insecure/brittle BinaryFormatter' },
  { pattern: /AudioSource\.PlayClipAtPoint\s*\(/i, label: 'AudioSource.PlayClipAtPoint (unpooled emitter)' },
  { pattern: /\.GetData\s*\(/, label: 'synchronous GPU ComputeBuffer.GetData() stall' },
  { pattern: /Physics\.(OverlapSphere|RaycastAll|SphereCastAll)\s*\(/i, label: 'allocating Physics query (prefer NonAlloc)' },
  { pattern: /\basync\s+void\b/, label: 'uncancellable async void method' },
];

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
  nonalloc: ['nonalloc', 'overlapSphereNonAlloc', 'raycastnonalloc', '0 b gc', 'span'],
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
  // Detect nested for/foreach/while inside the snippet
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

export function auditChatGPTResponse(
  responseText: string,
  benchmark?: BenchmarkTest
): AuditReport {
  const trimmed = responseText.trim();
  const lines = trimmed ? trimmed.split(/\r?\n/) : [];
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  const { blocks, prose } = extractCodeBlocks(trimmed);
  const allCode = blocks.map((b) => b.code).join('\n');

  const findings: AuditFinding[] = [];

  // 1. Fluff & Time-Waste check (check first 3 non-empty prose lines)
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
    /profiler|frame debugger|renderdoc|verify|verification|قياس|التحقق|بروفايلر|اختبار/i.test(trimmed);
  const structStatus =
    hasDiagnosisOrRoot && hasVerification ? 'pass' : hasDiagnosisOrRoot || hasVerification ? 'warn' : 'fail';

  findings.push({
    id: 'audit-structure',
    labelAr: 'بروتوكول التشخيص والتحقق',
    status: structStatus,
    detailAr:
      structStatus === 'pass'
        ? 'يتضمن الرد تشخيصاً واضحاً للسبب الجذري وخطوة تحقق عملية.'
        : 'ينقص الرد التشخيص الصريح (CPU/GPU/Architecture) أو خطوة التحقق عبر Profiler / RenderDoc.',
    correctivePrompt:
      structStatus !== 'pass'
        ? 'State the exact root cause (CPU vs GPU vs Architecture) and add a concrete Profiler / Frame Debugger / RenderDoc verification step.'
        : undefined,
    hardeningRule:
      structStatus !== 'pass'
        ? 'Every technical answer MUST end with an explicit "Verification:" step naming the exact Profiler or RenderDoc metric.'
        : undefined,
  });

  // 3. AST-like Code-Block Hot-Path & Shader Safety Check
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

  // 4. Algorithmic Complexity & Diff-First Discipline Check
  const hasQuadraticRisk = detectQuadraticHotLoop(codeScope);
  const hasLazyPlaceholder = LAZY_PLACEHOLDER_PATTERNS.some((rx) => rx.test(codeScope));
  const complexityStatus = hasQuadraticRisk ? 'fail' : hasLazyPlaceholder ? 'warn' : 'pass';
  findings.push({
    id: 'audit-complexity',
    labelAr: 'الكفاءة الخوارزمية وانضباط التعديل (Diff-First)',
    status: complexityStatus,
    detailAr: hasQuadraticRisk
      ? 'تحذير خوارزمي: توجد حلقة متداخلة O(N²) داخل دالة التحديث! استبدلها بـ Spatial Hash أو Time-Slicing.'
      : hasLazyPlaceholder
        ? 'تم رصد تعليق كسول (// rest of code)؛ يُفضل إخراج Diff محدد الأسطر.'
        : 'التعقيد الزمني مقبول دون حلقات متداخلة خطرة في الحلقة الساخنة أو اختصارات كسولة.',
    correctivePrompt:
      complexityStatus !== 'pass'
        ? 'Eliminate O(N^2) nested loops in frame ticks (use Spatial Hash / Time-Slicing) and output clean Diff-First patches with zero lazy placeholder comments.'
        : undefined,
    hardeningRule:
      hasQuadraticRisk
        ? 'ALGORITHMIC GATE: Forbid O(N^2) nested loops inside Update/Tick; use Spatial Hash Grid, Swap-Remove, or Time-Slicing.'
        : undefined,
  });

  // 5. Benchmark-specific keyword coverage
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

  // 6. Signal-to-Noise & Token Economy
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
