import type { CodeScanIssue, BottleneckCategory } from './codeScanner';

export interface AstParsedNode {
  type: 'function' | 'loop' | 'allocation' | 'query' | 'assignment';
  name: string;
  line: number;
  depth: number;
  rawText: string;
}

export interface AstPurityReport {
  nodesCount: number;
  maxLoopDepth: number;
  hotPathAllocationsCount: number;
  unCachedQueriesCount: number;
  isPurityClean: boolean;
  astIssues: CodeScanIssue[];
}

export function parseLightweightAst(source: string): AstPurityReport {
  const lines = source.split(/\r?\n/);
  const nodes: AstParsedNode[] = [];
  const astIssues: CodeScanIssue[] = [];

  let currentFunc = 'global';
  let braceDepth = 0;
  let maxLoopDepth = 0;
  let loopDepthStack: number[] = [];

  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const trimmed = raw.trim();
    const lineNum = i + 1;

    // Detect function boundaries
    const funcMatch = trimmed.match(
      /^(?:public|private|protected|internal|virtual|override|async|static|function|\s)*[\w<>[\]:*]+\s+([A-Za-z_]\w*)\s*\([^;]*\)\s*\{?$/
    );
    if (funcMatch && !/^(if|for|foreach|while|switch|catch)$/.test(funcMatch[1])) {
      currentFunc = funcMatch[1];
      nodes.push({ type: 'function', name: currentFunc, line: lineNum, depth: braceDepth, rawText: trimmed });
    }

    // Detect loops (for, foreach, while)
    const isLoop = /\b(for|foreach|while)\s*\(/.test(trimmed);
    if (isLoop) {
      braceDepth++;
      maxLoopDepth = Math.max(maxLoopDepth, braceDepth);
      loopDepthStack.push(braceDepth);
      nodes.push({ type: 'loop', name: 'loop', line: lineNum, depth: braceDepth, rawText: trimmed });

      if (braceDepth >= 2 || loopDepthStack.length >= 2) {
        astIssues.push({
          id: `ast-nested-loop-${lineNum}`,
          line: lineNum,
          scopeName: currentFunc,
          severity: 'critical',
          titleAr: `حلقة تكرار متداخلة O(N²) في السطر ${lineNum}`,
          suggestionAr: 'تجنب الحلقات المتداخلة داخل مسارات التحديث الإطاري لتفادي هبوط الـ FPS.',
          recommendedSkillId: 'skill-12-memory-gc',
        });
      }
    }

    // Detect heap allocations in hot paths (new, ToList, Where, Select)
    const isAlloc =
      /\bnew\s+[A-Z]\w+/.test(trimmed) ||
      /\.(ToList|ToArray|Where|Select|OrderBy)\s*\(/.test(trimmed);
    if (isAlloc && /(Update|FixedUpdate|Tick|_process|_physics_process|animate)/i.test(currentFunc)) {
      nodes.push({ type: 'allocation', name: 'alloc', line: lineNum, depth: braceDepth, rawText: trimmed });
      astIssues.push({
        id: `ast-hot-alloc-${lineNum}`,
        line: lineNum,
        scopeName: currentFunc,
        severity: 'critical',
        titleAr: `حجز ذاكرة (GC Alloc) داخل المسار الساخن ${currentFunc}()`,
        suggestionAr: 'استخدم مصفوفات محجوزة مسبقاً أو NonAlloc أو Object Pool لتجنب تقطيع الـ GC.',
        recommendedSkillId: 'skill-12-memory-gc',
      });
    }

    // Detect un-cached component/node lookups
    const isQuery = /\b(GetComponent|get_node|FindObjectOfType|GameObject\.Find)\b/.test(trimmed);
    if (isQuery && /(Update|FixedUpdate|Tick|_process|_physics_process|animate)/i.test(currentFunc)) {
      nodes.push({ type: 'query', name: 'query', line: lineNum, depth: braceDepth, rawText: trimmed });
      astIssues.push({
        id: `ast-hot-query-${lineNum}`,
        line: lineNum,
        scopeName: currentFunc,
        severity: 'warn',
        titleAr: `بحث متكرر مكلف داخل المسار الساخن (${currentFunc})`,
        suggestionAr: 'خزّن المرجع مرة واحدة في Awake() أو _ready() بدل البحث كل إطار.',
        recommendedSkillId: 'skill-02-cleancode',
      });
    }

    const opens = (raw.match(/\{/g) ?? []).length;
    const closes = (raw.match(/\}/g) ?? []).length;
    braceDepth = Math.max(0, braceDepth + opens - closes);
  }

  const hotPathAllocationsCount = nodes.filter((n) => n.type === 'allocation').length;
  const unCachedQueriesCount = nodes.filter((n) => n.type === 'query').length;

  return {
    nodesCount: nodes.length,
    maxLoopDepth,
    hotPathAllocationsCount,
    unCachedQueriesCount,
    isPurityClean: astIssues.length === 0,
    astIssues,
  };
}
