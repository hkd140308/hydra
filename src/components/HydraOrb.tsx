"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { MeshDistortMaterial, Sparkles } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useLive, type OrbMode } from "@/lib/live";
import { useTheme } from "@/lib/useTheme";
import type { Theme } from "@/lib/theme";

const modeColor = (t: Theme): Record<OrbMode, string> => ({
  idle: t.glow,
  listening: t.glow2,
  thinking: t.glow3,
  streaming: t.glow,
  speaking: t.glow,
});

const CORE_Y = -0.95;
const BEADS = 42;
const tmpColor = new THREE.Color();

// ───────────────────────── the body ─────────────────────────

function Core({ accent, theme }: { accent: string; theme: Theme }) {
  const MODE_COLOR = useMemo(() => modeColor(theme), [theme]);
  const mesh = useRef<THREE.Mesh>(null);
  const mat = useRef<THREE.MeshStandardMaterial & { distort: number; speed: number }>(null);
  const smooth = useRef({ level: 0, distort: 0.3, scale: 1 });

  useFrame((state, dt) => {
    const { mode, level } = useLive.getState();
    const s = smooth.current;
    s.level += (level - s.level) * Math.min(1, dt * 10);
    const targetDistort =
      mode === "thinking" ? 0.55 : mode === "listening" ? 0.35 + s.level * 0.5 : mode === "speaking" ? 0.3 + s.level * 0.6 : mode === "streaming" ? 0.45 : 0.28;
    s.distort += (targetDistort - s.distort) * Math.min(1, dt * 3);
    const breathe = 1 + Math.sin(state.clock.elapsedTime * 1.2) * 0.03;
    s.scale += (breathe * (1 + s.level * 0.15) - s.scale) * Math.min(1, dt * 8);
    if (mesh.current) {
      mesh.current.scale.setScalar(s.scale * 0.82);
      mesh.current.rotation.y += dt * (mode === "thinking" ? 0.9 : 0.25);
    }
    if (mat.current) {
      mat.current.distort = s.distort;
      mat.current.speed = mode === "thinking" ? 4 : mode === "idle" ? 1.4 : 2.6;
      tmpColor.set(mode === "speaking" ? accent : MODE_COLOR[mode]);
      mat.current.color.lerp(tmpColor, Math.min(1, dt * 3));
      mat.current.emissive.lerp(tmpColor, Math.min(1, dt * 3));
      const zz = useLive.getState().sleeping ? 0.45 : 1;
      mat.current.emissiveIntensity = (0.6 + s.level * 1.1 + (mode === "thinking" ? 0.35 : 0)) * zz;
    }
  });

  return (
    <mesh ref={mesh} position={[0, CORE_Y, 0]}>
      <sphereGeometry args={[1, 96, 96]} />
      <MeshDistortMaterial ref={mat as never} color={theme.glow} emissive={theme.glow} emissiveIntensity={0.6} roughness={0.15} metalness={0.35} distort={0.3} speed={1.5} />
    </mesh>
  );
}

function Shell({ theme }: { theme: Theme }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const { mode } = useLive.getState();
    if (!ref.current) return;
    const k = mode === "thinking" ? 2.4 : 1;
    ref.current.rotation.x += dt * 0.08 * k;
    ref.current.rotation.y -= dt * 0.14 * k;
  });
  return (
    <group position={[0, CORE_Y, 0]}>
      <group ref={ref}>
        <mesh>
          <icosahedronGeometry args={[1.18, 1]} />
          <meshBasicMaterial color={theme.glow} wireframe transparent opacity={0.16} />
        </mesh>
      </group>
      <mesh rotation={[Math.PI / 2.2, 0, 0]}>
        <torusGeometry args={[1.45, 0.009, 8, 160]} />
        <meshBasicMaterial color={theme.glow} transparent opacity={0.6} toneMapped={false} />
      </mesh>
      <mesh rotation={[Math.PI / 2.05, 0.35, 0.2]}>
        <torusGeometry args={[1.75, 0.006, 8, 160]} />
        <meshBasicMaterial color={theme.glow2} transparent opacity={0.45} toneMapped={false} />
      </mesh>
    </group>
  );
}

// ───────────────────────── the necks and heads ─────────────────────────

function cubic(p0: THREE.Vector3, p1: THREE.Vector3, p2: THREE.Vector3, p3: THREE.Vector3, t: number, out: THREE.Vector3) {
  const u = 1 - t;
  const a = u * u * u,
    b = 3 * u * u * t,
    c = 3 * u * t * t,
    d = t * t * t;
  return out.set(
    a * p0.x + b * p1.x + c * p2.x + d * p3.x,
    a * p0.y + b * p1.y + c * p2.y + d * p3.y,
    a * p0.z + b * p1.z + c * p2.z + d * p3.z,
  );
}

