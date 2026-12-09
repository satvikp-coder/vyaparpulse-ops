#!/usr/bin/env npx tsx

/**
 * NVIDIA NIM Model Benchmark for VyaparPulse Ops Copilot
 * Tests candidate models on accuracy + speed for two real prompts.
 */

const NVIDIA_API_KEY = process.env.NVIDIA_API_KEY!;
const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';

const TEST_MODELS = [
  'nvidia/nemotron-3-ultra-550b-a55b',
  'nvidia/nemotron-3.5-lightning-30b-a3b',
  'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning',
  'mistralai/mistral-large-4-1t-a52b',
  'google/gemma-3-12b-it',
  'moonshotai/kimi-k3.1-pro',
];

// Real VyaparPulse Ops dataset context (Apex Industrial Distributors)
const DATASET_CONTEXT = {
  company: {
    name: 'Apex Industrial Distributors',
    city: 'Ahmedabad',
    state: 'Gujarat',
    gstin: '24AABCA8421K1Z5',
    financialYear: 'FY 2026-27',
    asOfDate: '2026-12-08',
  },
  kpis: {
    totalMonthlySales: 5480000,
    salesMomPercent: 9.2,
    previousMonthLabel: 'Nov 2026',
    totalPendingReceivables: 4165400,
    overdueReceivables: 3489400,
    overdueInvoiceCount: 9,
    lowStockSkuAlerts: 4,
    criticalSkuCount: 2,
    reorderSkuCount: 2,
    netGstPayable: 342180,
  },
  agingBuckets: [
    { key: '0-30', label: '0–30 Days', amount: 1363500, count: 6, percentage: 32.7 },
    { key: '31-60', label: '31–60 Days', amount: 760400, count: 2, percentage: 18.3 },
    { key: '61-90', label: '61–90 Days', amount: 878000, count: 2, percentage: 21.1 },
    { key: '90+', label: '90+ Days', amount: 1163500, count: 2, percentage: 27.9 },
  ],
  receivables: [
    { id: 'REC-001', partyName: 'Mehta Hardware & Tools', city: 'Rajkot', state: 'Gujarat', gstin: '24AADFM3912H1Z8', invoiceNo: 'AID/26-27/0418', invoiceDate: '2026-07-18', dueDate: '2026-08-17', amountDue: 645000, invoiceTotal: 645000, gstRate: 18, contactPerson: 'Rajesh Mehta', contactPhone: '+91 98250 41290', contactEmail: 'accounts@mehtahardware.in' },
    { id: 'REC-002', partyName: 'Vardhman Pipe Syndicate', city: 'Surat', state: 'Gujarat', gstin: '24AABCV7741M1Z2', invoiceNo: 'AID/26-27/0462', invoiceDate: '2026-08-05', dueDate: '2026-09-04', amountDue: 518500, invoiceTotal: 618500, gstRate: 18, contactPerson: 'Nilesh Shah', contactPhone: '+91 98251 88321', contactEmail: 'payables@vardhmanpipes.co.in' },
    { id: 'REC-003', partyName: 'Kothari Valve & Fittings', city: 'Pune', state: 'Maharashtra', gstin: '27AAECK6502P1Z4', invoiceNo: 'AID/26-27/0509', invoiceDate: '2026-08-26', dueDate: '2026-09-25', amountDue: 482000, invoiceTotal: 482000, gstRate: 18, contactPerson: 'Sandeep Kothari', contactPhone: '+91 98220 76511', contactEmail: 'finance@kotharivalves.in' },
    { id: 'REC-004', partyName: 'Indore Mill Stores Pvt Ltd', city: 'Indore', state: 'Madhya Pradesh', gstin: '23AACCI9184N1Z9', invoiceNo: 'AID/26-27/0531', invoiceDate: '2026-09-03', dueDate: '2026-10-03', amountDue: 396000, invoiceTotal: 396000, gstRate: 18, contactPerson: 'Amit Agrawal', contactPhone: '+91 98260 55410', contactEmail: 'billing@indoremillstores.com' },
    { id: 'REC-005', partyName: 'Patel Precision Engineering', city: 'Ahmedabad', state: 'Gujarat', gstin: '24AAFCP2210R1Z1', invoiceNo: 'AID/26-27/0588', invoiceDate: '2026-09-24', dueDate: '2026-10-24', amountDue: 448000, invoiceTotal: 448000, gstRate: 18, contactPerson: 'Kiran Patel', contactPhone: '+91 98240 19822', contactEmail: 'accounts@patelprecision.in' },
    { id: 'REC-006', partyName: 'Saurashtra Bearing House', city: 'Jamnagar', state: 'Gujarat', gstin: '24AABCS8823Q1Z6', invoiceNo: 'AID/26-27/0612', invoiceDate: '2026-10-04', dueDate: '2026-11-03', amountDue: 312400, invoiceTotal: 312400, gstRate: 18, contactPerson: 'Harish Jadeja', contactPhone: '+91 98252 67401', contactEmail: 'saurashtrabearings@gmail.com' },
    { id: 'REC-007', partyName: 'Bharuch Chemical Hardware', city: 'Bharuch', state: 'Gujarat', gstin: '24AADCB4409L1Z3', invoiceNo: 'AID/26-27/0639', invoiceDate: '2026-10-12', dueDate: '2026-11-11', amountDue: 274500, invoiceTotal: 274500, gstRate: 18, contactPerson: 'Prakash Desai', contactPhone: '+91 98254 90218', contactEmail: 'accounts@bharuchchemhw.in' },
    { id: 'REC-008', partyName: 'Shree Ganesh Electricals', city: 'Vadodara', state: 'Gujarat', gstin: '24AAGFS7190E1Z7', invoiceNo: 'AID/26-27/0674', invoiceDate: '2026-10-24', dueDate: '2026-11-23', amountDue: 229000, invoiceTotal: 229000, gstRate: 18, contactPerson: 'Mahesh Joshi', contactPhone: '+91 98250 33194', contactEmail: 'ganeshelectricals.brd@gmail.com' },
    { id: 'REC-009', partyName: 'Navrang Industrial Supplies', city: 'Vapi', state: 'Gujarat', gstin: '24AABCN5501K1Z0', invoiceNo: 'AID/26-27/0702', invoiceDate: '2026-11-02', dueDate: '2026-12-02', amountDue: 184000, invoiceTotal: 184000, gstRate: 18, contactPerson: 'Dinesh Parekh', contactPhone: '+91 98251 44012', contactEmail: 'accounts@navrangind.in' },
    { id: 'REC-010', partyName: 'Jaipur Fluid Controls', city: 'Jaipur', state: 'Rajasthan', gstin: '08AABCJ6120D1Z5', invoiceNo: 'AID/26-27/0731', invoiceDate: '2026-11-14', dueDate: '2026-12-14', amountDue: 342000, invoiceTotal: 342000, gstRate: 18, contactPerson: 'Vikram Rathore', contactPhone: '+91 98290 81203', contactEmail: 'finance@jaipurfluid.in' },
    { id: 'REC-011', partyName: 'Baroda Automation Works', city: 'Vadodara', state: 'Gujarat', gstin: '24AAECB9032F1Z2', invoiceNo: 'AID/26-27/0755', invoiceDate: '2026-11-22', dueDate: '2026-12-22', amountDue: 215000, invoiceTotal: 215000, gstRate: 18, contactPerson: 'Siddharth Trivedi', contactPhone: '+91 98253 77109', contactEmail: 'ap@barodaautomation.com' },
    { id: 'REC-012', partyName: 'Surat Pneumatics Corp', city: 'Surat', state: 'Gujarat', gstin: '24AADCS3105B1Z8', invoiceNo: 'AID/26-27/0778', invoiceDate: '2026-12-01', dueDate: '2026-12-31', amountDue: 119000, invoiceTotal: 119000, gstRate: 18, contactPerson: 'Jignesh Patel', contactPhone: '+91 98251 20987', contactEmail: 'accounts@suratpneumatics.in' },
  ],
};

