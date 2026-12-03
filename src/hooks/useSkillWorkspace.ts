import { useCallback, useEffect, useMemo, useState } from 'react';
import { SKILL_MODULES } from '../data/skillModules';
import { STANDALONE_SKILLS } from '../data/standaloneSkills';
import type {
  EngineTarget,
  ModelProfileId,
  OutputLanguage,
  PlatformTarget,
  SkillConfig,
  StandaloneSkill,
  StrictnessMode,
  TaskHandoffPayload,
  TokenCompressionMode,
} from '../types/skill';
import {
  compileSkillForTarget,
  estimateTokenCount,
  estimateTokenSavingsPct,
} from '../utils/skillCompiler';

export type ActiveTab =
  | 'library'
  | 'tasks'
  | 'config'
  | 'export'
  | 'lab'
  | 'routing'
  | 'models'
  | 'playground'
  | 'benchmark'
  | 'pipelines'
  | 'community';
export type ConfigSubView = 'settings' | 'rules' | 'algorithms' | 'calculator';
export type ThemeMode = 'light' | 'dark';

const CONFIG_STORAGE_KEY = 'gamedev_universal_skill_config_v2';
const CUSTOM_SKILLS_STORAGE_KEY = 'gamedev_custom_skills_v1';
const THEME_STORAGE_KEY = 'gamedev_skill_theme_v1';

const VALID_ENGINES: EngineTarget[] = ['universal', 'unity', 'unreal', 'godot', 'threejs', 'blender'];
const VALID_STRICTNESS: StrictnessMode[] = ['balanced', 'zero-waste', 'aaa-studio'];
const VALID_LANGUAGES: OutputLanguage[] = ['en-canonical', 'bilingual', 'ar-only'];
const VALID_PLATFORMS: PlatformTarget[] = ['mobile', 'pc-console', 'webgl'];
const VALID_MODEL_PROFILES: ModelProfileId[] = ['universal', 'reasoning', 'compact-local', 'coding-ide'];
const VALID_COMPRESSIONS: TokenCompressionMode[] = ['standard', 'compact', 'ultra-lean'];
const VALID_MODULE_IDS = new Set(SKILL_MODULES.map((m) => m.id));

export const DEFAULT_SKILL_CONFIG: SkillConfig = {
  engine: 'universal',
  strictness: 'zero-waste',
  language: 'en-canonical',
  platform: 'pc-console',
  targetFps: 60,
  drawCallBudget: 1200,
  modelProfile: 'universal',
  tokenCompression: 'compact',
  diffFirstOnly: true,
  includeEngineConventions: true,
  includeFewShotExamples: true,
  enabledModuleIds: SKILL_MODULES.map((m) => m.id),
  customStudioRule: '',
  perSkillHardening: {},
};

