import type { Express } from 'express';

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

function getNvidiaModel(): string {
  return process.env.NVIDIA_MODEL?.trim() || 'nvidia/nemotron-3.5-lightning-30b-a3b';
}

function getNvidiaApiKey(): string | null {
  const key = process.env.NVIDIA_API_KEY?.trim();
  return key && key !== 'MY_NVIDIA_API_KEY' ? key : null;
}

async function callNvidiaChat(
  apiKey: string,
  model: string,
  systemInstruction: string,
  userPrompt: string
): Promise<string> {
  const res = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: systemInstruction },
        { role: 'user', content: userPrompt },
      ],
      temperature: 0.1,
      max_tokens: 2048,
    }),
  });

  if (!res.ok) {
    const errText = await res.text();
    const err = new Error(`NVIDIA NIM HTTP ${res.status}: ${errText}`);
    (err as any).status = res.status;
    throw err;
  }

  const data = await res.json() as {
    choices: Array<{ message: { content: string | null; reasoning_content?: string } }>;
  };
  const choice = data.choices[0];
  return choice?.message?.content ?? choice?.message?.reasoning_content ?? '';
}

export function registerCopilotRoute(app: Express): void {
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

      const apiKey = getNvidiaApiKey();
      if (!apiKey) {
        res.status(503).json({
          error: 'NVIDIA_API_KEY is not configured on the server. Add NVIDIA_API_KEY to enable AI Ops Copilot.',
        });
        return;
      }

      const model = getNvidiaModel();

      const safeHistory = Array.isArray(history)
        ? history
            .slice(-6)
            .filter(
              (m: unknown): m is { role: 'user' | 'assistant'; content: string } =>
                Boolean(
                  m && typeof m === 'object' && 'role' in m && 'content' in m &&
                    typeof (m as { content: unknown }).content === 'string'
                )
            )
        : [];
      const conversationBlock = safeHistory.length > 0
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

      const answer = await callNvidiaChat(apiKey, model, systemInstruction, prompt);
      if (!answer || !answer.trim()) {
        res.status(502).json({ error: 'The AI Copilot returned an empty response. Please try rephrasing your question.' });
        return;
      }
      res.json({ answer });
    } catch (err: unknown) {
      const errorObj = err as { status?: number; message?: string };
      const status = typeof errorObj?.status === 'number' ? errorObj.status : 500;
      const rawMessage = errorObj?.message || 'Unable to reach NVIDIA NIM right now.';
      if (status === 401 || status === 403 || /API_KEY_INVALID|UNAUTHORIZED|PERMISSION_DENIED/i.test(rawMessage)) {
        res.status(401).json({ error: 'NVIDIA NIM authentication failed. Please check NVIDIA_API_KEY.' });
      } else if (status === 429 || /RATE_LIMIT|RESOURCE_EXHAUSTED/i.test(rawMessage)) {
        res.status(429).json({ error: 'NVIDIA NIM rate limit reached. Please wait a moment and try again.' });
      } else if (status === 503 || /UNAVAILABLE|OVERLOADED|high demand|max_wait_ms/i.test(rawMessage)) {
        res.status(503).json({ error: 'NVIDIA NIM is temporarily experiencing high demand. Please retry shortly.' });
      } else if (status === 404) {
        res.status(503).json({ error: `Model "${getNvidiaModel()}" not available on this NVIDIA_API_KEY. Check NVIDIA_MODEL or model access.` });
      } else {
        res.status(500).json({ error: 'Unable to complete the AI Copilot request right now. Please try again.' });
      }
    }
  });
}
