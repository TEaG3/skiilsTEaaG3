import {
  Check,
  Copy,
  Download,
  FolderArchive,
  GitFork,
  Plus,
  Search,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { SKILL_FEW_SHOT_EXAMPLES } from '../data/skillExamples';
import { SKILL_CATEGORIES } from '../data/standaloneSkills';
import type {
  SkillCategoryId,
  SkillConfig,
  StandaloneFormatId,
  StandaloneSkill,
  TaskHandoffPayload,
} from '../types/skill';
import { copyTextToClipboard, downloadBlobFile, downloadTextFile } from '../utils/fileActions';
import { createProjectSkillsZipBlob } from '../utils/packageBuilder';
import {
  compileAllSkillsBundle,
  compileStandaloneSkill,
  estimateTokenCount,
} from '../utils/skillCompiler';

interface SkillsLibraryProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  onAddCustomSkill: (skill: StandaloneSkill) => void;
  onDeleteCustomSkill: (id: string) => void;
  onRemoveHardenedRule: (skillId: string, ruleIndex: number) => void;
  onHandoffToTasks: (payload: Omit<TaskHandoffPayload, 'id'>) => void;
  onHandoffToLab: (payload: Omit<TaskHandoffPayload, 'id'>) => void;
}

const FORMAT_TABS: { id: StandaloneFormatId; label: string }[] = [
  { id: 'skill-md', label: 'SKILL.md (القياسي لكل الوكلاء)' },
  { id: 'chatgpt-prompt', label: 'ChatGPT (لصق مباشر)' },
  { id: 'cursor-mdc', label: 'Cursor (.mdc)' },
  { id: 'claude-xml', label: 'Claude (XML Skill)' },
];

