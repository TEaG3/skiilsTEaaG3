export interface CodeScanIssue {
  id: string;
  line: number;
  severity: 'critical' | 'warn';
  titleAr: string;
  suggestionAr: string;
  recommendedSkillId: string;
}

export interface CodeScanResult {
  detectedLanguage: string;
  recommendedSkillId: string;
  issues: CodeScanIssue[];
  summaryEn: string;
  lineCount: number;
}

interface ScanRule {
  id: string;
  regex: RegExp;
  severity: 'critical' | 'warn';
  titleAr: string;
  suggestionAr: string;
  skillId: string;
  summaryTag: string;
  languages?: string[];
}

const SCAN_RULES: ScanRule[] = [
  // Clean Architecture & Component Caching
  {
    id: 'scan-getcomponent',
    regex: /\bGetComponent\s*<|get_node\s*\(/,
    severity: 'critical',
    titleAr: 'استدعاء GetComponent / get_node متكرر',
    suggestionAr: 'خزّن المرجع مرة واحدة في Awake() أو @onready بدل البحث المتكرر.',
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
  // Zero-Alloc & Memory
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
    titleAr: 'استخدام LINQ قد يسبب حجز ذاكرة GC في الحلقة الساخنة',
    suggestionAr: 'تجنب LINQ داخل Update/FixedUpdate واستخدم حلقات for على مصفوفات مسبقة الحجز.',
    skillId: 'skill-12-memory-gc',
    summaryTag: 'remove LINQ allocations from hot paths',
    languages: ['Unity C#', 'Game Code'],
  },
  {
    id: 'scan-nonalloc-physics',
    regex: /Physics\.(OverlapSphere|RaycastAll|SphereCastAll)\s*\(/,
    severity: 'warn',
    titleAr: 'استعلام فيزيائي ينشئ مصفوفة جديدة كل مرة (GC Alloc)',
    suggestionAr: 'استبدله بـ OverlapSphereNonAlloc / RaycastNonAlloc مع مصفوفة محجوزة مسبقاً.',
    skillId: 'skill-12-memory-gc',
    summaryTag: 'switch allocating Physics queries to NonAlloc buffers',
  },
  // Async & Jobs
  {
    id: 'scan-async-void',
    regex: /\basync\s+void\b/,
    severity: 'warn',
    titleAr: 'دالة async void بدون حارس إلغاء CancellationToken',
    suggestionAr: 'استخدم Task/UniTask مع CancellationToken مرتبط بعمر الكائن.',
    skillId: 'skill-13-async-jobs',
    summaryTag: 'replace async void with cancellable async tasks',
  },
  // Render & Material Batching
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
    id: 'scan-compute-getdat',
    regex: /\.GetData\s*\(/,
    severity: 'critical',
    titleAr: 'قراءة متزامنة من ComputeBuffer توقف خط معالجة GPU',
    suggestionAr: 'استبدلها بـ AsyncGPUReadback أو أبقِ البيانات والقص داخل GPU (Indirect Draw).',
    skillId: 'skill-24-compute-gpu',
    summaryTag: 'eliminate synchronous GPU GetData() stall',
  },
  // Unreal C++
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
    titleAr: 'تحويل نوع ديناميكي Cast<> في C++',
    suggestionAr: 'خزّن النتيجة أو استخدم Interfaces لتجنب كلفة Cast المتكررة في Tick.',
    skillId: 'skill-02-cleancode',
    summaryTag: 'cache Cast<> lookups or use Unreal Interfaces',
    languages: ['Unreal C++'],
  },
  // Godot GDScript
  {
    id: 'scan-godot-load',
    regex: /\bResourceLoader\.load\s*\(|\bload\s*\(["']res:\/\//,
    severity: 'warn',
    titleAr: 'استخدام load() وقت التشغيل في Godot',
    suggestionAr: 'استخدم preload() للموارد الثابتة أو التحميل غير المتزامن load_threaded_request.',
    skillId: 'skill-13-async-jobs',
    summaryTag: 'prefer preload or threaded loading in Godot',
    languages: ['Godot GDScript'],
  },
  // Three.js / WebGL
  {
    id: 'scan-three-alloc',
    regex: /new\s+THREE\.(Vector3|Matrix4|Quaternion|Color)\s*\(/,
    severity: 'warn',
    titleAr: 'إنشاء كائنات THREE جديدة (تحقق من عدم وجودها داخل حلقة الإطار)',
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
  // Physics / Pooling
  {
    id: 'scan-instantiate',
    regex: /\b(Instantiate|Destroy|queue_free)\s*\(/,
    severity: 'warn',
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
  // Shaders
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
  // Blender bpy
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
  // Save & Audio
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
  // AI & UI & Debug
  {
    id: 'scan-navmesh-tick',
    regex: /SetDestination\s*\(|MoveToActor\s*\(/,
    severity: 'warn',
    titleAr: 'استدعاء حساب مسار للملاحة (NavMesh)',
    suggestionAr: 'تأكد من جدولته زمنياً (Time-Slicing كل 0.15-0.3s) لا كل إطار.',
    skillId: 'skill-09-npc-ai',
    summaryTag: 'time-slice NavMesh pathfinding queries',
  },
  {
    id: 'scan-ui-text-concat',
    regex: /\.text\s*=\s*["'][^"']*["']\s*\+/,
    severity: 'warn',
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

export function scanGameCode(source: string): CodeScanResult {
  const trimmed = source.trim();
  const detectedLanguage = detectSnippetLanguage(trimmed);
  if (!trimmed) {
    return {
      detectedLanguage,
      recommendedSkillId: 'skill-01-master',
      issues: [],
      summaryEn: '',
      lineCount: 0,
    };
  }

  const lines = trimmed.split(/\r?\n/);
  const issues: CodeScanIssue[] = [];
  const skillScore: Record<string, number> = {};

  lines.forEach((lineText, idx) => {
    const lineNum = idx + 1;
    for (const rule of SCAN_RULES) {
      if (rule.languages && !rule.languages.includes(detectedLanguage)) {
        continue;
      }
      if (rule.regex.test(lineText)) {
        issues.push({
          id: `${rule.id}-${lineNum}`,
          line: lineNum,
          severity: rule.severity,
          titleAr: rule.titleAr,
          suggestionAr: rule.suggestionAr,
          recommendedSkillId: rule.skillId,
        });
        skillScore[rule.skillId] =
          (skillScore[rule.skillId] || 0) + (rule.severity === 'critical' ? 3 : 1);
      }
    }
  });

  // Detect nested loops inside Update / _process / Tick
  if (/(Update|FixedUpdate|_process|_physics_process|TickComponent|animate)/i.test(trimmed)) {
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

  const tags = Array.from(
    new Set(
      issues
        .map((iss) => SCAN_RULES.find((r) => iss.id.startsWith(r.id))?.summaryTag)
        .filter((t): t is string => Boolean(t))
    )
  );

  return {
    detectedLanguage,
    recommendedSkillId: bestSkillId,
    issues,
    summaryEn:
      tags.length > 0
        ? `Fix the detected issues (${tags.join('; ')}) using minimal Diff-First patches and name the exact Profiler verification step.`
        : '',
    lineCount: lines.length,
  };
}
