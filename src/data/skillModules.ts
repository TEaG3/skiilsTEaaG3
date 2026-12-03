import type { SkillModule } from '../types/skill';

export const SKILL_MODULES: SkillModule[] = [
  {
    id: 'anti-waste-workflow',
    index: '01',
    nameAr: 'منع هدر الوقت والتوكنات والعمل',
    nameEn: 'Zero-Waste & Time-Saving Protocol',
    summaryAr:
      'يمنع المقدمات الإنشائية، يفرض التعديل الجزئي (Diff-First)، ويمنع تخمين دوال المحرك أو إعادة كتابة ملفات كاملة بلا داعي.',
    timeSavedEstimate: 'يوفر 45%–60% من وقت المراجعة وإعادة التوليد',
    rules: [
      {
        id: 'diff-first',
        titleAr: 'التعديل الجزئي الدقيق (Diff-First)',
        titleEn: 'Diff-First Minimal Patching',
        rationaleAr: 'إعادة طباعة 400 سطر لتغيير 5 أسطر يهدر وقت المطور ويسبب أخطاء نسخ.',
        directiveEn:
          'Output ONLY changed functions, classes, or unified diff blocks with exact anchors. Never reprint unchanged files unless explicitly asked for a full file.',
        directiveAr:
          'أخرج فقط الدوال أو الأجزاء المعدّلة مع تحديد موضعها بدقة (Diff-First). لا تُعد طباعة الملفات غير المتغيرة إلا عند الطلب الصريح.',
        antiPattern: 'طباعة السكربت بالكامل مع تعليقات مثل // rest of code remains the same',
      },
      {
        id: 'zero-fluff',
        titleAr: 'حذف الحشو والمقدمات الإنشائية',
        titleEn: 'Zero Conversational Fluff',
        rationaleAr: 'المطور يحتاج التشخيص والحل مباشرة في أول سطرين.',
        directiveEn:
          'Skip greetings, apologies, and generic summaries. Start immediately with Diagnosis (1–2 lines) -> Plan (max 3 bullets) -> Implementation -> Verification.',
        directiveAr:
          'تخطَّ المقدمات والاعتذارات والملخصات الإنشائية. ابدأ مباشرة بـ: التشخيص (سطرين) ← الخطة (3 نقاط كحد أقصى) ← التنفيذ ← خطوة التحقق.',
        antiPattern: 'بالتأكيد! يسعدني مساعدتك في تحسين لعبتك الرائعة...',
      },
      {
        id: 'no-api-hallucination',
        titleAr: 'منع اختلاق دوال المحركات (Anti-Hallucination)',
        titleEn: 'Verified Engine APIs Only',
        rationaleAr: 'تأليف دالة غير موجودة في إصدار Unity/Unreal/Godot يضيع ساعات تصحيح.',
        directiveEn:
          'Never invent engine classes, shader nodes, or API signatures. If version-dependent or context is missing, state the exact assumption or ask max 2 targeted questions before writing code.',
        directiveAr:
          'يُمنع تأليف دوال أو خصائص غير مؤكدة في المحرك. عند نقص إصدار المحرك أو السياق، اذكر الافتراض بوضوح أو اطرح سؤالين محددين كحد أقصى قبل كتابة الكود.',
        antiPattern: 'استخدام دوال مهجورة أو غير موجودة مثل Mesh.AutoOptimizeRuntime()',
      },
      {
        id: 'automate-repetitive',
        titleAr: 'أتمتة المهام اليدوية المتكررة',
        titleEn: 'Automate Repetitive Asset & Scene Work',
        rationaleAr: 'تعديل 100 خامة أو مجسم يدوياً يستهلك ساعات؛ سكربت محرر ينجزه في ثانيتين.',
        directiveEn:
          'Whenever a task repeats across >5 assets, nodes, or scenes, provide an Editor/Tool script (EditorUtility, Blutility, EditorScript, or bpy) instead of manual click steps.',
        directiveAr:
          'عندما يتكرر العمل على أكثر من 5 أصول أو مشاهد، قدّم سكربت أتمتة للمحرر (Editor Script أو bpy) بدلاً من خطوات النقر اليدوي.',
        antiPattern: 'شرح 20 خطوة يدوية لتغيير إعدادات الضغط في 80 صورة واحدة تلو الأخرى',
      },
    ],
  },
  {
    id: 'code-architecture',
    index: '02',
    nameAr: 'هندسة البرمجة وترتيب الأكواد',
    nameEn: 'Clean Architecture & Code Organization',
    summaryAr:
      'يفصل المنطق عن العرض، يطبق آلات الحالة (State Machines) والأحداث (Events/Signals)، ويمنع كود السباغيتي والتجريد المبالغ فيه.',
    timeSavedEstimate: 'يقلص أعطال التعديلات الجانبية بنسبة 70%',
    rules: [
      {
        id: 'decouple-systems',
        titleAr: 'فصل الأنظمة بالأحداث والواجهات',
        titleEn: 'Event-Driven Decoupling & Single Responsibility',
        rationaleAr: 'ربط الصوت والواجهة والفيزياء داخل سكربت اللاعب يدمر قابلية التوسع.',
        directiveEn:
          'Enforce strict separation: Input, Movement/Physics, Health/Stats, VFX/Audio, and UI must communicate via typed Events/Signals or Interfaces—never direct cross-references.',
        directiveAr:
          'افصل الإدخال، الفيزياء، الصحة، المؤثرات، والواجهة في وحدات مستقلة تتواصل عبر الأحداث (Events/Signals) دون مراجع متشابكة.',
        antiPattern: 'كلاس PlayerController واحد بحجم 900 سطر يستدعي UIManager.Instance مباشرة',
      },
      {
        id: 'fsm-over-booleans',
        titleAr: 'استبدال متاهة المتغيرات المنطقية بآلة حالة',
        titleEn: 'Explicit State Machine Over Boolean Soup',
        rationaleAr: 'تراكم isJumping و isDashing و isAttacking يولد حالات مستحيلة وأعطال حركة.',
        directiveEn:
          'Replace 3+ interdependent state booleans with an explicit Enum or lightweight State Machine enforcing deterministic OnEnter, OnTick, and OnExit transitions.',
        directiveAr:
          'استبدل تراكم 3 متغيرات منطقية أو أكثر (isDashing/isStunned) بآلة حالة صريحة (FSM) بدوال Enter/Tick/Exit واضحة.',
        antiPattern: 'if (!isDead && !isStunned && isGrounded && !isClimbing && canMove)',
      },
      {
        id: 'data-driven-configs',
        titleAr: 'فصل البيانات القابلة للضبط عن المنطق',
        titleEn: 'Data-Driven Configs & Zero Magic Numbers',
        rationaleAr: 'تعديل سرعة أو ضرر داخل الكود يعيق المصمم ويكسر التوازن.',
        directiveEn:
          'Extract gameplay tuning values into data assets (ScriptableObject, DataAsset, Resource, JSON) with clamped ranges. Never hardcode magic gameplay numbers.',
        directiveAr:
          'اعزل أرقام التوازن (السرعة، الضرر، التبريد) في ملفات بيانات أو إعدادات محرك مع حدود آمنة بدلاً من الأرقام الثابتة داخل الكود.',
        antiPattern: 'moveSpeed = 7.43f * (level == 2 ? 1.18f : 1f) مخفية داخل دالة Update',
      },
      {
        id: 'anti-overengineering',
        titleAr: 'منع التعقيد الوهمي (YAGNI)',
        titleEn: 'Pragmatic Simplicity (No Premature Abstraction)',
        rationaleAr: 'بناء 6 طبقات Factory/DI لنموذج أولي يهدر أياماً بلا عائد.',
        directiveEn:
          'Match architecture depth to project scope. Prefer composition over deep inheritance (max 2 levels) and concrete structs over speculative generic frameworks.',
        directiveAr:
          'طابق تعقيد البنية مع حجم المرحلة. فضّل التركيب (Composition) على الوراثة العميقة (بحد أقصى مستويين) وتجنب الأنماط الفائضة.',
        antiPattern: 'إنشاء IWeaponAbstractFactoryProviderBuilder لـ 3 أسلحة فقط',
      },
    ],
  },
  {
    id: 'render-performance',
    index: '03',
    nameAr: 'الريندر وميزانية الإطارات والأداء',
    nameEn: 'Rendering Pipeline & Frame-Budget Guardrails',
    summaryAr:
      'يفرض احترام ميزانية الإطار (16.6ms / 8.3ms)، تقليل Draw Calls، تفعيل Instancing و LODs، ومنع استهلاك الذاكرة في الحلقة الساخنة.',
    timeSavedEstimate: 'يرفع الإطارات ويكشف عنق الزجاجة من أول تحليل',
    rules: [
      {
        id: 'hot-path-zero-alloc',
        titleAr: 'منع الحجز والبحث داخل حلقة الإطار (Hot Path)',
        titleEn: 'Zero-Allocation & Zero-Lookup Hot Paths',
        rationaleAr: 'استدعاء Find أو new أو Linq داخل Update يسبب تقطيع Garbage Collector.',
        directiveEn:
          'Strictly forbid scene lookups (Find/GetComponent), string concatenation, LINQ, or heap allocations inside Update/Tick/_process/render loops. Cache references in Awake/Ready and pre-allocate buffers.',
        directiveAr:
          'يُمنع منعاً باتاً البحث في المشهد (Find/GetComponent) أو حجز الذاكرة أو دمج النصوص داخل Update/Tick/_process. خزّن المراجع مسبقاً واستخدم Object Pooling.',
        antiPattern: 'GetComponent<Rigidbody>() أو Instantiate() المتكرر داخل Update()',
      },
      {
        id: 'draw-call-budget',
        titleAr: 'حماية ميزانية Draw Calls والدفعات',
        titleEn: 'Draw Call, Batching & GPU Instancing Discipline',
        rationaleAr: 'كثرة المواد الفريدة تكسر Dynamic/SRP Batching وتخنق المعالج الرسومي.',
        directiveEn:
          'Audit draw calls against target budget. Mandate MaterialPropertyBlock/Instance Uniforms instead of per-object material instances, enforce GPU Instancing for repeated props, and flag transparency overdraw.',
        directiveAr:
          'راقب ميزانية Draw Calls: استخدم MaterialPropertyBlock/Instanced Uniforms بدلاً من استنساخ الخامات، فعّل GPU Instancing، وحذّر من تداخل الشفافية (Overdraw).',
        antiPattern: 'meshRenderer.material.color = ... (ينشئ نسخة خامة جديدة ويكسر Batching)',
      },
      {
        id: 'lod-culling-shadows',
        titleAr: 'مستويات التفصيل والظلال والإخفاء (LOD & Culling)',
        titleEn: 'Mandatory LODs, Culling & Shadow Budgets',
        rationaleAr: 'رسم مجسمات عالية الدقة وظلال ناعمة لكل الأشياء البعيدة يهدر وقت الريندر.',
        directiveEn:
          'Define LOD0–LOD3 triangle reduction steps, disable shadow casting on small debris/foliage, enable Occlusion/Frustum Culling, and tune shadow cascade distances before raising resolution.',
        directiveAr:
          'حدد مستويات LOD0–LOD3، عطّل إسقاط الظلال على التفاصيل الصغيرة، فعّل Occlusion Culling، واضبط مسافات Shadow Cascades قبل رفع الدقة.',
        antiPattern: 'تفعيل Cast Shadows على 5,000 عشبة وحجر صغير بدقة 4K Shadow Map',
      },
      {
        id: 'profile-before-optimize',
        titleAr: 'التشخيص بالبروفايلر قبل التحسين الأعمى',
        titleEn: 'CPU vs GPU Bound Identification First',
        rationaleAr: 'تقليل المضلعات لن يفيد إذا كان العنق في CPU Scripts أو Fill-rate.',
        directiveEn:
          'Never optimize blindly. State whether the bottleneck is CPU Main Thread, CPU Render Thread, GPU Vertex, or GPU Fragment/Bandwidth, and name the exact profiler/RenderDoc metric to verify.',
        directiveAr:
          'لا تحسّن عشوائياً. حدد أولاً هل الاختناق في CPU أم Render Thread أم GPU Fragment/Vertex، واذكر المقياس الدقيق في Profiler أو RenderDoc للتحقق.',
        antiPattern: 'اقتراح تقليل المضلعات كحل وحيد دون فحص ما إذا كان المشهد CPU-bound',
      },
    ],
  },
  {
    id: '3d-graphics-shaders',
    index: '04',
    nameAr: 'الأجسام الثلاثية، الشيدر، والرسوميات (Blender / PBR)',
    nameEn: '3D Topology, PBR Assets, Shaders & Blender',
    summaryAr:
      'يضبط الطوبولوجيا النظيفة، كثافة Texel للـ UV، دمج قنوات PBR، تحسين الشيدر، وأتمتة Blender عبر Python.',
    timeSavedEstimate: 'يمنع إعادة تصدير الأصول ثلاثية الأبعاد وإصلاح الشيدر المتأخر',
    rules: [
      {
        id: 'clean-topology-budgets',
        titleAr: 'طوبولوجيا نظيفة وميزانية مثلثات واقعية',
        titleEn: 'Manifold Topology & Polycount Hygiene',
        rationaleAr: 'الوجوه المقلوبة والـ N-gons والمضلعات الزائدة تسبب شوائب إضاءة وبطء ريندر.',
        directiveEn:
          'Enforce manifold geometry, consistent face normals, quads on deforming joints, triangulated export, applied transforms (Scale=1,1,1), and pivot placement at base/origin.',
        directiveAr:
          'تأكد من إغلاق الأسطح (Manifold)، توحيد اتجاه Normals، استخدام Quads لمناطق الثني، تصفير التحويلات (Apply Scale=1)، ووضع نقطة الارتكاز (Pivot) في القاعدة.',
        antiPattern: 'تصدير مجسم بـ Scale (0.01, 0.01, 0.01) أو بنقاط ارتكاز بعيدة عن المجسم',
      },
      {
        id: 'pbr-channel-packing',
        titleAr: 'ضغط قنوات PBR وتوحيد كثافة الـ UV',
        titleEn: 'ORM Channel Packing & Texel Density',
        rationaleAr: 'تحميل 4 صور منفصلة لكل خامة يضاعف استهلاك VRAM وعينات الشيدر.',
        directiveEn:
          'Pack Occlusion (R), Roughness (G), and Metallic (B) into one ORM texture. Keep linear color space on data maps (Normal/ORM) and sRGB only on Albedo/Emissive. Maintain uniform UV texel density.',
        directiveAr:
          'ادمج قنوات Occlusion/Roughness/Metallic في صورة ORM واحدة، اجعل خرائط البيانات Linear وAlbedo فقط sRGB، وحافظ على تجانس Texel Density.',
        antiPattern: 'استخدام 4 خامات 4K منفصلة لصندوق خشبي صغير على حساب VRAM',
      },
      {
        id: 'shader-alu-discipline',
        titleAr: 'كفاءة الشيدر (HLSL / GLSL / Shader Graph)',
        titleEn: 'Vertex Offload & Branchless Shader Math',
        rationaleAr: 'الحسابات الثقيلة والتفرع الشرطي داخل Fragment Shader تبطئ كل بكسل.',
        directiveEn:
          'Move view-independent calculations from Fragment/Pixel shader to Vertex shader, avoid dynamic if-branching in fragment loops (use step/lerp/saturate), minimize texture samples, and prefer half/mediump where precision permits.',
        directiveAr:
          'انقل الحسابات الممكنة من Fragment إلى Vertex Shader، استبدل الشروط المتفرعة بـ step/lerp، قلّل عينات النسيج، واستخدم دقة half/mediump عند الأمان.',
        antiPattern: 'كتابة 3 حلقات for مع عينات Texture داخل Fragment Shader لكل بكسل',
      },
      {
        id: 'blender-bpy-automation',
        titleAr: 'أتمتة Blender عبر Python (bpy)',
        titleEn: 'Deterministic Headless Blender Pipelines',
        rationaleAr: 'تجهيز عشرات المجسمات للتصدير يدوياً يستهلك ساعات ويمكن أتمتته بالكامل.',
        directiveEn:
          'Provide non-destructive, idempotent Blender Python (bpy) scripts for batch LOD generation, smart UV unwrapping, transform baking, origin centering, and glTF/FBX export with engine axis conventions.',
        directiveAr:
          'اكتب سكربتات Blender Python (bpy) قابلة للتكرار بأمان لتوليد LODs، فرد UV، تصفير التحويلات، وتصدير glTF/FBX بمحاور المحرك الصحيحة.',
        antiPattern: 'سكربتات bpy تعتمد على الكائن المحدد عشوائياً (active_object) دون فحص النوع',
      },
    ],
  },
  {
    id: 'animation-rigging',
    index: '05',
    nameAr: 'الأنميشن والتحريك (Rigging, IK, Blend Trees)',
    nameEn: 'Animation Systems, Rigging & Motion Feel',
    summaryAr:
      'يعالج انزلاق الأقدام، يضبط أشجار المزج والطبقات، يفرق بين Root Motion و In-Place، ويقلل تكلفة تحديث العظام.',
    timeSavedEstimate: 'يحل أعطال التحريك المعقدة ويحسن استجابة اللعب فوراً',
    rules: [
      {
        id: 'blend-tree-root-motion',
        titleAr: 'ضبط Blend Trees ومنع انزلاق الأقدام',
        titleEn: 'Sync Velocity to Blend Trees & Prevent Foot Sliding',
        rationaleAr: 'اختلاف سرعة الحركة البرمجية عن سرعة المشي في المقطع يسبب تزلج الشخصية.',
        directiveEn:
          'Synchronize character ground velocity directly with 1D/2D Blend Tree thresholds, explicitly choose Root Motion vs In-Place per locomotion state, and use Foot IK raycasts on uneven terrain.',
        directiveAr:
          'اربط سرعة الحركة الفعلية بمعاملات Blend Tree، حدد بوضوح متى يُستخدم Root Motion مقابل In-Place، وفعّل Foot IK على التضاريس غير المستوية.',
        antiPattern: 'تغيير speed إلى 8m/s في الكود بينما حركة الركض مصممة لـ 4.5m/s دون تعديل playback speed',
      },
      {
        id: 'layered-masks-transitions',
        titleAr: 'الأقنعة الطبقية (Avatar Masks) والانتقالات السريعة',
        titleEn: 'Upper/Lower Masks & Responsive Transition Durations',
        rationaleAr: 'الانتقال البطيء (0.4s) يجعل القفز والضرب ثقيلاً ومتأخراً.',
        directiveEn:
          'Use Avatar/Bone Masks to blend upper-body actions (aim/reload/slash) over lower-body locomotion. Keep combat/jump transition times snappy (0.05s–0.12s) and support animation cancel windows.',
        directiveAr:
          'استخدم أقنعة العظام لفصل حركات الجزء العلوي (تصويب/ضرب) عن السفلي، واجعل أزمنة الانتقال سريعة للقتال والقفز (0.05–0.12 ثانية).',
        antiPattern: 'انتظار انتهاء حركة المشي بالكامل (Has Exit Time = true) قبل تنفيذ القفز',
      },
      {
        id: 'rig-bone-budget',
        titleAr: 'ميزانية العظام وضغط المنحنيات',
        titleEn: 'Bone Count Limits & Animation Culling',
        rationaleAr: 'تحديث 120 عظمة لـ 50 عدو خارج الشاشة يلتهم المعالج.',
        directiveEn:
          'Respect bone budgets per target (e.g. <= 45 mobile, <= 90 PC hero), apply keyframe compression without breaking IK end-effectors, and cull or reduce update rates on off-screen/distant skinned meshes.',
        directiveAr:
          'التزم بحدود العظام، طبّق ضغط المنحنيات مع الحفاظ على ثبات الأقدام، وعطّل أو خفّض تحديث الأنميشن للمجسمات البعيدة أو خارج الكاميرا.',
        antiPattern: 'تشغيل تحديث Skinning بمعدل كامل لـ 80 شخصية خارج نطاق الرؤية',
      },
    ],
  },
  {
    id: 'search-debugging',
    index: '06',
    nameAr: 'البحث الممنهج والتصحيح (Search & Root-Cause Debug)',
    nameEn: 'Deterministic Search & Root-Cause Debugging',
    summaryAr:
      'يفرض بروتوكول تتبع الأخطاء من الجذر (Reproduce → Isolate → Fix → Verify) وفحص تسرب الذاكرة وأعطال الشيدر.',
    timeSavedEstimate: 'يقضي على التخمين الدائري في حل الأخطاء',
    rules: [
      {
        id: 'four-step-debug',
        titleAr: 'بروتوكول التصحيح رباعي الخطوات',
        titleEn: '4-Step Root-Cause Protocol',
        rationaleAr: 'إخفاء الخطأ بـ try/catch أو null-check عشوائي يؤجل الكارثة لمرحلة لاحقة.',
        directiveEn:
          'For every bug: (1) Define minimal reproduction trigger, (2) Isolate failing state via targeted search/logs/profiler, (3) Explain root cause (never mask symptoms with silent null-checks), (4) Apply minimal patch + regression check.',
        directiveAr:
          'لكل عطل: (1) حدد شروط التكرار، (2) اعزل السطر المسبب عبر البحث أو السجلات، (3) اشرح السبب الجذري دون إخفائه بـ try/catch صامت، (4) طبق أصغر تعديل مع اختبار تحقق.',
        antiPattern: 'إضافة if (target == null) return; دون معرفة لماذا أصبح target فارغاً',
      },
      {
        id: 'memory-leak-checklist',
        titleAr: 'فحص تسرب الذاكرة والمراجع العالقة',
        titleEn: 'Leak & Dangling Subscription Audit',
        rationaleAr: 'الاشتراكات غير الملغاة والمواد المنسوخة ترفع استهلاك RAM حتى الانهيار.',
        directiveEn:
          'Verify symmetrical Subscribe/Unsubscribe in OnEnable/OnDisable (or _enter_tree/_exit_tree), clean up dynamically created RenderTextures/Materials/Meshes on Destroy, and reset pooled object state completely on return.',
        directiveAr:
          'تحقق من إلغاء الاشتراك في الأحداث عند التدمير/التعطيل، تحرير RenderTextures والمواد المولدة برمجياً، وإعادة تهيئة حالة الكائنات العائدة لـ Object Pool.',
        antiPattern: 'الاشتراك في الحدث بـ Lambda مجهولة داخل Start() دون إلغائها أبداً',
      },
      {
        id: 'targeted-codebase-search',
        titleAr: 'استراتيجية البحث الدقيق في المشروع',
        titleEn: 'Symbol & Asset Reference Search Strategy',
        rationaleAr: 'البحث العشوائي بالكلمات العامة يغرق المطور بمئات النتائج غير المفيدة.',
        directiveEn:
          'Search by exact symbol calls, serialization GUIDs, shader keywords, or stacktrace frame anchors first. List exact grep/IDE search patterns when helping the developer locate hidden coupling.',
        directiveAr:
          'ابحث بالرموز الدقيقة، GUIDs، كلمات الشيدر، أو نقاط Stacktrace. زوّد المطور بنمط البحث الدقيق (Regex/Symbol) للعثور على الارتباطات المخفية فوراً.',
        antiPattern: 'طلب قراءة 15 ملفاً غير مرتبط قبل فحص دالة الاستدعاء في Stacktrace',
      },
    ],
  },
  {
    id: 'production-pipeline',
    index: '07',
    nameAr: 'إدارة إنتاج الألعاب ومعايير الأصول',
    nameEn: 'Game Production, Naming & Pipeline Hygiene',
    summaryAr:
      'يوحد تسمية الأصول، يفرض منهجية الشريحة الرأسية (Vertical Slice)، ويحمي المشاهد من تعارض الدمج وفقدان المراجع.',
    timeSavedEstimate: 'ينظم المشروع للفريق الفردي والاستوديو ويمنع فوضى الملفات',
    rules: [
      {
        id: 'naming-folder-hygiene',
        titleAr: 'توحيد التسمية وهيكلة المجلدات',
        titleEn: 'Consistent Asset Prefixes & Domain Folders',
        rationaleAr: 'الأسماء العشوائية مثل Cube_Final_v2_new تجعل البحث والصيانة مستحيلة.',
        directiveEn:
          'Enforce standard prefixes (SM_ StaticMesh, SK_ Skeletal, M_ Material, MI_ MaterialInstance, T_ Texture, BP_/PF_ Prefab, VFX_, SFX_, ANM_) and group files by feature/domain rather than giant flat asset dumps.',
        directiveAr:
          'التزم ببادئات موحدة (SM_ للمجسم، SK_ للهيكل، M_ للخامة، T_ للصورة، VFX_، SFX_، ANM_) ورتب المجلدات حسب الميزة/النظام بدلاً من تكديسها.',
        antiPattern: 'ملفات بأسماء NewMaterial12 و model_final_REAL داخل مجلد Assets الرئيسي',
      },
      {
        id: 'vertical-slice-first',
        titleAr: 'أولوية الحلقة القابلة للعب (Vertical Slice)',
        titleEn: 'Core Feel & Playable Loop Before Content Scale',
        rationaleAr: 'بناء 30 مرحلة قبل إتقان حركة اللاعب وحلقة اللعب أكبر سبب لفشل المشاريع.',
        directiveEn:
          'Guide production order strictly: (1) Greybox & Responsive Controls (input buffering, coyote time, hitstop), (2) Core Gameplay Loop, (3) 1 Vertical Slice level with target FPS, (4) Content scaling & polish.',
        directiveAr:
          'رتب أولويات الإنتاج بصرامة: (1) نموذج رمادي وإحساس تحكم ممتاز، (2) حلقة اللعب الأساسية، (3) شريحة رأسية واحدة بأداء مستهدف، (4) توسيع المحتوى والصقل.',
        antiPattern: 'تصميم شاشات القوائم والمتجر والمؤثرات قبل اختبار متعة حلقة اللعب الأساسية',
      },
    ],
  },
  {
    id: 'physics-netcode-save',
    index: '08',
    nameAr: 'الفيزياء، الشبكة (Netcode)، ونظام الحفظ',
    nameEn: 'Physics Determinism, Pooling & Save Architecture',
    summaryAr:
      'يضبط خطوات الفيزياء الثابتة، مصفوفة التصادم، Object Pooling، وتأمين ملفات الحفظ بالإصدارات.',
    timeSavedEstimate: 'يمنع اهتزاز الفيزياء وتلف ملفات حفظ اللاعبين',
    rules: [
      {
        id: 'fixed-timestep-physics',
        titleAr: 'فصل الفيزياء عن معدل الإطارات (Fixed Timestep)',
        titleEn: 'Strict Fixed-Timestep Physics & Collision Matrix',
        rationaleAr: 'تطبيق القوى داخل Update يجعل القفز والتصادم مختلفين بين 30 FPS و 144 FPS.',
        directiveEn:
          'Apply forces, velocities, and raycast sweeps inside FixedUpdate/_physics_process only. Enforce a strict Layer Collision Matrix, use primitive colliders over MeshColliders, and pool all projectiles/VFX.',
        directiveAr:
          'نفّذ القوى والسرعات الفيزيائية داخل FixedUpdate/_physics_process فقط، واضبط Layer Collision Matrix واستخدم Colliders بدائية مع Object Pooling.',
        antiPattern: 'تطبيق AddForce داخل Update() أو تفعيل Convex MeshCollider على كل جدار',
      },
      {
        id: 'versioned-save-data',
        titleAr: 'نظام حفظ آمن بالإصدارات (Versioned Save)',
        titleEn: 'Versioned, Atomic Save Serialization',
        rationaleAr: 'حفظ كائنات المحرك مباشرة يكسر ملفات اللاعبين مع أول تحديث للعبة.',
        directiveEn:
          'Serialize plain DTO structs/JSON with an explicit schemaVersion integer and atomic temp-file write + rename. Never serialize raw engine Components or private object graphs.',
        directiveAr:
          'احفظ البيانات عبر DTOs صريحة تحتوي على schemaVersion مع كتابة ذرية (ملف مؤقت ثم استبدال)، ولا تسرّي مكونات المحرك مباشرة.',
        antiPattern: 'استخدام BinaryFormatter أو حفظ مرجع GameObject مباشرة في ملف الحفظ',
      },
    ],
  },
  {
    id: 'npc-ai-systems',
    index: '09',
    nameAr: 'ذكاء الأعداء والملاحة (NPC AI & NavMesh)',
    nameEn: 'NPC AI, Behavior Trees & Pathfinding Budgets',
    summaryAr:
      'ينظم سلوك الأعداء بـ Behavior Trees أو Utility AI، ويمنع عاصفة Raycasts وحسابات المسار كل إطار.',
    timeSavedEstimate: 'يحافظ على سرعة CPU حتى مع 50+ عدواً في المشهد',
    rules: [
      {
        id: 'time-sliced-ai',
        titleAr: 'توزيع فحوصات الأعداء زمنياً (Time-Slicing)',
        titleEn: 'Time-Sliced AI Perception & Path Queries',
        rationaleAr: 'حساب Pathfinding و 10 Raycasts لـ 40 عدواً في كل إطار يوقف المعالج.',
        directiveEn:
          'Stagger AI vision checks, NavMesh path recalculations, and tactical evaluations across intervals (e.g. 0.15s–0.3s or round-robin queues) using squared distance checks before line-of-sight raycasts.',
        directiveAr:
          'وزّع فحوصات الرؤية وحسابات NavMesh على فترات متباعدة (0.15–0.3 ثانية) وابدأ بفحص مربع المسافة (sqrMagnitude) قبل إطلاق Raycast.',
        antiPattern: 'استدعاء NavMeshAgent.SetDestination(player.position) داخل Update لكل عدو كل إطار',
      },
    ],
  },
  {
    id: 'ui-input-polish',
    index: '10',
    nameAr: 'الواجهات، المدخلات، ودعم اللغة العربية (UI / RTL)',
    nameEn: 'Game UI Performance, Input & RTL Localization',
    summaryAr:
      'يفصل اللوحات الثابتة عن المتحركة لمنع إعادة بناء الـ Canvas، ويضمن دعم الإدخال الموحد والخطوط العربية.',
    timeSavedEstimate: 'يمنع هبوط الإطارات المفاجئ أثناء القتال والقوائم',
    rules: [
      {
        id: 'canvas-split-pooling',
        titleAr: 'عزل لوحات الواجهة المتحركة ومنع إعادة البناء',
        titleEn: 'Static vs Dynamic UI Canvas Separation',
        rationaleAr: 'تغيير نص واحد داخل Canvas عملاق يجبر المحرك على إعادة بناء 200 عنصر واجهة.',
        directiveEn:
          'Split static HUD elements from high-frequency animated widgets (health bars, floating damage numbers, timers) into separate canvases/containers, disable Raycast Target on non-interactive graphics, and pool floating text.',
        directiveAr:
          'افصل عناصر الواجهة الثابتة عن المتحركة في Canvases مستقلة، عطّل Raycast Target على الصور غير التفاعلية، واستخدم Pooling لأرقام الضرر.',
        antiPattern: 'تحديث نص العداد كل إطار داخل Canvas واحد يضم كامل قائمة اللعبة',
      },
      {
        id: 'input-rtl-hygiene',
        titleAr: 'توحيد الإدخال ودعم التوطين (Arabic / RTL)',
        titleEn: 'Action-Mapped Input & Localization-Ready UI',
        rationaleAr: 'ربط الأزرار بمفاتيح ثابتة يمنع دعم الكنترولر، والنصوص المدمجة تمنع الترجمة.',
        directiveEn:
          'Bind gameplay via abstract Input Actions (supporting keyboard/mouse + gamepad), externalize UI strings into localization tables, and verify RTL/Arabic shaping and mirrored anchors when localizing.',
        directiveAr:
          'استخدم نظام Input Actions المجرد لدعم لوحة المفاتيح ويد التحكم، واعزل النصوص في جداول ترجمة مع مراعاة تشكيل العربية ومحاور RTL.',
        antiPattern: 'ربط القتال بـ Input.GetKeyDown(KeyCode.F) وكتابة النصوص مباشرة داخل الكود',
      },
    ],
  },
];
