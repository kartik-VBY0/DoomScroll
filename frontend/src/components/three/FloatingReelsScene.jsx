"use client";

import { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

import { gsap } from "@/lib/gsap";

const STOPS = ["#feda75", "#fa7e1e", "#d62976", "#962fbf", "#4f5bd5"].map((c) => new THREE.Color(c));

function sampleGradient(t) {
  const x = Math.min(0.9999, Math.max(0, t)) * (STOPS.length - 1);
  const i = Math.floor(x);
  return STOPS[i].clone().lerp(STOPS[i + 1], x - i);
}

/** Rounded 9:16 card, extruded with a soft bevel. */
function useCardGeometry(gradient, offset = 0) {
  return useMemo(() => {
    const w = 1.15;
    const h = (w * 16) / 9;
    const r = 0.16;
    const shape = new THREE.Shape();
    shape.moveTo(-w / 2 + r, -h / 2);
    shape.lineTo(w / 2 - r, -h / 2);
    shape.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r);
    shape.lineTo(w / 2, h / 2 - r);
    shape.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
    shape.lineTo(-w / 2 + r, h / 2);
    shape.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r);
    shape.lineTo(-w / 2, -h / 2 + r);
    shape.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);

    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: 0.05,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 4,
      curveSegments: 10,
    });
    geometry.center();

    if (gradient) {
      const pos = geometry.attributes.position;
      const colors = new Float32Array(pos.count * 3);
      for (let i = 0; i < pos.count; i += 1) {
        const t = ((pos.getX(i) / w + pos.getY(i) / h) * 0.5 + 0.5) * 0.85 + offset * 0.15;
        const c = sampleGradient(t);
        colors.set([c.r, c.g, c.b], i * 3);
      }
      geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    }
    return geometry;
  }, [gradient, offset]);
}

function PlayBadge() {
  const geometry = useMemo(() => {
    const s = new THREE.Shape();
    s.moveTo(-0.09, -0.11);
    s.lineTo(0.13, 0);
    s.lineTo(-0.09, 0.11);
    s.closePath();
    return new THREE.ShapeGeometry(s);
  }, []);
  return (
    <group position={[0, 0, 0.07]}>
      <mesh>
        <circleGeometry args={[0.24, 40]} />
        <meshBasicMaterial color="#ffffff" transparent opacity={0.92} />
      </mesh>
      <mesh geometry={geometry} position={[0.015, 0, 0.002]}>
        <meshBasicMaterial color="#d62976" />
      </mesh>
    </group>
  );
}

function Card({ config, index }) {
  const wrapRef = useRef(null);
  const meshRef = useRef(null);
  const geometry = useCardGeometry(config.gradient, index / 7);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return undefined;
    const tl = gsap.timeline({ delay: 0.15 + index * 0.08 });
    tl.from(wrap.position, { y: config.pos[1] - 3.5, duration: 1.6, ease: "expo.out" }, 0);
    tl.from(wrap.scale, { x: 0.2, y: 0.2, z: 0.2, duration: 1.4, ease: "expo.out" }, 0);
    tl.from(wrap.rotation, { z: config.rot[2] + 0.8, duration: 1.6, ease: "expo.out" }, 0);
    return () => tl.kill();
  }, [config, index]);

  useFrame(({ clock }) => {
    const t = clock.elapsedTime;
    const m = meshRef.current;
    if (!m) return;
    m.position.y = Math.sin(t * config.speed + config.phase) * 0.14;
    m.rotation.y = Math.sin(t * 0.35 + config.phase) * 0.28;
    m.rotation.x = Math.cos(t * 0.3 + config.phase) * 0.08;
  });

  return (
    <group ref={wrapRef} position={config.pos} rotation={config.rot} scale={config.scale}>
      <group ref={meshRef}>
        <mesh geometry={geometry}>
          {config.gradient ? (
            <meshStandardMaterial vertexColors roughness={0.35} metalness={0.05} />
          ) : (
            <meshPhysicalMaterial color="#ffffff" roughness={0.25} clearcoat={1} clearcoatRoughness={0.2} />
          )}
        </mesh>
        {config.gradient ? null : <PlayBadge />}
      </group>
    </group>
  );
}

const CARDS = [
  { pos: [-2.3, 1.1, -1.2], rot: [0, 0.2, -0.18], scale: 0.9, gradient: true, speed: 0.9, phase: 0 },
  { pos: [-0.75, -0.2, 0.4], rot: [0, -0.1, 0.08], scale: 1.1, gradient: false, speed: 0.7, phase: 1.3 },
  { pos: [0.9, 0.85, -0.4], rot: [0, -0.25, 0.14], scale: 1.0, gradient: true, speed: 1.0, phase: 2.2 },
  { pos: [2.45, -0.6, -1.4], rot: [0, -0.3, -0.1], scale: 0.85, gradient: false, speed: 0.8, phase: 3.1 },
  { pos: [-1.9, -1.8, -2.2], rot: [0, 0.3, 0.22], scale: 0.7, gradient: false, speed: 1.1, phase: 4.2 },
  { pos: [1.7, 2.3, -2.6], rot: [0, -0.2, -0.25], scale: 0.65, gradient: true, speed: 0.95, phase: 5.0 },
  { pos: [0.3, -2.4, -1.8], rot: [0, 0.1, 0.18], scale: 0.7, gradient: true, speed: 0.85, phase: 5.8 },
];

function Rig() {
  const groupRef = useRef(null);
  const pointer = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = (e) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  useFrame((_, delta) => {
    const g = groupRef.current;
    if (!g) return;
    const k = Math.min(1, delta * 2.5);
    g.rotation.y += (pointer.current.x * 0.22 - g.rotation.y) * k;
    g.rotation.x += (pointer.current.y * 0.14 - g.rotation.x) * k;
  });

  return (
    <group ref={groupRef}>
      {CARDS.map((config, i) => (
        <Card key={i} config={config} index={i} />
      ))}
    </group>
  );
}

export default function FloatingReelsScene() {
  return (
    <Canvas
      camera={{ position: [0, 0, 7.5], fov: 42 }}
      dpr={[1, 1.75]}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ position: "absolute", inset: 0 }}
    >
      <ambientLight intensity={1.1} />
      <directionalLight position={[3, 4, 6]} intensity={1.6} />
      <pointLight position={[-4, -2, 3]} intensity={18} color="#ff7ab6" />
      <pointLight position={[4, 2, 2]} intensity={14} color="#8a7dff" />
      <Rig />
    </Canvas>
  );
}
