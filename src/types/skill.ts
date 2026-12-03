export type EngineTarget =
  | 'universal'
  | 'unity'
  | 'unreal'
  | 'godot'
  | 'threejs'
  | 'blender';

export type StrictnessMode = 'balanced' | 'zero-waste' | 'aaa-studio';

export type OutputLanguage = 'en-canonical' | 'bilingual' | 'ar-only';

export type PlatformTarget = 'mobile' | 'pc-console' | 'webgl';

export type ModelProfileId =
  | 'universal'
  | 'reasoning'
  | 'compact-local'
  | 'coding-ide'
  | 'gpt-astra-6'
  | 'claude-sonnet-5'
  | 'gemini-3-pro'
  | 'gpt-56-sol'
  | 'grok-45'
  | 'deepseek-v4-pro'
  | 'claude-haiku-45'
  | 'gemini-35-flash'
  | 'gpt-image-flare'
  | 'nano-banana-pro'
  | 'deepseek-v4-flash'
  | 'claude-sonnet-46'
  | 'grok-4-fast'
  | 'gemini-31-flash-lite'
  | 'claude-fable-51'
  | 'claude-opus-5'
  | 'gemini-31-pro'
  | 'grok-46'
  | 'gemini-38-flash'
  | 'openai-frontier'
  | 'anthropic-frontier'
  | 'deepseek-frontier'
  | 'llama-meta'
  | 'qwen-alibaba';

export type TokenCompressionMode = 'standard' | 'compact' | 'ultra-lean';

export type ExportTargetId =
  | 'chatgpt-direct'
  | 'chatgpt-custom-instructions'
  | 'chatgpt-custom-gpt'
  | 'agents-md'
  | 'universal-skill-md'
  | 'claude-md'
  | 'cursor-rules'
  | 'windsurf-rules'
  | 'gemini-md'
  | 'copilot-instructions'
  | 'clinerules'
  | 'aider-conventions'
  | 'continue-rules'
  | 'junie-guidelines'
  | 'reasoning-o-system'
  | 'compact-local-system';

export type StandaloneFormatId =
  | 'skill-md'
  | 'chatgpt-prompt'
  | 'cursor-mdc'
  | 'claude-xml';

export type SkillCategoryId =
  | 'architecture'
  | 'gameplay'
  | 'rendering'
  | '3d-anim'
  | 'ai-net'
  | 'debug-qa';

export interface TaskHandoffPayload {
  id: number;
  skillId?: string;
  contextText?: string;
  pastedResponse?: string;
  sourceLabelAr?: string;
  targetModel?: string;
  modelSpecificInstructions?: string;
  outputFormat?: 'micro-dsl' | 'unified-diff' | 'standard' | 'reasoning-o';
}

export interface SkillRule {
  id: string;
  titleAr: string;
  titleEn: string;
  rationaleAr: string;
  directiveEn: string;
  directiveAr: string;
  antiPattern: string;
}

export interface SkillModule {
  id: string;
  index: string;
  nameAr: string;
  nameEn: string;
  summaryAr: string;
  timeSavedEstimate: string;
  rules: SkillRule[];
}

export interface StandaloneSkill {
  id: string;
  slug: string;
  index: string;
  categoryId?: SkillCategoryId;
  categoryAr?: string;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  descriptionEn: string;
  triggersAr: string[];
  cursorGlobs: string;
  checklistEn: string[];
  checklistAr: string[];
  workflowEn: string[];
  workflowAr: string[];
  antiPatternsEn: string[];
  antiPatternsAr: string[];
  linkedModuleIds: string[];
  handoffNextIds?: string[];
  isCustom?: boolean;
}

export interface SkillConfig {
  engine: EngineTarget;
  strictness: StrictnessMode;
  language: OutputLanguage;
  platform: PlatformTarget;
  targetFps: 30 | 60 | 120;
  drawCallBudget: number;
  modelProfile: ModelProfileId;
  tokenCompression: TokenCompressionMode;
  diffFirstOnly: boolean;
  includeEngineConventions: boolean;
  includeFewShotExamples: boolean;
  enabledModuleIds: string[];
  customStudioRule: string;
  perSkillHardening: Record<string, string[]>;
}

export interface SkillDiagnostic {
  id: string;
  status: 'pass' | 'warn';
  titleAr: string;
  detailAr: string;
}

export interface BenchmarkTest {
  id: string;
  index: string;
  categoryAr: string;
  titleAr: string;
  goalAr: string;
  promptForChatGPT: string;
  checklist: {
    id: string;
    labelAr: string;
    keywordHint: string;
  }[];
  badSigns: string[];
}

export interface AuditFinding {
  id: string;
  labelAr: string;
  status: 'pass' | 'warn' | 'fail';
  detailAr: string;
  correctivePrompt?: string;
  hardeningRule?: string;
}

export interface AuditReport {
  passedCount: number;
  warnCount: number;
  failCount: number;
  findings: AuditFinding[];
  matchedChecklistIds: string[];
  wordCount: number;
  estimatedWasteLines: number;
  codeBlocksCount: number;
  signalToNoiseRatio: number;
  readinessScore: number;
  combinedFollowUpPrompt: string;
  suggestedHardeningRules: string[];
}
