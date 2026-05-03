import { useState, useEffect } from "react";

const INF = Infinity;
const fmt = v => v === INF ? "∞" : v === -INF ? "-∞" : String(v);
const rnd = () => Math.floor(Math.random() * 10);

// ── Tree builder ──────────────────────────────────────────────────────────────
const buildTree = () => ({
  id: "root", type: "max",
  children: [
    {
      id: "A", type: "min", children: [
        { id: "A1", type: "max", children: [{ id: "A1a", type: "leaf", value: rnd() }, { id: "A1b", type: "leaf", value: rnd() }] },
        { id: "A2", type: "max", children: [{ id: "A2a", type: "leaf", value: rnd() }, { id: "A2b", type: "leaf", value: rnd() }] },
      ]
    },
    {
      id: "B", type: "min", children: [
        { id: "B1", type: "max", children: [{ id: "B1a", type: "leaf", value: rnd() }, { id: "B1b", type: "leaf", value: rnd() }] },
        { id: "B2", type: "max", children: [{ id: "B2a", type: "leaf", value: rnd() }, { id: "B2b", type: "leaf", value: rnd() }] },
      ]
    },
    {
      id: "C", type: "min", children: [
        { id: "C1", type: "max", children: [{ id: "C1a", type: "leaf", value: rnd() }, { id: "C1b", type: "leaf", value: rnd() }] },
        { id: "C2", type: "max", children: [{ id: "C2a", type: "leaf", value: rnd() }, { id: "C2b", type: "leaf", value: rnd() }] },
      ]
    },
  ]
});

// ── Helpers ───────────────────────────────────────────────────────────────────
function allIds(node, out = []) {
  out.push(node.id);
  node.children?.forEach(c => allIds(c, out));
  return out;
}
function flattenNodes(node, out = []) {
  out.push(node);
  node.children?.forEach(c => flattenNodes(c, out));
  return out;
}
function collectEdges(node, out = []) {
  node.children?.forEach(c => { out.push({ from: node.id, to: c.id }); collectEdges(c, out); });
  return out;
}
function assignLayout(node, depth = 0, counter = { v: 0 }) {
  if (!node.children?.length) { node.x = counter.v++; node.y = depth; return; }
  node.children.forEach(c => assignLayout(c, depth + 1, counter));
  const xs = node.children.map(c => c.x);
  node.x = (Math.min(...xs) + Math.max(...xs)) / 2;
  node.y = depth;
}
function optimalPath(node, vals, path = new Set()) {
  path.add(node.id);
  if (!node.children) return path;
  const best = node.children.find(c => vals[c.id] === vals[node.id]);
  if (best) optimalPath(best, vals, path);
  return path;
}

// ── Alpha-Beta with step collection ──────────────────────────────────────────
function alphaBeta(node, alpha, beta, steps) {
  const lbl = node.id === "root" ? "ROOT" : node.id;

  if (node.type === "leaf") {
    steps.push({
      kind: "leaf", nodeId: node.id, alpha, beta, value: node.value,
      msg: `Leaf ${lbl} → ${node.value}`
    });
    return node.value;
  }

  const isMax = node.type === "max";
  let value = isMax ? -INF : INF;

  steps.push({
    kind: "enter", nodeId: node.id, alpha, beta,
    msg: `▶ Enter ${lbl} [${node.type.toUpperCase()}]   α = ${fmt(alpha)}   β = ${fmt(beta)}`
  });

  for (let i = 0; i < node.children.length; i++) {
    const child = node.children[i];
    const cv = alphaBeta(child, alpha, beta, steps);

    if (isMax) { value = Math.max(value, cv); alpha = Math.max(alpha, value); }
    else { value = Math.min(value, cv); beta = Math.min(beta, value); }

    steps.push({
      kind: "update", nodeId: node.id, alpha, beta, value,
      msg: `  ${lbl}: v = ${value}   α = ${fmt(alpha)}   β = ${fmt(beta)}`
    });

    if (alpha >= beta) {
      const rest = node.children.slice(i + 1);
      if (rest.length) {
        const pruned = rest.flatMap(r => allIds(r));
        const cutType = isMax ? "β-cutoff" : "α-cutoff";
        steps.push({
          kind: "prune", nodeId: node.id, alpha, beta, value, pruned, cutType,
          msg: `✂  ${cutType} at ${lbl}: α(${fmt(alpha)}) ≥ β(${fmt(beta)}) — prune ${rest.map(r => r.id).join(", ")}`
        });
      }
      break;
    }
  }

  steps.push({
    kind: "done", nodeId: node.id, alpha, beta, value,
    msg: `◀ ${lbl} = ${value}`
  });
  return value;
}

