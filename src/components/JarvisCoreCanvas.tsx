import { useEffect, useRef } from 'react';

interface JarvisCoreCanvasProps {
  levelRef: React.RefObject<number>;
  status: 'idle' | 'connecting' | 'live' | 'error';
  isSpeaking: boolean;
  mode: 'assistant' | 'screener';
  size?: number;
  className?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

// Build a subdivided icosahedron (geodesic sphere) once at module scope
function createGeodesicMesh(subdivisions = 1): { vertices: Vec3[]; edges: Array<[number, number]> } {
  const phi = (1 + Math.sqrt(5)) / 2;
  const rawVerts: Vec3[] = [
    { x: -1, y: phi, z: 0 },
    { x: 1, y: phi, z: 0 },
    { x: -1, y: -phi, z: 0 },
    { x: 1, y: -phi, z: 0 },
    { x: 0, y: -1, z: phi },
    { x: 0, y: 1, z: phi },
    { x: 0, y: -1, z: -phi },
    { x: 0, y: 1, z: -phi },
    { x: phi, y: 0, z: -1 },
    { x: phi, y: 0, z: 1 },
    { x: -phi, y: 0, z: -1 },
    { x: -phi, y: 0, z: 1 },
  ];

  const normalize = (v: Vec3): Vec3 => {
    const len = Math.hypot(v.x, v.y, v.z) || 1;
    return { x: v.x / len, y: v.y / len, z: v.z / len };
  };

  const vertices: Vec3[] = rawVerts.map(normalize);
  let faces: Array<[number, number, number]> = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1],
  ];

  const midpointCache = new Map<string, number>();
  const getMidpoint = (i1: number, i2: number): number => {
    const key = i1 < i2 ? `${i1}_${i2}` : `${i2}_${i1}`;
    const cached = midpointCache.get(key);
    if (cached !== undefined) return cached;
    const v1 = vertices[i1];
    const v2 = vertices[i2];
    const mid = normalize({ x: (v1.x + v2.x) / 2, y: (v1.y + v2.y) / 2, z: (v1.z + v2.z) / 2 });
    const idx = vertices.length;
    vertices.push(mid);
    midpointCache.set(key, idx);
    return idx;
  };

  for (let s = 0; s < subdivisions; s++) {
    const nextFaces: Array<[number, number, number]> = [];
    for (const [a, b, c] of faces) {
      const ab = getMidpoint(a, b);
      const bc = getMidpoint(b, c);
      const ca = getMidpoint(c, a);
      nextFaces.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = nextFaces;
  }

  const edgeSet = new Set<string>();
  const edges: Array<[number, number]> = [];
  for (const [a, b, c] of faces) {
    for (const [u, v] of [[a, b], [b, c], [c, a]] as Array<[number, number]>) {
      const key = u < v ? `${u}_${v}` : `${v}_${u}`;
      if (!edgeSet.has(key)) {
        edgeSet.add(key);
        edges.push([u, v]);
      }
    }
  }

  return { vertices, edges };
}

const GEODESIC = createGeodesicMesh(1);

// Deterministic floating particle seeds for the organic energy halo
const HALO_PARTICLES = Array.from({ length: 240 }, (_, i) => {
  const angle = (i / 240) * Math.PI * 2;
  const layer = i % 4;
  const speed = (layer % 2 === 0 ? 1 : -1) * (0.14 + (i % 7) * 0.03);
  const radialOffset = 0.62 + layer * 0.068 + Math.sin(i * 1.9) * 0.024;
  const size = 0.8 + (i % 3) * 0.55;
  const phase = (i * 0.73) % (Math.PI * 2);
  return { angle, speed, radialOffset, size, phase };
});

