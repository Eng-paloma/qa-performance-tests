import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();

const scenarios = {
  load: 'tests/load/orders-api-load.js',
  stress: 'tests/stress/orders-api-stress.js',
  spike: 'tests/spike/orders-api-spike.js',
  soak: 'tests/soak/orders-api-soak.js'
};

const type = process.argv[2];
if (!type || !scenarios[type]) {
  console.error('Uso: node scripts/perf-runner.mjs <load|stress|spike|soak>');
  process.exit(1);
}

const scriptPath = scenarios[type];
const timestamp = buildTimestamp();
const resultsDir = path.join(rootDir, 'results', type, timestamp);
mkdirSync(resultsDir, { recursive: true });

const summaryPath = path.join(resultsDir, 'summary.json');
const rawPath = path.join(resultsDir, 'raw.ndjson');
const reportHtmlPath = path.join(resultsDir, 'report.html');
const reportMdPath = path.join(resultsDir, 'report.md');

const k6Bin = resolveK6Binary(rootDir);

console.log(`\n[perf-runner] Tipo: ${type}`);
console.log(`[perf-runner] Script: ${scriptPath}`);
console.log(`[perf-runner] k6: ${k6Bin}`);
console.log(`[perf-runner] Resultados: ${path.relative(rootDir, resultsDir)}\n`);

const args = [
  'run',
  scriptPath,
  '--summary-trend-stats',
  'avg,min,med,max,p(90),p(95),p(99)',
  '--summary-export',
  summaryPath,
  '--out',
  `json=${rawPath}`
];
const child = spawn(k6Bin, args, { stdio: 'inherit' });

child.on('close', (code) => {
  if (code !== 0) {
    console.error(`\n[perf-runner] Execução finalizada com erro (exit code ${code}).`);
    process.exit(code ?? 1);
  }

  const summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
  const model = buildReportModel(type, timestamp, summary);

  writeFileSync(reportHtmlPath, renderHtmlReport(model), 'utf8');
  writeFileSync(reportMdPath, renderMarkdownReport(model), 'utf8');

  console.log('\n[perf-runner] Relatórios gerados com sucesso:');
  console.log(`- ${path.relative(rootDir, summaryPath)}`);
  console.log(`- ${path.relative(rootDir, rawPath)}`);
  console.log(`- ${path.relative(rootDir, reportMdPath)}`);
  console.log(`- ${path.relative(rootDir, reportHtmlPath)}\n`);
});

function resolveK6Binary(cwd) {
  if (process.env.K6_BIN) return process.env.K6_BIN;

  if (process.platform === 'win32') {
    const localWindows = path.join(cwd, '.tools', 'k6', 'k6-v2.0.0-windows-amd64', 'k6.exe');
    if (existsSync(localWindows)) return localWindows;
  }

  return 'k6';
}

function buildTimestamp() {
  const now = new Date();
  const yyyy = String(now.getFullYear());
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mi = String(now.getMinutes()).padStart(2, '0');
  const ss = String(now.getSeconds()).padStart(2, '0');
  return `${yyyy}${mm}${dd}-${hh}${mi}${ss}`;
}

function metricValue(metrics, metricName, valueKey, fallback = null) {
  const metric = metrics?.[metricName];
  if (!metric) return fallback;

  const direct = metric?.[valueKey];
  if (typeof direct === 'number') return direct;

  const nested = metric?.values?.[valueKey];
  if (typeof nested === 'number') return nested;

  if (valueKey === 'rate' && typeof metric?.rate === 'number') return metric.rate;
  if (valueKey === 'rate' && typeof metric?.value === 'number') return metric.value;

  return fallback;
}

