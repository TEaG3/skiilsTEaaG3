import type { AuditReport, BenchmarkTest, EngineTarget } from '../types/skill';
import { auditChatGPTResponse } from './responseAuditor';

export interface ExecutionIteration {
  passNumber: number;
  mode: 'execute' | 'correct';
  output: string;
  model: string | null;
  audit: AuditReport;
  durationMs: number;
}

export interface ExecutionLoopResult {
  finalOutput: string;
  finalModel: string | null;
  finalAudit: AuditReport;
  iterations: ExecutionIteration[];
  improvedBy: number;
}

export async function executeSkillPrompt(params: {
  systemInstruction: string;
  userPrompt: string;
  mode?: 'execute' | 'correct';
}): Promise<{ text: string; model: string | null; durationMs: number }> {
  const startedAt = performance.now();
  const response = await fetch('/api/simulate-skill', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: params.systemInstruction,
      userPrompt: params.userPrompt,
      mode: params.mode ?? 'execute',
    }),
  });

  const data = (await response.json()) as {
    text?: string;
    model?: string;
    error?: string;
  };

  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}.`);
  }

  return {
    text: data.text ?? '',
    model: data.model ?? null,
    durationMs: Math.round(performance.now() - startedAt),
  };
}

// Runs closed-loop execution: Execute -> Local Static/Rule Audit -> Targeted Self-Correction if violations exist
export async function runSkillWithAutoCorrection(params: {
  systemInstruction: string;
  userPrompt: string;
  targetEngine?: EngineTarget;
  benchmark?: BenchmarkTest;
  autoCorrect?: boolean;
  onPhaseChange?: (phase: 'executing' | 'correcting') => void;
}): Promise<ExecutionLoopResult> {
  params.onPhaseChange?.('executing');

  const pass1 = await executeSkillPrompt({
    systemInstruction: params.systemInstruction,
    userPrompt: params.userPrompt,
    mode: 'execute',
  });

  const audit1 = auditChatGPTResponse(pass1.text, params.benchmark, params.targetEngine);
  const iterations: ExecutionIteration[] = [
    {
      passNumber: 1,
      mode: 'execute',
      output: pass1.text,
      model: pass1.model,
      audit: audit1,
      durationMs: pass1.durationMs,
    },
  ];

  const needsCorrection =
    Boolean(params.autoCorrect) &&
    Boolean(audit1.combinedFollowUpPrompt) &&
    (audit1.failCount > 0 || audit1.readinessScore < 82);

  if (!needsCorrection) {
    return {
      finalOutput: pass1.text,
      finalModel: pass1.model,
      finalAudit: audit1,
      iterations,
      improvedBy: 0,
    };
  }

  params.onPhaseChange?.('correcting');

  const correctionPayload = [
    params.userPrompt,
    '--- PREVIOUS DRAFT (FIX ALL AUDIT VIOLATIONS) ---',
    pass1.text,
    '--- MANDATORY AUDIT CORRECTIONS ---',
    audit1.combinedFollowUpPrompt,
  ].join('\n\n');

  const pass2 = await executeSkillPrompt({
    systemInstruction: params.systemInstruction,
    userPrompt: correctionPayload,
    mode: 'correct',
  });

  const audit2 = auditChatGPTResponse(pass2.text, params.benchmark, params.targetEngine);
  iterations.push({
    passNumber: 2,
    mode: 'correct',
    output: pass2.text,
    model: pass2.model,
    audit: audit2,
    durationMs: pass2.durationMs,
  });

  // Keep whichever pass achieved higher compliance without regressing
  const best = audit2.readinessScore >= audit1.readinessScore ? iterations[1] : iterations[0];

  return {
    finalOutput: best.output,
    finalModel: best.model,
    finalAudit: best.audit,
    iterations,
    improvedBy: best.audit.readinessScore - audit1.readinessScore,
  };
}
