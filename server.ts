import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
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

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    res.json({
      status: 'ok',
      aiConfigured: Boolean(apiKey && apiKey !== 'MY_GEMINI_API_KEY'),
      timestamp: new Date().toISOString(),
    });
  });

  app.post('/api/copilot', async (req, res) => {
    try {
      const { question, contextSummary, history } = req.body ?? {};

      if (typeof question !== 'string' || !question.trim()) {
        res.status(400).json({ error: 'Please enter a question for the Ops Copilot.' });
        return;
      }

      if (!contextSummary || typeof contextSummary !== 'object') {
        res.status(400).json({ error: 'Missing active dataset context summary.' });
        return;
      }

      const ai = createGeminiClient();
      if (!ai) {
        res.status(503).json({
          error:
            'Gemini API key is not configured on the server. Please add GEMINI_API_KEY in Settings > Secrets to enable AI Ops Copilot.',
        });
        return;
      }

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter(
              (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
                Boolean(
                  m &&
                    typeof m === 'object' &&
                    ('role' in m) &&
                    ('content' in m) &&
                    typeof (m as { content: unknown }).content === 'string'
                )
            )
        : [];

      const conversationBlock =
        safeHistory.length > 0
          ? `\nRecent conversation:\n${safeHistory
              .map((m) => `${m.role === 'user' ? 'Owner' : 'Copilot'}: ${m.content}`)
              .join('\n')}\n`
          : '';

      const systemInstruction = `You are "Ask Your Books", the AI Operations & Finance Copilot inside VyaparPulse Ops for an Indian SME business owner.

STRICT GROUNDING RULES:
1. Answer STRICTLY using the JSON dataset summary provided in the prompt. Never invent party names, invoice numbers, SKUs, dates, or Rupee figures that are not present in the JSON.
2. If a user asks about something not in the dataset, clearly state that it is not present in the currently loaded books.
3. Always format currency in Indian numbering (e.g., ₹14,82,500 or ₹14.83 L) and dates in DD-MMM-YYYY.
4. Keep responses concise, executive-ready, and actionable (use short bullet points and bold party/invoice/SKU highlights).
5. When asked to draft a payment reminder, include exact invoice number, due date, overdue days, and pending Rupee amount from the dataset, ready to paste into WhatsApp or Email.`;

      const prompt = `CURRENTLY LOADED DATASET SUMMARY (JSON):
${JSON.stringify(contextSummary, null, 2)}
${conversationBlock}
BUSINESS OWNER QUESTION:
${question.trim()}`;

      const callGeminiWithRetry = async () => {
        const modelsToTry = [
          'gemini-4-hydrogen',
          'gemini-4-hydrogen',
          'gemini-3.1-flash-lite',
        ];
        let lastErr: unknown;
        for (let attempt = 0; attempt < modelsToTry.length; attempt += 1) {
          try {
            return await ai.models.generateContent({
              model: modelsToTry[attempt],
              contents: prompt,
              config: {
                systemInstruction,
              },
            });
          } catch (err: unknown) {
            lastErr = err;
            const e = err as { status?: number; message?: string };
            const isTransient =
              e?.status === 503 ||
              e?.status === 429 ||
              /UNAVAILABLE|high demand|overloaded|503/i.test(e?.message ?? '');
            if (!isTransient || attempt === modelsToTry.length - 1) {
              throw err;
            }
            await new Promise((resolve) =>
              setTimeout(resolve, 600 * (attempt + 1))
            );
          }
        }
        throw lastErr;
      };

      const response = await callGeminiWithRetry();

      const answer = response.text?.trim();
      if (!answer) {
        res.status(502).json({
          error:
            'The AI Copilot returned an empty response. Please try rephrasing your question.',
        });
        return;
      }

      res.json({ answer });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      const rawMessage =
        errorObj?.message || 'Unable to reach Gemini API right now.';

      if (
        status === 403 ||
        status === 400 ||
        /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage)
      ) {
        res.status(status).json({
          error:
            'Gemini API authentication failed. Please check GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
        res.status(429).json({
          error:
            'Gemini API rate limit reached. Please wait a moment and try again.',
        });
        return;
      }

      if (status === 503 || /UNAVAILABLE|high demand/i.test(rawMessage)) {
        res.status(503).json({
          error:
            'Gemini AI is temporarily experiencing high demand. Please click Retry in a few seconds.',
        });
        return;
      }

      res.status(500).json({
        error: 'Unable to complete the AI Copilot request right now. Please try again.',
      });
    }
  });

  if (!isProduction) {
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
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VyaparPulse Ops server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start VyaparPulse Ops server:', err);
  process.exit(1);
});
