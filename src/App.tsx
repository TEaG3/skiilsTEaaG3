import {
  BookOpen,
  Check,
  Compass,
  Copy,
  Cpu,
  FileCode2,
  FlaskConical,
  Gamepad2,
  Gauge,
  GitBranch,
  Globe,
  Moon,
  SlidersHorizontal,
  Sun,
  Wand2,
} from 'lucide-react';
import { useState } from 'react';
import { AlgorithmsCompatibilityView } from './components/AlgorithmsCompatibilityView';
import { AiRoutingIntelligence } from './components/AiRoutingIntelligence';
import { ChatGptLab } from './components/ChatGptLab';
import { CommunityTemplatesHub } from './components/CommunityTemplatesHub';
import { DependencyPipelineEditor } from './components/DependencyPipelineEditor';
import { InteractiveGamePlayground } from './components/InteractiveGamePlayground';
import { ModelsAndToolsDashboard } from './components/ModelsAndToolsDashboard';
import { MultiAiExporter } from './components/MultiAiExporter';
import { PerformanceBenchmarkReporter } from './components/PerformanceBenchmarkReporter';
import { RenderBudgetCalculator } from './components/RenderBudgetCalculator';
import { RulebookInspector } from './components/RulebookInspector';
import { SkillConfigurator } from './components/SkillConfigurator';
import { SkillsLibrary } from './components/SkillsLibrary';
import { TaskLauncher } from './components/TaskLauncher';
import { SKILL_MODULES } from './data/skillModules';
import { type ActiveTab, useSkillWorkspace } from './hooks/useSkillWorkspace';
import { copyTextToClipboard } from './utils/fileActions';

const NAV_ITEMS: { id: ActiveTab; label: string; icon: typeof SlidersHorizontal }[] = [
  { id: 'playground', label: 'صانع الألعاب والعوالم', icon: Gamepad2 },
  { id: 'library', label: 'مكتبة المهارات', icon: BookOpen },
  { id: 'tasks', label: 'منشئ المهام', icon: Wand2 },
  { id: 'pipelines', label: 'سلاسل العمل (DAG)', icon: GitBranch },
  { id: 'benchmark', label: 'مقارنة الأداء', icon: Gauge },
  { id: 'community', label: 'قوالب المجتمع', icon: Globe },
  { id: 'routing', label: 'ذكاء التوجيه', icon: Compass },
  { id: 'models', label: 'النماذج والتثبيت', icon: Cpu },
  { id: 'config', label: 'تخصيص والقواعد', icon: SlidersHorizontal },
  { id: 'export', label: 'التصدير والـ ZIP', icon: FileCode2 },
  { id: 'lab', label: 'فحص وتدقيق النماذج', icon: FlaskConical },
];

