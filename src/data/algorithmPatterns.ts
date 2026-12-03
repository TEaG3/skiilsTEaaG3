export interface AlgorithmPattern {
  id: string;
  nameAr: string;
  nameEn: string;
  complexityBefore: string;
  complexityAfter: string;
  useCaseAr: string;
  ruleForAiEn: string;
  pseudocode: string;
}

export interface EngineEquivalenceRow {
  conceptAr: string;
  unity: string;
  unreal: string;
  godot: string;
  threejs: string;
  blender: string;
}

export interface AiPlatformCompatibility {
  id: string;
  name: string;
  configFile: string;
  limitSummary: string;
  integrationMethodAr: string;
  includedInZip: boolean;
}

export const GAMEDEV_ALGORITHMS: AlgorithmPattern[] = [
  {
    id: 'alg-spatial-hash',
    nameAr: 'التجزئة المكانية (Spatial Hash Grid)',
    nameEn: 'Spatial Hash Grid / Uniform Grid',
    complexityBefore: 'O(N²)',
    complexityAfter: 'O(1) avg query',
    useCaseAr: 'استبدال فحص المسافات بين كل الأعداء أو الرصاصات في كل إطار.',
    ruleForAiEn:
      'Replace O(N^2) nested distance checks with a cell-hashed Spatial Grid (cellSize = 2 * maxRadius) or squared-distance broadphase.',
    pseudocode: `int64 HashCell(int cx, int cz) => ((int64)cx << 32) ^ (uint)cz;
// Query only 3x3 neighbor cells instead of scanning all N entities`,
  },
  {
    id: 'alg-swap-remove',
    nameAr: 'الحذف السريع بالتبديل (Swap-and-Pop)',
    nameEn: 'Unordered Swap-Remove (O(1) Pool Removal)',
    complexityBefore: 'O(N) shift',
    complexityAfter: 'O(1)',
    useCaseAr: 'إزالة المقذوفات أو الجزيئات المنتهية من المصفوفات النشطة دون تحريك العناصر.',
    ruleForAiEn:
      'For unordered active entity/particle lists, use Swap-and-Pop (list[i] = list[^1]; list.RemoveAt(last)) instead of O(N) List.RemoveAt(i).',
    pseudocode: `active[index] = active[active.Count - 1];
active.RemoveAt(active.Count - 1); // Zero array-shift allocations`,
  },
  {
    id: 'alg-time-slicer',
    nameAr: 'المجدول الزمني بالميزانية (Frame-Budget Time Slicer)',
    nameEn: 'Millisecond-Budgeted Round-Robin Scheduler',
    complexityBefore: 'Spikes > 16ms',
    complexityAfter: '<= 1.5ms / frame',
    useCaseAr: 'توزيع حسابات NavMesh، الرؤية AI، وتوليد التضاريس على عدة إطارات بثبات.',
    ruleForAiEn:
      'Time-slice heavy AI/NavMesh/procedural queues using a Stopwatch budget (e.g. max 1.5ms/frame) or modulo frame-index bucketing.',
    pseudocode: `while (queue.Count > 0 && elapsedMs < 1.5) { ProcessOne(queue.Dequeue()); }`,
  },
  {
    id: 'alg-fixed-accumulator',
    nameAr: 'مراكم الخطوة الزمنية الثابتة مع الاستيفاء',
    nameEn: 'Fixed-Timestep Accumulator + Render Interpolation',
    complexityBefore: 'FPS-dependent',
    complexityAfter: 'Deterministic O(1)',
    useCaseAr: 'منع اختلاف القفز أو التصادم بين شاشات 60Hz و 144Hz مع حركة سلسة بصرياً.',
    ruleForAiEn:
      'Clamp raw deltaTime (<= 0.1s spiral-of-death guard), step physics in fixed dt slices, and interpolate visual transform via alpha = accumulator / fixedDt.',
    pseudocode: `acc += min(dt, 0.1);
while (acc >= FIXED_DT) { StepPhysics(FIXED_DT); acc -= FIXED_DT; }
visualPos = lerp(prevPos, currPos, acc / FIXED_DT);`,
  },
  {
    id: 'alg-branchless-sqr',
    nameAr: 'الحسابات اللافرعية ومربع المسافة (Branchless & SqrDist)',
    nameEn: 'Branchless Shader Math & Squared-Distance Filtering',
    complexityBefore: 'sqrt() + GPU divergence',
    complexityAfter: 'Zero sqrt / Zero branch',
    useCaseAr: 'تجنب الجذر التربيعي في الشيدر والذكاء الاصطناعي ومنع تفرع خيوط GPU.',
    ruleForAiEn:
      'Use dot(d, d) <= r*r instead of length(d) <= r, and replace shader if/else blocks with step(), smoothstep(), and mix()/lerp().',
    pseudocode: `float mask = step(30.0, distSq); // Replaces branching if(dist > 30.0)
vec3 outCol = mix(nearCol, farCol, mask);`,
  },
  {
    id: 'alg-dirty-flag',
    nameAr: 'نمط علم التغيير (Dirty Flag & Cache)',
    nameEn: 'Dirty-Flag Lazy Recalculation',
    complexityBefore: 'Per-frame rebuild',
    complexityAfter: 'On-mutation only',
    useCaseAr: 'منع إعادة حساب مصفوفات الواجهة والإحصائيات والمسارات ما لم تتغير المدخلات.',
    ruleForAiEn:
      'Guard expensive derived stats, UI text formatting, and composite matrices behind a boolean _isDirty flag cleared only after recomputation.',
    pseudocode: `if (_isDirty) { RecalculateStats(); _isDirty = false; }`,
  },
  {
    id: 'alg-ring-buffer',
    nameAr: 'المخزن الدائري الثابت (Fixed Ring Buffer)',
    nameEn: 'Allocation-Free Circular Ring Buffer',
    complexityBefore: 'Queue GC / Shift',
    complexityAfter: 'O(1) Zero-GC',
    useCaseAr: 'تخزين تاريخ المدخلات، الشبكة، أو سجل الضرر في مساحة ذاكرة ثابتة دون حجز.',
    ruleForAiEn:
      'Store rolling input history, rollback snapshots, or telemetry samples in a pre-allocated power-of-two Ring Buffer using bitmask indexing (idx & (cap - 1)).',
    pseudocode: `buffer[head & (CAPACITY - 1)] = sample;
head++; // Zero heap growth across hours of gameplay`,
  },
  {
    id: 'alg-command-queue',
    nameAr: 'نمط الأوامر والمخزن المؤقت (Typed Command / Defer Buffer)',
    nameEn: 'Deferred Mutation Command Buffer',
    complexityBefore: 'Collection Modified Error',
    complexityAfter: 'Safe Batch Execution',
    useCaseAr: 'منع أخطاء تعديل المصفوفة أثناء التكرار وتوحيد إرسال الأوامر عبر المهارات.',
    ruleForAiEn:
      'Never mutate active entity collections mid-iteration; push structural spawn/despawn/damage events to a typed Command Buffer flushed cleanly at phase boundaries.',
    pseudocode: `// Inside tick: pendingCommands.Add(cmd);
// End of phase: FlushPendingCommands();`,
  },
];

