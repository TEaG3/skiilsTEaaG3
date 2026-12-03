export interface PriorityBlock {
  id: string;
  tier: 1 | 2 | 3 | 4;
  text: string;
  essential?: boolean;
}

export interface PackedResult {
  text: string;
  includedCount: number;
  droppedCount: number;
  droppedIds: string[];
  usedChars: number;
  limitChars: number;
  utilizationPct: number;
  truncatedMidLine: boolean;
}

function tokenizeNormalized(text: string): Set<string> {
  const words = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}_]+/gu, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2);
  return new Set(words);
}

export function jaccardSimilarity(a: string, b: string): number {
  const setA = tokenizeNormalized(a);
  const setB = tokenizeNormalized(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}

const TIER_VALUE_WEIGHT: Record<PriorityBlock['tier'], number> = {
  1: 1000,
  2: 320,
  3: 110,
  4: 40,
};

// Priority + value-density bin-packing algorithm that fits complete, non-redundant
// directives within strict character budgets (e.g. ChatGPT 1500-char limit or Custom GPT 8000-char limit)
// without mid-sentence slicing.
export function packPriorityBlocks(
  blocks: PriorityBlock[],
  limitChars: number,
  separator = '\n'
): PackedResult {
  const indexed = blocks
    .map((block, originalIndex) => ({
      block,
      clean: block.text.trim(),
      originalIndex,
    }))
    .filter((item) => item.clean.length > 0);

  // Deduplicate semantically overlapping low-priority blocks against higher-priority ones
  const tierOrdered = [...indexed].sort(
    (a, b) => a.block.tier - b.block.tier || a.originalIndex - b.originalIndex
  );

  const uniqueCandidates: typeof tierOrdered = [];
  const droppedIds: string[] = [];

  for (const item of tierOrdered) {
    const redundantWithAccepted =
      item.block.tier > 1 &&
      !item.block.essential &&
      uniqueCandidates.some((kept) => jaccardSimilarity(kept.clean, item.clean) >= 0.72);

    if (redundantWithAccepted) {
      droppedIds.push(item.block.id);
      continue;
    }
    uniqueCandidates.push(item);
  }

  // Tier 1 / essential blocks lock in order; optional tiers pack by value-density
  const tier1 = uniqueCandidates.filter((c) => c.block.tier === 1 || c.block.essential);
  const optional = uniqueCandidates
    .filter((c) => c.block.tier > 1 && !c.block.essential)
    .sort((a, b) => {
      if (a.block.tier !== b.block.tier) return a.block.tier - b.block.tier;
      const densityA = TIER_VALUE_WEIGHT[a.block.tier] / Math.max(a.clean.length, 24);
      const densityB = TIER_VALUE_WEIGHT[b.block.tier] / Math.max(b.clean.length, 24);
      return densityB - densityA || a.originalIndex - b.originalIndex;
    });

  const accepted: typeof uniqueCandidates = [];
  let usedChars = 0;

  for (const item of [...tier1, ...optional]) {
    const addedCost = accepted.length === 0 ? item.clean.length : separator.length + item.clean.length;
    if (usedChars + addedCost <= limitChars) {
      accepted.push(item);
      usedChars += addedCost;
    } else {
      droppedIds.push(item.block.id);
    }
  }

  // Restore original structural presentation order for readability
  accepted.sort((a, b) => a.originalIndex - b.originalIndex);
  const finalText = accepted.map((a) => a.clean).join(separator);

  return {
    text: finalText,
    includedCount: accepted.length,
    droppedCount: droppedIds.length,
    droppedIds,
    usedChars: finalText.length,
    limitChars,
    utilizationPct: limitChars > 0 ? Math.min(100, Math.round((finalText.length / limitChars) * 100)) : 0,
    truncatedMidLine: false,
  };
}