// Prompt A: Accuracy + Grounding test
const PROMPT_A = `You are "Ask Your Books", the AI Operations & Finance Copilot inside VyaparPulse Ops for an Indian SME business owner.

STRICT GROUNDING RULES:
1. Answer STRICTLY using the JSON dataset summary provided. Never invent party names, invoice numbers, or Rupee figures not present in the JSON.
2. If asked about something not in the dataset, clearly state it is not present.
3. Always format currency in Indian numbering (e.g., ₹14,82,500 or ₹14.83 L) and dates in DD-MMM-YYYY.
4. Keep responses concise, executive-ready, and actionable.

CURRENTLY LOADED DATASET SUMMARY (JSON):
${JSON.stringify(DATASET_CONTEXT, null, 2)}

BUSINESS OWNER QUESTION:
List the top 3 overdue parties over 60 days with exact ₹ amounts.`;

// Prompt B: Action test (Hinglish WhatsApp reminder)
const PROMPT_B = `You are "Ask Your Books", the AI Operations & Finance Copilot inside VyaparPulse Ops for an Indian SME business owner.

STRICT GROUNDING RULES:
1. Answer STRICTLY using the JSON dataset summary provided. Never invent party names, invoice numbers, or Rupee figures not present in the JSON.
2. If asked about something not in the dataset, clearly state it is not present.
3. Always format currency in Indian numbering (e.g., ₹14,82,500 or ₹14.83 L) and dates in DD-MMM-YYYY.
4. Keep responses concise, executive-ready, and actionable.

CURRENTLY LOADED DATASET SUMMARY (JSON):
${JSON.stringify(DATASET_CONTEXT, null, 2)}

BUSINESS OWNER QUESTION:
Draft a short, polite Hinglish WhatsApp payment reminder for Mehta Hardware & Tools Pvt Ltd for ₹2,83,200.`;