function buildReportModel(typeLabel, timestampLabel, summary) {
  const metrics = summary.metrics ?? {};

  const kpis = {
    checksRate: metricValue(metrics, 'checks', 'rate', 0),
    failedRate: metricValue(metrics, 'http_req_failed', 'rate', 0),
    p95: metricValue(metrics, 'http_req_duration', 'p(95)', null),
    p99: metricValue(metrics, 'http_req_duration', 'p(99)', null),
    avgDuration: metricValue(metrics, 'http_req_duration', 'avg', null),
    rps: metricValue(metrics, 'http_reqs', 'rate', 0),
    totalRequests: metricValue(metrics, 'http_reqs', 'count', 0)
  };

  const thresholds = [];
  for (const [metricName, data] of Object.entries(metrics)) {
    const t = data?.thresholds;
    if (!t) continue;

    for (const [thresholdName, result] of Object.entries(t)) {
      const evaluation = evaluateThreshold(metrics, metricName, thresholdName);
      thresholds.push({
        metric: metricName,
        metricLabel: metricDisplayName(metricName),
        threshold: thresholdName,
        currentValue: evaluation.currentValue,
        ok: evaluation.ok,
        rawResult: result
      });
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    scenario: typeLabel,
    timestamp: timestampLabel,
    kpis,
    thresholds
  };
}

function renderMarkdownReport(model) {
  const thresholdRows = model.thresholds
    .map(
      (t) =>
        `| ${t.metricLabel} | ${t.threshold} | ${formatThresholdValue(t.currentValue)} | ${t.ok ? '✅ PASS' : '❌ FAIL'} |`
    )
    .join('\n');

  return [
    `# Performance Report - ${model.scenario.toUpperCase()}`,
    '',
    `- Generated at: ${model.generatedAt}`,
    `- Run ID: ${model.timestamp}`,
    '',
    '## KPI Summary',
    '',
    `- Taxa de sucesso dos checks: ${(model.kpis.checksRate * 100).toFixed(2)}%`,
    `- Taxa de falhas HTTP: ${(model.kpis.failedRate * 100).toFixed(2)}%`,
    `- Latência p95: ${formatMs(model.kpis.p95)}`,
    `- Latência p99: ${formatMs(model.kpis.p99)}`,
    `- Latência média: ${formatMs(model.kpis.avgDuration)}`,
    `- Throughput médio: ${model.kpis.rps.toFixed(2)} req/s`,
    `- Total de requisições: ${Math.round(model.kpis.totalRequests)}`,
    '',
    '## Threshold Results',
    '',
    '| Métrica | Regra | Valor atual | Resultado |',
    '|---|---|---|---|',
    thresholdRows || '| - | - | - | - |',
    ''
  ].join('\n');
}

function renderHtmlReport(model) {
  const thresholdRows = model.thresholds.length
    ? model.thresholds
        .map(
          (t) =>
            `<tr><td>${escapeHtml(t.metricLabel)}</td><td>${escapeHtml(t.threshold)}</td><td>${escapeHtml(
              formatThresholdValue(t.currentValue)
            )}</td><td class="${t.ok ? 'ok' : 'nok'}">${t.ok ? 'PASS' : 'FAIL'}</td></tr>`
        )
        .join('')
    : '<tr><td>-</td><td>-</td><td>-</td><td>-</td></tr>';

  const globalStatus = model.thresholds.every((t) => t.ok) ? 'Aprovado' : 'Reprovado';
  const globalStatusClass = model.thresholds.every((t) => t.ok) ? 'ok-pill' : 'nok-pill';

  return `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Performance Report - ${escapeHtml(model.scenario.toUpperCase())}</title>
  <style>
    :root {
      --bg: #0b0f19;
      --panel: #121826;
      --panel-soft: #0f1625;
      --border: #1e293b;
      --text: #e2e8f0;
      --muted: #94a3b8;
      --accent: #22d3ee;
      --ok: #22c55e;
      --nok: #ef4444;
      --warn: #f59e0b;
    }
    body { font-family: Inter, Segoe UI, Roboto, Arial, sans-serif; margin: 24px; color: var(--text); background: var(--bg); }
    h1, h2 { margin: 0; }
    .topbar { display:flex; justify-content:space-between; align-items:center; gap: 16px; margin-bottom: 18px; }
    .subtitle { color: var(--muted); margin-top: 6px; }
    .pill { padding: 6px 12px; border-radius: 999px; font-weight: 700; font-size: 12px; text-transform: uppercase; letter-spacing: .05em; }
    .ok-pill { background: rgba(34,197,94,.15); color: #86efac; border: 1px solid rgba(34,197,94,.35); }
    .nok-pill { background: rgba(239,68,68,.15); color: #fca5a5; border: 1px solid rgba(239,68,68,.35); }
    .grid { display:grid; grid-template-columns: repeat(auto-fit, minmax(220px,1fr)); gap: 12px; margin: 18px 0 24px; }
    .card { background: linear-gradient(180deg, var(--panel), var(--panel-soft)); border:1px solid var(--border); border-radius:14px; padding:16px; }
    .label { color: var(--muted); font-size:12px; text-transform:uppercase; letter-spacing:.06em; margin-bottom:8px; }
    .value { font-size:30px; font-weight:800; line-height:1.1; }
    .hint { font-size:12px; color: var(--muted); margin-top: 8px; }
    .section { margin-top: 8px; margin-bottom: 10px; }
    .table-wrap { background: var(--panel); border:1px solid var(--border); border-radius:14px; overflow:hidden; }
    table { width:100%; border-collapse: collapse; }
    th, td { text-align:left; padding:12px 14px; border-bottom:1px solid var(--border); }
    th { color: #cbd5e1; background: #0f172a; font-size: 13px; text-transform: uppercase; letter-spacing:.04em; }
    tr:hover td { background: rgba(148,163,184,.05); }
    .ok { color: #86efac; font-weight:700; }
    .nok { color: #fca5a5; font-weight:700; }
    .accent { color: var(--accent); }
  </style>
</head>
<body>
  <div class="topbar">
    <div>
      <h1>Performance Report <span class="accent">${escapeHtml(model.scenario.toUpperCase())}</span></h1>
      <div class="subtitle">Gerado em ${escapeHtml(model.generatedAt)} | Run ID ${escapeHtml(model.timestamp)}</div>
    </div>
    <div class="pill ${globalStatusClass}">${globalStatus}</div>
  </div>

  <section class="grid">
    <div class="card"><div class="label">Taxa de sucesso (checks)</div><div class="value">${(model.kpis.checksRate * 100).toFixed(2)}%</div><div class="hint">Quanto maior, melhor</div></div>
    <div class="card"><div class="label">Taxa de falha HTTP</div><div class="value">${(model.kpis.failedRate * 100).toFixed(2)}%</div><div class="hint">Quanto menor, melhor</div></div>
    <div class="card"><div class="label">Latência p95</div><div class="value">${formatMs(model.kpis.p95)}</div><div class="hint">95% das requisições abaixo desse valor</div></div>
    <div class="card"><div class="label">Latência p99</div><div class="value">${formatMs(model.kpis.p99)}</div><div class="hint">Cauda de latência sob pico</div></div>
    <div class="card"><div class="label">Latência média</div><div class="value">${formatMs(model.kpis.avgDuration)}</div><div class="hint">Visão geral de resposta</div></div>
    <div class="card"><div class="label">Throughput médio</div><div class="value">${model.kpis.rps.toFixed(2)} req/s</div><div class="hint">Taxa média de requisições</div></div>
    <div class="card"><div class="label">Total de requisições</div><div class="value">${Math.round(model.kpis.totalRequests)}</div><div class="hint">Volume total processado</div></div>
  </section>

  <h2 class="section">Regras de aceite (Thresholds)</h2>
  <div class="table-wrap">
    <table>
      <thead><tr><th>Métrica</th><th>Regra</th><th>Valor atual</th><th>Status</th></tr></thead>
      <tbody>${thresholdRows}</tbody>
    </table>
  </div>
</body>
</html>`;
}

function evaluateThreshold(metrics, metricName, thresholdExpression) {
  const parsed = parseThresholdExpression(thresholdExpression);
  if (!parsed) {
    return { ok: false, currentValue: null };
  }

  const currentValue = metricValue(metrics, metricName, parsed.stat, null);
  if (typeof currentValue !== 'number') {
    return { ok: false, currentValue: null };
  }

  return {
    currentValue,
    ok: compare(currentValue, parsed.operator, parsed.target)
  };
}

function parseThresholdExpression(expression) {
  const raw = String(expression).replace(/\s+/g, '');
  const match = raw.match(/^(p\(\d+\)|rate|avg|min|max|med|count)(<=|>=|<|>)(-?\d+(?:\.\d+)?)$/i);
  if (!match) return null;

  return {
    stat: match[1],
    operator: match[2],
    target: Number(match[3])
  };
}

function compare(currentValue, operator, targetValue) {
  if (operator === '<') return currentValue < targetValue;
  if (operator === '>') return currentValue > targetValue;
  if (operator === '<=') return currentValue <= targetValue;
  if (operator === '>=') return currentValue >= targetValue;
  return false;
}

function metricDisplayName(metricName) {
  const labels = {
    http_req_duration: 'Latência de resposta HTTP',
    http_req_failed: 'Taxa de falha HTTP',
    checks: 'Taxa de sucesso dos checks',
    http_reqs: 'Volume de requisições'
  };

  return labels[metricName] || metricName;
}

function formatMs(value) {
  return typeof value === 'number' ? `${value.toFixed(2)} ms` : 'N/A';
}

function formatThresholdValue(value) {
  return typeof value === 'number' ? value.toFixed(4) : 'N/A';
}

function escapeHtml(text) {
  return String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