// ── Init ──────────────────────────────────────────────────────────────────────
function initState() {
  const tree = buildTree();
  assignLayout(tree);
  const steps = [];
  alphaBeta(tree, -INF, INF, steps);
  return { tree, steps };
}

// ── SVG constants ─────────────────────────────────────────────────────────────
const R = 22, XS = 76, YS = 100, PAD = 46;

// ── Component ─────────────────────────────────────────────────────────────────
export default function AlphaBetaVisualizer() {
  const [{ tree, steps }, setTS] = useState(initState);
  const [step, setStep] = useState(-1);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(false);
  const [speed, setSpeed] = useState(650);

  useEffect(() => {
    if (!running) return;
    if (step >= steps.length - 1) { setRunning(false); setDone(true); return; }
    const t = setTimeout(() => setStep(s => s + 1), speed);
    return () => clearTimeout(t);
  }, [running, step, steps, speed]);

  const reset = () => { setRunning(false); setDone(false); setStep(-1); setTS(initState()); };
  const start = () => { if (done) { reset(); setTimeout(() => setRunning(true), 60); } else setRunning(true); };
  const stepFwd = () => {
    if (step < steps.length - 1) {
      const ns = step + 1;
      setStep(ns);
      if (ns === steps.length - 1) setDone(true);
    }
  };

  // ── Derive display state from steps[0..step] ───────────────────────────────
  const visited = new Set();
  const pruned = new Set();
  const nodeVals = {};
  const nodeAB = {};
  let activeId = null;

  for (let i = 0; i <= step; i++) {
    const s = steps[i];
    if (!s) continue;
    activeId = s.nodeId;
    visited.add(s.nodeId);
    if (s.kind === "leaf" || s.kind === "done") nodeVals[s.nodeId] = s.value;
    if (s.kind === "update") { nodeVals[s.nodeId] = s.value; nodeAB[s.nodeId] = { a: s.alpha, b: s.beta }; }
    if (s.kind === "enter") nodeAB[s.nodeId] = { a: s.alpha, b: s.beta };
    if (s.kind === "prune") s.pruned.forEach(id => pruned.add(id));
  }

  const curStep = steps[step] || null;
  const allNodes = flattenNodes(tree);
  const edges = collectEdges(tree);
  const optPath = done ? optimalPath(tree, nodeVals) : new Set();
  const maxX = Math.max(...allNodes.map(n => n.x * XS));
  const maxY = Math.max(...allNodes.map(n => n.y * YS));
  const svgW = maxX + PAD * 2;
  const svgH = maxY + PAD * 2 + 24;

  // Stats
  const totalCount = allNodes.length;
  const prunedCount = pruned.size;
  const visitedCount = visited.size;
  const savings = prunedCount ? Math.round(prunedCount / totalCount * 100) : 0;

  // Recent log (last 5 messages, newest first)
  const recentLog = steps.slice(Math.max(0, step - 4), step + 1).map(s => s.msg).reverse();

  const levelMeta = [
    { y: 0, label: "MAX", color: "#4affb0" },
    { y: 1, label: "MIN", color: "#ff4a7a" },
    { y: 2, label: "MAX", color: "#4affb0" },
    { y: 3, label: "LEAF", color: "#88a0c0" },
  ];

  // ── Per-node rendering ────────────────────────────────────────────────────
  function nodeStyle(node) {
    const isActive = node.id === activeId && !done;
    const isPruned = pruned.has(node.id);
    const isOptimal = optPath.has(node.id);
    const isSeen = visited.has(node.id) && !isPruned;

    if (isPruned) return { fill: "#1c0808", stroke: "#ff2244", text: "#ff4455" };
    if (isOptimal) return { fill: "#051e12", stroke: "#00ff99", text: "#00ff99" };
    if (isActive) return { fill: "#1e1a04", stroke: "#ffdd44", text: "#ffdd44" };
    if (isSeen && node.type === "max") return { fill: "#071525", stroke: "#4affb0", text: "#4affb0" };
    if (isSeen && node.type === "min") return { fill: "#200813", stroke: "#ff4a7a", text: "#ff4a7a" };
    if (isSeen) return { fill: "#151520", stroke: "#8899bb", text: "#c0cce0" };
    return { fill: "#111520", stroke: "#232d42", text: "#2d3c58" };
  }

  return (
    <div style={{ minHeight: "100vh", background: "#080b14", fontFamily: "'Courier New', monospace", color: "#c0ccd8", display: "flex", flexDirection: "column", alignItems: "center", padding: "22px 14px" }}>

      {/* Header */}
      <div style={{ textAlign: "center", marginBottom: 18 }}>
        <div style={{ fontSize: 9, letterSpacing: 7, color: "#2a3650", marginBottom: 5, textTransform: "uppercase" }}>Algorithm Visualizer</div>
        <h1 style={{ fontSize: 26, fontWeight: 900, margin: 0, background: "linear-gradient(135deg, #ff8c42 0%, #ff3a6e 100%)", WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent", letterSpacing: 3 }}>
          ALPHA-BETA PRUNING
        </h1>
        <div style={{ fontSize: 9, color: "#2a3650", marginTop: 4, letterSpacing: 4 }}>MINIMAX WITH BRANCH ELIMINATION</div>
      </div>

      {/* Legend */}
      <div style={{ display: "flex", gap: 14, marginBottom: 14, flexWrap: "wrap", justifyContent: "center" }}>
        {[
          { c: "#4affb0", l: "MAX node" }, { c: "#ff4a7a", l: "MIN node" },
          { c: "#ffdd44", l: "Active" }, { c: "#ff2244", l: "Pruned ✂" },
          { c: "#00ff99", l: "Optimal path" },
        ].map(({ c, l }) => (
          <div key={l} style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 10, letterSpacing: 1 }}>
            <div style={{ width: 9, height: 9, borderRadius: "50%", background: c, boxShadow: `0 0 5px ${c}` }} />
            <span style={{ color: "#6878a0" }}>{l}</span>
          </div>
        ))}
      </div>

      {/* Tree SVG */}
      <div style={{ background: "#0b0e1a", border: "1px solid #171f30", borderRadius: 14, overflow: "auto", maxWidth: "100%", marginBottom: 14, boxShadow: "0 0 50px rgba(255,60,80,0.04)" }}>
        <div style={{ display: "flex", position: "relative" }}>
          {/* Level labels */}
          <div style={{ minWidth: 52, paddingTop: PAD, position: "relative" }}>
            {levelMeta.map(({ y, label, color }) => (
              <div key={y} style={{ position: "absolute", left: 6, top: PAD + y * YS - 8, fontSize: 9, color, letterSpacing: 2, fontWeight: 700, opacity: 0.65 }}>{label}</div>
            ))}
          </div>

          <svg width={svgW} height={svgH} style={{ display: "block" }}>
            <defs>
              <filter id="gA"><feGaussianBlur stdDeviation="3.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
              <filter id="gB"><feGaussianBlur stdDeviation="2.5" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
              <filter id="gC"><feGaussianBlur stdDeviation="4" result="b" /><feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge></filter>
            </defs>

            {/* Edges */}
            {edges.map(({ from, to }) => {
              const fn = allNodes.find(n => n.id === from);
              const tn = allNodes.find(n => n.id === to);
              const isPrEdge = pruned.has(to);
              const isOptEdge = optPath.has(from) && optPath.has(to);
              const isVisEdge = visited.has(from) && visited.has(to) && !isPrEdge;
              return (
                <line key={`${from}-${to}`}
                  x1={fn.x * XS + PAD} y1={fn.y * YS + PAD + R}
                  x2={tn.x * XS + PAD} y2={tn.y * YS + PAD - R}
                  stroke={isPrEdge ? "#300a10" : isOptEdge ? "#00ff99" : isVisEdge ? "#1e2e48" : "#0f1420"}
                  strokeWidth={isOptEdge ? 2.5 : isPrEdge ? 1 : 1.5}
                  strokeDasharray={isPrEdge ? "4 3" : "none"}
                  filter={isOptEdge ? "url(#gC)" : undefined}
                  style={{ transition: "stroke 0.35s" }}
                />
              );
            })}

            {/* Nodes */}
            {allNodes.map(node => {
              const cx = node.x * XS + PAD;
              const cy = node.y * YS + PAD;
              const st = nodeStyle(node);
              const isActive = node.id === activeId && !done;
              const isPr = pruned.has(node.id);
              const isSeen = visited.has(node.id);
              const isLeaf = node.type === "leaf";
              const val = nodeVals[node.id] !== undefined ? nodeVals[node.id] : (isLeaf ? node.value : null);
              const ab = nodeAB[node.id];
              const isOpt = optPath.has(node.id);

              return (
                <g key={node.id}>
                  {/* Active pulse ring */}
                  {isActive && (
                    <circle cx={cx} cy={cy} r={R + 9} fill="none" stroke="#ffdd44" strokeWidth={1.5} opacity={0.55} filter="url(#gA)" style={{ animation: "pulse 0.9s ease-in-out infinite" }} />
                  )}

                  {/* Pruned warning ring */}
                  {isPr && (
                    <circle cx={cx} cy={cy} r={R + 5} fill="none" stroke="#ff2244" strokeWidth={1} opacity={0.25} />
                  )}

                  {/* Node shape */}
                  {isLeaf ? (
                    <rect x={cx - R * 0.88} y={cy - R * 0.88} width={R * 1.76} height={R * 1.76} rx={5}
                      fill={st.fill} stroke={st.stroke}
                      strokeWidth={isActive ? 2.5 : isSeen ? 1.8 : 1}
                      filter={isOpt ? "url(#gC)" : isPr ? "url(#gB)" : undefined}
                      style={{ transition: "all 0.35s" }}
                    />
                  ) : (
                    <circle cx={cx} cy={cy} r={R}
                      fill={st.fill} stroke={st.stroke}
                      strokeWidth={isActive ? 2.5 : isSeen ? 2 : 1}
                      filter={isOpt ? "url(#gC)" : isPr ? "url(#gB)" : undefined}
                      style={{ transition: "all 0.35s" }}
                    />
                  )}

                  {/* Pruned X */}
                  {isPr && (
                    <g opacity={0.8}>
                      <line x1={cx - 11} y1={cy - 11} x2={cx + 11} y2={cy + 11} stroke="#ff2244" strokeWidth={2.2} strokeLinecap="round" />
                      <line x1={cx + 11} y1={cy - 11} x2={cx - 11} y2={cy + 11} stroke="#ff2244" strokeWidth={2.2} strokeLinecap="round" />
                    </g>
                  )}

                  {/* Value */}
                  <text x={cx} y={cy + 5} textAnchor="middle"
                    fontSize={val !== null && !isPr ? 13 : 10} fontWeight={700}
                    fill={isPr ? "#ff2244" : isActive ? "#ffdd44" : st.text}
                    style={{ transition: "all 0.35s", fontFamily: "Courier New" }}
                  >
                    {isPr ? "✗" : val !== null ? val : "?"}
                  </text>

                  {/* α/β label for internal visited nodes */}
                  {ab && !isLeaf && isSeen && !isPr && (
                    <text x={cx} y={cy + R + 14} textAnchor="middle" fontSize={7} fill="#364a6a" fontFamily="Courier New" letterSpacing={0.5}>
                      {`α${fmt(ab.a)} β${fmt(ab.b)}`}
                    </text>
                  )}

                  {/* Node id */}
                  <text x={cx} y={cy + R + (ab && isSeen && !isPr && !isLeaf ? 24 : 14)} textAnchor="middle"
                    fontSize={8} fill="#1e2c44" letterSpacing={0.5}
                  >
                    {node.id === "root" ? "ROOT" : node.id}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      </div>

      {/* Stats row */}
      <div style={{ display: "flex", gap: 28, marginBottom: 12, flexWrap: "wrap", justifyContent: "center" }}>
        {[
          { label: "TOTAL", val: totalCount, color: "#4a5a78" },
          { label: "VISITED", val: visitedCount, color: "#4affb0" },
          { label: "PRUNED", val: prunedCount, color: "#ff2244" },
          { label: "SAVED", val: `${savings}%`, color: "#ff8c42" },
        ].map(({ label, val, color }) => (
          <div key={label} style={{ textAlign: "center" }}>
            <div style={{ fontSize: 8, letterSpacing: 3, color: "#2a3650", marginBottom: 2 }}>{label}</div>
            <div style={{ fontSize: 22, fontWeight: 900, color, lineHeight: 1 }}>{val}</div>
          </div>
        ))}
      </div>

      {/* Step info + log */}
      <div style={{ background: "#0b0e1a", border: "1px solid #171f30", borderRadius: 10, padding: "12px 18px", marginBottom: 14, width: "100%", maxWidth: 560, fontSize: 11 }}>
        {step === -1 && (
          <div style={{ color: "#2a3650", letterSpacing: 2, textAlign: "center", padding: "4px 0" }}>READY — Press RUN to begin</div>
        )}

        {step >= 0 && curStep && (
          <>
            <div style={{
              fontWeight: 700, fontSize: 12, marginBottom: 6, padding: "4px 8px", borderRadius: 5,
              background: curStep.kind === "prune" ? "rgba(255,34,68,0.08)" : curStep.kind === "done" ? "rgba(0,255,153,0.06)" : "transparent",
              color: curStep.kind === "prune" ? "#ff4455" : curStep.kind === "done" ? "#00ff99" : curStep.kind === "enter" ? "#4affb0" : "#ffdd44",
              borderLeft: `3px solid ${curStep.kind === "prune" ? "#ff2244" : curStep.kind === "done" ? "#00ff99" : curStep.kind === "enter" ? "#4affb0" : "#ffdd44"}`,
            }}>
              {curStep.msg}
            </div>
            <div style={{ borderTop: "1px solid #111825", paddingTop: 6 }}>
              {recentLog.slice(1).map((m, i) => (
                <div key={i} style={{ color: "#2a3650", fontSize: 9.5, lineHeight: 1.7, opacity: Math.max(0.1, 0.8 - i * 0.2) }}>{m}</div>
              ))}
            </div>
          </>
        )}

        {done && (
          <div style={{ marginTop: 8, textAlign: "center", padding: "6px 0", borderTop: "1px solid #111825" }}>
            <span style={{ color: "#00ff99", fontWeight: 700 }}>✓ COMPLETE</span>
            <span style={{ color: "#4a5a78", margin: "0 8px" }}>|</span>
            <span style={{ color: "#88a0c0" }}>Root = </span>
            <span style={{ color: "#ffdd44", fontWeight: 700 }}>{nodeVals["root"]}</span>
            <span style={{ color: "#4a5a78", margin: "0 8px" }}>|</span>
            <span style={{ color: "#ff8c42" }}>Pruned {prunedCount} nodes ({savings}% saved)</span>
          </div>
        )}

        <div style={{ color: "#1a2438", fontSize: 9, textAlign: "right", marginTop: 4 }}>
          Step {Math.max(0, step + 1)} / {steps.length}
        </div>
      </div>

      {/* Controls */}
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", justifyContent: "center", marginBottom: 20 }}>
        <button onClick={start} disabled={running} style={{ background: running ? "#100a04" : "linear-gradient(135deg, #4a1800, #2a0c00)", border: "1px solid #ff8c42", color: "#ff8c42", padding: "10px 24px", borderRadius: 6, cursor: running ? "not-allowed" : "pointer", fontSize: 11, letterSpacing: 3, fontFamily: "Courier New", fontWeight: 700, opacity: running ? 0.5 : 1, boxShadow: running ? "none" : "0 0 14px rgba(255,140,66,0.18)", transition: "all 0.2s" }}>
          {done ? "▶ REPLAY" : running ? "▶ RUNNING..." : "▶ RUN"}
        </button>

        <button onClick={stepFwd} disabled={running || step >= steps.length - 1} style={{ background: "#0b0e1a", border: "1px solid #1e2a3a", color: "#6878a0", padding: "10px 18px", borderRadius: 6, cursor: (running || step >= steps.length - 1) ? "not-allowed" : "pointer", fontSize: 11, letterSpacing: 2, fontFamily: "Courier New", opacity: (running || step >= steps.length - 1) ? 0.35 : 1 }}>
          STEP →
        </button>

        <button onClick={reset} style={{ background: "#0b0e1a", border: "1px solid #1e2a3a", color: "#6878a0", padding: "10px 18px", borderRadius: 6, cursor: "pointer", fontSize: 11, letterSpacing: 2, fontFamily: "Courier New" }}>
          🎲 NEW TREE
        </button>

        <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 9, color: "#2a3650", letterSpacing: 2 }}>
          <span>SPEED</span>
          <input type="range" min={100} max={1300} value={1400 - speed} onChange={e => setSpeed(1400 - Number(e.target.value))} style={{ width: 76, accentColor: "#ff8c42" }} />
          <span>{speed < 450 ? "FAST" : speed < 850 ? "MED" : "SLOW"}</span>
        </div>
      </div>

      {/* Explanation */}
      <div style={{ background: "#0b0e1a", border: "1px solid #171f30", borderRadius: 10, padding: "14px 20px", maxWidth: 560, width: "100%", fontSize: 11, lineHeight: 2, color: "#4a5a78" }}>
        <div style={{ fontSize: 9, letterSpacing: 4, color: "#253040", marginBottom: 8, fontWeight: 700 }}>HOW ALPHA-BETA WORKS</div>
        <div><span style={{ color: "#4affb0" }}>α (alpha)</span> = best score MAX can guarantee so far <span style={{ color: "#253040" }}>(starts –∞)</span></div>
        <div><span style={{ color: "#ff4a7a" }}>β (beta)</span>&nbsp; = best score MIN can guarantee so far <span style={{ color: "#253040" }}>(starts +∞)</span></div>
        <div style={{ marginTop: 4 }}>
          <span style={{ color: "#ff2244" }}>✂ β-cutoff</span> at a <span style={{ color: "#4affb0" }}>MAX</span> node: if α ≥ β, MIN will never allow this branch — prune it.
        </div>
        <div>
          <span style={{ color: "#ff2244" }}>✂ α-cutoff</span> at a <span style={{ color: "#ff4a7a" }}>MIN</span> node: if α ≥ β, MAX will never choose this branch — prune it.
        </div>
        <div style={{ marginTop: 4 }}>Pruned nodes are <span style={{ color: "#ff4455" }}>never evaluated</span> yet the result is <span style={{ color: "#00ff99" }}>identical to full Minimax</span>.</div>
      </div>

      <style>{`@keyframes pulse { 0%,100%{opacity:.5} 50%{opacity:.95} }`}</style>
    </div>
  );
}