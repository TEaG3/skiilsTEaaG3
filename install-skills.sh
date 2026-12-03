#!/usr/bin/env bash
# ==============================================================================
# GameDev AI Skills Suite — Automated Project Installer & Direct IDE Linker
# Supports: Linux, macOS (Terminal/Zsh), and Windows (Git Bash / MSYS2 / WSL)
# Targets: Cursor (.cursor/rules), Aider (CONVENTIONS.md), Windsurf, Claude, VS Code
# ==============================================================================

set -euo pipefail

MODE="copy"
TARGET_DIR="."

# Parse command line flags
while [[ $# -gt 0 ]]; do
  case "$1" in
    --link|-l)
      MODE="symlink"
      shift
      ;;
    --help|-h)
      echo "Usage: bash install-skills.sh [--link] [TARGET_PROJECT_DIR]"
      echo "  --link, -l : Create symbolic links instead of copying (for live sync)"
      exit 0
      ;;
    *)
      TARGET_DIR="$1"
      shift
      ;;
  esac
done

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
TARGET_DIR="$(cd "$TARGET_DIR" 2>/dev/null && pwd || echo "$TARGET_DIR")"

echo "=== GameDev AI Skills Installer ==="
echo "Mode: $MODE"
echo "Target Directory: $TARGET_DIR"

# 1. Create Target Directory Tree
mkdir -p "$TARGET_DIR/.agents/skills" \
         "$TARGET_DIR/.cursor/rules" \
         "$TARGET_DIR/.windsurf/rules" \
         "$TARGET_DIR/.claude/skills" \
         "$TARGET_DIR/.github/instructions" \
         "$TARGET_DIR/.continue/rules" \
         "$TARGET_DIR/.junie" \
         "$TARGET_DIR/prompts" \
         "$TARGET_DIR/tools" \
         "$TARGET_DIR/.mcp" \
         "$TARGET_DIR/skills"

copy_or_link() {
  local src="$1"
  local dest="$2"

  if [ ! -e "$src" ]; then
    return 0
  fi

  if [ "$MODE" = "symlink" ]; then
    ln -sfn "$src" "$dest"
  else
    if [ -d "$src" ]; then
      cp -r "$src"/* "$dest/" 2>/dev/null || true
    else
      cp -f "$src" "$dest"
    fi
  fi
}

# 2. Deploy Skill Folders
echo "-> Deploying specialist skills and agent configurations..."
if [ -d "$SCRIPT_DIR/.agents/skills" ]; then
  copy_or_link "$SCRIPT_DIR/.agents/skills" "$TARGET_DIR/.agents/skills"
fi
if [ -d "$SCRIPT_DIR/skills" ]; then
  copy_or_link "$SCRIPT_DIR/skills" "$TARGET_DIR/skills"
fi
if [ -d "$SCRIPT_DIR/.claude/skills" ]; then
  copy_or_link "$SCRIPT_DIR/.claude/skills" "$TARGET_DIR/.claude/skills"
fi

# 3. Direct Linking to Cursor IDE (.cursor/rules)
echo "-> Configuring Cursor IDE (.cursor/rules)..."
if [ -d "$SCRIPT_DIR/.cursor/rules" ]; then
  copy_or_link "$SCRIPT_DIR/.cursor/rules" "$TARGET_DIR/.cursor/rules"
fi
copy_or_link "$SCRIPT_DIR/.cursorrules" "$TARGET_DIR/.cursorrules"

# 4. Direct Linking to Aider CLI (CONVENTIONS.md & .aider.conf.yml)
echo "-> Configuring Aider Coding Assistant (CONVENTIONS.md & .aider.conf.yml)..."
copy_or_link "$SCRIPT_DIR/CONVENTIONS.md" "$TARGET_DIR/CONVENTIONS.md"
copy_or_link "$SCRIPT_DIR/.aider.conf.yml" "$TARGET_DIR/.aider.conf.yml"

# 5. Direct Linking to Windsurf, Copilot, Cline, Continue, Junie
echo "-> Deploying IDE instructions (Windsurf, Copilot, Cline, Junie)..."
copy_or_link "$SCRIPT_DIR/.windsurfrules" "$TARGET_DIR/.windsurfrules"
copy_or_link "$SCRIPT_DIR/.clinerules" "$TARGET_DIR/.clinerules"
copy_or_link "$SCRIPT_DIR/AGENTS.md" "$TARGET_DIR/AGENTS.md"
copy_or_link "$SCRIPT_DIR/CLAUDE.md" "$TARGET_DIR/CLAUDE.md"
copy_or_link "$SCRIPT_DIR/GEMINI.md" "$TARGET_DIR/GEMINI.md"
copy_or_link "$SCRIPT_DIR/INSTALLATION.md" "$TARGET_DIR/INSTALLATION.md"

if [ -f "$SCRIPT_DIR/.github/copilot-instructions.md" ]; then
  mkdir -p "$TARGET_DIR/.github"
  copy_or_link "$SCRIPT_DIR/.github/copilot-instructions.md" "$TARGET_DIR/.github/copilot-instructions.md"
fi

# 6. Deploy CLI Router & MCP Stdio Server
echo "-> Deploying on-demand skill router & MCP bridge (tools/skill-router.mjs)..."
if [ -d "$SCRIPT_DIR/tools" ]; then
  copy_or_link "$SCRIPT_DIR/tools" "$TARGET_DIR/tools"
  chmod +x "$TARGET_DIR/tools/skill-router.mjs" 2>/dev/null || true
fi
if [ -d "$SCRIPT_DIR/.mcp" ]; then
  copy_or_link "$SCRIPT_DIR/.mcp" "$TARGET_DIR/.mcp"
fi
copy_or_link "$SCRIPT_DIR/skills-manifest.json" "$TARGET_DIR/skills-manifest.json"

echo "====================================================================="
echo "Success: GameDev AI Skills Suite successfully deployed to: $TARGET_DIR"
echo "Cursor Rules: $TARGET_DIR/.cursor/rules/"
echo "Aider Conventions: $TARGET_DIR/CONVENTIONS.md"
echo "MCP Server: $TARGET_DIR/.mcp/gamedev-skills.json"
echo "Documentation: $TARGET_DIR/INSTALLATION.md"
echo "Run 'bash verify-skills.sh .' inside target to verify installation."
echo "====================================================================="