export const ENGINE_EQUIVALENCE_TABLE: EngineEquivalenceRow[] = [
  {
    conceptAr: 'تهيئة المراجع المسبقة',
    unity: 'Awake() + [SerializeField]',
    unreal: 'BeginPlay() / PostInit',
    godot: '_ready() + @onready',
    threejs: 'Constructor / initScene()',
    blender: 'register() / bpy.data',
  },
  {
    conceptAr: 'حلقة الفيزياء الثابتة',
    unity: 'FixedUpdate()',
    unreal: 'Substep Physics / Tick',
    godot: '_physics_process(delta)',
    threejs: 'Fixed Accumulator Loop',
    blender: 'frame_change_pre handler',
  },
  {
    conceptAr: 'تلوين دون كسر Batching',
    unity: 'MaterialPropertyBlock',
    unreal: 'SetCustomPrimitiveData / MI_',
    godot: 'set_instance_shader_parameter()',
    threejs: 'InstancedMesh.setColorAt()',
    blender: 'Object Color + Attribute Node',
  },
  {
    conceptAr: 'تجميع المجسمات المتكررة',
    unity: 'Graphics.RenderMeshInstanced',
    unreal: 'HISM / InstancedStaticMesh',
    godot: 'MultiMeshInstance3D',
    threejs: 'InstancedMesh / BatchedMesh',
    blender: 'Linked Duplicates (obj.data)',
  },
  {
    conceptAr: 'نظام الأحداث المفصول',
    unity: 'C# event Action<T> / SO Events',
    unreal: 'DECLARE_MULTICAST_DELEGATE',
    godot: 'Typed signal name(arg: Type)',
    threejs: 'Typed EventTarget / PubSub',
    blender: 'msgbus.subscribe_rna()',
  },
  {
    conceptAr: 'التحميل غير المتزامن',
    unity: 'Addressables / LoadSceneAsync',
    unreal: 'UAssetManager::LoadPrimaryAsset',
    godot: 'ResourceLoader.load_threaded_get',
    threejs: 'GLTFLoader.loadAsync + KTX2',
    blender: 'bpy.data.libraries.load(link=True)',
  },
  {
    conceptAr: 'رسم التصحيح وقياس الأداء',
    unity: 'Debug.DrawRay / ProfilerMarker',
    unreal: 'DrawDebugLine / TRACE_CPUPROFILER',
    godot: 'DebugDraw3D / Performance monitor',
    threejs: 'Box3Helper / renderer.info',
    blender: 'bmesh validation / time.perf_counter',
  },
  {
    conceptAr: 'مسح الموارد وتحرير الذاكرة',
    unity: 'OnDestroy + Dispose / Release',
    unreal: 'EndPlay + TWeakObjectPtr',
    godot: '_exit_tree + queue_free safely',
    threejs: 'geometry/material.dispose()',
    blender: 'bpy.data.meshes.remove(orphan)',
  },
];