interface NeckSpec {
  id: string;
  color: string;
  side: number; // -1 left, 0 middle, 1 right
  size: number;
  phase: number;
}

/** One serpent: a chain of glowing beads ending in a crystal head with eyes and a jaw. */
function Neck({ spec }: { spec: NeckSpec }) {
  const beads = useRef<THREE.InstancedMesh>(null);
  const head = useRef<THREE.Group>(null);
  const jaw = useRef<THREE.Mesh>(null);
  const born = useRef<number | null>(null);
  const smooth = useRef({ level: 0, energy: 0, lookX: 0, lookY: 0, sleep: 0 });
  const eyes = useRef<(THREE.Mesh | null)[]>([]);
  const v = useMemo(
    () => ({
      p0: new THREE.Vector3(),
      p1: new THREE.Vector3(),
      p2: new THREE.Vector3(),
      p3: new THREE.Vector3(),
      pt: new THREE.Vector3(),
      ahead: new THREE.Vector3(),
      m: new THREE.Matrix4(),
      q: new THREE.Quaternion(),
      s: new THREE.Vector3(),
      c: new THREE.Color(spec.color),
      col: new THREE.Color(),
    }),
    [spec.color],
  );

  useFrame((state, dt) => {
    const t = state.clock.elapsedTime;
    if (born.current == null) born.current = t;
    const rise = Math.min(1, (t - born.current) / 1.6); // necks grow out of the core on appear
    const grow = 1 - Math.pow(1 - rise, 3);
    const { mode, level } = useLive.getState();
    const sm = smooth.current;
    sm.level += (level - sm.level) * Math.min(1, dt * 10);
    const targetEnergy = mode === "thinking" ? 1 : mode === "streaming" ? 0.7 : mode === "listening" ? 0.5 : mode === "speaking" ? 0.6 : 0.15;
    sm.energy += (targetEnergy - sm.energy) * Math.min(1, dt * 2.5);
    // heads glance toward the cursor
    sm.lookX += (state.pointer.x - sm.lookX) * Math.min(1, dt * 2);
    sm.lookY += (state.pointer.y - sm.lookY) * Math.min(1, dt * 2);

    const { side, size, phase } = spec;
    // sleep: necks droop, sway slows, eyes close
    const { reaction, sleeping } = useLive.getState();
    sm.sleep += ((sleeping ? 1 : 0) - sm.sleep) * Math.min(1, dt * (sleeping ? 0.8 : 4));
    const speed = (1 + sm.energy * 1.6) * (1 - sm.sleep * 0.75);
    const amp = (0.18 + sm.energy * 0.32) * (1 - sm.sleep * 0.6);
    const tt = t * speed + phase;
    const listenLean = mode === "listening" ? 0.55 : 0;
    // short gestures: nod (send), shake (error), happy bounce (answer done), stretch (wake)
    let gx = 0,
      gy = 0,
      gz = 0;
    if (reaction) {
      const age = (performance.now() - reaction.at) / 1000;
      const p = age - (side === 0 ? 0 : side < 0 ? 0.08 : 0.16);
      if (reaction.type === "nod" && p > 0 && p < 0.7) {
        gy = -0.32 * Math.sin((p / 0.7) * Math.PI * 2) * (1 - p / 0.7);
        gz = 0.25 * Math.sin((p / 0.7) * Math.PI);
      } else if (reaction.type === "shake" && p > 0 && p < 0.9) gx = 0.28 * Math.sin((p / 0.9) * Math.PI * 6) * (1 - p / 0.9);
      else if (reaction.type === "happy" && p > 0 && p < 1) {
        gy = 0.26 * Math.abs(Math.sin(p * Math.PI * 3)) * (1 - p);
        gx = side * 0.12 * Math.sin(p * Math.PI * 4) * (1 - p);
      } else if (reaction.type === "wake" && p > 0 && p < 1.2) {
        gy = 0.45 * Math.sin((p / 1.2) * Math.PI);
        gx = side * 0.3 * Math.sin((p / 1.2) * Math.PI);
      }
    }
    const endY = (side === 0 ? 1.95 : 1.45) + Math.sin(tt * 1.3) * 0.08 * (1 + sm.energy) - sm.sleep * (side === 0 ? 1.35 : 1.05) + gy;

    v.p0.set(side * 0.3, CORE_Y + 0.62, 0.12);
    v.p1.set(side * 0.55, CORE_Y + 1.5, 0.38);
    v.p3.set(
      side * (1.45 - sm.sleep * 0.25) + Math.sin(tt * 0.9) * amp + sm.lookX * 0.35 * (1 - sm.sleep) + gx,
      endY + sm.lookY * 0.25 * (1 - sm.sleep),
      0.25 + Math.sin(tt * 0.7 + 1) * amp * 0.8 + listenLean + sm.sleep * 0.5 + gz,
    );
    // eyes: blink every few seconds, closed while asleep
    const blink = Math.sin(t * 0.9 + phase * 3) > 0.985 ? 0.12 : 1;
    const open = Math.max(0.08, (1 - sm.sleep) * blink);
    for (const e of eyes.current) if (e) e.scale.set(1, open, 1);
    v.p2.set(side * 1.2 + Math.sin(tt * 1.1 + 2) * amp * 0.6, endY - 0.9, -0.12 + Math.cos(tt * 0.8) * amp * 0.5);
    // shrink the curve toward the base while rising
    v.p1.lerpVectors(v.p0, v.p1, grow);
    v.p2.lerpVectors(v.p0, v.p2, grow);
    v.p3.lerpVectors(v.p0, v.p3, grow);

    const mesh = beads.current;
    if (mesh) {
      for (let i = 0; i < BEADS; i++) {
        const k = i / (BEADS - 1);
        cubic(v.p0, v.p1, v.p2, v.p3, k, v.pt);
        // a pulse of light travels up the neck when Hydra is active
        const wave = Math.max(0, Math.sin(k * 14 - t * (6 + sm.energy * 6)));
        const seg = i % 2 === 0 ? 1 : 0.78; // vertebrae
        const r = (0.15 - 0.075 * k) * size * seg * (1 + wave * 0.35 * sm.energy) * (0.4 + 0.6 * grow);
        v.s.setScalar(r);
        v.m.compose(v.pt, v.q, v.s);
        mesh.setMatrixAt(i, v.m);
        v.col.copy(v.c).multiplyScalar((i % 2 === 0 ? 0.42 : 0.22) + k * 0.35 + wave * sm.energy * 1.3);
        mesh.setColorAt(i, v.col);
      }
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    }

    if (head.current) {
      cubic(v.p0, v.p1, v.p2, v.p3, 1, v.pt);
      cubic(v.p0, v.p1, v.p2, v.p3, 0.97, v.ahead);
      head.current.position.copy(v.pt);
      // face along the neck, then tip forward toward the viewer
      v.ahead.subVectors(v.pt, v.ahead).normalize().multiplyScalar(0.55);
      // side heads look outward in a 3/4 profile; the middle head faces you
      v.ahead.x += side * 0.75 + sm.lookX * 0.4;
      v.ahead.y += -0.12 + sm.lookY * 0.25;
      v.ahead.z += side === 0 ? 0.9 : 0.55;
      v.ahead.add(v.pt);
      head.current.lookAt(v.ahead);
      head.current.scale.setScalar(1.75 * size * (0.3 + 0.7 * grow) * (1 + sm.level * 0.08));
    }
    if (jaw.current) {
      const open = mode === "speaking" ? 0.15 + sm.level * 0.55 : mode === "thinking" ? 0.12 + Math.abs(Math.sin(t * 5 + phase)) * 0.12 : 0.06;
      jaw.current.rotation.x += (open - jaw.current.rotation.x) * Math.min(1, dt * 12);
    }
  });

  return (
    <>
      <instancedMesh ref={beads} args={[undefined, undefined, BEADS]} frustumCulled={false}>
        <sphereGeometry args={[1, 14, 14]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <group ref={head}>
        {/* low-poly dragon head: rounded skull + long pointed snout (+Z is forward) */}
        <mesh scale={[0.17, 0.14, 0.19]} position={[0, 0.02, -0.03]}>
          <sphereGeometry args={[1, 7, 5]} />
          <meshStandardMaterial color="#071a2c" emissive={spec.color} emissiveIntensity={0.5} metalness={0.7} roughness={0.22} flatShading />
        </mesh>
        <mesh scale={[0.11, 0.38, 0.075]} position={[0, 0.0, 0.2]} rotation={[Math.PI / 2, 0, 0]}>
          <coneGeometry args={[1, 1, 6]} />
          <meshStandardMaterial color="#071a2c" emissive={spec.color} emissiveIntensity={0.62} metalness={0.7} roughness={0.22} flatShading />
        </mesh>
        {/* lower jaw: hinges at the back and drops open when Hydra speaks */}
        <group position={[0, -0.05, -0.02]}>
          <mesh ref={jaw}>
            <mesh scale={[0.08, 0.32, 0.045]} position={[0, -0.02, 0.18]} rotation={[Math.PI / 2, 0, 0]}>
              <coneGeometry args={[1, 1, 5]} />
              <meshStandardMaterial color="#071a2c" emissive={spec.color} emissiveIntensity={0.45} metalness={0.6} roughness={0.3} flatShading />
            </mesh>
          </mesh>
        </group>
        {/* crest horns */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[s * 0.09, 0.11, -0.12]} rotation={[-1.05, 0, s * 0.4]} scale={[0.035, 0.3, 0.035]}>
            <coneGeometry args={[1, 1, 6]} />
            <meshBasicMaterial color={spec.color} toneMapped={false} />
          </mesh>
        ))}
        {/* glowing eyes */}
        {[-1, 1].map((s) => (
          <mesh key={"e" + s} ref={(el) => void (eyes.current[s < 0 ? 0 : 1] = el)} position={[s * 0.095, 0.075, 0.07]}>
            <sphereGeometry args={[0.036, 14, 14]} />
            <meshBasicMaterial color={new THREE.Color("#ffffff").lerp(new THREE.Color(spec.color), 0.25).multiplyScalar(2.2)} toneMapped={false} />
          </mesh>
        ))}
      </group>
    </>
  );
}

