import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';

export const DEMO_SECONDS = 90;

const BEATS = [
  { t: 0, title: 'The problem', body: 'A long-tail token can look fine on price and still cost a lot to exit at your size.' },
  { t: 6, title: 'Check a token', body: 'Enter a mint, set your position size and limit. Ballast prices the exit against current pool depth.' },
  { t: 12, title: 'Verdict + curve', body: 'CLEAR, WARN or BLOCK, with the exit cost at current, -30% and -50% liquidity.' },
  { t: 18, title: 'The curve strains', body: 'As size grows the exit-cost curve bends upward — stress depth before the market does.' },
  { t: 24, title: 'Swap guard', body: 'A live Jupiter quote must agree with the model, or the swap is blocked, warned or resized.' },
  { t: 30, title: 'Resize to safe', body: 'BLOCK does not mean give up: Ballast shrinks the order to the max size inside your limit.' },
  { t: 36, title: 'Signals, sourced', body: 'Every signal carries its source and timestamp — CoinGecko liquidity, onchain reserves, RPC authorities.' },
  { t: 42, title: 'Wallet dashboard', body: 'Paste an address or connect. Total value counts priced holdings of $1 and above.' },
  { t: 48, title: 'Holdings at risk', body: 'Each holding gets a verdict against your limit before you ever try to sell.' },
  { t: 54, title: 'Onchain cost basis', body: 'Ballast replays the wallet token-account history and prices real buys — no manual entry needed.' },
  { t: 60, title: 'Your real P&L', body: 'Net P&L if sold now, after exit cost. Estimated, and labelled as an estimate.' },
  { t: 66, title: 'PnL card', body: 'Download a shareable PnL card for any holding, straight from the wallet page.' },
  { t: 72, title: 'The proof', body: 'Predicted vs. actual slippage from the backtest, stated honestly.' },
  { t: 78, title: 'Unavailable, never guessed', body: 'Missing data shows as Unavailable — never zero, never invented.' },
  { t: 84, title: 'Price the exit before you take it', body: 'Ballast' },
];
const LOOP = DEMO_SECONDS;

export function ThreeExplainer({ onEnd, hideRecord = false }: { onEnd?: () => void; hideRecord?: boolean } = {}) {
  const mountRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
const onEndRef = useRef(onEnd);
onEndRef.current = onEnd;
  const [recording, setRecording] = useState(false);
  const [recordMsg, setRecordMsg] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('record') === '1') {
      const seconds = Math.min(DEMO_SECONDS, Math.max(10, Number(params.get('seconds') ?? DEMO_SECONDS)));
      // wait for renderer
      const wait = window.setInterval(() => {
        if (rendererRef.current) {
          window.clearInterval(wait);
          recordDemo(seconds * 1000);
        }
      }, 200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;

    const scene = new THREE.Scene();
    scene.background = null;
    const camera = new THREE.PerspectiveCamera(45, mount.clientWidth / Math.max(1, mount.clientHeight), 0.1, 100);
    camera.position.set(0, 2.4, 6);

    let renderer: THREE.WebGLRenderer; try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true }); } catch { return; }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(mount.clientWidth, mount.clientHeight);
    mount.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambient);
    const key = new THREE.DirectionalLight(0xffffff, 1.1);
    key.position.set(3, 4, 5);
    scene.add(key);

    // Token (sphere)
    const tokenGeo = new THREE.SphereGeometry(0.7, 32, 32);
    const tokenMat = new THREE.MeshStandardMaterial({ color: 0x2f5bea, metalness: 0.3, roughness: 0.4 });
    const token = new THREE.Mesh(tokenGeo, tokenMat);
    token.position.set(-2.2, 0, 0);
    scene.add(token);

    // Pool (plane)
    const poolGeo = new THREE.PlaneGeometry(3.2, 3.2, 24, 24);
    const poolMat = new THREE.MeshStandardMaterial({ color: 0x137a3f, transparent: true, opacity: 0.55, side: THREE.DoubleSide });
    const pool = new THREE.Mesh(poolGeo, poolMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(1.6, -0.6, 0);
    scene.add(pool);

    // Exit curve (tube)
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-2.2, 0, 0),
      new THREE.Vector3(-0.6, 1.4, 0),
      new THREE.Vector3(1.0, 1.0, 0),
      new THREE.Vector3(2.6, -0.2, 0),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 64, 0.06, 12, false);
    const tubeMat = new THREE.MeshStandardMaterial({ color: 0x7aa2ff, emissive: 0x2f5bea, emissiveIntensity: 0.4 });
    const tube = new THREE.Mesh(tubeGeo, tubeMat);
    scene.add(tube);

    // Wallet grid
    const grid = new THREE.Group();
    for (let i = 0; i < 9; i++) {
      const g = new THREE.BoxGeometry(0.28, 0.28, 0.28);
      const m = new THREE.MeshStandardMaterial({ color: 0xe8eef5, transparent: true, opacity: 0.85 });
      const mesh = new THREE.Mesh(g, m);
      mesh.position.set(1.2 + (i % 3) * 0.4, 1.6 + Math.floor(i / 3) * 0.4, -1.2);
      grid.add(mesh);
    }
    scene.add(grid);

    const clock = new THREE.Clock();
    let raf = 0;
