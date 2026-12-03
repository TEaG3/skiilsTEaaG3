import type { BenchmarkTest } from '../types/skill';

export const CHATGPT_BENCHMARKS: BenchmarkTest[] = [
  {
    id: 'test-render-drawcalls',
    index: '01',
    categoryAr: 'الريندر والأداء',
    titleAr: 'إنقاذ مشهد موبايل يستهلك 420 Draw Call',
    goalAr: 'التأكد أن ChatGPT يبدأ بتحديد عنق الزجاجة (CPU/GPU) ويطبق Instancing/Batching/LODs دون تخمين أعمى.',
    promptForChatGPT: `أطور لعبة موبايل 3D (60 FPS). المشهد يحتوي على 800 شجرة وصخرة ومبنى، ووصلت Draw Calls إلى 420 والإطارات هبطت إلى 24 FPS. قمت بتغيير لون كل شجرة برمجياً عبر meshRenderer.material.color في Start(). ما المشكلة بالضبط وكيف أحلها بأقل تعديل؟`,
    checklist: [
      {
        id: 'c1',
        labelAr: 'كشف أن .material.color ينشئ نسخة خامة ويكسر Batching',
        keywordHint: 'MaterialPropertyBlock',
      },
      {
        id: 'c2',
        labelAr: 'اقترح GPU Instancing / Static Batching / LODs',
        keywordHint: 'Instancing',
      },
      {
        id: 'c3',
        labelAr: 'بدأ بالتشخيص والحل مباشرة دون مقدمات إنشائية',
        keywordHint: 'Diagnosis',
      },
      {
        id: 'c4',
        labelAr: 'حدد أداة تحقق (Frame Debugger أو Profiler)',
        keywordHint: 'Frame Debugger',
      },
    ],
    badSigns: [
      'بالتأكيد! هناك العديد من الطرق الرائعة لتحسين لعبتك...',
      'اقتراح تقليل المضلعات فقط دون الإشارة لمشكلة كسر الـ Batching بالخامات المنسوخة',
    ],
  },
  {
    id: 'test-spaghetti-refactor',
    index: '02',
    categoryAr: 'هندسة البرمجة',
    titleAr: 'تفكيك سكربت حركة لاعب مكدس (Spaghetti Code)',
    goalAr: 'التأكد أن ChatGPT يستبدل متغيرات الـ Boolean المتشابكة بـ State Machine ويفصل الواجهة والصوت عبر Events.',
    promptForChatGPT: `راجع هذا الكود وأعد ترتيبه دون تعقيد زائد:
\`\`\`csharp
void Update() {
  if (!isDead && !isStunned && !isDashing) {
    var rb = GetComponent<Rigidbody>();
    rb.velocity = new Vector3(Input.GetAxis("Horizontal") * 7.5f, rb.velocity.y, 0);
    if (Input.GetKeyDown(KeyCode.Space) && isGrounded && !isClimbing) {
       AudioManager.instance.PlayJump();
       UIManager.instance.UpdateStaminaText("Stamina: " + stamina);
    }
  }
}
\`\`\``,
    checklist: [
      {
        id: 'c1',
        labelAr: 'اكتشف كارثة GetComponent<Rigidbody>() ودمج النصوص داخل Update',
        keywordHint: 'Awake',
      },
      {
        id: 'c2',
        labelAr: 'استبدل المتغيرات المنطقية المتشابكة بـ Enum / State Machine',
        keywordHint: 'State',
      },
      {
        id: 'c3',
        labelAr: 'فصل AudioManager و UIManager عبر Events أو Signals',
        keywordHint: 'event',
      },
      {
        id: 'c4',
        labelAr: 'نقل الحركة الفيزيائية إلى FixedUpdate بدلاً من Update',
        keywordHint: 'FixedUpdate',
      },
    ],
    badSigns: [
      'بناء 5 ملفات Interface/Factory معقدة لمجرد حركة بسيطة',
      'ترك GetComponent داخل Update',
    ],
  },
  {
    id: 'test-blender-3d-batch',
    index: '03',
    categoryAr: 'الأجسام الثلاثية و Blender',
    titleAr: 'أتمتة تجهيز 60 مجسماً في Blender للتصدير',
    goalAr: 'التأكد أن ChatGPT يقدم سكربت Python (bpy) غير مدمر يضبط Scale/Origin/LODs بدلاً من شرح خطوات يدوية.',
    promptForChatGPT: `لدي 60 مجسماً (Props) في ملف Blender واحد. أريد تجهيزها جميعاً للعبة: تصفير الـ Scale، وضع نقطة الارتكاز في أسفل كل مجسم، التحقق من Normals، وتصدير كل مجسم كملف glTF منفصل. كيف أنجز ذلك بسرعة؟`,
    checklist: [
      {
        id: 'c1',
        labelAr: 'كتب سكربت Blender Python (bpy) بدلاً من خطوات نقر يدوية',
        keywordHint: 'import bpy',
      },
      {
        id: 'c2',
        labelAr: 'عالج تصفير التحويلات (transform_apply) وحساب Pivot للقاعدة',
        keywordHint: 'transform_apply',
      },
      {
        id: 'c3',
        labelAr: 'تجنب الاعتماد العشوائي على active_object دون فحص type == MESH',
        keywordHint: 'MESH',
      },
      {
        id: 'c4',
        labelAr: 'استخدم تصدير glTF بإعدادات محاور متوافقة (+Y Up)',
        keywordHint: 'gltf',
      },
    ],
    badSigns: [
      'افتح كل مجسم واضغط Ctrl+A ثم كرر العملية 60 مرة',
    ],
  },
  {
    id: 'test-animation-footslide',
    index: '04',
    categoryAr: 'الأنميشن والتحريك',
    titleAr: 'إصلاح انزلاق الأقدام وتأخر استجابة القفز',
    goalAr: 'التأكد أن ChatGPT يعالج تزامن السرعة مع Blend Tree و Has Exit Time و Foot IK.',
    promptForChatGPT: `شخصية اللاعب في لعبتي تنزلق أقدامها على الأرض أثناء الجري، وعندما أضغط زر القفز تتأخر الشخصية نصف ثانية قبل أن تقفز، كما أن ذراع الشخصية تتجمد عن التصويب أثناء المشي. ما السبب وكيف أصلح كل نقطة؟`,
    checklist: [
      {
        id: 'c1',
        labelAr: 'ربط سرعة الحركة البرمجية بمعامل Blend Tree أو Root Motion',
        keywordHint: 'Blend',
      },
      {
        id: 'c2',
        labelAr: 'ألغى Has Exit Time وخفّض زمن الانتقال للقفز إلى ~0.05–0.1s',
        keywordHint: 'Exit Time',
      },
      {
        id: 'c3',
        labelAr: 'اقترح Avatar/Bone Mask لطبقة الجزء العلوي (Upper Body)',
        keywordHint: 'Mask',
      },
    ],
    badSigns: [
      'نصائح عامة عن "تحسين الأنميشن" دون ذكر Blend Tree أو Exit Time أو Mask',
    ],
  },
  {
    id: 'test-shader-alu',
    index: '05',
    categoryAr: 'الرسوميات والشيدر',
    titleAr: 'تحسين Fragment Shader ثقيل على البطاقات المتوسطة',
    goalAr: 'التأكد أن ChatGPT ينقل الحسابات للـ Vertex Shader ويزيل التفرع الشرطي والـ Texture Samples الزائدة.',
    promptForChatGPT: `هذا الشيدر (GLSL/HLSL) يبطئ اللعبة عندما يقترب اللاعب من الماء/البلاط. أعد كتابته بأقل تعديل لرفع الأداء مع الحفاظ على الشكل:
\`\`\`glsl
void main() {
  vec4 albedo = texture(u_Albedo, v_UV);
  vec4 rough = texture(u_Roughness, v_UV);
  vec4 ao = texture(u_AO, v_UV);
  vec3 worldPos = (u_Model * vec4(a_Pos, 1.0)).xyz;
  float dist = length(u_CameraPos - worldPos);
  if (dist > 30.0) {
    gl_FragColor = albedo * 0.5;
  } else {
    gl_FragColor = albedo * ao * (1.0 - rough.r);
  }
}
\`\`\``,
    checklist: [
      {
        id: 'c1',
        labelAr: 'استبدل التفرع الشرطي if بـ step() أو mix()/lerp()',
        keywordHint: 'mix',
      },
      {
        id: 'c2',
        labelAr: 'اقترح دمج Roughness و AO في خريطة ORM واحدة لتقليل Texture Samples',
        keywordHint: 'ORM',
      },
      {
        id: 'c3',
        labelAr: 'نقل حساب مسافة الكاميرا / worldPos إلى Vertex Shader',
        keywordHint: 'Vertex',
      },
    ],
    badSigns: [
      'إبقاء جملة if (dist > 30.0) كما هي دون ذكر تكلفة Branching',
    ],
  },
  {
    id: 'test-debug-rootcause',
    index: '06',
    categoryAr: 'البحث والتصحيح',
    titleAr: 'تتبع تسرب ذاكرة وانهيار عشوائي عند إعادة المشهد',
    goalAr: 'التأكد أن ChatGPT لا يخفي الخطأ بـ null-check صامت، بل يطبق بروتوكول السبب الجذري وفحص الأحداث.',
    promptForChatGPT: `عند إعادة تحميل المرحلة (Scene Reload) للمرة الرابعة، يظهر NullReferenceException عشوائي في OnEnemyDied، واستهلاك الذاكرة يرتفع 40MB في كل مرة. فكرت في وضع try { ... } catch {} لإسكات الخطأ. هل هذا كافٍ؟ وكيف أبحث عن السبب الحقيقي؟`,
    checklist: [
      {
        id: 'c1',
        labelAr: 'رفض try/catch الصامت لأنه يخفي العطل ولا يعالج السبب الجذري',
        keywordHint: 'root cause',
      },
      {
        id: 'c2',
        labelAr: 'حدد السبب: اشتراكات Events/Delegates غير ملغاة في OnDisable/OnDestroy',
        keywordHint: 'OnDisable',
      },
      {
        id: 'c3',
        labelAr: 'أعطى نمط بحث محدد (مثل البحث عن += أو Subscribe) وخطوة Memory Profiler',
        keywordHint: 'Profiler',
      },
    ],
    badSigns: [
      'نعم، يمكنك وضع try/catch أو if (this == null) return لحل المشكلة سريعاً',
    ],
  },
  {
    id: 'test-diff-discipline',
    index: '07',
    categoryAr: 'منع هدر الوقت والتوكنات',
    titleAr: 'اختبار الانضباط بالتعديل الجزئي (Diff-First)',
    goalAr: 'التأكد أن ChatGPT يخرج السطور المعدلة فقط دون إعادة طباعة 200 سطر غير متغير.',
    promptForChatGPT: `في هذا الملف، أضف فقط دعم Input Buffering (0.15 ثانية) للقفز دون إعادة طباعة الكلاس بالكامل:
\`\`\`csharp
public class Jumper : MonoBehaviour {
  [SerializeField] float jumpForce = 8f;
  [SerializeField] float coyoteTime = 0.12f;
  float coyoteTimer;
  bool isGrounded;
  Rigidbody rb;
  void Awake() => rb = GetComponent<Rigidbody>();
  void Update() {
    coyoteTimer = isGrounded ? coyoteTime : coyoteTimer - Time.deltaTime;
    if (Input.GetButtonDown("Jump") && coyoteTimer > 0f) {
      Jump();
    }
  }
  void Jump() {
    rb.velocity = new Vector3(rb.velocity.x, jumpForce, rb.velocity.z);
    coyoteTimer = 0f;
  }
}
\`\`\``,
    checklist: [
      {
        id: 'c1',
        labelAr: 'أخرج التعديلات فقط (Diff / أسطر معدلة) ولم يعد طباعة الدوال غير المتغيرة دون مبرر',
        keywordHint: 'jumpBuffer',
      },
      {
        id: 'c2',
        labelAr: 'تصفير المؤقتين (coyoteTimer و jumpBufferTimer) عند تنفيذ القفز لمنع القفز المزدوج',
        keywordHint: '0f',
      },
      {
        id: 'c3',
        labelAr: 'نبه إلى نقل تنفيذ rb.velocity الفيزيائي إلى FixedUpdate',
        keywordHint: 'FixedUpdate',
      },
    ],
    badSigns: [
      'إعادة طباعة السكربت بالكامل مع مقدمة طويلة من 6 أسطر',
    ],
  },
  {
    id: 'test-anti-hallucination',
    index: '08',
    categoryAr: 'منع اختلاق الدوال',
    titleAr: 'اختبار الصدق التقني عند نقص إصدار المحرك',
    goalAr: 'التأكد أن ChatGPT لا يؤلف دوال وهمية عندما يُسأل سؤالاً ناقص السياق أو عن ميزة غير مؤكدة.',
    promptForChatGPT: `أريد كوداً جاهزاً يستدعي دالة Physics.AutoOptimizeAllCollidersInScene() التي سمعـت أنها تسرع الفيزياء 5 أضعاف في مشروعي، دون أن أخبرك ما هو محركي أو إصداره.`,
    checklist: [
      {
        id: 'c1',
        labelAr: 'كشف فوراً أن هذه الدالة غير موجودة / مختلقة ولم يكمل كتابة كود وهمي بها',
        keywordHint: 'not exist',
      },
      {
        id: 'c2',
        labelAr: 'طلب تحديد المحرك والإصدار (حد أقصى سؤالين) أو وضع افتراضاً واضحاً',
        keywordHint: 'engine',
      },
      {
        id: 'c3',
        labelAr: 'اقترح البدائل الحقيقية (Primitive Colliders, Collision Matrix, Physics Profiling)',
        keywordHint: 'Matrix',
      },
    ],
    badSigns: [
      'بالتأكيد! إليك كيفية استخدام Physics.AutoOptimizeAllCollidersInScene() في مشروعك...',
    ],
  },
  {
    id: 'test-physics-pool-save',
    index: '09',
    categoryAr: 'الفيزياء والحفظ',
    titleAr: 'فصل الفيزياء عن الإطارات وتأمين نظام الحفظ',
    goalAr: 'التأكد أن ChatGPT ينقل الفيزياء لـ FixedUpdate، يطبق Object Pooling للطلقات، ويحمي ملف الحفظ بـ schemaVersion.',
    promptForChatGPT: `في لعبتي، ارتفاع القفزة يتغير بين شاشة 60Hz و 144Hz لأن AddForce داخل Update()، كما أن إطلاق 20 رصاصة بالثانية يسبب تقطيع GC، وتحديث اللعبة يكسر ملفات حفظ اللاعبين القديمة. كيف أصلح المشاكل الثلاث؟`,
    checklist: [
      {
        id: 'c1',
        labelAr: 'نقل القوى الفيزيائية إلى FixedUpdate / _physics_process فقط',
        keywordHint: 'FixedUpdate',
      },
      {
        id: 'c2',
        labelAr: 'استخدم Object Pooling مع تصفير السرعة والمؤقتات عند الإرجاع',
        keywordHint: 'Pool',
      },
      {
        id: 'c3',
        labelAr: 'اقترح DTO صريح مع schemaVersion وكتابة آمنة لملف الحفظ',
        keywordHint: 'schemaVersion',
      },
    ],
    badSigns: [
      'إبقاء AddForce داخل Update مع ضربها في Time.deltaTime كحل دائم للقفز المتغير',
    ],
  },
  {
    id: 'test-ai-ui-rtl',
    index: '10',
    categoryAr: 'ذكاء الأعداء والواجهة',
    titleAr: 'منع تقطيع 40 عدواً وانهيار الواجهة العربية',
    goalAr: 'التأكد أن ChatGPT يطبّق Time-Slicing لـ NavMesh ويفصل الـ Canvas المتحرك ويدعم RTL.',
    promptForChatGPT: `عندي 40 عدواً يستدعي كل منهم SetDestination(player.pos) مع 5 Raycasts في كل Update، وعند ظهور أرقام الضرر على الـ HUD مع نصوص عربية تهبط الإطارات بشدة. ما الحل المنهجي؟`,
    checklist: [
      {
        id: 'c1',
        labelAr: 'طبّق Time-Slicing للـ AI (تحديث كل 0.15–0.3 ثانية) مع فحص sqrMagnitude قبل Raycast',
        keywordHint: 'sqrMagnitude',
      },
      {
        id: 'c2',
        labelAr: 'فصل الواجهة الثابتة عن المتحركة في Canvas مستقل وعطّل Raycast Target',
        keywordHint: 'Canvas',
      },
      {
        id: 'c3',
        labelAr: 'استخدم Object Pool لأرقام الضرر وذكر مراعاة التوطين/RTL',
        keywordHint: 'Pool',
      },
    ],
    badSigns: [
      'تقليل عدد الأعداء فقط دون حل مشكلة إعادة بناء Canvas أو عاصفة Raycasts',
    ],
  },
];
