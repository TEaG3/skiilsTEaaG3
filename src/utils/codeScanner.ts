import type { EngineTarget, StandaloneSkill } from '../types/skill';

export interface CodeScanIssue {
  id: string;
  line: number;
  scopeName?: string;
  severity: 'critical' | 'warn';
  titleAr: string;
  suggestionAr: string;
  recommendedSkillId: string;
}

export interface DeterministicQuickFix {
  id: string;
  line: number;
  titleAr: string;
  beforeSnippet: string;
  afterSnippet: string;
  skillId: string;
}

export interface SkillRouteCandidate {
  skill: StandaloneSkill;
  score: number;
  confidencePct: number;
  reasonsAr: string[];
}

export type BottleneckCategory =
  | 'CPU-HotPath'
  | 'Memory-GC'
  | 'GPU-Render'
  | 'Shader-Math'
  | 'Architecture'
  | 'Save-Net-Safety'
  | 'General';

export interface StaticTriageReport {
  bottleneck: BottleneckCategory;
  bottleneckLabelAr: string;
  lockedSignatures: string[];
  hypothesisEn: string;
}

export interface CodeScanResult {
  detectedLanguage: string;
  recommendedSkillId: string;
  issues: CodeScanIssue[];
  quickFixes: DeterministicQuickFix[];
  hotPathFunctions: string[];
  triage: StaticTriageReport;
  summaryEn: string;
  lineCount: number;
}

interface ScanRule {
  id: string;
  regex: RegExp;
  severity: 'critical' | 'warn';
  hotPathSeverity?: 'critical' | 'warn';
  skipInInitScope?: boolean;
  hotPathOnly?: boolean;
  titleAr: string;
  suggestionAr: string;
  skillId: string;
  summaryTag: string;
  languages?: string[];
}

const HOT_PATH_NAMES = new Set([
  'update',
  'fixedupdate',
  'lateupdate',
  '_process',
  '_physics_process',
  'tick',
  'tickcomponent',
  'animate',
  'render',
  'onframe',
]);

const INIT_SCOPE_NAMES = new Set([
  'awake',
  'start',
  '_ready',
  'beginplay',
  'init',
  'onenable',
  'constructor',
]);

