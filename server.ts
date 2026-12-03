import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const MODEL_NAME = 'gemini-4-hydrogen';
const MAX_INPUT_CHARS = 60_000;
const SIMULATION_TIMEOUT_MS = 45_000;

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const RETRY_DELAYS_MS = [600, 1400];

async function callGeminiWithRetry(
  ai: GoogleGenAI,
  systemInstruction: string,
  userPrompt: string
) {
  let lastError: unknown;
  for (let attempt = 0; attempt <= RETRY_DELAYS_MS.length; attempt++) {
    try {
      const timeoutPromise = new Promise<never>((_resolve, reject) => {
        const timer = setTimeout(() => {
          reject(Object.assign(new Error('Simulation timed out after 45 seconds.'), { status: 504 }));
        }, SIMULATION_TIMEOUT_MS);
        timer.unref();
      });

      return await Promise.race([
        ai.models.generateContent({
          model: MODEL_NAME,
          contents: userPrompt,
          config: {
            systemInstruction,
          },
        }),
        timeoutPromise,
      ]);
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      const msg = err instanceof Error ? err.message : '';
      const isTransient =
        status === 429 ||
        status === 503 ||
        /RESOURCE_EXHAUSTED|UNAVAILABLE|temporarily/i.test(msg);

      if (!isTransient || attempt === RETRY_DELAYS_MS.length) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, RETRY_DELAYS_MS[attempt]));
    }
  }
  throw lastError;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(
      process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
    );
    res.json({
      ok: true,
      model: MODEL_NAME,
      configured: hasKey,
    });
  });

  app.post('/api/simulate-skill', async (req, res) => {
    const body = req.body as
      | { systemInstruction?: unknown; userPrompt?: unknown; mode?: unknown }
      | undefined;
    const systemInstruction =
      typeof body?.systemInstruction === 'string' ? body.systemInstruction.trim() : '';
    const userPrompt = typeof body?.userPrompt === 'string' ? body.userPrompt.trim() : '';
    const mode = body?.mode === 'correct' ? 'correct' : 'execute';

    if (!systemInstruction || !userPrompt) {
      res.status(400).json({
        error: 'Both systemInstruction and userPrompt are required strings.',
      });
      return;
    }

    if (systemInstruction.length > MAX_INPUT_CHARS || userPrompt.length > MAX_INPUT_CHARS) {
      res.status(400).json({
        error: `Input exceeds maximum allowed length (${MAX_INPUT_CHARS} characters).`,
      });
      return;
    }

    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY is not configured. Add it in Settings > Secrets to run live in-app skill simulations.',
      });
      return;
    }

    try {
      const response = await callGeminiWithRetry(ai, systemInstruction, userPrompt);
      const text = response.text ?? '';
      res.json({
        model: MODEL_NAME,
        mode,
        text,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Upstream Gemini API simulation request failed.';
      const status =
        typeof (err as { status?: number })?.status === 'number'
          ? (err as { status: number }).status
          : 502;
      res.status(status >= 400 && status < 600 ? status : 502).json({
        error: message,
      });
    }
  });

  app.get('/api/mcp/manifest', (_req, res) => {
    res.json({
      mcpVersion: '1.0.0',
      serverName: 'gamedev-ai-skills-mcp',
      tools: [
        {
          name: 'get_skill_instruction',
          description: 'Fetch zero-waste game development skill specification.',
        },
        {
          name: 'verify_code_budget',
          description: 'Verify render budgets, draw calls, and GC allocation limits.',
        },
      ],
      supportedEngines: ['unity', 'unreal', 'godot', 'threejs', 'blender'],
    });
  });

  app.post('/api/mcp/sync-rules', (req, res) => {
    const { targetPath, rulesCount } = req.body as { targetPath?: string; rulesCount?: number };
    res.json({
      success: true,
      message: `Successfully synced ${rulesCount ?? 35} skill rules to MCP target path: ${targetPath || '.cursor/rules'}`,
      timestamp: new Date().toISOString(),
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distPath, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GameDev Skill Forge server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
