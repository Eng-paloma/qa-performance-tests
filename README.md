# qa-performance-tests

Projeto profissional de **Testes de Performance** para compor um portfólio avançado de Quality Engineering, com foco em risco, comportamento em produção e decisão orientada por métricas.

---

## 1) Objetivo do projeto

Este projeto valida a capacidade de sistemas em diferentes condições de carga para responder a perguntas de negócio como:

- A plataforma suporta o volume esperado em horário de pico?
- Qual é o limite operacional antes de degradar a experiência do cliente?
- O sistema se recupera após picos abruptos?
- Há risco de degradação silenciosa em execuções longas?

### Valor para o negócio

- Redução de incidentes em produção (timeout, filas, indisponibilidade)
- Previsibilidade de capacidade e custos de infraestrutura
- Apoio a decisões de release com base em SLO/SLA
- Proteção de receita e experiência do cliente

---

## 2) Estratégia de testes

A estratégia combina quatro perfis de carga para cobrir comportamento esperado e extremos operacionais:

1. **Load test**: valida desempenho em condição normal/esperada.
2. **Stress test**: identifica limite de saturação e ponto de falha.
3. **Spike test**: avalia elasticidade e recuperação após picos abruptos.
4. **Soak test**: observa estabilidade por longo período (vazamento, degradação progressiva).

Princípios aplicados:

- Cenários realistas de uso (requisições representativas da jornada)
- Critérios objetivos com thresholds (latência, erro, disponibilidade)
- Reprodutibilidade via automação e parametrização por ambiente

---

## 3) Tipos de testes e riscos mitigados

### Load test

**Objetivo:** confirmar que o sistema atende a carga de operação esperada com tempo de resposta aceitável.

**Riscos mitigados:**
- Lentidão em horário comercial
- Degradação de UX e abandono
- Subdimensionamento de capacidade

### Stress test

**Objetivo:** elevar carga até observar saturação e comportamento de falha.

**Riscos mitigados:**
- Falhas catastróficas sem graceful degradation
- Ausência de limites operacionais claros
- Reações em cadeia (timeouts, retry storm)

### Spike test

**Objetivo:** simular aumentos repentinos de tráfego e medir recuperação.

**Riscos mitigados:**
- Instabilidade em campanhas/eventos
- Escalabilidade tardia
- Retomada lenta após pico

### Soak test

**Objetivo:** manter carga estável por período prolongado para detectar degradação cumulativa.

**Riscos mitigados:**
- Memory leak
- Exaustão de conexões/threads
- Queda progressiva de throughput ao longo das horas

---

## 4) Stack sugerida (moderna e realista)

- **K6**: execução de testes de carga em JavaScript/ESM
- **GitHub Actions**: execução contínua e evidência em pipeline
- **Métricas de observabilidade** (quando disponível): Prometheus/Grafana, APM, logs e traces

Motivo da escolha do K6:
- Curva de aprendizado rápida
- Script versionável e legível
- Thresholds nativos para gate de qualidade
- Boa integração com CI/CD

---

## 5) Estrutura de pastas

```text
qa-performance-tests/
├─ .github/
│  └─ workflows/
│     └─ performance-tests.yml
├─ scripts/
│  └─ perf-runner.mjs
├─ config/
│  └─ environments.js
├─ results/
│  └─ <tipo>/<run-id>/
│     ├─ raw.ndjson
│     ├─ summary.json
│     ├─ report.md
│     └─ report.html
├─ tests/
│  ├─ common/
│  │  ├─ helpers.js
│  │  └─ metrics.js
│  ├─ load/
│  │  └─ orders-api-load.js
│  ├─ stress/
│  │  └─ orders-api-stress.js
│  ├─ spike/
│  │  └─ orders-api-spike.js
│  └─ soak/
│     └─ orders-api-soak.js
├─ .gitignore
├─ package.json
└─ README.md
```

---

## 6) Métricas avaliadas

- **TPS / RPS**: taxa de processamento (transações/requisições por segundo)
- **Tempo de resposta**: média e distribuição
- **P95/P99**: percentis críticos para experiência real
- **Taxa de erro**: erros HTTP e falhas de validação
- **Disponibilidade percebida**: sucesso de checks funcionais sob carga

