import { Bot, Check, Compass, Cpu, Layers, Sparkles, Zap } from 'lucide-react';
import { useState } from 'react';
import type { SkillConfig, StandaloneSkill } from '../types/skill';
import { routeTaskToSkills, scanGameCode } from '../utils/codeScanner';
import { suggestBestModel } from '../hooks/useSkillWorkspace';

interface AiRoutingIntelligenceProps {
  config: SkillConfig;
  allSkills: StandaloneSkill[];
  selectedModel: string;
  onSelectModel: (model: string) => void;
  onHandoffToTasks: (payload: { contextText?: string; sourceLabelAr?: string }) => void;
}

const FRONTIER_MODELS_DATA = [
  { id: 'gpt-astra-6', name: 'GPT-6 Astra', category: 'Agents & Computer Use', costScore: 'متوسط', speed: 'فائق', bestFor: 'الأعمال الوكيلية وتوليد السكربتات التلقائية' },
  { id: 'claude-sonnet-5', name: 'Claude Sonnet 5', category: 'Reasoning & Code Cleanliness', costScore: 'منخفض', speed: 'عالي', bestFor: 'هندسة الأكواد المعقدة، النظافة البرمجية، وإصلاح الأخطاء' },
  { id: 'gemini-3-pro', name: 'Gemini 3 Pro', category: 'Massive Multimodal Context', costScore: 'منخفض', speed: 'عالي جداً', bestFor: 'استيعاب ملفات المشروع الضخمة، الملتيميديا، وتحليل الشيدرز' },
  { id: 'deepseek-v4-pro', name: 'DeepSeek V4 Pro', category: 'Open-Weight Math & Logic', costScore: 'رخيص جداً', speed: 'سريع', bestFor: 'الحسابات الرياضية، فيزياء الألعاب، وإدارة خلو الذاكرة Zero-Alloc' },
  { id: 'grok-45', name: 'Grok 4.5', category: 'Best Value Frontier', costScore: 'منخفض', speed: 'فائق', bestFor: 'الاستجابات الفورية والأسئلة البرمجية السريعة' },
  { id: 'gemini-38-flash', name: 'Gemini 3.8 Flash', category: 'Latest Fast & Lean', costScore: 'أرخص الفئات', speed: 'فوري', bestFor: 'المهام المتكررة والمهام السريعة واسعة النطاق' },
];

