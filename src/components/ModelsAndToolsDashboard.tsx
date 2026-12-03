import {
  Bot,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Cpu,
  Download,
  FolderArchive,
  Layers,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
  Wrench,
  Zap,
} from 'lucide-react';
import { useState } from 'react';
import { FRONTIER_MODELS } from '../data/frontierModels';
import type { SkillConfig, StandaloneSkill } from '../types/skill';
import { copyTextToClipboard, downloadBlobFile } from '../utils/fileActions';
import { createProjectSkillsZipBlob } from '../utils/packageBuilder';

interface ModelsAndToolsDashboardProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  selectedModel: string;
  onSelectModel: (model: string) => void;
}

type InstallTab = 'terminal' | 'model-call' | 'manual';

export function ModelsAndToolsDashboard({
  config,
  allSkills,
  selectedModel,
  onSelectModel,
}: ModelsAndToolsDashboardProps) {
  const [activeInstallTab, setActiveInstallTab] = useState<InstallTab>('terminal');
  const [activeOs, setActiveOs] = useState<'gitbash' | 'powershell' | 'macos' | 'linux'>('gitbash');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const downloadZipPack = () => {
    const zipBlob = createProjectSkillsZipBlob(config, allSkills);
    downloadBlobFile('gamedev-ai-skills-pack.zip', zipBlob);
  };

  const copySnippet = async (key: string, text: string) => {
    if (await copyTextToClipboard(text)) {
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  // Commands and scripts for Terminal / Git Bash / PowerShell / macOS / Linux
  const gitBashCmd = `# 1. فك ضغط الحزمة في مجلد مشروع اللعبة الخاص بك
unzip -q gamedev-ai-skills-pack.zip -d ./my-game/
cd ./my-game/

# 2. تشغيل سكربت التثبيت التلقائي عبر Git Bash
bash install-skills.sh .

# 3. التحقق من سلامة جميع المهارات والملفات الـ 35
bash verify-skills.sh .`;

  const powerShellCmd = `# 1. فك ضغط الحزمة في Windows
Expand-Archive -Path "gamedev-ai-skills-pack.zip" -DestinationPath "./my-game"
Set-Location "./my-game"

# 2. تنفيذ سكربت PowerShell لتثبيت ملفات المهارات وقواعد IDE
.\\install-skills.ps1 -TargetDir "."`;

  const macOsCmd = `# 1. فك ضغط الحزمة عبر Terminal / Zsh في macOS
unzip -q gamedev-ai-skills-pack.zip -d ~/MyGameProject/
cd ~/MyGameProject/

# 2. تشغيل سكربت التثبيت في نظام macOS (يدعم معالجات Apple Silicon M1-M4 و Intel)
bash install-skills.sh .

# 3. التحقق من اكتمال التثبيت
bash verify-skills.sh .`;

  const linuxCmd = `# 1. فك الضغط عبر Linux Terminal (Ubuntu / Debian / Arch / Fedora / WSL)
unzip -q gamedev-ai-skills-pack.zip -d ~/game-dev/
cd ~/game-dev/

# 2. منح صلاحيات التنفيذ والتثبيت
chmod +x install-skills.sh verify-skills.sh
./install-skills.sh .

# 3. فحص ومطابقة الـ Checksums
./verify-skills.sh .`;

  const terminalCliRouterCmd = `# تشغيل راوتر المهارات الذكي من الطرفية مباشرة (بدون استهلاك توكنات إضافية)
# فحص وتحديد المهارة المناسبة لملف C# أو GDScript:
node tools/skill-router.mjs "Assets/Scripts/PlayerMovement.cs" --triage

# استخراج كود المهارة المضغوط لحقنه في سطر الأوامر:
node tools/skill-router.mjs "URP DrawCall Issue" --compact`;

  // MCP JSON-RPC configuration for Inside the Model / IDE
  const mcpConfigJson = `{
  "mcpServers": {
    "gamedev-ai-skills": {
      "command": "node",
      "args": ["tools/skill-router.mjs", "--mcp"],
      "env": {
        "GAME_ENGINE": "${config.engine}",
        "TARGET_FPS": "${config.targetFps}"
      }
    }
  }
}`;

  const promptCallDirective = `[SKILL_INVOCATION_PROTOCOL]
عندما يسأل المطور عن كود أو مشكلة أداء، استدعِ مهارة هندسة الألعاب المتخصصة المناسبة عبر:
- أمر التوجيه التلقائي: route_gamedev_skill("queryOrPath")
- أو الكود الصريح: [LOAD_SKILL: skill-slug]
القواعد الصارمة: ممنوع حجز GC Alloc في دوال Update/Tick، وممنوع إعادة كتابة الملفات كاملة (Diff-First Only).`;

  const currentModelInfo =
    FRONTIER_MODELS.find((m) => m.id === selectedModel) ?? FRONTIER_MODELS[0];

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <Cpu className="h-7 w-7 text-indigo-600 dark:text-indigo-400" />
            <span>لوحة النماذج وتثبيت الأدوات (Models & Installation Hub)</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            تثبيت مهارات هندسة الألعاب على جميع النماذج الرائدة الـ 20 عبر الطرفية (Terminal / Git Bash)، بروتوكول MCP، أو الإضافة اليدوية.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={downloadZipPack}
            className="flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition-all"
          >
            <FolderArchive className="h-4 w-4" />
            <span>تحميل الحزمة الكاملة (.ZIP)</span>
          </button>
        </div>
      </div>

      {/* 3-Way Installation Methods */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-6 shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 dark:border-slate-800 pb-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Terminal className="h-5 w-5 text-blue-600" />
              <span>طرق تثبيت واستدعاء الأدوات على نماذج الذكاء الاصطناعي</span>
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              اختر الطريقة الأنسب لبيئة عملك: الطرفية التلقائية، الاستدعاء الذاتي من داخل النموذج (MCP)، أو الإضافة اليدوية.
            </p>
          </div>

          <div className="flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            <button
              type="button"
              onClick={() => setActiveInstallTab('terminal')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                activeInstallTab === 'terminal'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              1. الطرفية و Git Bash
            </button>
            <button
              type="button"
              onClick={() => setActiveInstallTab('model-call')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                activeInstallTab === 'model-call'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              2. استدعاء من داخل النموذج (MCP)
            </button>
            <button
              type="button"
              onClick={() => setActiveInstallTab('manual')}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-all ${
                activeInstallTab === 'manual'
                  ? 'bg-white dark:bg-slate-900 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              3. الإضافة اليدوية (Custom Instructions)
            </button>
          </div>
        </div>

        {/* Tab 1: Terminal & Git Bash */}
        {activeInstallTab === 'terminal' && (
          <div className="space-y-5 animate-fade-in">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-3">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                اختر نظام التشغيل والطرفية الخاصة بك:
              </span>
              <div className="flex flex-wrap gap-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
                <button
                  type="button"
                  onClick={() => setActiveOs('gitbash')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                    activeOs === 'gitbash'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Git Bash (Windows)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOs('powershell')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                    activeOs === 'powershell'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  PowerShell (Windows)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOs('macos')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                    activeOs === 'macos'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Terminal / Zsh (macOS)
                </button>
                <button
                  type="button"
                  onClick={() => setActiveOs('linux')}
                  className={`rounded-lg px-3 py-1 text-xs font-semibold transition-all ${
                    activeOs === 'linux'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  Linux / WSL (Ubuntu/Debian)
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  {activeOs === 'gitbash' && 'أوامر التثبيت المباشرة عبر Git Bash (Windows 10/11)'}
                  {activeOs === 'powershell' && 'أوامر التثبيت الأصلية عبر PowerShell (Windows Native)'}
                  {activeOs === 'macos' && 'أوامر التثبيت عبر Terminal / Zsh (macOS M1-M4 & Intel)'}
                  {activeOs === 'linux' && 'أوامر التثبيت عبر Linux Bash / WSL (Ubuntu, Arch, Debian)'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const text =
                      activeOs === 'gitbash'
                        ? gitBashCmd
                        : activeOs === 'powershell'
                          ? powerShellCmd
                          : activeOs === 'macos'
                            ? macOsCmd
                            : linuxCmd;
                    copySnippet(`install-${activeOs}`, text);
                  }}
                  className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {copiedKey === `install-${activeOs}` ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedKey === `install-${activeOs}` ? 'تم النسخ إلى الحافظة' : 'نسخ الأوامر كاملة'}
                  </span>
                </button>
              </div>

              <pre className="rounded-xl bg-slate-950 p-4 font-mono text-xs text-emerald-400 overflow-x-auto whitespace-pre-wrap leading-relaxed border border-slate-800">
                {activeOs === 'gitbash' && gitBashCmd}
                {activeOs === 'powershell' && powerShellCmd}
                {activeOs === 'macos' && macOsCmd}
                {activeOs === 'linux' && linuxCmd}
              </pre>
            </div>

            <div className="space-y-3 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  تشغيل راوتر المهارات الذكي من الطرفية (CLI Router on Demand)
                </span>
                <button
                  type="button"
                  onClick={() => copySnippet('cli-router', terminalCliRouterCmd)}
                  className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                >
                  {copiedKey === 'cli-router' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copiedKey === 'cli-router' ? 'تم النسخ' : 'نسخ الأوامر'}</span>
                </button>
              </div>
              <pre className="rounded-xl bg-slate-950 p-4 font-mono text-xs text-amber-300 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                {terminalCliRouterCmd}
              </pre>
              <p className="text-xs text-slate-500">
                يقوم الراوتر بفحص محتوى السكربت أو نوع العطل وتحميل الـ SKILL.md المطابق فقط دون إهدار آلاف التوكنات.
              </p>
            </div>
          </div>
        )}

        {/* Tab 2: Inside the Model / MCP */}
        {activeInstallTab === 'model-call' && (
          <div className="space-y-5 animate-fade-in">
            <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-4">
              <h3 className="text-sm font-bold text-blue-900 dark:text-blue-200 flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-blue-600" />
                <span>كيف يستدعي النموذج المهارة من الداخل تلقائياً؟</span>
              </h3>
              <p className="text-xs text-slate-700 dark:text-slate-300 mt-1 leading-relaxed">
                بدلاً من نسخ كل المهارات الـ 35 يدوياً في نافذة الدردشة، يتم ربط بيئة التطوير (Cursor / Windsurf / Claude Code / VS Code) عبر خادم MCP المدمج (<code className="font-mono bg-blue-100 dark:bg-blue-900/60 px-1.5 py-0.5 rounded">tools/skill-router.mjs --mcp</code>). يرى النموذج أداة تدعى <code className="font-mono bg-blue-100 dark:bg-blue-900/60 px-1.5 py-0.5 rounded">route_gamedev_skill</code> فيقوم باستدعائها ذاتياً كلما سألته عن كود أو ريندر أو شيدر!
              </p>
            </div>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    إعدادات MCP في Cursor و Windsurf و Claude Desktop
                  </span>
                  <button
                    type="button"
                    onClick={() => copySnippet('mcp-config', mcpConfigJson)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {copiedKey === 'mcp-config' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'mcp-config' ? 'تم النسخ' : 'نسخ ملف .mcp/gamedev-skills.json'}</span>
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 p-4 font-mono text-xs text-amber-300 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {mcpConfigJson}
                </pre>
              </div>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    بروتوكول التوجيه داخل المحادثة (Prompt-Level Directive)
                  </span>
                  <button
                    type="button"
                    onClick={() => copySnippet('prompt-directive', promptCallDirective)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
                  >
                    {copiedKey === 'prompt-directive' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copiedKey === 'prompt-directive' ? 'تم النسخ' : 'نسخ الموجه'}</span>
                  </button>
                </div>
                <pre className="rounded-xl bg-slate-950 p-4 font-mono text-xs text-sky-300 overflow-x-auto whitespace-pre-wrap leading-relaxed">
                  {promptCallDirective}
                </pre>
              </div>
            </div>
          </div>
        )}

        {/* Tab 3: Manual Setup */}
        {activeInstallTab === 'manual' && (
          <div className="space-y-4 animate-fade-in">
            <p className="text-xs text-slate-600 dark:text-slate-400">
              إذا كنت تفضل الإضافة اليدوية المباشرة بدون أدوات سطر أوامر، اتبع الخطوات المخصصة لكل منصة:
            </p>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Bot className="h-4 w-4 text-emerald-600" />
                  <span>ChatGPT (OpenAI)</span>
                </h4>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <li>افتح Customize ChatGPT من إعدادات حسابك.</li>
                  <li>انسخ Box 1 و Box 2 من تبويب «التصدير والـ ZIP».</li>
                  <li>أو ارفع ملف instructions.md في Custom GPT.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Code2 className="h-4 w-4 text-amber-600" />
                  <span>Claude (Anthropic)</span>
                </h4>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <li>احفظ ملف CLAUDE.md في المجلد الجذر لمشروعك.</li>
                  <li>يتعرف Claude Code CLI على الملف فورياً.</li>
                  <li>في Claude.ai: ارفع CLAUDE.md في Project Knowledge.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Sparkles className="h-4 w-4 text-blue-600" />
                  <span>Google Gemini (AI Studio)</span>
                </h4>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <li>احفظ ملف GEMINI.md في المجلد الجذر للمشروع.</li>
                  <li>أو الصق محتوى GEMINI.md في System Instructions في Google AI Studio.</li>
                  <li>استفد من نافذة الـ 2M Token لتحليل المشروع بالكامل.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Zap className="h-4 w-4 text-indigo-600" />
                  <span>Cursor & Windsurf IDE</span>
                </h4>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <li>ضع AGENTS.md في المجلد الجذر للمشروع.</li>
                  <li>ضع .cursorrules أو .windsurfrules في الجذر.</li>
                  <li>سيعمل كمدير هندسة يراقب تعديلات الكود تلقائياً.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-rose-600" />
                  <span>GitHub Copilot & Cline</span>
                </h4>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <li>ضع .github/copilot-instructions.md في المشروع.</li>
                  <li>ضع .clinerules لوكيل Cline / Roo Code.</li>
                  <li>يفرض الامتثال لميزانية الإطارات أثناء التوليد.</li>
                </ol>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <h4 className="text-xs font-bold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <Wrench className="h-4 w-4 text-cyan-600" />
                  <span>Ollama & Local / DeepSeek</span>
                </h4>
                <ol className="list-decimal list-inside text-xs text-slate-600 dark:text-slate-400 space-y-1">
                  <li>استخدم ملف prompts/system-prompt-reasoning.txt.</li>
                  <li>أو استخدم micro-dsl.txt للنماذج الخفيفة والصغيرة.</li>
                  <li>يمنع استهلاك الذاكرة بدون أمثلة زائدة.</li>
                </ol>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Models Grid & Active Selection */}
      <div className="space-y-4">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="h-5 w-5 text-blue-600" />
              <span>قائمة النماذج الـ 20 الرائدة وخصائصها الفنية</span>
            </h2>
            <p className="text-xs text-slate-500">
              اختر النموذج لتخصيص التعليمات المحقونة، ميزانية التوكنات، وضوابط التوليد فورياً.
            </p>
          </div>

          <div className="flex items-center gap-2 rounded-xl bg-slate-100 dark:bg-slate-800 px-3.5 py-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span>النموذج النشط حالياً:</span>
            <span className="text-blue-600 dark:text-blue-400 font-bold">{currentModelInfo.name}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {FRONTIER_MODELS.map((m) => {
            const isSelected = selectedModel === m.id;
            return (
              <div
                key={m.id}
                className={`flex flex-col justify-between rounded-2xl border p-5 transition-all shadow-sm ${
                  isSelected
                    ? 'border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 ring-1 ring-blue-600'
                    : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{m.name}</span>
                    <span className="text-[10px] rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 px-2 py-0.5 font-medium">
                      {m.contextWindow}
                    </span>
                  </div>
                  <span className="inline-block text-[11px] font-semibold text-blue-600 dark:text-blue-400">
                    {m.category}
                  </span>
                  <p className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                    {m.strengthAr}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
                    {m.bestUseAr}
                  </p>
                </div>

                <div className="pt-4 mt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-[11px] text-slate-500">
                    <span>السرعة: {m.speed}</span>
                    <span>·</span>
                    <span>التكلفة: {m.costScore}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectModel(m.id)}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold shadow-sm transition-all ${
                      isSelected
                        ? 'bg-blue-600 text-white'
                        : 'bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{isSelected ? 'مفعل' : 'تفعيل'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
