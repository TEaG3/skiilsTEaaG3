export interface DiffLine {
  kind: 'same' | 'add' | 'del';
  text: string;
  oldLine?: number;
  newLine?: number;
}

export function extractPrimaryCodeFromResponse(responseText: string): string {
  const matches = Array.from(responseText.matchAll(/```[a-zA-Z0-9_-]*\n([\s\S]*?)```/g));
  if (matches.length === 0) return '';
  let best = '';
  for (const m of matches) {
    const code = (m[1] ?? '').trimEnd();
    if (code.length > best.length) {
      best = code;
    }
  }
  return best;
}

export function computeLineDiff(beforeText: string, afterText: string): DiffLine[] {
  const a = beforeText.replace(/\r\n/g, '\n').split('\n');
  const b = afterText.replace(/\r\n/g, '\n').split('\n');

  // Guard LCS memory for very large files
  if (a.length * b.length > 90_000) {
    const fallback: DiffLine[] = [];
    for (let i = 0; i < a.length; i++) {
      fallback.push({ kind: 'del', text: a[i], oldLine: i + 1 });
    }
    for (let j = 0; j < b.length; j++) {
      fallback.push({ kind: 'add', text: b[j], newLine: j + 1 });
    }
    return fallback;
  }

  const m = a.length;
  const n = b.length;
  const dp: Uint32Array[] = Array.from({ length: m + 1 }, () => new Uint32Array(n + 1));

  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      if (a[i] === b[j]) {
        dp[i][j] = 1 + dp[i + 1][j + 1];
      } else {
        dp[i][j] = dp[i + 1][j] >= dp[i][j + 1] ? dp[i + 1][j] : dp[i][j + 1];
      }
    }
  }

  const diff: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      diff.push({ kind: 'same', text: a[i], oldLine: i + 1, newLine: j + 1 });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      diff.push({ kind: 'del', text: a[i], oldLine: i + 1 });
      i++;
    } else {
      diff.push({ kind: 'add', text: b[j], newLine: j + 1 });
      j++;
    }
  }
  while (i < m) {
    diff.push({ kind: 'del', text: a[i], oldLine: i + 1 });
    i++;
  }
  while (j < n) {
    diff.push({ kind: 'add', text: b[j], newLine: j + 1 });
    j++;
  }

  return diff;
}

export function formatUnifiedDiff(beforeText: string, afterText: string): string {
  const lines = computeLineDiff(beforeText, afterText);
  const out = ['--- before', '+++ after'];
  for (const l of lines) {
    if (l.kind === 'del') out.push(`- ${l.text}`);
    else if (l.kind === 'add') out.push(`+ ${l.text}`);
    else out.push(`  ${l.text}`);
  }
  return out.join('\n');
}
