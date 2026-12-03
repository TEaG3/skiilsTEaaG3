import { Check, Copy } from 'lucide-react';
import { useState } from 'react';
import {
  AI_PLATFORM_COMPATIBILITY,
  ENGINE_EQUIVALENCE_TABLE,
  GAMEDEV_ALGORITHMS,
} from '../data/algorithmPatterns';
import { copyTextToClipboard } from '../utils/fileActions';

export function AlgorithmsCompatibilityView() {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleCopy = async (id: string, text: string) => {
    if (await copyTextToClipboard(text)) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  return (
    <div className="space-y-8">
      <div className="space-y-1.5 border-b border-slate-200 dark:border-slate-800 pb-6">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          الكفاءة الخوارزمية والتوافق الشامل · مدمجة تلقائياً في المهارة
        </p>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          خوارزميات تطوير الألعاب ومصفوفة التوافق
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          تُحقن هذه الخوارزميات تلقائياً داخل المهارة المولدة لتوجيه ChatGPT وبقية النماذج لاستبدال
          الحلقات البطيئة O(N²) بخوارزميات O(1) وضمان التوافق الدقيق عبر المحركات وبرامج الذكاء
          الصناعي.
        </p>
      </div>

      {/* Core Algorithms */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            01. الخوارزميات الأساسية لمنع التقطيع وهدر المعالج
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {GAMEDEV_ALGORITHMS.length} أنماط خوارزمية
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {GAMEDEV_ALGORITHMS.map((alg) => (
            <div
              key={alg.id}
              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {alg.nameAr}
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums" dir="ltr">
                    {alg.complexityBefore} → {alg.complexityAfter}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(alg.id, alg.ruleForAiEn)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                >
                  {copiedId === alg.id ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>نسخ القاعدة</span>
                    </>
                  )}
                </button>
              </div>

              <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {alg.useCaseAr}
              </p>

              <pre
                dir="ltr"
                className="rounded-lg bg-slate-900 dark:bg-slate-950 dark:border dark:border-slate-800 p-3 text-[11px] leading-relaxed text-slate-100 font-mono-code whitespace-pre-wrap"
              >
                {alg.pseudocode}
              </pre>
            </div>
          ))}
        </div>
      </section>

      {/* Cross-Engine Equivalence Table */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            02. جدول التوافق بين محركات الألعاب (Cross-Engine API Mapping)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            يمنع خلط دوال المحركات أثناء التوليد
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">المفهوم</th>
                <th className="px-4 py-3 font-semibold">Unity</th>
                <th className="px-4 py-3 font-semibold">Unreal Engine 5</th>
                <th className="px-4 py-3 font-semibold">Godot 4</th>
                <th className="px-4 py-3 font-semibold">Three.js</th>
                <th className="px-4 py-3 font-semibold">Blender (bpy)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {ENGINE_EQUIVALENCE_TABLE.map((row, idx) => (
                <tr key={idx} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                    {row.conceptAr}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-slate-700 dark:text-slate-300" dir="ltr">
                    {row.unity}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-slate-700 dark:text-slate-300" dir="ltr">
                    {row.unreal}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-slate-700 dark:text-slate-300" dir="ltr">
                    {row.godot}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-slate-700 dark:text-slate-300" dir="ltr">
                    {row.threejs}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-slate-700 dark:text-slate-300" dir="ltr">
                    {row.blender}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* AI Platform Compatibility Table */}
      <section className="space-y-4">
        <div className="flex items-baseline justify-between">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            03. توافق حزمة المشروع مع برامج وموديلات الذكاء الصناعي ({AI_PLATFORM_COMPATIBILITY.length} منصة وموديل)
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            جميع الملفات مضمنة في حزمة الـ ZIP
          </span>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
          <table className="w-full text-right text-xs">
            <thead className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 text-slate-700 dark:text-slate-300">
              <tr>
                <th className="px-4 py-3 font-semibold">المنصة / البرنامج</th>
                <th className="px-4 py-3 font-semibold">ملف التكوين</th>
                <th className="px-4 py-3 font-semibold">الحدود / الملاحظات</th>
                <th className="px-4 py-3 font-semibold">آلية التكامل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {AI_PLATFORM_COMPATIBILITY.map((plat) => (
                <tr key={plat.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50">
                  <td className="px-4 py-3 font-semibold text-slate-900 dark:text-slate-100">
                    {plat.name}
                  </td>
                  <td className="px-4 py-3 font-mono-code text-slate-700 dark:text-slate-300" dir="ltr">
                    {plat.configFile}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400 tabular-nums">
                    {plat.limitSummary}
                  </td>
                  <td className="px-4 py-3 text-slate-600 dark:text-slate-400">
                    {plat.integrationMethodAr}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