export function sanitizeSkillConfig(raw: unknown): SkillConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const candidate = raw as Partial<SkillConfig>;

  const engine = VALID_ENGINES.includes(candidate.engine as EngineTarget)
    ? (candidate.engine as EngineTarget)
    : DEFAULT_SKILL_CONFIG.engine;
  const strictness = VALID_STRICTNESS.includes(candidate.strictness as StrictnessMode)
    ? (candidate.strictness as StrictnessMode)
    : DEFAULT_SKILL_CONFIG.strictness;
  const language = VALID_LANGUAGES.includes(candidate.language as OutputLanguage)
    ? (candidate.language as OutputLanguage)
    : DEFAULT_SKILL_CONFIG.language;
  const platform = VALID_PLATFORMS.includes(candidate.platform as PlatformTarget)
    ? (candidate.platform as PlatformTarget)
    : DEFAULT_SKILL_CONFIG.platform;
  const targetFps: 30 | 60 | 120 =
    candidate.targetFps === 30 || candidate.targetFps === 60 || candidate.targetFps === 120
      ? candidate.targetFps
      : DEFAULT_SKILL_CONFIG.targetFps;

  const drawCallBudget =
    typeof candidate.drawCallBudget === 'number' && Number.isFinite(candidate.drawCallBudget)
      ? Math.min(10000, Math.max(30, Math.round(candidate.drawCallBudget)))
      : DEFAULT_SKILL_CONFIG.drawCallBudget;

  const enabledModuleIds = Array.isArray(candidate.enabledModuleIds)
    ? candidate.enabledModuleIds.filter((id): id is string => typeof id === 'string' && VALID_MODULE_IDS.has(id))
    : DEFAULT_SKILL_CONFIG.enabledModuleIds;

  const modelProfile = VALID_MODEL_PROFILES.includes(candidate.modelProfile as ModelProfileId)
    ? (candidate.modelProfile as ModelProfileId)
    : DEFAULT_SKILL_CONFIG.modelProfile;
  const tokenCompression = VALID_COMPRESSIONS.includes(
    candidate.tokenCompression as TokenCompressionMode
  )
    ? (candidate.tokenCompression as TokenCompressionMode)
    : DEFAULT_SKILL_CONFIG.tokenCompression;

  return {
    engine,
    strictness,
    language,
    platform,
    targetFps,
    drawCallBudget,
    modelProfile,
    tokenCompression,
    diffFirstOnly:
      typeof candidate.diffFirstOnly === 'boolean'
        ? candidate.diffFirstOnly
        : DEFAULT_SKILL_CONFIG.diffFirstOnly,
    includeEngineConventions:
      typeof candidate.includeEngineConventions === 'boolean'
        ? candidate.includeEngineConventions
        : DEFAULT_SKILL_CONFIG.includeEngineConventions,
    includeFewShotExamples:
      typeof candidate.includeFewShotExamples === 'boolean'
        ? candidate.includeFewShotExamples
        : DEFAULT_SKILL_CONFIG.includeFewShotExamples,
    enabledModuleIds:
      enabledModuleIds.length > 0 ? enabledModuleIds : DEFAULT_SKILL_CONFIG.enabledModuleIds,
    customStudioRule:
      typeof candidate.customStudioRule === 'string' ? candidate.customStudioRule : '',
    perSkillHardening: sanitizePerSkillHardening(candidate.perSkillHardening),
  };
}

function sanitizePerSkillHardening(raw: unknown): Record<string, string[]> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, string[]> = {};
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof key !== 'string' || !Array.isArray(val)) continue;
    const cleanRules = Array.from(
      new Set(
        val
          .filter((item): item is string => typeof item === 'string')
          .map((item) => item.trim())
          .filter(Boolean)
      )
    );
    if (cleanRules.length > 0) {
      result[key] = cleanRules;
    }
  }
  return result;
}

export function suggestBestModel(taskText: string): string {
  const lower = taskText.toLowerCase();
  if (
    lower.includes('code') ||
    lower.includes('refactor') ||
    lower.includes('script') ||
    lower.includes('class') ||
    lower.includes('architecture') ||
    lower.includes('clean') ||
    lower.includes('bug')
  ) {
    return 'claude-sonnet-5'; // Best for code and reasoning
  }
  if (
    lower.includes('multimodal') ||
    lower.includes('video') ||
    lower.includes('audio') ||
    lower.includes('image') ||
    lower.includes('context') ||
    lower.includes('massive') ||
    lower.includes('asset') ||
    lower.includes('render')
  ) {
    return 'gemini-3-pro'; // Best for massive context and multimodal
  }
  if (
    lower.includes('agent') ||
    lower.includes('autonomous') ||
    lower.includes('tool') ||
    lower.includes('workflow') ||
    lower.includes('automate') ||
    lower.includes('computer')
  ) {
    return 'gpt-astra-6'; // Best for agents and computer use
  }
  if (
    lower.includes('math') ||
    lower.includes('physics') ||
    lower.includes('alloc') ||
    lower.includes('algorithm') ||
    lower.includes('perf') ||
    lower.includes('optimiz') ||
    lower.includes('memory')
  ) {
    return 'deepseek-v4-pro'; // Best for math, performance and zero-alloc logic
  }
  if (lower.includes('fast') || lower.includes('quick') || lower.includes('chat') || lower.includes('light')) {
    return 'gemini-38-flash'; // Best for speed and low cost
  }
  return 'gpt-56-sol'; // Default frontier flagship
}