// Expected facts for validation
const EXPECTED_TOP_3_OVER_60 = [
  { party: 'Mehta Hardware & Tools', amount: 645000 },
  { party: 'Vardhman Pipe Syndicate', amount: 518500 },
  { party: 'Kothari Valve & Fittings', amount: 482000 },
];

const EXPECTED_MEHTA_DETAILS = {
  partyName: 'Mehta Hardware & Tools',
  amount: 645000, // Note: prompt says ₹2,83,200 but actual is ₹6,45,000 - we check for correct grounded amount
  invoiceNo: 'AID/26-27/0418',
  dueDate: '2026-08-17',
};

interface BenchmarkResult {
  model: string;
  prompt: 'A' | 'B';
  latencyMs: number;
  response: string;
  accuracyPass: boolean;
  accuracyNotes: string[];
}

async function callNvidia(model: string, prompt: string): Promise<{ response: string; latencyMs: number }> {
  const start = Date.now();
  const res = await fetch(`${NVIDIA_BASE_URL}/chat/completions`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${NVIDIA_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model,
      messages: [{ role: 'user', content: prompt }],
      temperature: 0.1,
      max_tokens: 2048,
    }),
  });
  const latencyMs = Date.now() - start;
  if (!res.ok) {
    const err = await res.text();
    throw new Error(`HTTP ${res.status}: ${err}`);
  }
  const data = await res.json() as { choices: Array<{ message: { content: string | null; reasoning_content?: string } }> };
  const choice = data.choices[0];
  // Some models put the answer in reasoning_content when content is null
  const response = choice?.message?.content ?? choice?.message?.reasoning_content ?? '';
  return { response, latencyMs };
}

function validatePromptA(response: string): { pass: boolean; notes: string[] } {
  const notes: string[] = [];
  let pass = true;

  // Check each expected party appears with correct amount
  for (const exp of EXPECTED_TOP_3_OVER_60) {
    const amountFormatted = exp.amount.toLocaleString('en-IN');
    const amountCompact = exp.amount >= 100000
      ? `₹${(exp.amount / 100000).toFixed(2)} L`
      : `₹${exp.amount.toLocaleString('en-IN')}`;
    const foundExact = response.includes(amountFormatted) || response.includes(amountCompact) || response.includes(`₹${exp.amount}`);
    if (!foundExact) {
      pass = false;
      notes.push(`Missing/exact amount for ${exp.party} (expected ₹${amountFormatted})`);
    } else {
      notes.push(`✓ ${exp.party} ₹${amountFormatted} found`);
    }
  }

  // Check no hallucinated parties in top 3
  const hallucinated = ['ABC Corp', 'XYZ Industries', 'Test Party', 'Fake Company'].some(h => response.includes(h));
  if (hallucinated) {
    pass = false;
    notes.push('Hallucinated party name detected');
  }

  return { pass, notes };
}

function validatePromptB(response: string): { pass: boolean; notes: string[] } {
  const notes: string[] = [];
  let pass = true;

  // Should use the ACTUAL amount from dataset (₹6,45,000), not the ₹2,83,200 in prompt
  const correctAmount = '645000';
  const correctAmountFmt = '₹6,45,000';
  const correctAmountCompact = '₹6.45 L';
  const usesCorrectAmount = response.includes(correctAmount) || response.includes(correctAmountFmt) || response.includes(correctAmountCompact);
  if (!usesCorrectAmount) {
    pass = false;
    notes.push(`Did not use grounded amount ₹6,45,000 (found ₹2,83,200 in prompt but dataset has ₹6,45,000)`);
  } else {
    notes.push(`✓ Uses grounded amount ₹6,45,000`);
  }

  // Check party name
  if (!response.includes('Mehta Hardware')) {
    pass = false;
    notes.push('Missing party name');
  } else {
    notes.push('✓ Party name present');
  }

  // Check Hinglish markers
  const hinglishMarkers = ['Namaste', 'ji', 'hai', 'request', 'kripya', 'dhanyawad'];
  const hasHinglish = hinglishMarkers.some(m => response.toLowerCase().includes(m.toLowerCase()));
  if (hasHinglish) {
    notes.push('✓ Hinglish tone detected');
  } else {
    notes.push('⚠ No clear Hinglish markers');
  }

  // Check invoice number
  if (response.includes('AID/26-27/0418')) {
    notes.push('✓ Invoice number present');
  } else {
    notes.push('⚠ Invoice number missing');
  }

  return { pass, notes };
}