export default function App() {
  const {
    activeTab,
    setActiveTab,
    configSubView,
    setConfigSubView,
    theme,
    toggleTheme,
    config,
    setConfig,
    resetConfig,
    allSkills,
    addCustomSkill,
    deleteCustomSkill,
    toggleModule,
    hardenSkillRules,
    removeHardenedSkillRule,
    chatGptSkill,
    tokenEstimate,
    tokenSavingsPct,
    activeRuleCount,
    handoffPayload,
    handoffToTasks,
    handoffToLab,
    selectedModel,
    setSelectedModel,
  } = useSkillWorkspace();

  const [copiedQuick, setCopiedQuick] = useState(false);

  const handleCopyForChatGpt = async () => {
    if (await copyTextToClipboard(chatGptSkill)) {
      setCopiedQuick(true);
      window.setTimeout(() => setCopiedQuick(false), 1800);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Top Bar Contract: Single row, 3 zones */}
      <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveTab('library')}
            className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            GameDev Skill Forge
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
            {NAV_ITEMS.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'text-blue-700 dark:text-blue-400 underline underline-offset-8 decoration-2'
                      : 'hover:text-slate-900 dark:hover:text-white hover:underline hover:underline-offset-8'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={handleCopyForChatGpt}
              className="inline-flex items-center gap-2 rounded-lg bg-slate-900 dark:bg-blue-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
            >
              {copiedQuick ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span>تم النسخ لـ ChatGPT</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>نسخ المهارة لـ ChatGPT</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Nav Strip */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-2 md:hidden">
        <div className="flex items-center gap-1 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-slate-900 dark:bg-blue-700 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Workspace */}
      <div className="mx-auto flex max-w-[1440px] flex-col gap-8 px-4 py-8 sm:px-6 lg:flex-row">
        {/* Sidebar */}
        <aside className="w-full shrink-0 space-y-6 lg:w-[260px]">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-2 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-right text-xs font-semibold transition-colors ${
                    active
                      ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-800 dark:text-blue-300'
                      : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3">
            <h2 className="text-xs font-bold text-slate-900 dark:text-slate-100">
              ملخص المهارة المولّدة
            </h2>
            <dl className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">المحرك</dt>
                <dd
                  className="font-semibold text-slate-900 dark:text-slate-100 font-mono-code"
                  dir="ltr"
                >
                  {config.engine}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">عدد المهارات</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {allSkills.length} مهارة
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">المحاور المفعلة</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {config.enabledModuleIds.length} / {SKILL_MODULES.length}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">إجمالي القواعد</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {activeRuleCount} قاعدة
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">ميزانية الإطار</dt>
                <dd
                  className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums"
                  dir="ltr"
                >
                  {config.targetFps} FPS (
                  {config.targetFps === 120
                    ? '8.33ms'
                    : config.targetFps === 60
                      ? '16.67ms'
                      : '33.33ms'}
                  )
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">سقف Draw Calls</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  {config.drawCallBudget}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2">
                <dt className="text-slate-500 dark:text-slate-400">الحجم التقديري</dt>
                <dd className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                  ~{tokenEstimate} توكن{tokenSavingsPct > 0 ? ` (وفر ${tokenSavingsPct}%)` : ''}
                </dd>
              </div>
            </dl>
          </div>

          <button
            type="button"
            onClick={toggleTheme}
            className="flex w-full items-center justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-4 py-3 text-xs font-semibold text-slate-800 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <span>{theme === 'light' ? 'تفعيل الوضع الداكن' : 'تفعيل الوضع الفاتح'}</span>
            {theme === 'light' ? (
              <Moon className="h-4 w-4 text-slate-600" />
            ) : (
              <Sun className="h-4 w-4 text-amber-400" />
            )}
          </button>
        </aside>

        {/* Active Viewport */}
        <main className="min-w-0 flex-1">
          {activeTab === 'library' && (
            <SkillsLibrary
              config={config}
              allSkills={allSkills}
              onAddCustomSkill={addCustomSkill}
              onDeleteCustomSkill={deleteCustomSkill}
              onRemoveHardenedRule={removeHardenedSkillRule}
              onHandoffToTasks={handoffToTasks}
              onHandoffToLab={handoffToLab}
            />
          )}

          {activeTab === 'tasks' && (
            <TaskLauncher
              config={config}
              allSkills={allSkills}
              handoffPayload={handoffPayload}
              onHandoffToLab={handoffToLab}
              onHardenSkill={hardenSkillRules}
            />
          )}

          {activeTab === 'config' && (
            <div className="space-y-6">
              <div className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1">
                <button
                  type="button"
                  onClick={() => setConfigSubView('settings')}
                  className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    configSubView === 'settings'
                      ? 'bg-slate-900 dark:bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  إعدادات المهارة والميزانية
                </button>
                <button
                  type="button"
                  onClick={() => setConfigSubView('rules')}
                  className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    configSubView === 'rules'
                      ? 'bg-slate-900 dark:bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  مرجع القواعد الـ 10
                </button>
                <button
                  type="button"
                  onClick={() => setConfigSubView('algorithms')}
                  className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    configSubView === 'algorithms'
                      ? 'bg-slate-900 dark:bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  الخوارزميات والتوافق
                </button>
                <button
                  type="button"
                  onClick={() => setConfigSubView('calculator')}
                  className={`rounded-md px-4 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                    configSubView === 'calculator'
                      ? 'bg-slate-900 dark:bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  حاسبة الريندر و LOD
                </button>
              </div>

              {configSubView === 'settings' && (
                <SkillConfigurator
                  config={config}
                  allSkills={allSkills}
                  onChange={setConfig}
                  onRemoveHardenedRule={removeHardenedSkillRule}
                  onReset={resetConfig}
                  onGoToExport={() => setActiveTab('export')}
                  onGoToLab={() => setActiveTab('lab')}
                />
              )}

              {configSubView === 'rules' && (
                <RulebookInspector
                  enabledModuleIds={config.enabledModuleIds}
                  onToggleModule={toggleModule}
                />
              )}

              {configSubView === 'algorithms' && <AlgorithmsCompatibilityView />}

              {configSubView === 'calculator' && (
                <RenderBudgetCalculator
                  config={config}
                  onApplyBudget={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
                />
              )}
            </div>
          )}

          {activeTab === 'playground' && (
            <InteractiveGamePlayground
              config={config}
              onNavigateToTasks={() => setActiveTab('tasks')}
            />
          )}

          {activeTab === 'routing' && (
            <AiRoutingIntelligence
              config={config}
              allSkills={allSkills}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
              onHandoffToTasks={handoffToTasks}
            />
          )}

          {activeTab === 'models' && (
            <ModelsAndToolsDashboard
              config={config}
              allSkills={allSkills}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
            />
          )}

          {activeTab === 'pipelines' && (
            <DependencyPipelineEditor
              config={config}
              allSkills={allSkills}
              onHandoffToTasks={handoffToTasks}
            />
          )}

          {activeTab === 'community' && (
            <CommunityTemplatesHub
              config={config}
              allSkills={allSkills}
              onAddCustomSkill={addCustomSkill}
              onHandoffToTasks={handoffToTasks}
            />
          )}

          {activeTab === 'benchmark' && (
            <PerformanceBenchmarkReporter
              config={config}
              allSkills={allSkills}
              selectedModel={selectedModel}
              onNavigateToTasks={() => setActiveTab('tasks')}
              onNavigateToConfig={() => setActiveTab('config')}
            />
          )}

          {activeTab === 'export' && (
            <MultiAiExporter
              config={config}
              allSkills={allSkills}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
              onStartChatGptLab={() => setActiveTab('lab')}
              onHandoffToTasks={handoffToTasks}
            />
          )}

          {activeTab === 'lab' && (
            <ChatGptLab
              config={config}
              allSkills={allSkills}
              handoffPayload={handoffPayload}
              onHardenSkill={hardenSkillRules}
              onUpdateConfig={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
              onHandoffToTasks={handoffToTasks}
              onGoToExport={() => setActiveTab('export')}
              selectedModel={selectedModel}
              onSelectModel={setSelectedModel}
            />
          )}
        </main>
      </div>
    </div>
  );
}
