import type { AuditReport, SkillConfig, StandaloneSkill } from '../types/skill';
import { extractPrimaryCodeFromResponse } from './diffEngine';
import { compileStandaloneSkill } from './skillCompiler';
import { runSkillWithAutoCorrection } from './skillExecutor';

export interface SkillPipelinePreset {
  id: string;
  titleAr: string;
  descAr: string;
  skillIds: string[];
}

export interface PipelineStageResult {
  stageIndex: number;
  skill: StandaloneSkill;
  output: string;
  model: string | null;
  audit: AuditReport;
  handoffState: string;
  durationMs: number;
}

export const GAMEDEV_PIPELINES: SkillPipelinePreset[] = [
  {
    id: 'pipeline-perf-rescue',
    titleAr: 'إنقاذ الأداء الشامل (بنية ← ذاكرة ← ريندر ← تحقق)',
    descAr: 'يفصل السكربت المكدس، يصفر حجز الذاكرة GC، يضبط Batching/Draw Calls، ويضع فحص الأداء.',
    skillIds: ['skill-02-cleancode', 'skill-12-memory-gc', 'skill-03-render', 'skill-06-debug'],
  },
  {
    id: 'pipeline-combat-feel',
    titleAr: 'نظام القتال والإحساس (Hitbox ← كاميرا ← أنميشن ← ذكاء الزعيم)',
    descAr: 'يبني Hitboxes + i-frames، يربط Hitstop/Shake، يمنع انزلاق الأقدام، وينسق هجوم الأعداء.',
    skillIds: [
      'skill-17-combat-hitbox',
      'skill-15-camera-juice',
      'skill-05-animation',
      'skill-32-boss-director',
    ],
  },
  {
    id: 'pipeline-3d-lookdev',
    titleAr: 'خط الـ 3D والشيدر (Blender bpy ← LOD/ORM ← شيدر ← ريندر)',
    descAr: 'ينظف المجسمات بـ bpy، يخبز LOD0–LOD3 + ORM، يزيل تفرعات الشيدر، ويحافظ على Instancing.',
    skillIds: [
      'skill-04-3d-blender',
      'skill-29-blender-lod-bake',
      'skill-23-shader-opt',
      'skill-03-render',
    ],
  },
  {
    id: 'pipeline-net-release',
    titleAr: 'جاهزية الشبكة والحفظ والإطلاق (Netcode ← SaveDTO ← QA)',
    descAr: 'يفرض Server-Authoritative Netcode، يؤمّن SaveDTO بالتنقل الذري، ويولد اختبارات QA.',
    skillIds: ['skill-33-multiplayer-netcode', 'skill-34-save-migration', 'skill-35-automated-qa'],
  },
];

function extractLockedSymbols(text: string): string[] {
  const code = extractPrimaryCodeFromResponse(text) || text;
  const matches = new Set<string>();
  for (const m of code.matchAll(
    /\b(?:class|struct|interface|enum|void|func|def|function)\s+([A-Za-z_]\w*)/g
  )) {
    if (m[1]) matches.add(m[1]);
  }
  return Array.from(matches).slice(0, 8);
}

export function buildCompactHandoffState(params: {
  fromSkill: StandaloneSkill;
  toSkill?: StandaloneSkill;
  stageOutput: string;
  audit: AuditReport;
  goalHint?: string;
}): string {
  const symbols = extractLockedSymbols(params.stageOutput);
  const openRisks = params.audit.findings
    .filter((f) => f.status !== 'pass')
    .map((f) => f.labelAr)
    .slice(0, 3);
  const code = extractPrimaryCodeFromResponse(params.stageOutput);
  const compactSnippet = (code || params.stageOutput).split(/\r?\n/).slice(0, 28).join('\n');

  const goalLine =
    params.goalHint?.trim() ||
    (params.toSkill
      ? `Apply ${params.toSkill.index} (${params.toSkill.nameEn}) on output of ${params.fromSkill.index} (${params.fromSkill.nameEn}).`
      : `Completed final stage ${params.fromSkill.index} (${params.fromSkill.nameEn}).`);

  const verificationGate = params.toSkill
    ? `Verify ${params.toSkill.index} (${params.toSkill.slug}) invariants, preserve locked signatures, and prove with Profiler/Test metric.`
    : `Verify readiness >= 85/100, zero hot-path allocations, and clean Profiler/RenderDoc metric.`;

  return [
    `[STRUCTURED_HANDOFF_STATE]`,
    `FROM: ${params.fromSkill.index}.${params.fromSkill.slug} (Score ${params.audit.readinessScore}/100)`,
    params.toSkill ? `TO: ${params.toSkill.index}.${params.toSkill.slug}` : '',
    `1_GOAL: ${goalLine}`,
    `2_LOCKED_CONTRACTS: ${symbols.length > 0 ? symbols.join(', ') : 'preserve existing class/method signatures'}`,
    `3_OPEN_RISKS: ${openRisks.length > 0 ? openRisks.join('; ') : 'None detected'}`,
    `4_NEXT_VERIFICATION_GATE: ${verificationGate}`,
    `PATCH_SNAPSHOT:`,
    compactSnippet,
  ]
    .filter(Boolean)
    .join('\n');
}

export async function runSkillPipeline(params: {
  skillIds: string[];
  allSkills: StandaloneSkill[];
  config: SkillConfig;
  initialContext: string;
  startStageIndex?: number;
  onStageStart?: (stageIndex: number, skill: StandaloneSkill) => void;
  onStageComplete?: (result: PipelineStageResult) => void;
}): Promise<PipelineStageResult[]> {
  const stageSkills = params.skillIds
    .map((id) => params.allSkills.find((s) => s.id === id))
    .filter((s): s is StandaloneSkill => Boolean(s));

  const startIdx = Math.max(0, Math.min(params.startStageIndex ?? 0, stageSkills.length));
  const results: PipelineStageResult[] = [];
  let rollingContext = params.initialContext.trim();

  for (let i = startIdx; i < stageSkills.length; i++) {
    const skill = stageSkills[i];
    const nextSkill = stageSkills[i + 1];
    params.onStageStart?.(i, skill);

    const systemInstruction = compileStandaloneSkill(skill, params.config, 'chatgpt-prompt', {
      executionOnly: true,
    }).content;

    const stagePrompt = [
      `PIPELINE STAGE ${i + 1}/${stageSkills.length}: Apply skill ${skill.index} (${skill.nameEn}) strictly.`,
      `Keep all locked contracts/signatures intact and resolve open risks.`,
      `---`,
      rollingContext,
      `---`,
      `Format: Diagnosis -> Plan (<=3) -> ${params.config.diffFirstOnly ? 'Minimal Diff' : 'Clean Code'} -> Verify.`,
    ].join('\n');

    const execResult = await runSkillWithAutoCorrection({
      systemInstruction,
      userPrompt: stagePrompt,
      targetEngine: params.config.engine,
      autoCorrect: true,
    });

    const totalDuration = execResult.iterations.reduce((acc, it) => acc + it.durationMs, 0);
    const handoffState = buildCompactHandoffState({
      fromSkill: skill,
      toSkill: nextSkill,
      stageOutput: execResult.finalOutput,
      audit: execResult.finalAudit,
    });

    const stageRecord: PipelineStageResult = {
      stageIndex: i,
      skill,
      output: execResult.finalOutput,
      model: execResult.finalModel,
      audit: execResult.finalAudit,
      handoffState,
      durationMs: totalDuration,
    };

    results.push(stageRecord);
    params.onStageComplete?.(stageRecord);
    rollingContext = handoffState;
  }

  return results;
}
