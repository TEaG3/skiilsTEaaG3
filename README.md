# GameDev Universal AI Skill Forge & Multi-AI Export Studio

> **The Ultimate Multi-Engine Game Development AI Skill System, Routing Intelligence, and Zero-Waste Architecture Hub.**

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.x-blue?logo=typescript)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-blue?logo=react)](https://react.dev/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind-4-blue?logo=tailwindcss)](https://tailwindcss.com/)
[![Vite](https://img.shields.io/badge/Vite-8-blue?logo=vite)](https://vitejs.dev/)

---

## 🌟 Overview / نظرة عامة

**GameDev Universal AI Skill Forge** is a comprehensive, production-grade workspace designed for game developers, technical artists, and AI engineers. It bridges the gap between state-of-the-art AI models (GPT-6 Astra, Claude Sonnet 5, Gemini 3 Pro, DeepSeek V4 Pro, OpenAI o3/R1) and multi-engine game development (Unity, Unreal Engine 5, Godot 4, Three.js, Blender 4).

---

## 🚀 Key Features / الميزات الرئيسية

1. **35+ Specialist Skills (مهارات هندسة الألعاب المتخصصة)**:
   - Covers Architecture (FSM, Clean Code), Rendering Performance (SRP Batcher, Draw Calls), Shaders (GLSL/HLSL, Raymarching), 3D Animation (Foot IK, Blend Trees), Combat Systems (Hitboxes, Hitstop), Multiplayer Netcode (Server-Auth, Rollback), and Blender Python (bpy) automation.
2. **Multi-AI Exporter & Structured Handoffs**:
   - Compile and export skill suites tailored for ChatGPT, Claude, Cursor (`.mdc`), Windsurf, Copilot (`.github/instructions`), Aider (`CONVENTIONS.md`), and Continue.dev.
   - Built-in structured `handoffPayload` supporting model-specific instructions (o3 reasoning mode, Micro-DSL token-saving format, unified diffs).
3. **Interactive Game Playground & Profiler Sandbox**:
   - Playable 2D canvas physics simulation with Web Audio API sound synthesis and real-time GC Alloc / Draw Call estimations.
4. **Dependency Pipeline Editor (سلاسل العمل DAG)**:
   - Design multi-stage skill pipelines (e.g., Shader Optimization -> Render Tuning -> Memory GC), verify compliance, save/load via `localStorage`, and export/import as JSON.
5. **Performance Benchmark Reporter**:
   - Live gap analysis comparing your target frame budget (30/60/120 FPS) and draw call limits against expected script and physics overhead.
6. **Community Templates Hub**:
   - Browse, import, and run community-contributed skill templates and procedural generation workflows.
7. **CLI & MCP Integration**:
   - Full support for Git Bash, PowerShell, Bash, and Model Context Protocol (MCP) servers with live sync scripts (`install-skills.sh`).

---

## 📦 Installation & Setup / التثبيت والتشغيل

### Prerequisites
- Node.js (v18 or higher recommended)
- npm or pnpm

### Quick Start
```bash
# 1. Clone or download the repository
git clone https://github.com/your-username/gamedev-ai-skill-forge.git
cd gamedev-ai-skill-forge

# 2. Install dependencies
npm install

# 3. Run development server (with Express backend & Vite middleware)
npm run dev
```

### Building for Production
```bash
npm run build
npm run start
```

---

## 🛠️ CLI & MCP Integration / ربط المهارات عبر الطرفية و الـ MCP

You can link the skills directory directly to Cursor, Aider, or Claude Code using the provided installation script:

```bash
# Linux / macOS / Git Bash
chmod +x install-skills.sh
./install-skills.sh .

# Windows PowerShell
.\install-skills.ps1 -TargetDir "."
```

---

## 🌐 Publishing to GitHub / كيفية رفع المشروع على GitHub

To publish this repository and make it public for the community:

1. **Initialize Git (if not already done)**:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: GameDev Universal AI Skill Forge & Multi-AI Export Studio"
   ```

2. **Create a New Repository on GitHub**:
   - Go to [GitHub](https://github.com) and create a new public repository (e.g., `gamedev-ai-skill-forge`).

3. **Push to GitHub**:
   ```bash
   git branch -M main
   git remote add origin https://github.com/your-username/gamedev-ai-skill-forge.git
   git push -u origin main
   ```

---

## 📄 License / الترخيص

Distributed under the **MIT License**. See `LICENSE` for more information.
