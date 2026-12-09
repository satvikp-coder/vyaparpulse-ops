#!/usr/bin/env npx tsx

const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY!;

async function test() {
  const prompt = `You are a finance copilot. Answer STRICTLY from the data below.

Dataset:
- Mehta Hardware & Tools: ₹6,45,000 (113 days overdue)
- Vardhman Pipe Syndicate: ₹5,18,500 (95 days overdue)
- Kothari Valve & Fittings: ₹4,82,000 (74 days overdue)
- Indore Mill Stores: ₹3,96,000 (66 days overdue)
- Patel Precision: ₹4,48,000 (45 days overdue)

Question: List the top 3 overdue parties over 60 days with exact ₹ amounts.`;

  const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${NVIDIA_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'nvidia/nemotron-3-ultra-550b-a55b',
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 256,
    }),
  });

  const text = await res.text();
  console.log('Raw response:', text);
  const data = JSON.parse(text);
  console.log('Parsed:', JSON.stringify(data, null, 2));
  console.log('Content:', data.choices[0]?.message?.content);
}

test().catch(console.error);