export function AiRoutingIntelligence({
  config,
  allSkills,
  selectedModel,
  onSelectModel,
  onHandoffToTasks,
}: AiRoutingIntelligenceProps) {
  const [testInput, setTestInput] = useState<string>(
    'void Update() {\n  var obj = GameObject.Find("Player");\n  GetComponent<Rigidbody>().AddForce(Vector3.up * 10f);\n}'
  );

  const scanResult = scanGameCode(testInput);
  const routingMatch = routeTaskToSkills(testInput, scanResult, allSkills, config.engine);
  const recommendedModel = suggestBestModel(testInput);

  return (
    <div className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 space-y-8 animate-fade-in">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="flex items-center gap-2.5 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            <Compass className="h-7 w-7 text-blue-600 dark:text-blue-400" />
            <span>ذكاء التوجيه والنموذج التلقائي (AI Routing Intelligence)</span>
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            نظام توجيه ذكي يحلل مدخلات المطور ويفحص الأكواد لحظياً لاختيار المهارة القياسية والنموذج الرائد الأنسب تلقائياً.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => onSelectModel(recommendedModel)}
            className="flex items-center gap-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2.5 text-sm font-semibold shadow-sm transition-all"
          >
            <Sparkles className="h-4 w-4" />
            <span>تطبيق النموذج الموصى به ({recommendedModel})</span>
          </button>
        </div>
      </div>

      {/* Main Grid */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Left / Input & Live Analysis */}
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                <Cpu className="h-4 w-4 text-blue-600" />
                <span>مختبر توجيه الأكواد والمهام الفوري</span>
              </label>
              <span className="text-xs rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 px-3 py-1 font-medium">
                محرك AST فوري مفعل
              </span>
            </div>

            <textarea
              rows={8}
              value={testInput}
              onChange={(e) => setTestInput(e.target.value)}
              placeholder="الصق سكربت اللعبة أو اكتب وصف المهمة هنا..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 p-4 font-mono text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
              <span className="text-xs text-slate-500 dark:text-slate-400">
                تم اكتشاف {scanResult.issues.length} مشكلة أداء و {scanResult.hotPathFunctions.length} دالة حرجة.
              </span>
              <button
                type="button"
                onClick={() =>
                  onHandoffToTasks({
                    contextText: testInput,
                    sourceLabelAr: 'ذكاء التوجيه الفوري',
                  })
                }
                className="flex items-center gap-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white px-4 py-2 text-xs font-semibold transition-all"
              >
                <Zap className="h-3.5 w-3.5 text-amber-400" />
                <span>إرسال لمنشئ المهام مع التوجيه الذكي</span>
              </button>
            </div>
          </div>

          {/* Detected Issues Breakdown */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Layers className="h-4 w-4 text-indigo-500" />
              <span>نتائج الفحص الثابت وتحليل المهارات المطابقة</span>
            </h3>

            <div className="space-y-3">
              {routingMatch.slice(0, 5).map((cand) => (
                <div key={cand.skill.id} className="flex items-center justify-between rounded-xl border border-slate-100 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5">
                  <div>
                    <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{cand.skill.index}</span>
                    <h4 className="text-xs font-semibold text-slate-900 dark:text-slate-100">{cand.skill.nameAr}</h4>
                  </div>
                  <span className="text-xs rounded bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2 py-0.5 font-medium">
                    ثقة: {cand.confidencePct}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Right / Recommended Model Card & Routing Matrix */}
        <div className="space-y-6 lg:col-span-5">
          <div className="rounded-2xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/50 dark:bg-blue-950/20 p-6 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-blue-700 dark:text-blue-400 uppercase tracking-wider">
                النموذج الذكي الموصى به للمهمة
              </span>
              <Bot className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            </div>

            <div className="space-y-1">
              <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
                {recommendedModel}
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                بناءً على الكلمات المفتاحية وتحليل الـ AST في المدخلات الحالية، هذا النموذج يضمن أعلى دقة برمجية وأقل استهلاك للتوكنات.
              </p>
            </div>

            <div className="pt-3 border-t border-blue-200/60 dark:border-blue-900/40 flex items-center justify-between">
              <span className="text-xs text-slate-600 dark:text-slate-400">الوضع الحالي: {selectedModel}</span>
              <button
                type="button"
                onClick={() => onSelectModel(recommendedModel)}
                className="flex items-center gap-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white px-3 py-1.5 text-xs font-semibold shadow-sm transition-all"
              >
                <Check className="h-3.5 w-3.5" />
                <span>اعتماد فوراً</span>
              </button>
            </div>
          </div>

          {/* Frontier Models Quick Select Matrix */}
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 space-y-4 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
              خريطة النماذج الرائدة ومجالات التخصص
            </h3>

            <div className="space-y-2.5">
              {FRONTIER_MODELS_DATA.map((m) => {
                const isSelected = selectedModel === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectModel(m.id)}
                    className={`flex w-full flex-col items-start rounded-xl border p-3 text-right transition-all ${
                      isSelected
                        ? 'border-blue-600 dark:border-blue-500 bg-blue-50/70 dark:bg-blue-950/40 shadow-sm'
                        : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700 bg-slate-50 dark:bg-slate-950'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="text-xs font-bold text-slate-900 dark:text-slate-100">{m.name}</span>
                      <span className="text-[10px] rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 px-2 py-0.5 font-medium">
                        {m.speed}
                      </span>
                    </div>
                    <span className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
                      {m.bestFor}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