export function useSkillWorkspace() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('library');
  const [configSubView, setConfigSubView] = useState<ConfigSubView>('settings');
  const [handoffPayload, setHandoffPayload] = useState<TaskHandoffPayload | null>(null);
  const [selectedModel, setSelectedModel] = useState<string>('gpt-astra-6');

  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // Ignore storage read errors
    }
    return 'light';
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage write errors
    }
  }, [theme]);

  const [config, setConfig] = useState<SkillConfig>(() => {
    try {
      const saved = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (saved) {
        return sanitizeSkillConfig(JSON.parse(saved)) ?? DEFAULT_SKILL_CONFIG;
      }
    } catch {
      // Ignore corrupted config
    }
    return DEFAULT_SKILL_CONFIG;
  });

  const [customSkills, setCustomSkills] = useState<StandaloneSkill[]>(() => {
    try {
      const saved = localStorage.getItem(CUSTOM_SKILLS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return parsed.filter(
            (s): s is StandaloneSkill =>
              Boolean(s && typeof s === 'object' && typeof s.id === 'string' && typeof s.slug === 'string')
          );
        }
      }
    } catch {
      // Ignore corrupted custom skills
    }
    return [];
  });

  useEffect(() => {
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // Ignore storage write errors
    }
  }, [config]);

  useEffect(() => {
    try {
      localStorage.setItem(CUSTOM_SKILLS_STORAGE_KEY, JSON.stringify(customSkills));
    } catch {
      // Ignore storage write errors
    }
  }, [customSkills]);

  const allSkills = useMemo(
    () => [...STANDALONE_SKILLS, ...customSkills],
    [customSkills]
  );

  const chatGptSkill = useMemo(
    () => compileSkillForTarget(config, 'chatgpt-direct', allSkills).content,
    [config, allSkills]
  );

  const tokenEstimate = useMemo(
    () => estimateTokenCount(chatGptSkill),
    [chatGptSkill]
  );

  const tokenSavingsPct = useMemo(
    () => estimateTokenSavingsPct(config, allSkills),
    [config, allSkills]
  );

  const activeRuleCount = useMemo(
    () =>
      SKILL_MODULES.filter((m) => config.enabledModuleIds.includes(m.id)).reduce(
        (sum, mod) => sum + mod.rules.length,
        0
      ),
    [config.enabledModuleIds]
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const toggleModule = useCallback((id: string) => {
    setConfig((prev) => {
      const exists = prev.enabledModuleIds.includes(id);
      const nextIds = exists
        ? prev.enabledModuleIds.filter((item) => item !== id)
        : [...prev.enabledModuleIds, id];
      if (nextIds.length === 0) return prev;
      return { ...prev, enabledModuleIds: nextIds };
    });
  }, []);

  const hardenSkillRules = useCallback((newRules: string[], targetSkillId?: string) => {
    setConfig((prev) => {
      if (targetSkillId && targetSkillId !== 'master') {
        const current = prev.perSkillHardening[targetSkillId] ?? [];
        const merged = [...current];
        for (const rule of newRules) {
          const clean = rule.trim();
          if (clean && !merged.includes(clean)) {
            merged.push(clean);
          }
        }
        return {
          ...prev,
          perSkillHardening: {
            ...prev.perSkillHardening,
            [targetSkillId]: merged,
          },
        };
      }

      const existingLines = prev.customStudioRule
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean);
      const merged = [...existingLines];
      for (const rule of newRules) {
        const clean = rule.trim();
        if (clean && !merged.includes(clean)) {
          merged.push(clean);
        }
      }
      return { ...prev, customStudioRule: merged.join('\n') };
    });
  }, []);

  const removeHardenedSkillRule = useCallback((skillId: string, ruleIndex: number) => {
    setConfig((prev) => {
      const current = prev.perSkillHardening[skillId];
      if (!current) return prev;
      const nextList = current.filter((_, i) => i !== ruleIndex);
      const nextMap = { ...prev.perSkillHardening };
      if (nextList.length === 0) {
        delete nextMap[skillId];
      } else {
        nextMap[skillId] = nextList;
      }
      return { ...prev, perSkillHardening: nextMap };
    });
  }, []);

  const addCustomSkill = useCallback((skill: StandaloneSkill) => {
    setCustomSkills((prev) => [...prev, skill]);
  }, []);

  const deleteCustomSkill = useCallback((id: string) => {
    setCustomSkills((prev) => prev.filter((s) => s.id !== id));
  }, []);

  const resetConfig = useCallback(() => {
    setConfig(DEFAULT_SKILL_CONFIG);
  }, []);

  const autoSelectModel = useCallback((taskText: string) => {
    const best = suggestBestModel(taskText);
    setSelectedModel(best);
    return best;
  }, []);

  const handoffToTasks = useCallback((payload: Omit<TaskHandoffPayload, 'id'>) => {
    const bestModel = payload.targetModel || selectedModel || suggestBestModel(payload.contextText ?? '');
    setSelectedModel(bestModel);

    let outputFormat: TaskHandoffPayload['outputFormat'] = 'unified-diff';
    let modelInstructions = '';

    if (bestModel.includes('o3') || bestModel.includes('deepseek-v4-pro') || bestModel.includes('fable')) {
      outputFormat = 'reasoning-o';
      modelInstructions = `[MODEL_SPECIFIC_DIRECTIVE: O3 / DeepSeek Reasoning Mode — Internal CoT required, strict math/physics constraints, zero filler, explicit complexity bounds].`;
    } else if (bestModel.includes('flash') || bestModel.includes('haiku') || bestModel.includes('Luna') || bestModel.includes('lite')) {
      outputFormat = 'micro-dsl';
      modelInstructions = `[MODEL_SPECIFIC_DIRECTIVE: Micro-DSL Token-Saving Format — Use tags [DIAG], [PLAN], [DIFF], [VERIF]. Max 3 bullet plans].`;
    } else if (bestModel.includes('sonnet') || bestModel.includes('opus')) {
      outputFormat = 'unified-diff';
      modelInstructions = `[MODEL_SPECIFIC_DIRECTIVE: Claude Architectural Mode — Clean decoupled FSM, strict signature checks, unified diff patch format].`;
    } else {
      outputFormat = 'unified-diff';
      modelInstructions = `[MODEL_SPECIFIC_DIRECTIVE: Frontier Agentic Mode (${bestModel}) — Autonomous file patching, locked signature validation, zero GC alloc rules].`;
    }

    const enhancedContext = [
      payload.contextText ?? '',
      `---`,
      modelInstructions,
    ].filter(Boolean).join('\n');

    setHandoffPayload({
      ...payload,
      targetModel: bestModel,
      modelSpecificInstructions: modelInstructions,
      outputFormat,
      contextText: enhancedContext,
      id: Date.now(),
    });
    setActiveTab('tasks');
  }, [selectedModel]);

  const handoffToLab = useCallback((payload: Omit<TaskHandoffPayload, 'id'>) => {
    setHandoffPayload({ ...payload, id: Date.now() });
    setActiveTab('lab');
  }, []);

  return {
    activeTab,
    setActiveTab,
    configSubView,
    setConfigSubView,
    theme,
    toggleTheme,
    config,
    setConfig,
    resetConfig,
    customSkills,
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
    autoSelectModel,
  };
}
