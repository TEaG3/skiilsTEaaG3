import { BookOpen, Check, Download, Globe, Plus, Search, Sparkles, Wand2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { SkillConfig, StandaloneSkill } from '../types/skill';

interface CommunityTemplatesHubProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  onAddCustomSkill: (skill: StandaloneSkill) => void;
  onHandoffToTasks: (payload: { contextText?: string; skillId?: string; sourceLabelAr?: string }) => void;
}

interface CommunityTemplateItem {
  id: string;
  slug: string;
  index: string;
  categoryAr: string;
  nameAr: string;
  nameEn: string;
  author: string;
  downloadsCount: number;
  descriptionEn: string;
  workflowEn: string[];
  workflowAr: string[];
  checklistEn: string[];
  checklistAr: string[];
  antiPatternsEn: string[];
  antiPatternsAr: string[];
}

const COMMUNITY_TEMPLATES: CommunityTemplateItem[] = [
  {
    id: 'comm-01-procedural-dungeon',
    slug: 'procedural-dungeon-generator',
    index: '34',
    categoryAr: 'هندسة الألعاب وعوالم اللعب',
    nameAr: 'مولد الزنزانات الإجرائي (Procedural Dungeon Generator)',
    nameEn: 'Procedural Dungeon Generator & BSP Tree',
    author: 'Aria_Dev_Studio',
    downloadsCount: 1420,
    descriptionEn: 'Deterministic Binary Space Partitioning (BSP) dungeon generation with room connection and navmesh baking.',
    workflowEn: [
      'Define random seed and min room size bounds.',
      'Recursively partition BSP tree leaves and spawn rooms.',
      'Connect sibling rooms with L-shaped corridors.',
      'Bake NavMesh and place spawn markers.',
    ],
    workflowAr: [
      'تحديد البذرة العشوائية (Seed) وأصغر حدود للغرف.',
      'تقسيم شفرة الفضاء الثنائي (BSP) متوافقاً مع حجم الخريطة.',
      'ربط الغرف المتجاورة بممرات تعامديّة (L-shaped).',
      'خبز شبكة التنقل (NavMesh) وتوزيع نقاط الظهور.',
    ],
    checklistEn: ['Deterministic seed?', 'No overlapping rooms?', 'Connected graph?', 'NavMesh baked?'],
    checklistAr: ['هل البذرة حتمية وثابتة؟', 'هل تمنع تداخل الغرف؟', 'هل الرسم البياني للممرات متصل تماماً؟', 'هل تم خبز NavMesh بنجاح؟'],
    antiPatternsEn: ['Hardcoding room coordinates', 'Infinite recursion in BSP splitter'],
    antiPatternsAr: ['ترميز إحداثيات الغرف يدوياً', 'الاستدعاء الذاتي اللانهائي في مقسم BSP'],
  },
  {
    id: 'comm-02-raymarching-sdf',
    slug: 'raymarching-sdf-water',
    index: '35',
    categoryAr: 'الرسوم والشيدرز المتقدمة',
    nameAr: 'شيدر ماء Volumetric Raymarching & SDF',
    nameEn: 'Volumetric Raymarching Water SDF Shader',
    author: 'VFX_Wizard_99',
    downloadsCount: 2310,
    descriptionEn: 'High-performance raymarching signed distance field (SDF) water shader with subsurface scattering and foam.',
    workflowEn: [
      'Setup raymarching loop in fragment shader with step limit.',
      'Evaluate distance function for water surface and obstacles.',
      'Compute normal via gradient approximation.',
      'Add foam and subsurface scattering approximation.',
    ],
    workflowAr: [
      'إعداد حلقة Raymarching في Fragment Shader مع حد أقصى للخطوات.',
      'تقييم دالة المسافة الموقعة (SDF) لسطح الماء والعقبات.',
      'حساب المتجه العمودي (Normal) بتقريب التدرج اللوني.',
      'إضافة تأثيرات الرغوة وتشتت الضوء تحت السطحي (SSS).',
    ],
    checklistEn: ['Ray step limit enforced?', 'Early ray termination?', 'Mobile fallback active?'],
    checklistAr: ['هل تم تقييد أقصى عدد خطوات الأشعة؟', 'هل يوجد إنهاء مبكر للشعاع عند الاصطدام؟', 'هل يوجد شيدر بديل خفيف للجوال؟'],
    antiPatternsEn: ['Unbounded ray loops causing GPU lockup', 'High precision normals on mobile'],
    antiPatternsAr: ['حلقات أشعة غير محدودة تسبب تجمد المعالج الرسومي', 'حسابات دقة عالية جداً على الجوال'],
  },
  {
    id: 'comm-03-netcode-rollback',
    slug: 'netcode-rollback-prediction',
    index: '36',
    categoryAr: 'اللعب الجماعي والشبكات',
    nameAr: 'تنبؤ الإدخال وإعادة التراجع (Netcode Rollback & Resimulation)',
    nameEn: 'Client Prediction & Rollback Netcode',
    author: 'Netcode_Architect',
    downloadsCount: 980,
    descriptionEn: 'Deterministic input buffering, state snapshot history, and fast rollback resimulation for fast-paced multiplayer.',
    workflowEn: [
      'Store circular buffer of recent player state snapshots.',
      'Receive authoritative server correction and compare tick.',
      'Rollback local state to matching tick and replay inputs.',
      'Interpolate visual smoothing to prevent jitter.',
    ],
    workflowAr: [
      'تخزين مخزن دائري لصور حالة اللاعبين الحديثة.',
      'استلام تصحيح الخادم الموثق ومقارنة رقم الـ Tick.',
      'التراجع للحالة التاريخية وإعادة تشغيل المدخلات المؤكدة.',
      'استيفاء الحركة بسلاسة لمنع التموج البصري (Jitter).',
    ],
    checklistEn: ['Input buffer size adequate?', 'Deterministic physics update?', 'Smooth interpolation?'],
    checklistAr: ['هل حجم مخزن المدخلات كافٍ؟', 'هل تحديثات الفيزياء حتمية وخالية من العشوائية؟', 'هل يتم الاستيفاء البصري بسلاسة؟'],
    antiPatternsEn: ['Non-deterministic floating point math in physics', 'Blindly snapping player positions'],
    antiPatternsAr: ['استخدام رياضيات أعداد عشريّة غير حتمية في الفيزياء', 'تعديل مواقع اللاعبين بشكل مفاجئ دون تنعيم'],
  },
];

