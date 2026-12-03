export interface PriorityBlock {
  id: string;
  tier: 1 | 2 | 3 | 4;
  text: string;
}

export interface PackedResult {
  text: string;
  includedCount: number;
  droppedCount: number;
  usedChars: number;
  limitChars: number;
  truncatedMidLine: boolean;
}

/**
 * Priority-aware bin-packing algorithm that fits complete, unbroken directives
 * within a strict character budget (e.g. ChatGPT 1500-char limit or Custom GPT 8000-char limit)
 * without mid-sentence slicing.
 */
export function packPriorityBlocks(
  blocks: PriorityBlock[],
  limitChars: number,
  separator = '\n'
): PackedResult {
  const sorted = [...blocks].sort((a, b) => a.tier - b.tier);
  const selected: string[] = [];
  let usedChars = 0;
  let droppedCount = 0;

  for (const block of sorted) {
    const clean = block.text.trim();
    if (!clean) continue;

    const addedCost = selected.length === 0 ? clean.length : separator.length + clean.length;
    if (usedChars + addedCost <= limitChars) {
      selected.push(clean);
      usedChars += addedCost;
    } else {
      droppedCount++;
    }
  }

  return {
    text: selected.join(separator),
    includedCount: selected.length,
    droppedCount,
    usedChars,
    limitChars,
    truncatedMidLine: false,
  };
}