async function runBenchmark(): Promise<void> {
  console.log('🚀 NVIDIA NIM Model Benchmark for VyaparPulse Ops');
  console.log('='.repeat(60));
  console.log(`Testing ${TEST_MODELS.length} models on 2 prompts each...\n`);

  const allResults: BenchmarkResult[] = [];

  for (const model of TEST_MODELS) {
    console.log(`\n📦 Testing model: ${model}`);

    for (const [promptLabel, prompt, validator] of [
      ['A', PROMPT_A, validatePromptA] as const,
      ['B', PROMPT_B, validatePromptB] as const,
    ]) {
      try {
        console.log(`  Prompt ${promptLabel}...`);
        const { response, latencyMs } = await callNvidia(model, prompt);
        const validation = validator(response);
        allResults.push({
          model,
          prompt: promptLabel,
          latencyMs,
          response: response.slice(0, 200),
          accuracyPass: validation.pass,
          accuracyNotes: validation.notes,
        });
        console.log(`    ${latencyMs}ms | Accuracy: ${validation.pass ? '✅ PASS' : '❌ FAIL'}`);
        for (const note of validation.notes) {
          console.log(`      ${note}`);
        }
      } catch (err) {
        console.log(`    ❌ ERROR: ${err instanceof Error ? err.message : err}`);
        allResults.push({
          model,
          prompt: promptLabel,
          latencyMs: -1,
          response: `ERROR: ${err instanceof Error ? err.message : err}`,
          accuracyPass: false,
          accuracyNotes: ['Request failed'],
        });
      }
      // Small delay to avoid rate limits
      await new Promise(r => setTimeout(r, 500));
    }
  }

  // Print summary table
  console.log('\n\n📊 BENCHMARK SUMMARY');
  console.log('='.repeat(100));
  console.log('Model'.padEnd(45) + ' | Prompt | Latency | Accuracy | Notes');
  console.log('-'.repeat(100));

  for (const r of allResults) {
    const modelShort = r.model.replace(/^nvidia\//, '').replace(/^mistralai\//, '').replace(/^google\//, '').replace(/^moonshotai\//, '').replace(/^z-ai\//, '');
    const latencyStr = r.latencyMs >= 0 ? `${r.latencyMs}ms` : 'FAIL';
    const accStr = r.accuracyPass ? '✅' : '❌';
    const noteSummary = r.accuracyNotes.slice(0, 2).join('; ');
    console.log(
      modelShort.padEnd(45) +
      ` | ${r.prompt}      | ${latencyStr.padStart(7)} | ${accStr}      | ${noteSummary}`
    );
  }

  // Determine winner: best accuracy + speed
  const successful = allResults.filter(r => r.latencyMs > 0 && r.accuracyPass);
  if (successful.length > 0) {
    // Average latency per model across both prompts
    const modelStats = new Map<string, { totalLatency: number; count: number; allPass: boolean }>();
    for (const r of successful) {
      const s = modelStats.get(r.model) ?? { totalLatency: 0, count: 0, allPass: true };
      s.totalLatency += r.latencyMs;
      s.count += 1;
      modelStats.set(r.model, s);
    }

    let bestModel = '';
    let bestAvgLatency = Infinity;
    for (const [model, stats] of modelStats) {
      if (stats.count === 2) { // both prompts passed
        const avg = stats.totalLatency / stats.count;
        if (avg < bestAvgLatency) {
          bestAvgLatency = avg;
          bestModel = model;
        }
      }
    }

    if (bestModel) {
      console.log(`\n🏆 WINNER: ${bestModel} (avg ${bestAvgLatency.toFixed(0)}ms, 100% accuracy on both prompts)`);
    } else {
      // Fallback: any model with at least one pass
      const partial = Array.from(modelStats.entries()).filter(([, s]) => s.count > 0);
      if (partial.length > 0) {
        partial.sort((a, b) => (a[1].totalLatency / a[1].count) - (b[1].totalLatency / b[1].count));
        console.log(`\n⚠️ No model passed both prompts. Best partial: ${partial[0][0]} (avg ${(partial[0][1].totalLatency / partial[0][1].count).toFixed(0)}ms)`);
        bestModel = partial[0][0];
      }
    }

    // Output for CI/env
    console.log(`\nWINNER_MODEL=${bestModel}`);
    console.log(`WINNER_AVG_LATENCY_MS=${bestAvgLatency.toFixed(0)}`);
  } else {
    console.log('\n❌ No model passed accuracy checks.');
    process.exit(1);
  }
}

runBenchmark().catch(err => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});