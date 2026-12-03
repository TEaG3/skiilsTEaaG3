# دليل التثبيت والربط البرمجي الشامل (GameDev AI Skills Installation & Integration Guide)

يوفر هذا المستند الدليل الكامل لربط حزمة مهارات الذكاء الاصطناعي لتطوير الألعاب (**35 مهارة متخصصة**) عبر كافة بيئات التطوير، سطر الأوامر (CLI)، بروتوكول السياق النموذجي (MCP)، ومحررات الأكواد الحديثة مثل **Cursor** و **Aider** و **Windsurf** و **VS Code** عبر كافة أنظمة التشغيل (**Windows / Git Bash / PowerShell / macOS / Linux**).

---

## 1. التثبيت السريع عبر سطر الأوامر (CLI & Terminal)

### أ. نظام Windows (عبر Git Bash) أو Linux أو macOS
```bash
# 1. استخراج حزمة المهارات إلى مجلد مشروع اللعبة
unzip -q gamedev-ai-skills-pack.zip -d ./my-game/
cd ./my-game/

# 2. تشغيل سكربت التثبيت التلقائي مع تفعيل الربط المباشر لـ Cursor و Aider
bash install-skills.sh .

# 3. التحقق من سلامة وجود كافة المهارات
bash verify-skills.sh .
```

### ب. نظام Windows (عبر PowerShell Native)
```powershell
# استخراج الحزمة وتشغيل سكربت PowerShell
Expand-Archive -Path "gamedev-ai-skills-pack.zip" -DestinationPath "./my-game"
Set-Location "./my-game"
.\install-skills.ps1 -TargetDir "."
```

---

## 2. الربط المباشر مع Cursor و Aider ومحررات الأكواد

يقوم سكربت `install-skills.sh` بربط المهارات تلقائياً في المسارات القياسية التي تتعرف عليها المساعدات الذكية:

| الأداة / المحرر | المسار المستهدف المربوط | الوظيفة |
| :--- | :--- | :--- |
| **Cursor IDE** | `.cursor/rules/*.mdc` و `.cursorrules` | تفعيل القواعد الهندسية تلقائياً بحسب امتداد الملف المفتوح (`.cs`, `.cpp`, `.gd`, `.ts`, `.glsl`) |
| **Aider CLI** | `CONVENTIONS.md` و `.aider.conf.yml` | يقرأ Aider الاتفاقيات تلقائياً عند تشغيل جلسة البرمجة لمنع حجز الذاكرة والهدر |
| **Windsurf IDE** | `.windsurfrules` و `.windsurf/rules/` | توجيه وكيل Cascade للالتزام بميزانية الإطارات والـ Draw Calls |
| **Claude Code & Desktop** | `CLAUDE.md` و `.claude/skills/` | تفعيل التعديل الموضعي (Diff-First) ومنع إعادة كتابة الملفات كاملة |
| **GitHub Copilot** | `.github/copilot-instructions.md` | إرشادات مساحة العمل لمساعد Copilot في VS Code |
| **Cline / Roo Code** | `.clinerules` | قيود هندسية تمنع دوال البحث البطيئة في حلقة Update |

### خيار الربط الرمزي المباشر (Symlink Mode):
إذا كنت تطور المهارات وتريد انعكاس التعديلات فورياً في مشروعك دون نسخ يدوي متكرر:
```bash
# إنشاء روابط رمزية (Symlinks) مباشرة في مسار مشروعك:
bash install-skills.sh --link /path/to/my-unity-project
```

---

## 3. ربط بروتوكول سياق النماذج (Model Context Protocol - MCP)

بدلاً من نسخ كل المهارات الـ 35 يدوياً في نافذة الدردشة واستهلاك مئات آلاف التوكنات، يعمل السكربت `tools/skill-router.mjs` كخادم **MCP Stdio Server (JSON-RPC 2.0)** خفيف الوزن وبدون أي حزم خارجية (Zero-Dependency).

### خطوات إعداد MCP في Cursor و Windsurf و Claude Desktop:
أضف الإعداد التالي إلى ملف تكوين MCP الخاص بمحررك (مثل `~/.cursor/mcp.json` أو في إعدادات Project MCP):

```json
{
  "mcpServers": {
    "gamedev-ai-skills": {
      "command": "node",
      "args": ["tools/skill-router.mjs", "--mcp"],
      "env": {
        "GAME_ENGINE": "universal",
        "TARGET_FPS": "60"
      }
    }
  }
}
```

### كيف يستدعي النموذج الأداة ذاتياً؟
1. يكتشف النموذج توفر أداة `route_gamedev_skill` في سياقه.
2. عندما تسأل النموذج: *"كيف أصلح هبوط الإطارات في دوران الكاميرا؟"* أو عند فتح ملف `PlayerMovement.cs`.
3. يستدعي النموذج أداة الراوتر تلقائياً بحجم **2KB فقط** لتحميل مهارة الذاكرة أو الكاميرا المناسبة، مما يوفر حتى **95% من استهلاك التوكنات**.

---

## 4. استخدام راوتر المهارات عبر الطرفية (CLI On-Demand Router)

يمكنك استدعاء الراوتر يدوياً في سطر الأوامر لأي سكربت أو استعلام:

```bash
# فحص سريع لملف لمعرفة المهارة المطابقة ونسبة الثقة (Triage Mode):
node tools/skill-router.mjs "Assets/Scripts/BossAI.cs" --triage

# استخراج كود المهارة بصيغة فائقة الضغط لحقنه في موجه Terminal:
node tools/skill-router.mjs "Draw calls batching" --compact

# فحص كود شيدر:
node tools/skill-router.mjs "Shaders/WaterSurface.shader"
```

---

## 5. مصفوفة توافق النماذج المدعومة (20 Frontier Models)

تتوافق هذه الحزمة وتتكيف تلقائياً مع كافة النماذج الرائدة:

| فئة النموذج | النماذج المدعومة | التوجيه المخصص المحقون |
| :--- | :--- | :--- |
| **وكلاء الأنظمة واستخدام الكمبيوتر** | GPT-6 Astra, GPT-5.6 Sol | تفعيل أوضاع التدخل التلقائي والتعديل الصارم للملفات المتعددة |
| **هندسة الأكواد والنقاء البرمجي** | Claude Sonnet 5, Claude Opus 5 | تفكيك السباغيتي إلى State Machines وفصل المسؤوليات |
| **الوسائط المتعددة والمشاريع الضخمة** | Gemini 3 Pro, Gemini 3.1 Pro | استيعاب بنية المشروع بالكامل وتحليل خرائط الشيدرز PBR |
| **الرياضيات والفيزياء وخلو الذاكرة** | DeepSeek V4 Pro, DeepSeek V4 Flash | تحسين خوارزميات المسارات وحسابات Zero-Alloc |
| **الاستجابات اللحظية والسرعة الفائقة** | Gemini 3.8 Flash, Grok 4 Fast, Claude Haiku 4.5 | موجه Micro-DSL مضغوط لتوفير التكلفة وزمن الاستجابة |

---

## 6. التحقق من اكتمال التثبيت (Verification Checklist)

بعد التثبيت، تأكد من الآتي:
- [x] وجود ملف `AGENTS.md` في المجلد الجذر لمشروعك.
- [x] وجود مجلد `.cursor/rules/` يحتوي على ملفات القواعد بامتداد `.mdc`.
- [x] وجود ملف `.aider.conf.yml` و `CONVENTIONS.md` لجلسات Aider.
- [x] تشغيل `bash verify-skills.sh .` وظهور رسالة: `Verified all 35 skills in .`.
