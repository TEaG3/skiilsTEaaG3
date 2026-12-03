import { STANDALONE_SKILLS } from '../data/standaloneSkills';
import type { SkillConfig, StandaloneSkill } from '../types/skill';
import {
  compileAgentsMd,
  compileSkillForTarget,
  compileStandaloneSkill,
  estimateTokenCount,
  formatCursorGlobs,
} from './skillCompiler';
import {
  buildZipBlobWithReport,
  crc32HexFromText,
  type ZipEntryChecksum,
  type ZipFileEntry,
} from './zipBuilder';

export interface BrokenHandoffLink {
  fromSkillId: string;
  missingTargetId: string;
}

export interface PackageBundleReport {
  entries: ZipFileEntry[];
  checksums: ZipEntryChecksum[];
  fileCount: number;
  totalBytes: number;
  estimatedTokens: number;
  duplicatePathsReplaced: number;
  brokenHandoffs: BrokenHandoffLink[];
  platformsCovered: string[];
  manifestJson: string;
}

function compileCopilotScopedInstruction(
  skill: StandaloneSkill,
  config: SkillConfig
): string {
  const safeGlobs = formatCursorGlobs(skill.cursorGlobs);
  const compiled = compileStandaloneSkill(skill, config, 'skill-md');
  const bodyWithoutFrontmatter = compiled.content.replace(/^---[\s\S]*?---\s*/, '');
  return [
    `---`,
    `applyTo: "${safeGlobs}"`,
    `---`,
    ``,
    bodyWithoutFrontmatter,
  ].join('\n');
}