export function JarvisCoreCanvas({
  levelRef,
  status,
  isSpeaking,
  mode,
  size = 340,
  className = '',
}: JarvisCoreCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let t = 0;
    let smoothAmp = 0.05;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const render = () => {
      const targetAmp =
        status === 'live'
          ? Math.max(isSpeaking ? 0.28 : 0.08, levelRef.current ?? 0)
          : status === 'connecting'
            ? 0.22
            : 0.06;
      smoothAmp += (targetAmp - smoothAmp) * 0.16;

      const dt = prefersReduced ? 0.004 : 0.016;
      t += dt * (1 + smoothAmp * 2.1);

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const cx = size / 2;
      const cy = size / 2;
      const maxR = size * 0.46;

      // Cyan for J.A.R.V.I.S. core, warm amber for unknown-caller screening mode
      const rgb = mode === 'screener' ? '255, 184, 0' : '56, 232, 255';
      const brightRgb = mode === 'screener' ? '255, 224, 130' : '165, 248, 255';

      // 1. Deep ambient radial core glow
      const bgGrad = ctx.createRadialGradient(cx, cy, maxR * 0.05, cx, cy, maxR * 1.05);
      bgGrad.addColorStop(0, `rgba(${rgb}, ${0.24 + smoothAmp * 0.22})`);
      bgGrad.addColorStop(0.42, `rgba(${rgb}, ${0.09 + smoothAmp * 0.08})`);
      bgGrad.addColorStop(0.78, `rgba(${rgb}, 0.025)`);
      bgGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = bgGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, maxR * 1.05, 0, Math.PI * 2);
      ctx.fill();

      // 2. Outer subtle precision caliper arcs (like the reference HUD)
      const caliperR = maxR * 0.96;
      ctx.strokeStyle = `rgba(${rgb}, 0.26)`;
      ctx.lineWidth = 1;
      for (let i = 0; i < 4; i++) {
        const baseA = (i * Math.PI) / 2 + Math.PI / 4 + t * 0.05;
        ctx.beginPath();
        ctx.arc(cx, cy, caliperR, baseA - 0.42, baseA + 0.42);
        ctx.stroke();

        // Terminal dots on each outer arc
        for (const endA of [baseA - 0.42, baseA + 0.42]) {
          ctx.beginPath();
          ctx.arc(cx + Math.cos(endA) * caliperR, cy + Math.sin(endA) * caliperR, 2.2, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${rgb}, 0.55)`;
          ctx.fill();
        }
      }

      // 3. Organic fluid wave halo + shimmering particle cloud
      for (let waveLayer = 0; waveLayer < 3; waveLayer++) {
        ctx.beginPath();
        const segs = 120;
        const baseWaveR = maxR * (0.71 + waveLayer * 0.055);
        for (let i = 0; i <= segs; i++) {
          const a = (i / segs) * Math.PI * 2;
          const ripple =
            Math.sin(a * (5 + waveLayer * 2) + t * (1.2 + waveLayer * 0.35)) * (3.5 + smoothAmp * 11) +
            Math.cos(a * 9 - t * 1.6 + waveLayer) * (2 + smoothAmp * 6);
          const r = baseWaveR + ripple;
          const x = cx + Math.cos(a) * r;
          const y = cy + Math.sin(a) * r;
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.closePath();
        ctx.strokeStyle = `rgba(${rgb}, ${0.22 - waveLayer * 0.05 + smoothAmp * 0.16})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      for (const p of HALO_PARTICLES) {
        const a = p.angle + t * p.speed;
        const wobble = Math.sin(a * 6 + t * 2 + p.phase) * (0.025 + smoothAmp * 0.06);
        const r = maxR * (p.radialOffset + wobble);
        const x = cx + Math.cos(a) * r;
        const y = cy + Math.sin(a) * r;
        const alpha = 0.18 + 0.45 * (0.5 + 0.5 * Math.sin(t * 2.6 + p.phase)) + smoothAmp * 0.2;
        ctx.fillStyle = `rgba(${brightRgb}, ${Math.min(0.9, alpha)})`;
        ctx.beginPath();
        ctx.arc(x, y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      // 4. Concentric radial audio equalizer bars (96 precision bars)
      const eqInnerR = maxR * 0.5;
      const eqCount = 96;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(-t * 0.12);
      for (let i = 0; i < eqCount; i++) {
        const a = (i / eqCount) * Math.PI * 2;
        const harmonic =
          0.5 +
          0.5 *
            Math.sin(i * 0.35 + t * 3.4) *
            Math.cos(i * 0.17 - t * 2.1) +
          0.25 * Math.sin(i * 0.72 + t * 5.2);
        const barLen = 4 + harmonic * (9 + smoothAmp * 26);
        const x1 = Math.cos(a) * eqInnerR;
        const y1 = Math.sin(a) * eqInnerR;
        const x2 = Math.cos(a) * (eqInnerR + barLen);
        const y2 = Math.sin(a) * (eqInnerR + barLen);

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.strokeStyle = `rgba(${rgb}, ${0.32 + harmonic * 0.5})`;
        ctx.lineWidth = i % 4 === 0 ? 1.8 : 1.1;
        ctx.stroke();
      }
      ctx.restore();

      // 5. Inner segmented precision HUD rings
      const midR = maxR * 0.455;
      ctx.beginPath();
      ctx.arc(cx, cy, midR, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, 0.5)`;
      ctx.lineWidth = 1.25;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(t * 0.28);
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        ctx.beginPath();
        ctx.arc(0, 0, maxR * 0.65, a, a + 0.42);
        ctx.strokeStyle = `rgba(${rgb}, 0.42)`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      ctx.restore();

      // 6. Tilted elliptical gyroscopic orbit planes (matching the horizontal ring sweep)
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(Math.sin(t * 0.25) * 0.08);
      ctx.scale(1, 0.26);
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 0.9, 0, Math.PI * 2);
      ctx.strokeStyle = `rgba(${rgb}, 0.35)`;
      ctx.lineWidth = 1.4;
      ctx.stroke();

      ctx.setLineDash([4, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, maxR * 0.82, t * 0.4, t * 0.4 + Math.PI * 1.65);
      ctx.strokeStyle = `rgba(${brightRgb}, 0.48)`;
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();

      // 7. 3D Rotating Geodesic Wireframe Core (Hero Centerpiece)
      const sphereR = maxR * (0.345 + smoothAmp * 0.05);
      const rotY = t * 0.42;
      const rotX = 0.35 + Math.sin(t * 0.28) * 0.22;
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);

      const projected = GEODESIC.vertices.map((v) => {
        // Rotate Y then X
        const x1 = v.x * cosY + v.z * sinY;
        const z1 = -v.x * sinY + v.z * cosY;
        const y2 = v.y * cosX - z1 * sinX;
        const z2 = v.y * sinX + z1 * cosX;

        const perspective = 2.9 / (2.9 - z2 * 0.65);
        return {
          x: cx + x1 * sphereR * perspective,
          y: cy + y2 * sphereR * perspective,
          z: z2,
        };
      });

      // Glow pass for geodesic edges
      ctx.save();
      ctx.shadowColor = `rgba(${rgb}, 0.85)`;
      ctx.shadowBlur = 10 + smoothAmp * 10;
      for (const [a, b] of GEODESIC.edges) {
        const p1 = projected[a];
        const p2 = projected[b];
        const avgZ = (p1.z + p2.z) * 0.5; // -1 (back) to +1 (front)
        const depthAlpha = 0.16 + ((avgZ + 1) / 2) * 0.78;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.strokeStyle = `rgba(${avgZ > 0.1 ? brightRgb : rgb}, ${depthAlpha.toFixed(3)})`;
        ctx.lineWidth = avgZ > 0.15 ? 1.35 : 0.8;
        ctx.stroke();
      }
      ctx.restore();

      // Subtle glowing vertex nodes on the front hemisphere
      for (const p of projected) {
        if (p.z > 0.05) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, 1.45 + p.z * 0.8, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${brightRgb}, ${(0.45 + p.z * 0.5).toFixed(2)})`;
          ctx.fill();
        }
      }

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [isSpeaking, levelRef, mode, size, status]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`select-none pointer-events-none ${className}`}
    />
  );
}