export function CommunityTemplatesHub({
  config,
  allSkills,
  onAddCustomSkill,
  onHandoffToTasks,
}: CommunityTemplatesHubProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [importedIds, setImportedIds] = useState<Set<string>>(new Set());

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.toLowerCase();
    if (!q) return COMMUNITY_TEMPLATES;
    return COMMUNITY_TEMPLATES.filter(
      (t) =>
        t.nameAr.toLowerCase().includes(q) ||
        t.nameEn.toLowerCase().includes(q) ||
        t.categoryAr.toLowerCase().includes(q) ||
        t.descriptionEn.toLowerCase().includes(q)
    );
  }, [searchQuery]);

  const handleImportTemplate = (tpl: CommunityTemplateItem) => {
    const newSkill: StandaloneSkill = {
      id: `comm-skill-${tpl.id}`,
      slug: tpl.slug,
      index: tpl.index,
      categoryAr: tpl.categoryAr,
      nameAr: tpl.nameAr,
      nameEn: tpl.nameEn,
      roleAr: `خبير مجتمعي في ${tpl.categoryAr}`,
      descriptionEn: tpl.descriptionEn,
      triggersAr: [tpl.nameAr, tpl.slug],
      cursorGlobs: '**/*',
      checklistEn: tpl.checklistEn,
      checklistAr: tpl.checklistAr,
      workflowEn: tpl.workflowEn,
      workflowAr: tpl.workflowAr,
      antiPatternsEn: tpl.antiPatternsEn,
      antiPatternsAr: tpl.antiPatternsAr,
      linkedModuleIds: ['architecture'],
      isCustom: true,
    };
    onAddCustomSkill(newSkill);
    setImportedIds((prev) => new Set(prev).add(tpl.id));
  };

  const handleOpenInTasks = (tpl: CommunityTemplateItem) => {
    onHandoffToTasks({
      contextText: `Community Template Task: ${tpl.nameEn}\nDescription: ${tpl.descriptionEn}\nWorkflow: ${tpl.workflowEn.join(' -> ')}`,
      sourceLabelAr: `قالب المجتمع: ${tpl.nameAr}`,
    });
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            مكتبة قوالب المجتمع والمساهمات المفتوحة · استيراد وتصدير فوري
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100 flex items-center gap-2.5">
            <Globe className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            <span>مركز قوالب مجتمع المطورين (CommunityTemplatesHub)</span>
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            تصفح، استورد، وشارك مهارات الألعاب المتقدمة التي صممها خبراء الصناعة للاستخدام الفوري في مشاريعك.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="relative w-full sm:w-72">
            <Search className="absolute right-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث في قوالب المجتمع..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 pr-9 text-xs text-slate-900 dark:text-slate-100 focus:border-blue-700 focus:outline-none"
            />
          </div>
        </div>
      </div>

      {/* Templates Grid */}
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
        {filteredTemplates.map((tpl) => {
          const isImported = importedIds.has(tpl.id) || allSkills.some((s) => s.slug === tpl.slug);
          return (
            <div
              key={tpl.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
            >
              <div className="space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-3 py-1 font-medium">
                    {tpl.categoryAr}
                  </span>
                  <span className="text-slate-500 tabular-nums flex items-center gap-1">
                    <Download className="h-3.5 w-3.5" />
                    <span>{tpl.downloadsCount} تحميل</span>
                  </span>
                </div>

                <div className="space-y-1">
                  <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {tpl.nameAr}
                  </h3>
                  <p className="text-xs text-slate-500 font-mono-code" dir="ltr">
                    {tpl.nameEn} · بواسطة @{tpl.author}
                  </p>
                </div>

                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tpl.descriptionEn}
                </p>
              </div>

              <div className="space-y-3 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="text-[11px] text-slate-500 space-y-1">
                  <p className="font-semibold text-slate-700 dark:text-slate-300">خطوات العمل:</p>
                  <ul className="list-disc list-inside space-y-0.5 truncate">
                    {tpl.workflowAr.map((step, sIdx) => (
                      <li key={sIdx}>{step}</li>
                    ))}
                  </ul>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    disabled={isImported}
                    onClick={() => handleImportTemplate(tpl)}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 hover:bg-blue-800 disabled:bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                  >
                    {isImported ? (
                      <>
                        <Check className="h-3.5 w-3.5" />
                        <span>تم الاستيراد لمكتبتك</span>
                      </>
                    ) : (
                      <>
                        <Plus className="h-3.5 w-3.5" />
                        <span>استيراد المهارة</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleOpenInTasks(tpl)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                    title="فتح في منشئ المهام"
                  >
                    <Wand2 className="h-3.5 w-3.5 text-blue-600" />
                    <span>تشغيل</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