export function buildProjectPackage(
  config: SkillConfig,
  skills: StandaloneSkill[] = STANDALONE_SKILLS
): PackageBundleReport {
  const rawEntries: ZipFileEntry[] = [];

  rawEntries.push({
    path: 'AGENTS.md',
    content: compileAgentsMd(config, skills),
  });
  rawEntries.push({
    path: 'INSTALLATION.md',
    content: [
      `# GameDev AI Skills Suite — Installation & Integration Guide`,
      ``,
      `Comprehensive guide for integrating ${skills.length} specialist GameDev skills across Cursor, Aider, Windsurf, Claude Code, and Copilot.`,
      ``,
      `## 1. Quick Install via Terminal / Git Bash / PowerShell`,
      `Linux / macOS / Windows Git Bash:`,
      `\`\`\`bash`,
      `bash install-skills.sh .`,
      `bash verify-skills.sh .`,
      `\`\`\``,
      ``,
      `Windows PowerShell:`,
      `\`\`\`powershell`,
      `.\\install-skills.ps1 -TargetDir "."`,
      `\`\`\``,
      ``,
      `Live Symlink Mode (for Cursor & Aider):`,
      `\`\`\`bash`,
      `bash install-skills.sh --link /path/to/my-game-project`,
      `\`\`\``,
      ``,
      `## 2. MCP (Model Context Protocol) Server Setup`,
      `Add this to your Cursor / Windsurf / Claude Desktop MCP config:`,
      `\`\`\`json`,
      `{`,
      `  "mcpServers": {`,
      `    "gamedev-ai-skills": {`,
      `      "command": "node",`,
      `      "args": ["tools/skill-router.mjs", "--mcp"]`,
      `    }`,
      `  }`,
      `}`,
      `\`\`\``,
      ``,
      `## 3. Direct IDE Paths`,
      `- Cursor: .cursor/rules/*.mdc & .cursorrules`,
      `- Aider: CONVENTIONS.md & .aider.conf.yml`,
      `- Windsurf: .windsurfrules & .windsurf/rules/`,
      `- Claude: CLAUDE.md & .claude/skills/`,
      `- Copilot: .github/copilot-instructions.md`,
    ].join('\n'),
  });
  rawEntries.push({
    path: 'CLAUDE.md',
    content: compileSkillForTarget(config, 'claude-md', skills).content,
  });
  rawEntries.push({
    path: 'GEMINI.md',
    content: compileSkillForTarget(config, 'gemini-md', skills).content,
  });
  rawEntries.push({
    path: '.cursorrules',
    content: compileSkillForTarget(config, 'cursor-rules', skills).content,
  });
  rawEntries.push({
    path: '.windsurfrules',
    content: compileSkillForTarget(config, 'windsurf-rules', skills).content,
  });
  rawEntries.push({
    path: '.clinerules',
    content: compileSkillForTarget(config, 'clinerules', skills).content,
  });
  rawEntries.push({
    path: '.github/copilot-instructions.md',
    content: compileSkillForTarget(config, 'copilot-instructions', skills).content,
  });
  rawEntries.push({
    path: 'CONVENTIONS.md',
    content: compileSkillForTarget(config, 'aider-conventions', skills).content,
  });
  rawEntries.push({
    path: '.aider.conf.yml',
    content: [
      `# Aider configuration — automatically loads GameDev CONVENTIONS.md`,
      `read: CONVENTIONS.md`,
      `auto-commits: false`,
      `stream: true`,
    ].join('\n'),
  });
  rawEntries.push({
    path: '.continue/rules/gamedev-architect.md',
    content: compileSkillForTarget(config, 'continue-rules', skills).content,
  });
  rawEntries.push({
    path: '.junie/guidelines.md',
    content: compileSkillForTarget(config, 'junie-guidelines', skills).content,
  });
  rawEntries.push({
    path: 'prompts/system-prompt-reasoning.txt',
    content: compileSkillForTarget(config, 'reasoning-o-system', skills).content,
  });
  rawEntries.push({
    path: 'prompts/system-prompt-compact.txt',
    content: compileSkillForTarget(config, 'compact-local-system', skills).content,
  });

  rawEntries.push({
    path: 'tools/skill-router.mjs',
    content: [
      `#!/usr/bin/env node`,
      `// Zero-dependency Load-on-Demand GameDev Skill Router & MCP Stdio Bridge`,
      `// CLI: node tools/skill-router.mjs <file-or-query> [--compact] [--triage]`,
      `// MCP: node tools/skill-router.mjs --mcp`,
      `import fs from 'node:fs';`,
      `import path from 'node:path';`,
      `import readline from 'node:readline';`,
      ``,
      `const root = process.cwd();`,
      `const manifestPath = path.join(root, 'skills-manifest.json');`,
      `const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));`,
      ``,
      `function selectBestSkill(query) {`,
      `  const qLower = String(query || '').toLowerCase();`,
      `  const ext = path.extname(qLower.split(/\\s+/)[0] || '');`,
      `  let best = manifest.skills[0];`,
      `  let bestScore = -1;`,
      `  for (const s of manifest.skills) {`,
      `    let score = 0;`,
      `    if (qLower.includes(s.slug) || qLower.includes(s.index) || qLower.includes(s.id.toLowerCase())) score += 12;`,
      `    for (const part of s.slug.split('-')) {`,
      `      if (part.length > 2 && qLower.includes(part)) score += 4;`,
      `    }`,
      `    if (ext && String(s.cursorGlobs || '').toLowerCase().includes(ext)) score += 5;`,
      `    if (/alloc|linq|waitforseconds|nonalloc|gc/i.test(qLower) && s.slug.includes('memory')) score += 6;`,
      `    if (/shader|hlsl|glsl|gdshader|fragment/i.test(qLower) && s.slug.includes('shader')) score += 6;`,
      `    if (/draw\\s*call|batch|instancing|lod|fps/i.test(qLower) && s.slug.includes('render')) score += 6;`,
      `    if (/netcode|rpc|multiplayer|reconcil/i.test(qLower) && s.slug.includes('netcode')) score += 6;`,
      `    if (score > bestScore) { bestScore = score; best = s; }`,
      `  }`,
      `  return { skill: best, score: Math.max(0, bestScore) };`,
      `}`,
      ``,
      `function loadSkillContent(skill, compact) {`,
      `  const skillPath = path.join(root, skill.path);`,
      `  let body = fs.readFileSync(skillPath, 'utf8');`,
      `  if (compact) {`,
      `    body = body.replace(/\`\`\`[\\s\\S]*?\`\`\`/g, '').replace(/\\n{3,}/g, '\\n\\n').trim();`,
      `  }`,
      `  return body;`,
      `}`,
      ``,
      `const args = process.argv.slice(2);`,
      `if (args.includes('--mcp')) {`,
      `  const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });`,
      `  const send = (msg) => process.stdout.write(JSON.stringify(msg) + '\\n');`,
      `  rl.on('line', (line) => {`,
      `    const trimmed = line.trim();`,
      `    if (!trimmed) return;`,
      `    let req;`,
      `    try { req = JSON.parse(trimmed); } catch { return; }`,
      `    if (req.id === undefined) return;`,
      `    if (req.method === 'initialize') {`,
      `      send({`,
      `        jsonrpc: '2.0',`,
      `        id: req.id,`,
      `        result: {`,
      `          protocolVersion: '2024-11-05',`,
      `          capabilities: { tools: {} },`,
      `          serverInfo: { name: 'gamedev-ai-skills', version: '2.2.0' },`,
      `        },`,
      `      });`,
      `      return;`,
      `    }`,
      `    if (req.method === 'tools/list') {`,
      `      send({`,
      `        jsonrpc: '2.0',`,
      `        id: req.id,`,
      `        result: {`,
      `          tools: [`,
      `            {`,
      `              name: 'route_gamedev_skill',`,
      `              description: 'Load ONLY the matching GameDev SKILL.md for a file path, engine bug, or code snippet to minimize tokens.',`,
      `              inputSchema: {`,
      `                type: 'object',`,
      `                properties: {`,
      `                  queryOrPath: { type: 'string', description: 'File path (.cs, .cpp, .gd, .glsl, .ts) or task query' },`,
      `                  compact: { type: 'boolean', description: 'Strip code fences to save extra tokens' },`,
      `                },`,
      `                required: ['queryOrPath'],`,
      `              },`,
      `            },`,
      `            {`,
      `              name: 'list_gamedev_skills',`,
      `              description: 'List all available skill indices, slugs, and file globs from skills-manifest.json.',`,
      `              inputSchema: { type: 'object', properties: {} },`,
      `            },`,
      `          ],`,
      `        },`,
      `      });`,
      `      return;`,
      `    }`,
      `    if (req.method === 'tools/call') {`,
      `      const toolName = req.params?.name;`,
      `      const toolArgs = req.params?.arguments || {};`,
      `      if (toolName === 'list_gamedev_skills') {`,
      `        const summary = manifest.skills.map((s) => \`\${s.index} \${s.slug} (\${s.cursorGlobs})\`).join('\\n');`,
      `        send({ jsonrpc: '2.0', id: req.id, result: { content: [{ type: 'text', text: summary }] } });`,
      `        return;`,
      `      }`,
      `      if (toolName === 'route_gamedev_skill') {`,
      `        const { skill, score } = selectBestSkill(toolArgs.queryOrPath);`,
      `        const content = loadSkillContent(skill, Boolean(toolArgs.compact));`,
      `        const text = \`[MATCHED SKILL: \${skill.index} \${skill.slug} | score=\${score}]\\n\\n\${content}\`;`,
      `        send({ jsonrpc: '2.0', id: req.id, result: { content: [{ type: 'text', text }] } });`,
      `        return;`,
      `      }`,
      `    }`,
      `    send({ jsonrpc: '2.0', id: req.id, error: { code: -32601, message: 'Method not found' } });`,
      `  });`,
      `} else {`,
      `  const compact = args.includes('--compact');`,
      `  const triageOnly = args.includes('--triage');`,
      `  const query = args.filter((a) => a !== '--compact' && a !== '--triage').join(' ').trim();`,
      `  if (!query) {`,
      `    console.error('Usage: node tools/skill-router.mjs <filePath|query> [--compact] [--triage] | --mcp');`,
      `    process.exit(1);`,
      `  }`,
      `  const { skill, score } = selectBestSkill(query);`,
      `  if (triageOnly) {`,
      `    process.stdout.write(JSON.stringify({`,
      `      matchedIndex: skill.index,`,
      `      slug: skill.slug,`,
      `      path: skill.path,`,
      `      cursorGlobs: skill.cursorGlobs,`,
      `      handoffNextIds: skill.handoffNextIds || [],`,
      `      score,`,
      `    }, null, 2) + '\\n');`,
      `  } else {`,
      `    process.stdout.write(loadSkillContent(skill, compact) + '\\n');`,
      `  }`,
      `}`,
    ].join('\n'),
  });

  rawEntries.push({
    path: '.mcp/gamedev-skills.json',
    content: JSON.stringify(
      {
        schemaVersion: '1.1',
        name: 'gamedev-ai-skills-on-demand',
        description:
          'Stdio MCP & CLI Load-on-Demand router serving ONLY the single matching GameDev skill per file or prompt.',
        mcpServers: {
          'gamedev-ai-skills': {
            command: 'node',
            args: ['tools/skill-router.mjs', '--mcp'],
          },
        },
        routerCommand: 'node tools/skill-router.mjs',
        manifest: 'skills-manifest.json',
        skillsRoot: '.agents/skills',
      },
      null,
      2
    ),
  });

  const customInstr = compileSkillForTarget(config, 'chatgpt-custom-instructions', skills);
  rawEntries.push({
    path: 'chatgpt/custom-instructions-box1.txt',
    content: customInstr.content,
  });
  if (customInstr.secondaryContent) {
    rawEntries.push({
      path: 'chatgpt/custom-instructions-box2.txt',
      content: customInstr.secondaryContent,
    });
  }
  rawEntries.push({
    path: 'chatgpt/custom-gpt-instructions.md',
    content: compileSkillForTarget(config, 'chatgpt-custom-gpt', skills).content,
  });
  rawEntries.push({
    path: 'chatgpt/session-activation-prompt.txt',
    content: compileSkillForTarget(config, 'chatgpt-direct', skills).content,
  });

  const skillIds = new Set(skills.map((s) => s.id));
  const brokenHandoffs: BrokenHandoffLink[] = [];

  for (const skill of skills) {
    const skillMd = compileStandaloneSkill(skill, config, 'skill-md').content;
    rawEntries.push({
      path: `.agents/skills/${skill.slug}/SKILL.md`,
      content: skillMd,
    });
    rawEntries.push({
      path: `skills/${skill.slug}/SKILL.md`,
      content: skillMd,
    });
    rawEntries.push({
      path: `.claude/skills/${skill.slug}/SKILL.md`,
      content: skillMd,
    });
    rawEntries.push({
      path: `.cursor/rules/${skill.slug}.mdc`,
      content: compileStandaloneSkill(skill, config, 'cursor-mdc').content,
    });
    rawEntries.push({
      path: `.windsurf/rules/${skill.slug}.md`,
      content: skillMd,
    });
    rawEntries.push({
      path: `.github/instructions/${skill.slug}.instructions.md`,
      content: compileCopilotScopedInstruction(skill, config),
    });

    for (const nextId of skill.handoffNextIds ?? []) {
      if (!skillIds.has(nextId)) {
        brokenHandoffs.push({ fromSkillId: skill.id, missingTargetId: nextId });
      }
    }
  }

  rawEntries.push({
    path: 'install-skills.sh',
    content: [
      `#!/usr/bin/env bash`,
      `set -euo pipefail`,
      `MODE="copy"`,
      `TARGET_DIR="."`,
      `while [[ $# -gt 0 ]]; do`,
      `  case "$1" in`,
      `    --link|-l) MODE="symlink"; shift ;;`,
      `    *) TARGET_DIR="$1"; shift ;;`,
      `  esac`,
      `done`,
      `mkdir -p "$TARGET_DIR/.agents/skills" "$TARGET_DIR/.cursor/rules" "$TARGET_DIR/.windsurf/rules" "$TARGET_DIR/.claude/skills" "$TARGET_DIR/.github/instructions" "$TARGET_DIR/.continue/rules" "$TARGET_DIR/.junie" "$TARGET_DIR/prompts" "$TARGET_DIR/tools" "$TARGET_DIR/.mcp" "$TARGET_DIR/skills"`,
      `if [ "$MODE" = "symlink" ]; then`,
      `  ln -sfn "$(pwd)/.cursor/rules" "$TARGET_DIR/.cursor/rules"`,
      `  ln -sfn "$(pwd)/CONVENTIONS.md" "$TARGET_DIR/CONVENTIONS.md"`,
      `  ln -sfn "$(pwd)/.aider.conf.yml" "$TARGET_DIR/.aider.conf.yml"`,
      `fi`,
      `cp -r .agents/skills/* "$TARGET_DIR/.agents/skills/" 2>/dev/null || true`,
      `cp -r skills/* "$TARGET_DIR/skills/" 2>/dev/null || true`,
      `cp -r .claude/skills/* "$TARGET_DIR/.claude/skills/" 2>/dev/null || true`,
      `cp -r .cursor/rules/* "$TARGET_DIR/.cursor/rules/" 2>/dev/null || true`,
      `cp -r .windsurf/rules/* "$TARGET_DIR/.windsurf/rules/" 2>/dev/null || true`,
      `cp -r .github/instructions/* "$TARGET_DIR/.github/instructions/" 2>/dev/null || true`,
      `cp -r prompts/* "$TARGET_DIR/prompts/" 2>/dev/null || true`,
      `cp -r tools/* "$TARGET_DIR/tools/" 2>/dev/null || true`,
      `cp -r .mcp/* "$TARGET_DIR/.mcp/" 2>/dev/null || true`,
      `cp AGENTS.md CLAUDE.md GEMINI.md CONVENTIONS.md .aider.conf.yml .cursorrules .windsurfrules .clinerules INSTALLATION.md "$TARGET_DIR/" 2>/dev/null || true`,
      `cp .github/copilot-instructions.md "$TARGET_DIR/.github/copilot-instructions.md" 2>/dev/null || true`,
      `cp .continue/rules/gamedev-architect.md "$TARGET_DIR/.continue/rules/gamedev-architect.md" 2>/dev/null || true`,
      `cp .junie/guidelines.md "$TARGET_DIR/.junie/guidelines.md" 2>/dev/null || true`,
      `echo "Successfully installed ${skills.length} GameDev AI skills to $TARGET_DIR (Cursor & Aider connected)."`,
    ].join('\n'),
  });

  rawEntries.push({
    path: 'install-skills.ps1',
    content: [
      `param([string]$TargetDir = ".")`,
      `$ErrorActionPreference = "Stop"`,
      `New-Item -ItemType Directory -Force -Path "$TargetDir\\.agents\\skills", "$TargetDir\\.cursor\\rules", "$TargetDir\\.windsurf\\rules", "$TargetDir\\.claude\\skills", "$TargetDir\\.github\\instructions", "$TargetDir\\.continue\\rules", "$TargetDir\\.junie", "$TargetDir\\prompts", "$TargetDir\\tools", "$TargetDir\\.mcp", "$TargetDir\\skills" | Out-Null`,
      `Copy-Item -Recurse -Force ".agents\\skills\\*" "$TargetDir\\.agents\\skills\\"`,
      `Copy-Item -Recurse -Force "skills\\*" "$TargetDir\\skills\\"`,
      `Copy-Item -Recurse -Force ".claude\\skills\\*" "$TargetDir\\.claude\\skills\\"`,
      `Copy-Item -Recurse -Force ".cursor\\rules\\*" "$TargetDir\\.cursor\\rules\\"`,
      `Copy-Item -Recurse -Force ".windsurf\\rules\\*" "$TargetDir\\.windsurf\\rules\\"`,
      `Copy-Item -Recurse -Force ".github\\instructions\\*" "$TargetDir\\.github\\instructions\\"`,
      `Copy-Item -Recurse -Force "prompts\\*" "$TargetDir\\prompts\\"`,
      `Copy-Item -Recurse -Force "tools\\*" "$TargetDir\\tools\\"`,
      `Copy-Item -Recurse -Force ".mcp\\*" "$TargetDir\\.mcp\\"`,
      `Copy-Item -Force "AGENTS.md","CLAUDE.md","GEMINI.md","CONVENTIONS.md",".aider.conf.yml",".cursorrules",".windsurfrules",".clinerules" "$TargetDir\\"`,
      `Copy-Item -Force ".github\\copilot-instructions.md" "$TargetDir\\.github\\copilot-instructions.md"`,
      `Copy-Item -Force ".continue\\rules\\gamedev-architect.md" "$TargetDir\\.continue\\rules\\gamedev-architect.md"`,
      `Copy-Item -Force ".junie\\guidelines.md" "$TargetDir\\.junie\\guidelines.md"`,
      `Write-Host "Installed ${skills.length} GameDev AI skills into $TargetDir"`,
    ].join('\n'),
  });

  rawEntries.push({
    path: 'verify-skills.sh',
    content: [
      `#!/usr/bin/env bash`,
      `set -euo pipefail`,
      `TARGET_DIR="\${1:-.}"`,
      `MISSING=0`,
      `for slug in ${skills.map((s) => `"${s.slug}"`).join(' ')}; do`,
      `  if [ ! -f "$TARGET_DIR/.agents/skills/$slug/SKILL.md" ]; then`,
      `    echo "MISSING: .agents/skills/$slug/SKILL.md"`,
      `    MISSING=$((MISSING + 1))`,
      `  fi`,
      `done`,
      `if [ "$MISSING" -gt 0 ]; then`,
      `  echo "Verification failed: $MISSING skill files missing."`,
      `  exit 1`,
      `fi`,
      `echo "Verified all ${skills.length} skills in $TARGET_DIR"`,
    ].join('\n'),
  });

  // Compute checksums for manifest before appending skills-manifest.json
  const preManifestEntries = new Map<string, ZipFileEntry>();
  let duplicatePathsReplaced = 0;
  for (const entry of rawEntries) {
    if (preManifestEntries.has(entry.path)) {
      duplicatePathsReplaced++;
    }
    preManifestEntries.set(entry.path, entry);
  }

  const fileChecksums = Array.from(preManifestEntries.values())
    .sort((a, b) => a.path.localeCompare(b.path))
    .map((entry) => ({
      path: entry.path,
      bytes: new TextEncoder().encode(entry.content).length,
      crc32: crc32HexFromText(entry.content),
    }));

  const manifestObj = {
    schemaVersion: '2.1.0',
    name: 'gamedev-ai-skills-suite',
    engine: config.engine,
    language: config.language,
    platform: config.platform,
    targetFps: config.targetFps,
    drawCallBudget: config.drawCallBudget,
    modelProfile: config.modelProfile,
    tokenCompression: config.tokenCompression,
    diffFirstOnly: config.diffFirstOnly,
    skillsCount: skills.length,
    brokenHandoffsCount: brokenHandoffs.length,
    filesCount: fileChecksums.length + 1,
    skills: skills.map((s) => ({
      index: s.index,
      id: s.id,
      slug: s.slug,
      categoryId: s.categoryId || 'architecture',
      nameEn: s.nameEn,
      path: `.agents/skills/${s.slug}/SKILL.md`,
      copilotInstructions: `.github/instructions/${s.slug}.instructions.md`,
      cursorGlobs: formatCursorGlobs(s.cursorGlobs),
      handoffNextIds: s.handoffNextIds || [],
    })),
    checksums: fileChecksums,
  };

  const manifestJson = JSON.stringify(manifestObj, null, 2);
  preManifestEntries.set('skills-manifest.json', {
    path: 'skills-manifest.json',
    content: manifestJson,
  });

  const finalEntries = Array.from(preManifestEntries.values()).sort((a, b) =>
    a.path.localeCompare(b.path)
  );
  const zipReport = buildZipBlobWithReport(finalEntries);

  const estimatedTokens = estimateTokenCount(
    finalEntries.map((e) => e.content).join('\n')
  );

  return {
    entries: finalEntries,
    checksums: zipReport.checksums,
    fileCount: zipReport.fileCount,
    totalBytes: zipReport.totalBytes,
    estimatedTokens,
    duplicatePathsReplaced,
    brokenHandoffs,
    platformsCovered: [
      'OpenAI Codex / AGENTS.md',
      'Claude Code / CLAUDE.md',
      'Cursor (.cursorrules + .mdc)',
      'Windsurf (.windsurfrules + rules)',
      'GitHub Copilot (.instructions.md)',
      'Gemini CLI / Gems',
      'Cline / Roo Code',
      'Aider (CONVENTIONS.md + .aider.conf.yml)',
      'Continue.dev (.continue/rules/*.md)',
      'JetBrains Junie / Rider (.junie/guidelines.md)',
      'Reasoning Models (o3/o4, DeepSeek R1)',
      'Local & Compact Models (Ollama, Qwen, Llama)',
      'Load-on-Demand Bridge (tools/skill-router.mjs + .mcp)',
      'ChatGPT (Direct / Instructions / GPT)',
    ],
    manifestJson,
  };
}

export function createProjectSkillsZipBlob(
  config: SkillConfig,
  skills: StandaloneSkill[] = STANDALONE_SKILLS
): Blob {
  const entries = buildProjectPackage(config, skills).entries;
  return buildZipBlobWithReport(entries).blob;
}