export function SkillsLibrary({
  config,
  allSkills,
  onAddCustomSkill,
  onDeleteCustomSkill,
  onRemoveHardenedRule,
  onHandoffToTasks,
  onHandoffToLab,
}: SkillsLibraryProps) {
  const [selectedSkillId, setSelectedSkillId] = useState(allSkills[0]?.id ?? '');
  const [activeCategory, setActiveCategory] = useState<SkillCategoryId | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [format, setFormat] = useState<StandaloneFormatId>('skill-md');
  const [copiedSingle, setCopiedSingle] = useState(false);
  const [copiedBundle, setCopiedBundle] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);

  // Custom Skill Draft State
  const [newNameAr, setNewNameAr] = useState('');
  const [newNameEn, setNewNameEn] = useState('');
  const [newCategoryId, setNewCategoryId] = useState<SkillCategoryId>('architecture');
  const [newTriggers, setNewTriggers] = useState('');
  const [newWorkflow, setNewWorkflow] = useState('');
  const [newAntiPattern, setNewAntiPattern] = useState('');

  // Keep selectedSkillId valid when custom skills are removed
  useEffect(() => {
    if (!allSkills.some((s) => s.id === selectedSkillId)) {
      setSelectedSkillId(allSkills[0]?.id ?? '');
    }
  }, [allSkills, selectedSkillId]);

  const filteredSkills = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allSkills.filter((skill) => {
      const catMatch =
        activeCategory === 'all' || (skill.categoryId ?? 'architecture') === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      return (
        skill.index.includes(q) ||
        skill.slug.toLowerCase().includes(q) ||
        skill.nameAr.toLowerCase().includes(q) ||
        skill.nameEn.toLowerCase().includes(q) ||
        skill.roleAr.toLowerCase().includes(q) ||
        skill.triggersAr.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [allSkills, activeCategory, searchQuery]);

  const selectedSkill = useMemo(
    () =>
      allSkills.find((s) => s.id === selectedSkillId) ??
      filteredSkills[0] ??
      allSkills[0],
    [allSkills, filteredSkills, selectedSkillId]
  );

  const recommendedHandoffs = useMemo(() => {
    if (!selectedSkill?.handoffNextIds?.length) return [];
    return selectedSkill.handoffNextIds
      .map((id) => allSkills.find((s) => s.id === id))
      .filter((s): s is StandaloneSkill => Boolean(s));
  }, [selectedSkill, allSkills]);

  const compiled = useMemo(
    () => compileStandaloneSkill(selectedSkill, config, format),
    [selectedSkill, config, format]
  );

  const bundleContent = useMemo(
    () => compileAllSkillsBundle(config, allSkills),
    [config, allSkills]
  );
  const tokenCount = estimateTokenCount(compiled.content);

  const handleCopySingle = async () => {
    if (await copyTextToClipboard(compiled.content)) {
      setCopiedSingle(true);
      window.setTimeout(() => setCopiedSingle(false), 1800);
    }
  };

  const handleCopyBundle = async () => {
    if (await copyTextToClipboard(bundleContent)) {
      setCopiedBundle(true);
      window.setTimeout(() => setCopiedBundle(false), 1800);
    }
  };

  const handleDownloadZip = () => {
    const zipBlob = createProjectSkillsZipBlob(config, allSkills);
    downloadBlobFile('gamedev-ai-skills-pack.zip', zipBlob);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNameAr.trim() || !newWorkflow.trim()) return;
    const nextIndex = String(allSkills.length + 1).padStart(2, '0');
    const baseSlug =
      (newNameEn.trim() || `custom-skill-${nextIndex}`)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || `custom-skill-${nextIndex}`;

    let cleanSlug = baseSlug;
    let suffix = 2;
    while (allSkills.some((s) => s.slug === cleanSlug)) {
      cleanSlug = `${baseSlug}-${suffix}`;
      suffix++;
    }

    const workflowList = newWorkflow
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    const catMeta = SKILL_CATEGORIES.find((c) => c.id === newCategoryId);

    const created: StandaloneSkill = {
      id: `custom-${Date.now()}`,
      slug: cleanSlug,
      index: nextIndex,
      categoryId: newCategoryId,
      categoryAr: catMeta?.labelAr ?? 'مهارة استوديو مخصصة',
      nameAr: newNameAr.trim(),
      nameEn: newNameEn.trim() || newNameAr.trim(),
      roleAr: 'مهارة مخصصة مضافة لمكتبة الاستوديو',
      descriptionEn: `Custom studio skill for ${newNameEn.trim() || newNameAr.trim()}`,
      triggersAr: newTriggers
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      cursorGlobs: '**/*.{cs,cpp,h,gd,ts,py,shader}',
      workflowEn: workflowList,
      workflowAr: workflowList,
      checklistEn: ['Follow custom workflow rules strictly', 'Include verification step'],
      checklistAr: ['الالتزام الكامل بتوجيهات المهارة المخصصة', 'تضمين خطوة التحقق'],
      antiPatternsEn: newAntiPattern.trim() ? [newAntiPattern.trim()] : ['Skipping verification'],
      antiPatternsAr: newAntiPattern.trim() ? [newAntiPattern.trim()] : ['تجاهل خطوة التحقق'],
      linkedModuleIds: [],
      handoffNextIds: ['skill-11-task-handoff', 'skill-35-automated-qa'],
      isCustom: true,
    };

    onAddCustomSkill(created);
    setSelectedSkillId(created.id);
    setActiveCategory('all');
    setSearchQuery('');
    setShowCreateForm(false);
    setNewNameAr('');
    setNewNameEn('');
    setNewTriggers('');
    setNewWorkflow('');
    setNewAntiPattern('');
  };

  const handleForkSelected = () => {
    setNewNameAr(`${selectedSkill.nameAr} (مخصصة)`);
    setNewNameEn(`${selectedSkill.slug}-custom`);
    setNewCategoryId(selectedSkill.categoryId ?? 'architecture');
    setNewTriggers(selectedSkill.triggersAr.join(', '));
    setNewWorkflow(selectedSkill.workflowEn.join('\n'));
    setNewAntiPattern(selectedSkill.antiPatternsEn[0] ?? '');
    setShowCreateForm(true);
  };

  const exampleText = SKILL_FEW_SHOT_EXAMPLES[selectedSkill.id];

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            حزمة المهارات الكاملة · {allSkills.length} مهارة مبرمج وفني جاهزة للتبادل والتصدير
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            مكتبة مهارات مطور الألعاب ({allSkills.length} Skills)
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            انسخ المهارة المناسبة أو وجّهها إلى منشئ المهام والمختبر، أو حمّل الحزمة الكاملة بصيغة ZIP
            (تضم .agents/skills و AGENTS.md و CLAUDE.md و .cursor/rules وملفات ChatGPT).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setShowCreateForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{showCreateForm ? 'إغلاق النموذج' : 'إضافة مهارة جديدة'}</span>
          </button>
          <button
            type="button"
            onClick={handleCopyBundle}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
          >
            {copiedBundle ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                <span>تم نسخ الحزمة</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span>نسخ الكل (.md)</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDownloadZip}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shrink-0"
          >
            <FolderArchive className="h-3.5 w-3.5" />
            <span>تنزيل حزمة المشروع (.zip)</span>
          </button>
        </div>
      </div>

      {/* Add Custom Skill Panel */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateSubmit}
          className="rounded-xl border border-blue-200 dark:border-blue-900 bg-white dark:bg-slate-900 p-6 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
              إنشاء مهارة مخصصة وإضافتها للمكتبة
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              تُحفظ تلقائياً وتُضمن في ملف الـ ZIP
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                اسم المهارة (عربي)
              </label>
              <input
                type="text"
                required
                value={newNameAr}
                onChange={(e) => setNewNameAr(e.target.value)}
                placeholder="مثال: مهارة شيدر الماء الكرتوني"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                الاسم التقني (English)
              </label>
              <input
                type="text"
                dir="ltr"
                value={newNameEn}
                onChange={(e) => setNewNameEn(e.target.value)}
                placeholder="stylized-water-shader"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono-code placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                التصنيف التخصصي
              </label>
              <select
                value={newCategoryId}
                onChange={(e) => setNewCategoryId(e.target.value as SkillCategoryId)}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
              >
                {SKILL_CATEGORIES.filter((c) => c.id !== 'all').map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.labelAr}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                كلمات التفعيل (مفصولة بفاصلة)
              </label>
              <input
                type="text"
                value={newTriggers}
                onChange={(e) => setNewTriggers(e.target.value)}
                placeholder="ماء، شيدر، انعكاس"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                قواعد العمل الإلزامية (سطر لكل قاعدة)
              </label>
              <textarea
                rows={3}
                required
                dir="auto"
                value={newWorkflow}
                onChange={(e) => setNewWorkflow(e.target.value)}
                placeholder="Use depth-based foam without screen-space SSR on mobile&#10;Offload wave vertex displacement to Vertex Shader"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100 font-mono-code placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                السلوك الممنوع (اختياري)
              </label>
              <textarea
                rows={3}
                dir="auto"
                value={newAntiPattern}
                onChange={(e) => setNewAntiPattern(e.target.value)}
                placeholder="مثال: استخدام 4 عينات Depth Texture في Fragment Shader"
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreateForm(false)}
              className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="rounded-lg bg-slate-900 dark:bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-800"
            >
              حفظ وإضافة المهارة
            </button>
          </div>
        </form>
      )}

      {/* Search & Category Discipline Filter */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في 35 مهارة (مثال: Shader, Netcode, IK, Blender, Memory)..."
              className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 pr-9 pl-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:bg-white dark:focus:bg-slate-950 focus:outline-none"
            />
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            المعروض: {filteredSkills.length} من {allSkills.length} مهارة
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SKILL_CATEGORIES.map((cat) => {
            const count =
              cat.id === 'all'
                ? allSkills.length
                : allSkills.filter((s) => (s.categoryId ?? 'architecture') === cat.id).length;
            const active = activeCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 tabular-nums ${
                  active
                    ? 'bg-slate-900 dark:bg-blue-700 text-white'
                    : 'bg-slate-100 dark:bg-slate-950 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                {cat.labelAr} ({count})
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Skills Selector */}
        <aside className="max-h-[720px] overflow-y-auto space-y-2 lg:col-span-4 pl-1">
          {filteredSkills.length === 0 ? (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 text-center text-xs text-slate-500 dark:text-slate-400">
              لا توجد مهارة مطابقة للبحث الحالي.
            </div>
          ) : (
            filteredSkills.map((skill) => {
              const active = skill.id === selectedSkill.id;
              return (
                <div
                  key={skill.id}
                  className={`flex items-start justify-between gap-2 rounded-xl border p-3.5 transition-colors ${
                    active
                      ? 'border-blue-700 dark:border-blue-500 bg-blue-50/60 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setSelectedSkillId(skill.id)}
                    className="flex flex-1 flex-col items-start text-right"
                  >
                    <div className="flex w-full items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-code font-semibold tabular-nums">
                        {skill.index} · {skill.categoryAr ?? 'تطوير'}
                      </span>
                      <span className="font-mono-code text-[11px]" dir="ltr">
                        {skill.slug}
                      </span>
                    </div>
                    <span className="mt-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {skill.nameAr}
                    </span>
                    <span className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                      {skill.roleAr}
                    </span>
                  </button>
                  {skill.isCustom && (
                    <button
                      type="button"
                      onClick={() => onDeleteCustomSkill(skill.id)}
                      aria-label="حذف المهارة المخصصة"
                      className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 hover:text-rose-700 dark:hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              );
            })
          )}
        </aside>

        {/* Active Skill Preview & Exporter */}
        <div className="space-y-4 lg:col-span-8">
          <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-5">
            <div className="flex flex-col gap-3 border-b border-slate-100 dark:border-slate-800 pb-4 sm:flex-row sm:items-start sm:justify-between">
              <div className="space-y-1">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  مهارة {selectedSkill.index} · {selectedSkill.categoryAr ?? 'تطوير الألعاب'} · متى
                  تُستخدم:{' '}
                  {selectedSkill.triggersAr.length > 0
                    ? selectedSkill.triggersAr.join(' · ')
                    : 'عام'}
                </p>
                <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                  {selectedSkill.nameAr}
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {selectedSkill.roleAr}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleForkSelected}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <GitFork className="h-3.5 w-3.5" />
                  <span>تخصيص نسخة</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadTextFile(compiled.filename, compiled.content)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>تنزيل</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopySingle}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 dark:bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 dark:hover:bg-blue-800 whitespace-nowrap shrink-0"
                >
                  {copiedSingle ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>نسخ المهارة</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Format Segmented Control */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-950 dark:border dark:border-slate-800 p-1">
                {FORMAT_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFormat(tab.id)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      format === tab.id
                        ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                {compiled.filename} · ~{tokenCount} توكن
              </span>
            </div>

            {/* Compiled Output */}
            <pre
              dir="ltr"
              className="max-h-[420px] overflow-auto rounded-lg bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 p-4 text-xs leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
            >
              {compiled.content}
            </pre>

            {/* Recommended Handoff Chain */}
            {recommendedHandoffs.length > 0 && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2.5">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  المهارات المقترحة للتسليم والتكامل بعد هذه المهارة (Task Handoff Chain)
                </p>
                <div className="flex flex-wrap items-center gap-2">
                  {recommendedHandoffs.map((next) => (
                    <button
                      key={next.id}
                      type="button"
                      onClick={() => {
                        setActiveCategory('all');
                        setSelectedSkillId(next.id);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:border-blue-600 dark:hover:border-blue-400"
                    >
                      <span className="font-mono-code tabular-nums text-blue-700 dark:text-blue-400">
                        {next.index}
                      </span>
                      <span>{next.nameAr}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Golden Few-Shot Example */}
            {exampleText && (
              <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-4 space-y-2">
                <p className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  المثال المرجعي المضمّن (Golden Good vs Bad Example)
                </p>
                <pre
                  dir="ltr"
                  className="text-[11px] leading-relaxed text-slate-700 dark:text-slate-300 font-mono-code whitespace-pre-wrap"
                >
                  {exampleText}
                </pre>
              </div>
            )}

            {/* Skill Checklist & Anti-Patterns */}
            <div className="grid grid-cols-1 gap-5 pt-2 md:grid-cols-2">
              <div className="space-y-2">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100">
                  ما تضمنه هذه المهارة
                </h3>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {selectedSkill.checklistAr.map((item, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 px-3 py-2"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-bold text-rose-900 dark:text-rose-300">
                  الأخطاء التي تمنعها تلقائياً
                </h3>
                <ul className="space-y-1.5 text-xs text-rose-900 dark:text-rose-300">
                  {selectedSkill.antiPatternsAr.map((item, idx) => (
                    <li
                      key={idx}
                      className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/30 px-3 py-2"
                    >
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {(config.perSkillHardening[selectedSkill.id]?.length ?? 0) > 0 && (
              <div className="rounded-lg border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-4 space-y-2">
                <p className="text-xs font-bold text-blue-900 dark:text-blue-200">
                  قواعد التقسية المكتسبة لهذه المهارة ({config.perSkillHardening[selectedSkill.id].length})
                </p>
                <div className="space-y-1.5">
                  {config.perSkillHardening[selectedSkill.id].map((rule, rIdx) => (
                    <div
                      key={rIdx}
                      className="flex items-center justify-between gap-2 rounded-md border border-blue-200 dark:border-blue-900/50 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                    >
                      <span dir="ltr" className="font-mono-code text-slate-800 dark:text-slate-200">
                        {rule}
                      </span>
                      <button
                        type="button"
                        onClick={() => onRemoveHardenedRule(selectedSkill.id, rIdx)}
                        className="text-rose-700 dark:text-rose-400 hover:underline whitespace-nowrap shrink-0"
                      >
                        حذف
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Direct Handoff Actions */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 dark:border-slate-800 pt-4 text-xs text-slate-600 dark:text-slate-400">
              <span>تفعيل هذه المهارة مباشرة في سير العمل أو الفحص:</span>
              <div className="flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    onHandoffToTasks({
                      skillId: selectedSkill.id,
                      contextText: [
                        `// Active Skill ${selectedSkill.index}: ${selectedSkill.nameEn}`,
                        `// Focus: ${selectedSkill.roleAr}`,
                        exampleText ? `\n${exampleText}` : `// Describe your system, script, or bottleneck below:`,
                      ].join('\n'),
                      sourceLabelAr: `من المكتبة: ${selectedSkill.index}. ${selectedSkill.nameAr}`,
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 font-semibold text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  <Wand2 className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" />
                  <span>فتح في منشئ المهام</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    onHandoffToLab({
                      skillId: selectedSkill.id,
                      sourceLabelAr: `من المكتبة: ${selectedSkill.index}. ${selectedSkill.nameAr}`,
                    })
                  }
                  className="font-semibold text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  اختبار في مختبر الفحص
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