Exemplo de interpretação:
- Se $P95 > 800\,ms$ em carga nominal, há risco de impacto de UX.
- Se taxa de erro $>1\%$ em load, release deve ser reavaliado.

---

## 7) Como executar

### Pré-requisitos

- Node.js 20+
- K6 instalado **ou** binário local em `.tools/k6/...` (fallback automático no Windows)

### Variáveis opcionais

- `BASE_URL` (default: `https://test-api.k6.io`)
- `API_TOKEN` (se necessário)
- `TEST_DURATION` (override de duração, quando suportado)

### Comandos

- `npm run test:load`
- `npm run test:stress`
- `npm run test:spike`
- `npm run test:soak`
- `npm run test:all`

Exemplo com ambiente (PowerShell):

```bash
$env:BASE_URL="https://seu-ambiente.com"; npm run test:load
```

### Visualização dos resultados

Cada execução gera um diretório versionável por run-id em `results/<tipo>/<yyyyMMdd-HHmmss>/` com:

- `summary.json`: resumo oficial do K6
- `raw.ndjson`: série temporal crua (para análise avançada)
- `report.md`: relatório executivo em Markdown
- `report.html`: dashboard local para abrir no navegador

No fim da execução, o runner imprime os caminhos dos artefatos.

No Windows, para abrir o relatório HTML:

```bash
start results\load\<run-id>\report.html
```

---

## 8) Critérios de aceite de performance

> Ajuste os valores conforme SLO real da aplicação.

Critérios base sugeridos para carga nominal:

- `http_req_failed < 1%`
- `http_req_duration p(95) < 800ms`
- `http_req_duration p(99) < 1500ms`
- `checks > 99%`

Critérios de resiliência:

- Em spike, recuperação para baseline em até **5 minutos**
- Em stress, falha controlada (sem indisponibilidade total abrupta)
- Em soak, sem crescimento contínuo de erro/latência

---

## 9) Exemplos de cenários realistas

1. **Pico de abertura de vendas**
   - Aumento súbito de tráfego em poucos segundos.
   - Meta: manter erro baixo e recuperar rapidamente.

2. **Fechamento mensal (alto volume transacional)**
   - Carga sustentada por horas.
   - Meta: estabilidade sem degradação progressiva.

3. **Evento promocional com tráfego acima do planejado**
   - Carga acima da capacidade nominal.
   - Meta: identificar ponto de saturação com degradação previsível.

---

## 10) Boas práticas

- Isolar ambiente de testes para reduzir ruído
- Aquecer sistema antes de medir
- Correlacionar métricas de aplicação + infraestrutura
- Versionar cenários e thresholds junto do código
- Repetir execuções para reduzir falso positivo/negativo

## 11) Erros comuns a evitar

- Rodar teste em ambiente instável e tirar conclusão definitiva
- Avaliar só média e ignorar P95/P99
- Confundir gargalo de teste com gargalo da aplicação
- Falta de critérios objetivos de aprovação/reprovação

## 12) Integração com CI/CD (sugestão)

Fluxo recomendado:

1. Pull Request: executa **load curto** (smoke de performance)
2. Main branch (diário): executa load + spike
3. Janela controlada (semanal): executa stress e soak
4. Gate automático por thresholds (falha pipeline se violar SLO)

No workflow do projeto:

- execução via scripts (`npm run test:load` / `npm run test:spike`)
- publicação de artefatos (`summary.json`, `raw.ndjson`, `report.md`, `report.html`) para auditoria técnica

---

## 13) Como este projeto demonstra maturidade em QA

Este repositório evidencia maturidade porque:

- Conecta desempenho a risco de negócio e experiência de usuário
- Define critérios mensuráveis para decisão de release
- Considera operação real (pico, saturação, longa duração)
- Incentiva automação contínua e cultura de qualidade em produção

Em resumo, não é apenas “rodar carga”: é **engenharia de qualidade orientada por risco e confiabilidade operacional**.