let endFired = false;
const recordingMode = new URLSearchParams(window.location.search).get('record') === '1';
    const animate = () => {
      const elapsed = clock.getElapsedTime();
      const t = elapsed % LOOP;
if (!endFired && elapsed >= LOOP) { endFired = true; if (!recordingMode) onEndRef.current?.(); }

      // token pulse
      const s = 1 + 0.06 * Math.sin(elapsed * 2);
      token.scale.set(s, s, s);
      token.rotation.y = elapsed * 0.6;

      // pool stress: shrink on beats 2/3
      const stress = t >= 12 && t < 24 ? 0.55 : 1;
      pool.scale.set(stress, 1, stress);
      poolMat.opacity = 0.35 + 0.2 * stress;

      // tube draw-on
      const draw = Math.min(1, t / 12);
      tube.scale.x = draw;
      tube.scale.y = draw;
      tube.scale.z = draw;

      // grid highlight
      grid.children.forEach((c, i) => {
        const mesh = c as THREE.Mesh;
        const mat = mesh.material as THREE.MeshStandardMaterial;
        mat.color.setHex(t >= 42 && t < 54 ? (i === 4 ? 0xff8a8a : 0xe8eef5) : 0xe8eef5);
      });

      camera.position.x = Math.sin(elapsed * 0.2) * 0.6;
      camera.lookAt(0, 0.6, 0);

      renderer.render(scene, camera);

      // caption
      if (captionRef.current) {
        const beat = [...BEATS].reverse().find((b) => t >= b.t) ?? BEATS[0]!;
        captionRef.current.innerHTML = `<p class="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">${beat.title}</p><p class="mt-1 text-sm text-[var(--text)]">${beat.body}</p>`;
      }

      raf = requestAnimationFrame(animate);
    };
    animate();

    const onResize = () => {
      if (!mount) return;
      camera.aspect = mount.clientWidth / Math.max(1, mount.clientHeight);
      camera.updateProjectionMatrix();
      renderer.setSize(mount.clientWidth, mount.clientHeight);
    };
    window.addEventListener('resize', onResize);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.dispose();
      tokenGeo.dispose();
      tokenMat.dispose();
      poolGeo.dispose();
      poolMat.dispose();
      tubeGeo.dispose();
      tubeMat.dispose();
      if (renderer.domElement.parentElement === mount) mount.removeChild(renderer.domElement);
    };
  }, []);

  async function recordDemo(durationMs = DEMO_SECONDS * 1000) {
    const renderer = rendererRef.current;
    if (!renderer) return;
    const canvas = renderer.domElement;
    if (!canvas.captureStream) {
      setRecordMsg('This browser cannot record the canvas.');
      return;
    }
    setRecording(true);
    setRecordMsg(`Recording ${Math.round(durationMs / 1000)}s… keep this tab visible.`);
    const stream = canvas.captureStream(30);
    const chunks: Blob[] = [];
    const mr = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp9' });
    mr.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    mr.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'ballast-intro.webm';
      a.click();
      URL.revokeObjectURL(url);
      setRecording(false);
      setRecordMsg('Saved ballast-intro.webm. Move it to web/public/demo/ (rename to .mp4 if needed).');
    };
    mr.start();
    window.setTimeout(() => mr.stop(), durationMs);
  }

  return (
    <div className="relative overflow-hidden rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)]">
      <div ref={mountRef} className="aspect-video w-full" />
      <div ref={captionRef} className="absolute bottom-4 left-4 right-4 rounded-[var(--radius-m)] glass p-3" />
      {!hideRecord && <div className="absolute top-3 right-3 flex items-center gap-2">
        <button
          type="button"
          onClick={() => recordDemo()}
          disabled={recording}
          className="lift rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium"
        >
          {recording ? 'Recording…' : `Record ${DEMO_SECONDS}s demo`}
        </button>
      </div>}
      {recordMsg && (
        <div className="absolute top-3 left-3 max-w-xs rounded-[var(--radius-s)] glass px-3 py-1.5 text-xs">
          {recordMsg}
        </div>
      )}
    </div>
  );
}