export const AI_PLATFORM_COMPATIBILITY: AiPlatformCompatibility[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT (Custom Instructions / Custom GPT / Projects / Chat)',
    configFile: 'chatgpt/custom-instructions-*.txt',
    limitSummary: '1500 حرف للصندوقين · 8000 حرف للـ GPT',
    integrationMethodAr: 'تعبئة مضغوطة بالأولوية بدون قص منتصف الجمل مع مراعاة لغة المطور',
    includedInZip: true,
  },
  {
    id: 'codex-agents',
    name: 'OpenAI Codex, Antigravity & Agent Routers',
    configFile: 'AGENTS.md + skills/*/SKILL.md + .agents/skills/',
    limitSummary: 'توجيه تلقائي عبر 35 مهارة',
    integrationMethodAr: 'جدول توجيه ذكي يحمّل المهارة المتخصصة + قواعد تبادل المهام فقط',
    includedInZip: true,
  },
  {
    id: 'claude',
    name: 'Claude (CLAUDE.md / Claude Code / Projects)',
    configFile: 'CLAUDE.md + .claude/skills/*/SKILL.md',
    limitSummary: 'وسوم XML مهيكلة متوافقة',
    integrationMethodAr: 'فصل صريح للتعليمات والسياق والقيود ومخرجات تبادل المهام',
    includedInZip: true,
  },
  {
    id: 'cursor',
    name: 'Cursor IDE',
    configFile: '.cursorrules + .cursor/rules/*.mdc',
    limitSummary: 'مطابقة globs قياسية متوافقة',
    integrationMethodAr: 'تفعيل تلقائي حسب امتداد الملف دون أخطاء Frontmatter',
    includedInZip: true,
  },
  {
    id: 'windsurf',
    name: 'Windsurf IDE',
    configFile: '.windsurfrules + .windsurf/rules/*.md',
    limitSummary: 'قواعد دائمة وقواعد حسب الملف',
    integrationMethodAr: 'متوافق مع Cascade عبر 35 ملفاً مخصصاً للمهام',
    includedInZip: true,
  },
  {
    id: 'gemini',
    name: 'Gemini (Gemini Gems / Gemini CLI)',
    configFile: 'GEMINI.md + .agents/skills/*/SKILL.md',
    limitSummary: 'YAML Frontmatter + Markdown',
    integrationMethodAr: 'ملف جذر موحد + اكتشاف تلقائي لمهارات .agents/skills',
    includedInZip: true,
  },
  {
    id: 'copilot',
    name: 'GitHub Copilot',
    configFile: '.github/copilot-instructions.md + .github/instructions/*.instructions.md',
    limitSummary: 'تعليمات المستودع + قواعد applyTo لكل مهارة',
    integrationMethodAr: 'يعمل في VS Code و JetBrains Rider و Visual Studio',
    includedInZip: true,
  },
  {
    id: 'cline-roo',
    name: 'Cline / Roo Code',
    configFile: '.clinerules + skills-manifest.json (CRC32)',
    limitSummary: 'قواعد وكيل المحرر + فهرس تحقق v2.1',
    integrationMethodAr: 'يفرض Diff-First وبروتوكول تبادل المهام وفحص الأداء قبل الحفظ',
    includedInZip: true,
  },
  {
    id: 'aider',
    name: 'Aider CLI (مع Claude / GPT / DeepSeek / Ollama)',
    configFile: 'CONVENTIONS.md + .aider.conf.yml',
    limitSummary: 'قراءة تلقائية عبر .aider.conf.yml',
    integrationMethodAr: 'يحمل القواعد تلقائياً عند تشغيل Aider ويدعم التعديل الجزئي لتقليل التوكنات',
    includedInZip: true,
  },
  {
    id: 'continue',
    name: 'Continue.dev (VS Code / JetBrains)',
    configFile: '.continue/rules/gamedev-architect.md',
    limitSummary: 'Frontmatter مع alwaysApply: true',
    integrationMethodAr: 'يندمج مع النماذج السحابية والمحلية داخل VS Code و JetBrains',
    includedInZip: true,
  },
  {
    id: 'junie',
    name: 'JetBrains Junie & Rider AI',
    configFile: '.junie/guidelines.md',
    limitSummary: 'دليل المشروع القياسي لبيئات JetBrains',
    integrationMethodAr: 'مثالي لمشاريع Unity C# و Unreal C++ داخل Rider',
    includedInZip: true,
  },
  {
    id: 'reasoning-models',
    name: 'نماذج التفكير (OpenAI o3/o4 · DeepSeek R1 · Thinking)',
    configFile: 'prompts/system-prompt-reasoning.txt',
    limitSummary: 'قيود صلبة بدون أمثلة مطولة تشتت CoT',
    integrationMethodAr: 'يحذف السرد الزائد ويحافظ على الدقة الرياضية والخوارزمية بأقل توكن ممكن',
    includedInZip: true,
  },
  {
    id: 'local-models',
    name: 'النماذج المحلية والخفيفة (Ollama · Qwen 2.5 Coder · Llama · Flash-Lite)',
    configFile: 'prompts/system-prompt-compact.txt',
    limitSummary: 'لغة DSL مضغوطة (~500–950 توكن)',
    integrationMethodAr: 'يوفر حتى ~70% من توكنات الإدخال ليناسب السياقات المحدودة (4K–8K) دون فقد القواعد',
    includedInZip: true,
  },
  {
    id: 'on-demand-bridge',
    name: 'جسر التحميل عند الطلب (Load-on-Demand CLI & MCP)',
    configFile: 'tools/skill-router.mjs + .mcp/gamedev-skills.json',
    limitSummary: 'تحميل مهارة واحدة مطابقة فقط لكل ملف أو سؤال',
    integrationMethodAr: 'يجلب ملف SKILL.md المطابق للملف المفتوح تلقائياً بدون تحميل الـ 35 مهارة في الذاكرة',
    includedInZip: true,
  },
];