const SCAN_RULES: ScanRule[] = [
  {
    id: 'scan-getcomponent',
    regex: /\bGetComponent\s*<|get_node\s*\(/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    skipInInitScope: true,
    titleAr: 'استدعاء GetComponent / get_node متكرر',
    suggestionAr: 'خزّن المرجع مرة واحدة في Awake() أو _ready() بدل البحث المتكرر.',
    skillId: 'skill-02-cleancode',
    summaryTag: 'cache component references in Awake/_ready',
  },
  {
    id: 'scan-find',
    regex: /\b(GameObject\.Find|FindObjectOfType|FindObjectsOfType|UGameplayStatics::GetAllActorsOfClass)\b/,
    severity: 'critical',
    titleAr: 'بحث مكلف في المشهد (Find / GetAllActorsOfClass)',
    suggestionAr: 'استبدله بحقن المرجع أو سجل مركزي / Subsystem أو Events.',
    skillId: 'skill-02-cleancode',
    summaryTag: 'eliminate scene-wide Find/GetAllActorsOfClass lookups',
  },
  {
    id: 'scan-waitforseconds',
    regex: /new\s+WaitForSeconds\s*\(/,
    severity: 'warn',
    titleAr: 'حجز متكرر لـ new WaitForSeconds (يولد GC)',
    suggestionAr: 'عرّف WaitForSeconds كحقل ثابت cached وأعد استخدامه.',
    skillId: 'skill-12-memory-gc',
    summaryTag: 'cache WaitForSeconds allocations',
  },
  {
    id: 'scan-linq-unity',
    regex: /\.(Where|Select|OrderBy|ToList|ToArray)\s*\(/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    titleAr: 'استخدام LINQ يسبب حجز ذاكرة GC',
    suggestionAr: 'تجنب LINQ داخل Update/FixedUpdate واستخدم حلقات for على مصفوفات مسبقة الحجز.',
    skillId: 'skill-12-memory-gc',
    summaryTag: 'remove LINQ allocations from hot paths',
    languages: ['Unity C#', 'Game Code'],
  },
  {
    id: 'scan-nonalloc-physics',
    regex: /Physics\.(OverlapSphere|RaycastAll|SphereCastAll)\s*\(/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    titleAr: 'استعلام فيزيائي ينشئ مصفوفة جديدة كل مرة (GC Alloc)',
    suggestionAr: 'استبدله بـ OverlapSphereNonAlloc / RaycastNonAlloc مع مصفوفة محجوزة مسبقاً.',
    skillId: 'skill-12-memory-gc',
    summaryTag: 'switch allocating Physics queries to NonAlloc buffers',
  },
  {
    id: 'scan-async-void',
    regex: /\basync\s+void\b/,
    severity: 'warn',
    titleAr: 'دالة async void بدون حارس إلغاء CancellationToken',
    suggestionAr: 'استخدم Task/UniTask مع CancellationToken مرتبط بعمر الكائن.',
    skillId: 'skill-13-async-jobs',
    summaryTag: 'replace async void with cancellable async tasks',
  },
  {
    id: 'scan-mat-clone',
    regex: /\.material\.(color|SetColor|SetFloat|mainTexture)\s*=?/,
    severity: 'critical',
    titleAr: 'تعديل .material مباشرة يكسر Batching ويسرب خامات',
    suggestionAr: 'استخدم MaterialPropertyBlock أو sharedMaterial أو Instanced Uniforms.',
    skillId: 'skill-03-render',
    summaryTag: 'replace .material cloning with MaterialPropertyBlock',
  },
  {
    id: 'scan-compute-getdata',
    regex: /\.GetData\s*\(/,
    severity: 'critical',
    titleAr: 'قراءة متزامنة من ComputeBuffer توقف خط معالجة GPU',
    suggestionAr: 'استبدلها بـ AsyncGPUReadback أو أبقِ البيانات والقص داخل GPU (Indirect Draw).',
    skillId: 'skill-24-compute-gpu',
    summaryTag: 'eliminate synchronous GPU GetData() stall',
  },
  {
    id: 'scan-unreal-tick',
    regex: /bCanEverTick\s*=\s*true/,
    severity: 'warn',
    titleAr: 'تفعيل Tick دائم في Unreal Actor/Component',
    suggestionAr: 'عطّل Tick عند عدم الحاجة واستخدم Timers أو Delegates لتقليل عبء CPU.',
    skillId: 'skill-02-cleancode',
    summaryTag: 'replace unnecessary Unreal Tick with Timers or Delegates',
    languages: ['Unreal C++'],
  },
  {
    id: 'scan-unreal-cast',
    regex: /\bCast<\w+>\s*\(/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    skipInInitScope: true,
    titleAr: 'تحويل نوع ديناميكي Cast<> في C++',
    suggestionAr: 'خزّن النتيجة في BeginPlay أو استخدم Unreal Interfaces لتجنب كلفة Cast المتكررة.',
    skillId: 'skill-02-cleancode',
    summaryTag: 'cache Cast<> lookups or use Unreal Interfaces',
    languages: ['Unreal C++'],
  },
  {
    id: 'scan-godot-load',
    regex: /\bResourceLoader\.load\s*\(|\bload\s*\(["']res:\/\//,
    severity: 'warn',
    hotPathSeverity: 'critical',
    titleAr: 'استخدام load() وقت التشغيل في Godot',
    suggestionAr: 'استخدم preload() للموارد الثابتة أو التحميل غير المتزامن load_threaded_request.',
    skillId: 'skill-13-async-jobs',
    summaryTag: 'prefer preload or threaded loading in Godot',
    languages: ['Godot GDScript'],
  },
  {
    id: 'scan-three-alloc',
    regex: /new\s+THREE\.(Vector3|Matrix4|Quaternion|Color)\s*\(/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    hotPathOnly: true,
    titleAr: 'إنشاء كائنات THREE جديدة داخل حلقة الإطار',
    suggestionAr: 'أنشئ كائنات scratch مرة واحدة خارج animate() لمنع توقفات GC.',
    skillId: 'skill-28-threejs-webgl',
    summaryTag: 'hoist Three.js math scratch objects outside render loop',
    languages: ['Three.js / TypeScript'],
  },
  {
    id: 'scan-three-dispose',
    regex: /new\s+THREE\.(BufferGeometry|MeshStandardMaterial|WebGLRenderTarget)\b/,
    severity: 'warn',
    titleAr: 'تأكد من استدعاء .dispose() عند إزالة كائنات Three.js',
    suggestionAr: 'حرر الهندسة والخامات والصور عند إلغاء تحميل المشهد لمنع تسرب VRAM.',
    skillId: 'skill-28-threejs-webgl',
    summaryTag: 'ensure explicit .dispose() cleanup for Three.js GPU resources',
    languages: ['Three.js / TypeScript'],
  },
  {
    id: 'scan-instantiate',
    regex: /\b(Instantiate|Destroy|queue_free)\s*\(/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    titleAr: 'إنشاء وتدمير ديناميكي للكائنات',
    suggestionAr: 'للطلقات والأعداء والمؤثرات المتكررة استخدم ObjectPool<T> مع Swap-Remove.',
    skillId: 'skill-08-physics-net',
    summaryTag: 'replace frequent spawn/destroy with Object Pooling',
  },
  {
    id: 'scan-addforce-update',
    regex: /\b(AddForce|MovePosition|apply_force|apply_central_impulse)\s*\(/,
    severity: 'warn',
    titleAr: 'تحقق من وجود أوامر الفيزياء داخل FixedUpdate / _physics_process فقط',
    suggestionAr: 'فصل الفيزياء عن معدل الإطارات يمنع تغير القفز والتصادم بين الشاشات.',
    skillId: 'skill-08-physics-net',
    summaryTag: 'ensure physics runs exclusively in FixedUpdate/_physics_process',
  },
  {
    id: 'scan-shader-branch',
    regex: /\bif\s*\([^)]+\)\s*\{/,
    severity: 'warn',
    titleAr: 'تفرع شرطي if داخل الشيدر',
    suggestionAr: 'استبدل التفرع الشرطي في Fragment Shader بـ step() أو mix()/lerp() لتفادي divergence.',
    skillId: 'skill-23-shader-opt',
    summaryTag: 'replace dynamic branching in shaders with step/mix',
    languages: ['GLSL / HLSL Shader'],
  },
  {
    id: 'scan-shader-length',
    regex: /\blength\s*\([^)]+\)\s*[<>]=?/,
    severity: 'warn',
    titleAr: 'استخدام length() لمقارنة المسافات في الشيدر',
    suggestionAr: 'استخدم dot(d, d) مع مربع المسافة لتجنب حساب الجذر التربيعي sqrt().',
    skillId: 'skill-23-shader-opt',
    summaryTag: 'replace length() comparisons with squared dot() in shader',
    languages: ['GLSL / HLSL Shader'],
  },
  {
    id: 'scan-bpy-active',
    regex: /bpy\.context\.active_object|bpy\.ops\.object\.select_all/,
    severity: 'warn',
    titleAr: 'اعتماد سكربت Blender على active_object الهش',
    suggestionAr: 'مرّر الكائنات عبر مجموعة صريحة (collection.objects) وتحقق من type == "MESH".',
    skillId: 'skill-04-3d-blender',
    summaryTag: 'make bpy script idempotent over explicit mesh collections',
    languages: ['Blender Python (bpy)'],
  },
  {
    id: 'scan-binary-formatter',
    regex: /\bBinaryFormatter\b/,
    severity: 'critical',
    titleAr: 'استخدام BinaryFormatter غير الآمن والمكسور بين التحديثات',
    suggestionAr: 'استبدله بـ SaveDTO صريح مع schemaVersion وكتابة ذرية .tmp + .bak.',
    skillId: 'skill-34-save-migration',
    summaryTag: 'replace BinaryFormatter with versioned SaveDTO atomic writes',
  },
  {
    id: 'scan-audio-point',
    regex: /AudioSource\.PlayClipAtPoint\s*\(/,
    severity: 'warn',
    titleAr: 'توليد AudioSource مؤقت متكرر عبر PlayClipAtPoint',
    suggestionAr: 'استخدم Audio Pool مع سقف أصوات متزامنة وتنويع Pitch.',
    skillId: 'skill-22-audio-pooling',
    summaryTag: 'replace PlayClipAtPoint with pooled audio emitters',
  },
  {
    id: 'scan-navmesh-tick',
    regex: /SetDestination\s*\(|MoveToActor\s*\(/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    titleAr: 'استدعاء حساب مسار للملاحة (NavMesh)',
    suggestionAr: 'تأكد من جدولته زمنياً (Time-Slicing كل 0.15-0.3s) لا كل إطار.',
    skillId: 'skill-09-npc-ai',
    summaryTag: 'time-slice NavMesh pathfinding queries',
  },
  {
    id: 'scan-ui-text-concat',
    regex: /\.text\s*=\s*["'][^"']*["']\s*\+/,
    severity: 'warn',
    hotPathSeverity: 'critical',
    titleAr: 'دمج نصوص مباشر لتحديث الواجهة (.text = "..." +)',
    suggestionAr: 'انقل التحديث إلى Events فقط واعزل اللوحة المتحركة عن Static Canvas.',
    skillId: 'skill-10-ui-rtl',
    summaryTag: 'move UI updates to reactive events on split canvases',
  },
  {
    id: 'scan-empty-catch',
    regex: /catch\s*(\([^)]*\))?\s*\{\s*\}/,
    severity: 'critical',
    titleAr: 'كتلة catch فارغة تخفي السبب الجذري للعطل',
    suggestionAr: 'أزل الإخفاء الصامت وعالج السبب الجذري للاشتراك أو المرجع الفارغ.',
    skillId: 'skill-06-debug',
    summaryTag: 'remove silent catch and fix root cause',
  },
];

function detectSnippetLanguage(code: string): string {
  if (/import\s+bpy\b/.test(code)) return 'Blender Python (bpy)';
  if (/\b(gl_FragColor|SV_Target|vec[234]|float[234]|sampler2D|Shader\s+")\b/.test(code))
    return 'GLSL / HLSL Shader';
  if (/\b(UPROPERTY|UFUNCTION|AActor|UActorComponent|TObjectPtr|Super::)\b/.test(code))
    return 'Unreal C++';
  if (/\b(func\s+_ready|func\s+_process|func\s+_physics_process|@onready|@export)\b/.test(code))
    return 'Godot GDScript';
  if (/\b(THREE\.|InstancedMesh|requestAnimationFrame|WebGLRenderer)\b/.test(code))
    return 'Three.js / TypeScript';
  if (/\b(MonoBehaviour|SerializeField|Rigidbody|FixedUpdate|GetComponent)\b/.test(code))
    return 'Unity C#';
  return 'Game Code';
}

interface LineScope {
  lineNum: number;
  text: string;
  funcName: string;
  inHotPath: boolean;
  inInitScope: boolean;
}

function analyzeLineScopes(lines: string[]): LineScope[] {
  const scopes: LineScope[] = [];
  let braceDepth = 0;
  let currentFunc = 'global';
  let funcDepth = -1;
  let pyFuncIndent = -1;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const trimmed = line.trim();

    // Detect Python / GDScript function headers
    const pyDef = line.match(/^(\s*)func\s+([A-Za-z_]\w*)\s*\(|^(\s*)def\s+([A-Za-z_]\w*)\s*\(/);
    if (pyDef) {
      const indent = (pyDef[1] ?? pyDef[3] ?? '').length;
      currentFunc = pyDef[2] ?? pyDef[4] ?? 'func';
      pyFuncIndent = indent;
    } else if (pyFuncIndent >= 0 && trimmed && !trimmed.startsWith('#')) {
      const indentMatch = line.match(/^(\s*)/);
      const currentIndent = indentMatch ? indentMatch[1].length : 0;
      if (currentIndent <= pyFuncIndent) {
        currentFunc = 'global';
        pyFuncIndent = -1;
      }
    }

    // Detect C-style function headers (C#, C++, TS, GLSL/HLSL)
    const cFunc = trimmed.match(
      /^(?:public|private|protected|internal|virtual|override|async|static|function|export|\s)*[\w<>[\]:*]+\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*\{?$/
    );
    if (cFunc && !/^(if|for|foreach|while|switch|catch)$/.test(cFunc[1])) {
      currentFunc = cFunc[1];
      funcDepth = braceDepth + (trimmed.includes('{') ? 1 : 0);
    }

    const lowerFunc = currentFunc.toLowerCase();
    const inHotPath = HOT_PATH_NAMES.has(lowerFunc);
    const inInitScope = INIT_SCOPE_NAMES.has(lowerFunc);

    scopes.push({
      lineNum: i + 1,
      text: line,
      funcName: currentFunc,
      inHotPath,
      inInitScope,
    });

    const opens = (line.match(/\{/g) ?? []).length;
    const closes = (line.match(/\}/g) ?? []).length;
    braceDepth = Math.max(0, braceDepth + opens - closes);

    if (funcDepth >= 0 && braceDepth < funcDepth) {
      currentFunc = 'global';
      funcDepth = -1;
    }
  }

  return scopes;
}

export function generateDeterministicQuickFixes(
  lines: string[],
  scopes: LineScope[]
): DeterministicQuickFix[] {
  const fixes: DeterministicQuickFix[] = [];
  const seenKinds = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].trim();
    const scope = scopes[i];
    const lineNum = i + 1;

    if (!seenKinds.has('mat') && /\.material\.color\s*=/.test(raw)) {
      seenKinds.add('mat');
      fixes.push({
        id: `fix-mat-${lineNum}`,
        line: lineNum,
        titleAr: 'استبدال .material.color بـ MaterialPropertyBlock لمنع كسر Batching',
        beforeSnippet: raw,
        afterSnippet:
          'private static readonly int BaseColorId = Shader.PropertyToID("_BaseColor");\n_propBlock.SetColor(BaseColorId, tintColor);\n_renderer.SetPropertyBlock(_propBlock);',
        skillId: 'skill-03-render',
      });
    }

    if (!seenKinds.has('getcomp') && scope?.inHotPath && /\bGetComponent\s*<(\w+)>/.test(raw)) {
      seenKinds.add('getcomp');
      const m = raw.match(/\bGetComponent\s*<(\w+)>/);
      const typeName = m?.[1] ?? 'Component';
      fixes.push({
        id: `fix-getcomp-${lineNum}`,
        line: lineNum,
        titleAr: `تخزين مرجع ${typeName} في Awake() بدل استدعائه داخل ${scope.funcName}()`,
        beforeSnippet: raw,
        afterSnippet: `private ${typeName} _cached${typeName};\nvoid Awake() => TryGetComponent(out _cached${typeName});`,
        skillId: 'skill-02-cleancode',
      });
    }

    if (!seenKinds.has('wait') && /new\s+WaitForSeconds\s*\(([^)]+)\)/.test(raw)) {
      seenKinds.add('wait');
      const m = raw.match(/new\s+WaitForSeconds\s*\(([^)]+)\)/);
      const arg = m?.[1] ?? '0.25f';
      fixes.push({
        id: `fix-wait-${lineNum}`,
        line: lineNum,
        titleAr: 'تخزين WaitForSeconds كحقل ثابت لمنع حجز GC متكرر',
        beforeSnippet: raw,
        afterSnippet: `private static readonly WaitForSeconds _waitCached = new(${arg});\nyield return _waitCached;`,
        skillId: 'skill-12-memory-gc',
      });
    }

    if (!seenKinds.has('physics') && /Physics\.(OverlapSphere|RaycastAll)\s*\(/.test(raw)) {
      seenKinds.add('physics');
      fixes.push({
        id: `fix-physics-${lineNum}`,
        line: lineNum,
        titleAr: 'التحويل إلى NonAlloc buffer لتصفير مخصصات الذاكرة',
        beforeSnippet: raw,
        afterSnippet:
          'private readonly Collider[] _hitBuffer = new Collider[32];\nint count = Physics.OverlapSphereNonAlloc(transform.position, radius, _hitBuffer, targetMask);',
        skillId: 'skill-12-memory-gc',
      });
    }

    if (!seenKinds.has('shader-len') && /\blength\s*\(([^)]+)\)\s*([<>]=?)\s*([0-9.]+)/.test(raw)) {
      seenKinds.add('shader-len');
      const m = raw.match(/\blength\s*\(([^)]+)\)\s*([<>]=?)\s*([0-9.]+)/);
      if (m) {
        fixes.push({
          id: `fix-shader-len-${lineNum}`,
          line: lineNum,
          titleAr: 'استبدال length() بـ dot() + step() في الشيدر بدون sqrt أو تفرع',
          beforeSnippet: raw,
          afterSnippet: `vec3 diff = ${m[1]};\nfloat mask = step(${m[3]} * ${m[3]}, dot(diff, diff));`,
          skillId: 'skill-23-shader-opt',
        });
      }
    }

    if (!seenKinds.has('catch') && /catch\s*(\([^)]*\))?\s*\{\s*\}/.test(raw)) {
      seenKinds.add('catch');
      fixes.push({
        id: `fix-catch-${lineNum}`,
        line: lineNum,
        titleAr: 'إزالة الإخفاء الصامت في catch ومعالجة حالة الفشل بوضوح',
        beforeSnippet: raw,
        afterSnippet:
          'if (!TryGetValidTarget(out var target)) return; // Guard root cause instead of swallowing exceptions',
        skillId: 'skill-06-debug',
      });
    }
  }

  return fixes;
}

function extractLockedSignatures(source: string): string[] {
  const sigs = new Set<string>();
  for (const m of source.matchAll(
    /\b(?:class|struct|interface|enum)\s+([A-Za-z_]\w*)/g
  )) {
    if (m[1]) sigs.add(m[1]);
  }
  for (const m of source.matchAll(
    /\b(?:void|bool|int|float|double|string|Task|UniTask|IEnumerator|func|function|def)\s+([A-Za-z_]\w*\s*\([^)]{0,60}\))/g
  )) {
    if (m[1] && !/^(if|for|while|switch|catch)\s*\(/.test(m[1])) {
      sigs.add(m[1].replace(/\s+/g, ' ').trim());
    }
  }
  return Array.from(sigs).slice(0, 10);
}

function classifyStaticTriage(
  detectedLanguage: string,
  issues: CodeScanIssue[],
  hotPathFunctions: string[],
  source: string
): StaticTriageReport {
  const lockedSignatures = extractLockedSignatures(source);
  const criticalIds = issues.map((i) => i.id).join(' ');

  let bottleneck: BottleneckCategory = 'General';
  let bottleneckLabelAr = 'مراجعة هندسية عامة';

  if (detectedLanguage === 'GLSL / HLSL Shader' || /shader-branch|shader-len/.test(criticalIds)) {
    bottleneck = 'Shader-Math';
    bottleneckLabelAr = 'GPU / Fragment Shader Math';
  } else if (/mat-clone|compute-getdata/.test(criticalIds)) {
    bottleneck = 'GPU-Render';
    bottleneckLabelAr = 'GPU / Render Batching & Readback';
  } else if (/waitforseconds|linq|nonalloc|three-alloc|three-dispose|nested-loop|event-leak/.test(criticalIds)) {
    bottleneck = 'Memory-GC';
    bottleneckLabelAr = 'Memory / GC Allocations & O(N²)';
  } else if (/binary-formatter/.test(criticalIds) || /\b(ServerRpc|ClientRpc|SaveDTO|BinaryFormatter)\b/.test(source)) {
    bottleneck = 'Save-Net-Safety';
    bottleneckLabelAr = 'Save Serialization / Server Authority';
  } else if (hotPathFunctions.length > 0 || /getcomponent|find|navmesh|tick|cast/.test(criticalIds)) {
    bottleneck = 'CPU-HotPath';
    bottleneckLabelAr = 'CPU Hot-Path / Tick Lookup Overhead';
  } else if (issues.length === 0 && source.trim()) {
    bottleneck = 'Architecture';
    bottleneckLabelAr = 'هيكلة الوحدات وفصل المسؤوليات';
  }

  const hypothesisEn = `[TRIAGE] Lang=${detectedLanguage} | Bottleneck=${bottleneck} | HotPaths=${hotPathFunctions.join(',') || 'none'} | Signatures=${lockedSignatures.slice(0, 5).join(', ') || 'n/a'}`;

  return {
    bottleneck,
    bottleneckLabelAr,
    lockedSignatures,
    hypothesisEn,
  };
}

export function scanGameCode(source: string): CodeScanResult {
  const trimmed = source.trim();
  const detectedLanguage = detectSnippetLanguage(trimmed);
  if (!trimmed) {
    return {
      detectedLanguage,
      recommendedSkillId: 'skill-01-master',
      issues: [],
      quickFixes: [],
      hotPathFunctions: [],
      triage: {
        bottleneck: 'General',
        bottleneckLabelAr: 'بانتظار الكود',
        lockedSignatures: [],
        hypothesisEn: '',
      },
      summaryEn: '',
      lineCount: 0,
    };
  }

  const lines = trimmed.split(/\r?\n/);
  const scopes = analyzeLineScopes(lines);
  const issues: CodeScanIssue[] = [];
  const skillScore: Record<string, number> = {};
  const hotPathFunctions = Array.from(
    new Set(scopes.filter((s) => s.inHotPath).map((s) => s.funcName))
  );

  for (const scope of scopes) {
    for (const rule of SCAN_RULES) {
      if (rule.languages && !rule.languages.includes(detectedLanguage)) {
        continue;
      }
      if (rule.skipInInitScope && scope.inInitScope) {
        continue;
      }
      if (rule.hotPathOnly && !scope.inHotPath && hotPathFunctions.length > 0) {
        continue;
      }
      if (rule.regex.test(scope.text)) {
        const finalSeverity =
          scope.inHotPath && rule.hotPathSeverity ? rule.hotPathSeverity : rule.severity;
        issues.push({
          id: `${rule.id}-${scope.lineNum}`,
          line: scope.lineNum,
          scopeName: scope.funcName !== 'global' ? scope.funcName : undefined,
          severity: finalSeverity,
          titleAr:
            scope.inHotPath && scope.funcName !== 'global'
              ? `${rule.titleAr} (داخل ${scope.funcName})`
              : rule.titleAr,
          suggestionAr: rule.suggestionAr,
          recommendedSkillId: rule.skillId,
        });
        skillScore[rule.skillId] =
          (skillScore[rule.skillId] || 0) + (finalSeverity === 'critical' ? 3 : 1);
      }
    }
  }

  // Event subscription leak detector (+= without -= in OnDisable/OnDestroy)
  if (/\+\=\s*[A-Za-z_]/.test(trimmed) && !/-=\s*[A-Za-z_]/.test(trimmed)) {
    issues.push({
      id: 'scan-event-leak-1',
      line: 1,
      severity: 'warn',
      titleAr: 'اشتراك حدث (+=) بدون إلغاء اشتراك (-=) في OnDisable / OnDestroy',
      suggestionAr: 'أضف -= داخل OnDisable أو OnDestroy لمنع تسرب الذاكرة و MissingReferenceException.',
      recommendedSkillId: 'skill-06-debug',
    });
    skillScore['skill-06-debug'] = (skillScore['skill-06-debug'] || 0) + 2;
  }

  // Detect nested loops inside Update / _process / Tick
  if (hotPathFunctions.length > 0 || /(Update|FixedUpdate|_process|_physics_process|TickComponent|animate)/i.test(trimmed)) {
    const nested = /\b(for|foreach|while)\s*[\s\S]{0,240}\b(for|foreach|while)\b/m.test(trimmed);
    if (nested) {
      issues.push({
        id: 'scan-nested-loop',
        line: 1,
        severity: 'critical',
        titleAr: 'حلقة متداخلة O(N²) داخل دالة التحديث الإطاري',
        suggestionAr: 'استبدل البحث المتداخل بـ Spatial Hash Grid أو Time-Slicing.',
        recommendedSkillId: 'skill-12-memory-gc',
      });
      skillScore['skill-12-memory-gc'] = (skillScore['skill-12-memory-gc'] || 0) + 4;
    }
  }

  let bestSkillId = 'skill-01-master';
  if (detectedLanguage === 'Blender Python (bpy)') bestSkillId = 'skill-04-3d-blender';
  else if (detectedLanguage === 'GLSL / HLSL Shader') bestSkillId = 'skill-23-shader-opt';
  else if (detectedLanguage === 'Three.js / TypeScript') bestSkillId = 'skill-28-threejs-webgl';

  let maxScore = 0;
  for (const [skillId, score] of Object.entries(skillScore)) {
    if (score > maxScore) {
      maxScore = score;
      bestSkillId = skillId;
    }
  }

  const quickFixes = generateDeterministicQuickFixes(lines, scopes);

  const tags = Array.from(
    new Set(
      issues
        .map((iss) => SCAN_RULES.find((r) => iss.id.startsWith(r.id))?.summaryTag)
        .filter((t): t is string => Boolean(t))
    )
  );

  const triage = classifyStaticTriage(detectedLanguage, issues, hotPathFunctions, trimmed);

  return {
    detectedLanguage,
    recommendedSkillId: bestSkillId,
    issues,
    quickFixes,
    hotPathFunctions,
    triage,
    summaryEn:
      tags.length > 0
        ? `Fix the detected issues (${tags.join('; ')}) using minimal Diff-First patches and name the exact Profiler verification step.`
        : '',
    lineCount: lines.length,
  };
}

export function routeTaskToSkills(
  inputText: string,
  scan: CodeScanResult,
  allSkills: StandaloneSkill[],
  engine: EngineTarget
): SkillRouteCandidate[] {
  const lower = inputText.toLowerCase();
  const scores = new Map<string, { score: number; reasons: Set<string> }>();

  const bump = (skillId: string, pts: number, reason: string) => {
    const entry = scores.get(skillId) ?? { score: 0, reasons: new Set<string>() };
    entry.score += pts;
    entry.reasons.add(reason);
    scores.set(skillId, entry);
  };

  // Static scan signals
  for (const iss of scan.issues) {
    bump(
      iss.recommendedSkillId,
      iss.severity === 'critical' ? 14 : 7,
      `ملاحظة فحص ثابت: ${iss.titleAr}`
    );
  }

  if (scan.detectedLanguage === 'Blender Python (bpy)') {
    bump('skill-04-3d-blender', 18, 'لغة الكود Blender Python (bpy)');
  } else if (scan.detectedLanguage === 'GLSL / HLSL Shader') {
    bump('skill-23-shader-opt', 18, 'لغة الكود GLSL / HLSL Shader');
  } else if (scan.detectedLanguage === 'Three.js / TypeScript') {
    bump('skill-28-threejs-webgl', 18, 'بيئة Three.js / WebGL');
  }

  if (engine === 'blender') bump('skill-04-3d-blender', 6, 'محرك المشروع Blender');
  if (engine === 'threejs') bump('skill-28-threejs-webgl', 6, 'محرك المشروع Three.js');

  // Natural-language Arabic & English trigger matching across all 35+ skills
  for (const skill of allSkills) {
    for (const trig of skill.triggersAr) {
      const clean = trig.trim().toLowerCase();
      if (clean && lower.includes(clean)) {
        bump(skill.id, 10, `تطابق كلمة مفتاحية: ${trig}`);
      }
    }
    const slugWords = skill.slug.split('-').filter((w) => w.length > 2);
    for (const word of slugWords) {
      if (lower.includes(word)) {
        bump(skill.id, 4, `تطابق تخصص ${word}`);
      }
    }
  }

  const ranked = allSkills
    .map((skill) => {
      const entry = scores.get(skill.id);
      return {
        skill,
        score: entry?.score ?? (skill.id === scan.recommendedSkillId ? 5 : 0),
        reasonsAr: entry ? Array.from(entry.reasons).slice(0, 2) : ['مطابقة المهارة الافتراضية للمسار'],
      };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const topScore = ranked[0]?.score || 1;
  return ranked.map((r) => ({
    skill: r.skill,
    score: r.score,
    confidencePct: Math.min(99, Math.max(45, Math.round((r.score / topScore) * 95))),
    reasonsAr: r.reasonsAr,
  }));
}

export interface PrePatchResult {
  patchedCode: string;
  appliedCount: number;
  appliedTitles: string[];
}

export function applyDeterministicQuickFixes(source: string): PrePatchResult {
  if (!source.trim()) {
    return { patchedCode: source, appliedCount: 0, appliedTitles: [] };
  }

  const lines = source.split(/\r?\n/);
  const scopes = analyzeLineScopes(lines);
  const appliedTitles: string[] = [];
  let appliedCount = 0;

  let needsPropBlockField = false;
  let needsWaitField = false;
  let waitArgSample = '0.25f';
  let needsHitBufferField = false;
  let needsThreeScratch = false;
  let threeScratchType = 'Vector3';
  const cachedComponentTypes = new Set<string>();

  const transformed = lines.map((line, idx) => {
    const scope = scopes[idx];
    let out = line;

    // 1. Unity .material.color -> MaterialPropertyBlock
    const matMatch = out.match(/^(\s*)([\w.]+)\.material\.color\s*=\s*([^;]+);(.*)$/);
    if (matMatch) {
      needsPropBlockField = true;
      appliedCount++;
      appliedTitles.push('استبدال .material.color بـ MaterialPropertyBlock');
      const [, indent, targetObj, val, tail] = matMatch;
      out = `${indent}_propBlock ??= new MaterialPropertyBlock();\n${indent}_propBlock.SetColor(_baseColorId, ${val.trim()});\n${indent}${targetObj}.SetPropertyBlock(_propBlock);${tail}`;
    }

    // 2. new WaitForSeconds(x) -> cached _waitCached
    const waitMatch = out.match(/\bnew\s+WaitForSeconds\s*\(([^)]+)\)/);
    if (waitMatch) {
      needsWaitField = true;
      waitArgSample = waitMatch[1].trim() || '0.25f';
      out = out.replace(/\bnew\s+WaitForSeconds\s*\([^)]+\)/, '_waitCached');
      appliedCount++;
      appliedTitles.push('تخزين WaitForSeconds لمنع حجز GC');
    }

    // 3. GetComponent<T>() inside hot-path Update/FixedUpdate
    if (scope?.inHotPath) {
      const getCompMatch = out.match(/\bGetComponent\s*<(\w+)>\s*\(\s*\)/);
      if (getCompMatch) {
        const typeName = getCompMatch[1];
        cachedComponentTypes.add(typeName);
        out = out.replace(/\bGetComponent\s*<(\w+)>\s*\(\s*\)/, `_cached${typeName}`);
        appliedCount++;
        appliedTitles.push(`تخزين مرجع ${typeName} خارج حلقة الإطار`);
      }
    }

    // 4. Allocating Physics.OverlapSphere -> NonAlloc
    const overlapMatch = out.match(
      /^(\s*)(?:var|Collider\[\])\s+(\w+)\s*=\s*Physics\.OverlapSphere\s*\(([^)]+)\)\s*;(.*)$/
    );
    if (overlapMatch) {
      needsHitBufferField = true;
      const [, indent, varName, args, tail] = overlapMatch;
      appliedCount++;
      appliedTitles.push('التحويل إلى Physics.OverlapSphereNonAlloc');
      out = `${indent}int ${varName}Count = Physics.OverlapSphereNonAlloc(${args}, _hitBuffer);${tail}`;
    }

    // 5. Three.js new THREE.Vector3/Matrix4/Quaternion() inside animate() -> hoisted scratch
    if (scope?.inHotPath) {
      const threeMatch = out.match(/\bnew\s+THREE\.(Vector3|Matrix4|Quaternion)\s*\(\s*\)/);
      if (threeMatch) {
        needsThreeScratch = true;
        threeScratchType = threeMatch[1];
        out = out.replace(
          /\bnew\s+THREE\.(Vector3|Matrix4|Quaternion)\s*\(\s*\)/,
          `_scratch${threeScratchType}`
        );
        appliedCount++;
        appliedTitles.push(`رفع THREE.${threeScratchType} ككائن scratch خارج animate()`);
      }
    }

    // 6. Godot load("res://...") -> preload("res://...")
    if (/\bload\s*\(\s*(["']res:\/\/[^"']+["'])\s*\)/.test(out)) {
      out = out.replace(/\bload\s*\(\s*(["']res:\/\/[^"']+["'])\s*\)/, 'preload($1)');
      appliedCount++;
      appliedTitles.push('تحويل load() في Godot إلى preload() ثابت');
    }

    // 7. Shader length(diff) > radius -> dot(diff, diff) > (radius * radius)
    const shaderLenMatch = out.match(/\blength\s*\(([^)]+)\)\s*([<>]=?)\s*([0-9.]+)/);
    if (shaderLenMatch) {
      const [full, vecExpr, op, num] = shaderLenMatch;
      out = out.replace(full, `dot(${vecExpr}, ${vecExpr}) ${op} (${num} * ${num})`);
      appliedCount++;
      appliedTitles.push('إزالة sqrt عبر dot() في الشيدر');
    }

    // 8. Empty silent catch block
    if (/catch\s*(\([^)]*\))?\s*\{\s*\}/.test(out)) {
      out = out.replace(
        /catch\s*(\([^)]*\))?\s*\{\s*\}/,
        'catch (System.Exception ex) { Debug.LogException(ex); /* Handle root cause */ }'
      );
      appliedCount++;
      appliedTitles.push('كشف وإزالة catch الصامت');
    }

    return out;
  });

  // Inject supporting cached fields cleanly after class opening brace if detected
  const helperDeclarations: string[] = [];
  if (needsPropBlockField && !/MaterialPropertyBlock\s+_propBlock/.test(source)) {
    helperDeclarations.push(
      'private static readonly int _baseColorId = Shader.PropertyToID("_BaseColor");',
      'private MaterialPropertyBlock _propBlock;'
    );
  }
  if (needsWaitField && !/_waitCached/.test(source)) {
    helperDeclarations.push(
      `private static readonly WaitForSeconds _waitCached = new(${waitArgSample});`
    );
  }
  if (needsHitBufferField && !/_hitBuffer/.test(source)) {
    helperDeclarations.push('private readonly Collider[] _hitBuffer = new Collider[32];');
  }
  if (needsThreeScratch && !new RegExp(`_scratch${threeScratchType}\\b`).test(source)) {
    helperDeclarations.push(
      `const _scratch${threeScratchType} = new THREE.${threeScratchType}();`
    );
  }
  for (const typeName of cachedComponentTypes) {
    if (!new RegExp(`_cached${typeName}\\b`).test(source)) {
      helperDeclarations.push(
        `private ${typeName} _cached${typeName}; // Cache in Awake(): TryGetComponent(out _cached${typeName})`
      );
    }
  }

  let finalCode = transformed.join('\n');
  if (helperDeclarations.length > 0) {
    const classMatch = finalCode.match(/(class\s+\w+[^{]*\{\s*\n)/);
    const declBlock = helperDeclarations.map((d) => `  ${d}`).join('\n') + '\n';
    if (classMatch && classMatch.index !== undefined) {
      const insertAt = classMatch.index + classMatch[0].length;
      finalCode = finalCode.slice(0, insertAt) + declBlock + finalCode.slice(insertAt);
    } else {
      finalCode = helperDeclarations.join('\n') + '\n\n' + finalCode;
    }
  }

  return {
    patchedCode: finalCode,
    appliedCount,
    appliedTitles: Array.from(new Set(appliedTitles)),
  };
}

export interface ContextSliceResult {
  slicedCode: string;
  wasSliced: boolean;
  originalLines: number;
  keptLines: number;
  originalTokens: number;
  slicedTokens: number;
  savingsPct: number;
  hotScopes: string[];
}

export function sliceCodeContext(source: string, minLinesToSlice = 14): ContextSliceResult {
  const trimmed = source.trim();
  const originalTokens = Math.ceil(trimmed.length / 3.8);
  if (!trimmed) {
    return {
      slicedCode: source,
      wasSliced: false,
      originalLines: 0,
      keptLines: 0,
      originalTokens: 0,
      slicedTokens: 0,
      savingsPct: 0,
      hotScopes: [],
    };
  }

  const lines = trimmed.split(/\r?\n/);
  if (lines.length < minLinesToSlice) {
    return {
      slicedCode: source,
      wasSliced: false,
      originalLines: lines.length,
      keptLines: lines.length,
      originalTokens,
      slicedTokens: originalTokens,
      savingsPct: 0,
      hotScopes: [],
    };
  }

  const scopes = analyzeLineScopes(lines);
  const scan = scanGameCode(trimmed);
  const issueLines = new Set(scan.issues.map((i) => i.line));

  // Identify functions that are either hot-path, init-scope, or contain an issue
  const flaggedFunctions = new Set<string>();
  for (const s of scopes) {
    if (s.inHotPath || s.inInitScope || issueLines.has(s.lineNum)) {
      if (s.funcName !== 'global') {
        flaggedFunctions.add(s.funcName);
      }
    }
  }

  const outputLines: string[] = [];
  let skippingColdFunc: string | null = null;
  let skippedStartLine = 0;

  const flushSkipped = (endLine: number) => {
    if (skippingColdFunc) {
      outputLines.push(
        `  // [sliced: ${skippingColdFunc}() cold body L${skippedStartLine}-L${endLine} omitted to save tokens]`
      );
      skippingColdFunc = null;
    }
  };

  for (const s of scopes) {
    const isImportant =
      s.funcName === 'global' ||
      flaggedFunctions.has(s.funcName) ||
      s.text.trim().startsWith('[') ||
      /^(public|private|protected|class|struct|interface|export|import|using|@export|@onready|UPROPERTY|UFUNCTION)/.test(
        s.text.trim()
      );

    if (isImportant) {
      flushSkipped(s.lineNum - 1);
      outputLines.push(s.text);
    } else {
      // Keep the signature line of a cold function, collapse its inner body
      const isSignature =
        s.text.includes('(') &&
        (s.text.trim().endsWith('{') || s.text.trim().endsWith(':'));
      if (skippingColdFunc !== s.funcName && isSignature) {
        flushSkipped(s.lineNum - 1);
        outputLines.push(s.text);
        skippingColdFunc = s.funcName;
        skippedStartLine = s.lineNum + 1;
      } else if (!skippingColdFunc) {
        skippingColdFunc = s.funcName;
        skippedStartLine = s.lineNum;
      }
    }
  }
  flushSkipped(lines.length);

  const slicedCode = outputLines.join('\n');
  const slicedTokens = Math.ceil(slicedCode.length / 3.8);

  if (slicedTokens >= originalTokens - 8) {
    return {
      slicedCode: source,
      wasSliced: false,
      originalLines: lines.length,
      keptLines: lines.length,
      originalTokens,
      slicedTokens: originalTokens,
      savingsPct: 0,
      hotScopes: scan.hotPathFunctions,
    };
  }

  const savingsPct = Math.max(
    1,
    Math.round(((originalTokens - slicedTokens) / Math.max(originalTokens, 1)) * 100)
  );

  return {
    slicedCode,
    wasSliced: true,
    originalLines: lines.length,
    keptLines: outputLines.length,
    originalTokens,
    slicedTokens,
    savingsPct,
    hotScopes: scan.hotPathFunctions,
  };
}

