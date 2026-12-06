// Tiny graph runtime: executes nodes in order and keeps a trace that mirrors the
// SERV Graph Sharding view (node id, node type, model, latency, cost, mock flag).

export const NODE = { SCRIPT: 'SCRIPT', DECISION: 'DECISION·JEV', AGENT: 'AGENT' };

function llmTrace(graph, id, type, meta) {
  const why = meta.error || (meta.mocked === 'fallback' ? meta.note : null);
  return { graph, id, type, model: meta.model, ms: meta.ms, costUSD: meta.costUSD, mocked: meta.mocked, ...(why ? { error: why } : {}), ...(meta.guardBlocked ? { guardBlocked: true } : {}), ...(meta.retried ? { retried: true } : {}) };
}

export function createRun(graph) {
  const trace = [];
  const run = {
    graph,
    trace,
    /** Deterministic code node. fn is a plain JS function. */
    async script(id, fn) {
      const t0 = performance.now();
      const out = await fn();
      trace.push({ graph, id, type: NODE.SCRIPT, model: 'code', ms: +(performance.now() - t0).toFixed(2), costUSD: 0, mocked: false });
      return out;
    },
    /** Jev-style decision node: returns { data, meta } from serv.callStructured. */
    async decision(id, fn) {
      const { data, meta } = await fn();
      trace.push(llmTrace(graph, id, NODE.DECISION, meta));
      return { ...data, _meta: meta };
    },
    /** Constrained LLM node. */
    async agent(id, fn) {
      const { data, meta } = await fn();
      trace.push(llmTrace(graph, id, `${NODE.AGENT}·${meta.model}`, meta));
      return { ...data, _meta: meta };
    },
    totals() {
      return {
        nodes: trace.length,
        script: trace.filter((t) => t.type === NODE.SCRIPT).length,
        decision: trace.filter((t) => t.type === NODE.DECISION).length,
        agent: trace.filter((t) => t.type.startsWith(NODE.AGENT)).length,
        costUSD: +trace.reduce((s, t) => s + (t.costUSD || 0), 0).toFixed(6),
        mocked: trace.some((t) => t.mocked),
      };
    },
  };
  return run;
}
