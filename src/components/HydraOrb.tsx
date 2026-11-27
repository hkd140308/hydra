"use client";

import { Canvas, useFrame } from "@react-three/fiber";
import { MeshDistortMaterial, Sparkles, Trail } from "@react-three/drei";
import { Bloom, EffectComposer } from "@react-three/postprocessing";
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useLive, type OrbMode } from "@/lib/live";
import { HEADS } from "@/lib/models";

const MODE_COLOR: Record<OrbMode, string> = {
  idle: "#3ef2e0",
  listening: "#a78bfa",
  thinking: "#60a5fa",
  streaming: "#5ffbf1",
  speaking: "#3ef2e0",
};

const tmp = new THREE.Color();

function Core({ accent }: { accent: string }) {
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
    const breathe = 1 + Math.sin(state.clock.elapsedTime * 1.2) * 0.025;
    const targetScale = breathe * (1 + s.level * 0.18);
    s.scale += (targetScale - s.scale) * Math.min(1, dt * 8);
    if (mesh.current) {
      mesh.current.scale.setScalar(s.scale);
      mesh.current.rotation.y += dt * (mode === "thinking" ? 0.9 : 0.25);
    }
    if (mat.current) {
      mat.current.distort = s.distort;
      mat.current.speed = mode === "thinking" ? 4 : mode === "idle" ? 1.4 : 2.6;
      const target = mode === "speaking" ? accent : MODE_COLOR[mode];
      tmp.set(target);
      mat.current.color.lerp(tmp, Math.min(1, dt * 3));
      mat.current.emissive.lerp(tmp, Math.min(1, dt * 3));
      mat.current.emissiveIntensity = 0.55 + s.level * 1.1 + (mode === "thinking" ? 0.35 : 0);
    }
  });

  return (
    <mesh ref={mesh}>
      <sphereGeometry args={[1, 128, 128]} />
      <MeshDistortMaterial
        ref={mat as never}
        color="#3ef2e0"
        emissive="#3ef2e0"
        emissiveIntensity={0.6}
        roughness={0.15}
        metalness={0.35}
        distort={0.3}
        speed={1.5}
      />
    </mesh>
  );
}

function Shell() {
  const ref = useRef<THREE.Group>(null);
  useFrame((_, dt) => {
    const { mode } = useLive.getState();
    if (!ref.current) return;
    const k = mode === "thinking" ? 2.2 : 1;
    ref.current.rotation.x += dt * 0.08 * k;
    ref.current.rotation.y -= dt * 0.12 * k;
  });
  return (
    <group ref={ref}>
      <mesh>
        <icosahedronGeometry args={[1.55, 1]} />
        <meshBasicMaterial color="#7ff7ea" wireframe transparent opacity={0.16} />
      </mesh>
      <mesh rotation={[Math.PI / 2.4, 0.3, 0]}>
        <torusGeometry args={[1.85, 0.008, 8, 160]} />
        <meshBasicMaterial color="#3ef2e0" transparent opacity={0.55} />
      </mesh>
      <mesh rotation={[Math.PI / 1.7, -0.6, 0.4]}>
        <torusGeometry args={[2.1, 0.006, 8, 160]} />
        <meshBasicMaterial color="#a78bfa" transparent opacity={0.45} />
      </mesh>
    </group>
  );
}

/** The three orbiting heads: one per model, each with a glowing light trail. */
function Heads() {
  const refs = useRef<(THREE.Mesh | null)[]>([]);
  const orbits = useMemo(
    () =>
      HEADS.slice(0, 3).map((h, i) => ({
        color: h.color,
        radius: 2.35 + i * 0.22,
        speed: 0.55 + i * 0.18,
        tilt: new THREE.Euler(0.5 + i * 0.6, i * 1.1, i * 0.4),
        phase: (i * Math.PI * 2) / 3,
      })),
    [],
  );
  const v = useMemo(() => new THREE.Vector3(), []);

  useFrame((state) => {
    const { mode, level } = useLive.getState();
    const boost = mode === "thinking" ? 2.4 : mode === "streaming" ? 1.6 : mode === "idle" ? 1 : 1.3;
    orbits.forEach((o, i) => {
      const m = refs.current[i];
      if (!m) return;
      const a = state.clock.elapsedTime * o.speed * boost + o.phase;
      v.set(Math.cos(a) * o.radius, 0, Math.sin(a) * o.radius).applyEuler(o.tilt);
      m.position.copy(v);
      m.scale.setScalar(1 + level * 0.6);
    });
  });

  return (
    <>
      {orbits.map((o, i) => (
        <Trail key={i} width={1.6} length={7} color={o.color} attenuation={(t) => t * t}>
          <mesh ref={(el) => void (refs.current[i] = el)}>
            <sphereGeometry args={[0.09, 24, 24]} />
            <meshBasicMaterial color={o.color} toneMapped={false} />
          </mesh>
        </Trail>
      ))}
    </>
  );
}

function Rig() {
  useFrame((state) => {
    const { x, y } = state.pointer;
    state.camera.position.x += (x * 0.6 - state.camera.position.x) * 0.03;
    state.camera.position.y += (y * 0.4 - state.camera.position.y) * 0.03;
    state.camera.lookAt(0, 0, 0);
  });
  return null;
}

export default function HydraOrb({ accent = "#3ef2e0", sparkles = true }: { accent?: string; sparkles?: boolean }) {
  return (
    <Canvas
      dpr={[1, 1.75]}
      // Measure layout size (ignores CSS transforms), so scale animations don't shrink the canvas.
      resize={{ offsetSize: true }}
      camera={{ position: [0, 0, 6.4], fov: 45 }}
      gl={{ antialias: true, alpha: false, powerPreference: "high-performance" }}
      // Rendered on pure black and screen-blended: black disappears, only the glow remains.
      style={{ background: "#000", mixBlendMode: "screen" }}
    >
      <color attach="background" args={["#000000"]} />
      <ambientLight intensity={0.35} />
      <pointLight position={[4, 4, 4]} intensity={30} color="#9ffcf1" />
      <pointLight position={[-4, -2, -3]} intensity={18} color="#a78bfa" />
      <Core accent={accent} />
      <Shell />
      <Heads />
      {sparkles && <Sparkles count={70} scale={6} size={2.2} speed={0.35} color="#9ffcf1" opacity={0.7} />}
      <Rig />
      <EffectComposer>
        <Bloom intensity={0.95} luminanceThreshold={0.3} luminanceSmoothing={0.3} mipmapBlur radius={0.55} />
      </EffectComposer>
    </Canvas>
  );
}
