import { useMemo } from 'react';

/** Deterministic PRNG so the mesh is identical on every load — no layout jitter, no hydration surprises. */
function mulberry32(seed: number) {
let a = seed;
return () => {
a |= 0;
a = (a + 0x6d2b79f5) | 0;
let t = Math.imul(a ^ (a >>> 15), 1 | a);
t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
}

interface MeshEdge {
x1: number;
y1: number;
x2: number;
y2: number;
color: string;
}

/**
 * Ambient background: a static plexus of interwoven lines behind every page. Colors come from
 * --mesh-* tokens, so dark mode gets the full palette and light mode swaps every value to dark
 * ink — same design, readable on white. No motion: nothing here shakes or drifts.
 */
export function AmbientMesh() {
const edges = useMemo<MeshEdge[]>(() => {
const rand = mulberry32(20261209);
const points: Array<[number, number]> = [];
for (let i = 0; i < 38; i++) points.push([rand() * 1000, rand() * 1000]);
const out: MeshEdge[] = [];
for (let i = 0; i < points.length; i++) {
for (let j = i + 1; j < points.length; j++) {
const a = points[i];
const b = points[j];
if (!a || !b) continue;
const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
if (d < 235) {
out.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], color: `var(--mesh-${((i + j) % 6) + 1})` });
}
}
}
return out.slice(0, 240);
}, []);

return (
<div aria-hidden="true" className="ambient-mesh">
<svg viewBox="0 0 1000 1000" preserveAspectRatio="xMidYMid slice" role="presentation">
{edges.map((edge, index) => (
<line
key={index}
x1={edge.x1}
y1={edge.y1}
x2={edge.x2}
y2={edge.y2}
stroke={edge.color}
/>
))}
</svg>
</div>
);
}