import { Check, Copy, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import { SKILL_MODULES } from '../data/skillModules';

interface RulebookInspectorProps {
  enabledModuleIds: string[];
  onToggleModule: (id: string) => void;
}

export function RulebookInspector({
  enabledModuleIds,
  onToggleModule,
}: RulebookInspectorProps) {
  const [query, setQuery] = useState('');
  const [selectedModuleId, setSelectedModuleId] = useState<string>('all');
  const [copiedRuleId, setCopiedRuleId] = useState<string | null>(null);

  const filteredModules = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SKILL_MODULES.filter(
      (mod) => selectedModuleId === 'all' || mod.id === selectedModuleId
    )
      .map((mod) => {
        if (!q) return mod;
        const matchingRules = mod.rules.filter(
          (r) =>
            r.titleAr.toLowerCase().includes(q) ||
            r.titleEn.toLowerCase().includes(q) ||
            r.directiveAr.toLowerCase().includes(q) ||
            r.directiveEn.toLowerCase().includes(q) ||
            r.antiPattern.toLowerCase().includes(q)
        );
        if (
          mod.nameAr.toLowerCase().includes(q) ||
          mod.nameEn.toLowerCase().includes(q)
        ) {
          return mod;
        }
        return { ...mod, rules: matchingRules };
      })
      .filter((mod) => mod.rules.length > 0);
  }, [query, selectedModuleId]);

  const handleCopyRule = async (ruleId: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedRuleId(ruleId);
    window.setTimeout(() => setCopiedRuleId(null), 1800);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 border-b border-slate-200 dark:border-slate-800 pb-6 md:flex-row md:items-end md:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            مرجع القواعد · 10 محاور هندسية وفنية
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            بنية المهارة والقواعد التفصيلية
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            استعرض كل قاعدة، سببها الهندسي، الصيغة الإلزامية للذكاء الصناعي، والخطأ الشائع الذي تمنعه.
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن قاعدة (LOD, Diff, IK, bpy...)"
            className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 py-2 pr-9 pl-3 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-blue-700 dark:focus:border-blue-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-1.5">
        <button
          type="button"
          onClick={() => setSelectedModuleId('all')}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            selectedModuleId === 'all'
              ? 'bg-slate-900 dark:bg-blue-700 text-white'
              : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
          }`}
        >
          جميع المحاور
        </button>
        {SKILL_MODULES.map((mod) => (
          <button
            key={mod.id}
            type="button"
            onClick={() => setSelectedModuleId(mod.id)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedModuleId === mod.id
                ? 'bg-slate-900 dark:bg-blue-700 text-white'
                : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
            }`}
          >
            {mod.index}. {mod.nameAr.split('(')[0].trim()}
          </button>
        ))}
      </div>

      {/* Modules List */}
      {filteredModules.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-800 dark:text-slate-200">
            لا توجد قواعد مطابقة لعبارة البحث.
          </p>
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setSelectedModuleId('all');
            }}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-4 py-2 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            مسح الفلتر
          </button>
        </div>
      ) : (
        <div className="space-y-8">
          {filteredModules.map((mod) => {
            const isEnabled = enabledModuleIds.includes(mod.id);
            return (
              <section
                key={mod.id}
                className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
              >
                <div className="flex flex-col gap-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-950/70 px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono-code font-semibold">{mod.index}</span>
                      <span aria-hidden="true">·</span>
                      <span dir="ltr">{mod.nameEn}</span>
                      <span aria-hidden="true">·</span>
                      <span>{mod.timeSavedEstimate}</span>
                    </div>
                    <h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-slate-100">
                      {mod.nameAr}
                    </h2>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleModule(mod.id)}
                    className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                      isEnabled
                        ? 'border-emerald-700 dark:border-emerald-600 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                        : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isEnabled ? 'مضمنة في التصدير' : 'مستبعدة — اضغط للتضمين'}
                  </button>
                </div>

                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {mod.rules.map((rule) => {
                    const isCopied = copiedRuleId === rule.id;
                    return (
                      <div key={rule.id} className="p-6 space-y-3">
                        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                              {rule.titleAr}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {rule.rationaleAr}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyRule(
                                rule.id,
                                `- **${rule.titleEn}**: ${rule.directiveEn}`
                              )
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
                          >
                            {isCopied ? (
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

                        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                          <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3.5 space-y-1.5">
                            <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                              التوجيه التنفيذي للـ AI
                            </p>
                            <p className="text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                              {rule.directiveAr}
                            </p>
                            <p
                              dir="ltr"
                              className="pt-1 font-mono-code text-[11px] leading-relaxed text-slate-600 dark:text-slate-400"
                            >
                              {rule.directiveEn}
                            </p>
                          </div>

                          <div className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50/40 dark:bg-rose-950/30 p-3.5 space-y-1.5">
                            <p className="text-xs font-semibold text-rose-900 dark:text-rose-300">
                              السلوك الممنوع (Anti-Pattern)
                            </p>
                            <p
                              className="text-xs leading-relaxed text-rose-800 dark:text-rose-300 font-mono-code"
                              dir="auto"
                            >
                              {rule.antiPattern}
                            </p>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