function Necks({ theme }: { theme: Theme }) {
  const specs = useMemo<NeckSpec[]>(
    () => [
      { id: "viper", color: theme.heads[0], side: -1, size: 0.95, phase: 1.7 },
      { id: "leviathan", color: theme.heads[1], side: 0, size: 1.15, phase: 0 },
      { id: "sprite", color: theme.heads[2], side: 1, size: 0.95, phase: 3.4 },
    ],
    [theme],
  );
  return (
    <>
      {specs.map((s) => (
        <Neck key={s.id + s.color} spec={s} />
      ))}
    </>
  );
}

/** Tells the page once the scene has really drawn (a few frames in, after effects warm up). */
function FirstFrame({ onReady }: { onReady?: () => void }) {
  const frames = useRef(0);
  useFrame(() => {
    frames.current += 1;
    if (frames.current === 12) onReady?.();
  });
  return null;
}

function Rig() {
  useFrame((state) => {
    const { x, y } = state.pointer;
    state.camera.position.x += (x * 0.5 - state.camera.position.x) * 0.03;
    state.camera.position.y += (0.5 + y * 0.3 - state.camera.position.y) * 0.03;
    state.camera.lookAt(0, 0.45, 0);
  });
  return null;
}

/** Hydra's 3D form: a glowing core with three serpent heads (one per model). */
export default function HydraOrb({
  accent = "#3ef2e0",
  sparkles = true,
  onReady,
}: {
  accent?: string;
  sparkles?: boolean;
  onReady?: () => void;
}) {
  const theme = useTheme();
  return (
    <Canvas
      dpr={[1, 1.75]}
      // Measure layout size (ignores CSS transforms), so scale animations don't shrink the canvas.
      resize={{ offsetSize: true }}
      camera={{ position: [0, 0.5, 7.3], fov: 45 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      // Rendered on pure black and screen-blended: black disappears, only the glow remains.
      style={{ background: "#000", mixBlendMode: "screen" }}
    >
      <color attach="background" args={["#000000"]} />
      <ambientLight intensity={0.35} />
      <pointLight position={[4, 4, 4]} intensity={30} color="#9ffcf1" />
      <pointLight position={[-4, -2, -3]} intensity={18} color="#a78bfa" />
      <pointLight position={[0, 2.5, 2]} intensity={12} color="#ffffff" />
      <Core accent={accent} theme={theme} />
      <Shell theme={theme} />
      <Necks theme={theme} />
      {sparkles && <Sparkles count={70} scale={[6, 5, 4]} position={[0, 0.3, 0]} size={2.2} speed={0.35} color={theme.glow} opacity={0.7} />}
      <Rig />
      <FirstFrame onReady={onReady} />
      <EffectComposer>
        <Bloom intensity={1} luminanceThreshold={0.28} luminanceSmoothing={0.3} mipmapBlur radius={0.55} />
      </EffectComposer>
    </Canvas>
  );
}
