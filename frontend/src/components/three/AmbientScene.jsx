"use client";

import { useMemo, useRef } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";

import { ambient } from "@/store/ambientStore";

// Random start so the blobs don't always open in the same pose.
const TIME_SEED = Math.random() * 100;

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

// Soft "aurora" of sunset-gradient blobs over white. uShift advances as the user moves
// between reels so the colors drift with scrolling; uPointer adds a gentle parallax.
const fragmentShader = /* glsl */ `
  precision mediump float;
  uniform float uTime;
  uniform float uShift;
  uniform float uIntensity;
  uniform vec2 uRes;
  uniform vec2 uPointer;
  varying vec2 vUv;

  float blob(vec2 p, vec2 c, float r) {
    vec2 d = p - c;
    return exp(-dot(d, d) / (r * r));
  }

  void main() {
    float aspect = uRes.x / uRes.y;
    vec2 p = vec2(vUv.x * aspect, vUv.y);
    float t = uTime * 0.045 + uShift * 0.55;
    vec2 par = uPointer * 0.04;

    vec3 cols[5];
    cols[0] = vec3(0.996, 0.855, 0.459);
    cols[1] = vec3(0.980, 0.494, 0.118);
    cols[2] = vec3(0.839, 0.161, 0.463);
    cols[3] = vec3(0.588, 0.184, 0.749);
    cols[4] = vec3(0.310, 0.357, 0.835);

    vec3 color = vec3(1.0);
    for (int i = 0; i < 5; i++) {
      float fi = float(i);
      vec2 c = vec2(
        aspect * (0.5 + 0.48 * sin(t * (0.9 + fi * 0.17) + fi * 2.1)),
        0.5 + 0.46 * cos(t * (0.8 + fi * 0.13) + fi * 1.7)
      ) + par * (1.0 + fi * 0.3);
      float r = 0.32 + 0.07 * sin(t * 1.3 + fi);
      color = mix(color, cols[i], blob(p, c, r) * uIntensity);
    }

    // Fine grain to avoid banding on soft gradients.
    float grain = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    color += (grain - 0.5) * 0.012;
    gl_FragColor = vec4(color, 1.0);
  }
`;

function AuroraPlane({ intensity, animate }) {
  const materialRef = useRef(null);
  const size = useThree((s) => s.size);
  const shift = useRef(ambient.target);
  const pointer = useRef({ x: 0, y: 0 });

  const uniforms = useMemo(
    () => ({
      uTime: { value: TIME_SEED },
      uShift: { value: 0 },
      uIntensity: { value: intensity },
      uRes: { value: [1, 1] },
      uPointer: { value: [0, 0] },
    }),
    [] // eslint-disable-line react-hooks/exhaustive-deps
  );

  useFrame((_, delta) => {
    const u = materialRef.current?.uniforms;
    if (!u) return;
    const dt = Math.min(delta, 0.05);
    if (animate) u.uTime.value += dt;
    // Ease towards the scroll target (critically-damped feel).
    shift.current += (ambient.target - shift.current) * Math.min(1, dt * 2.2);
    u.uShift.value = shift.current;
    pointer.current.x += (ambient.pointerX - pointer.current.x) * Math.min(1, dt * 3);
    pointer.current.y += (ambient.pointerY - pointer.current.y) * Math.min(1, dt * 3);
    u.uPointer.value = [pointer.current.x, pointer.current.y];
    u.uRes.value = [size.width, size.height];
    u.uIntensity.value += (intensity - u.uIntensity.value) * Math.min(1, dt * 2);
  });

  return (
    <mesh frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
      <shaderMaterial
        ref={materialRef}
        vertexShader={vertexShader}
        fragmentShader={fragmentShader}
        uniforms={uniforms}
        depthTest={false}
        depthWrite={false}
      />
    </mesh>
  );
}

export default function AmbientScene({ intensity = 0.32, animate = true }) {
  return (
    <Canvas
      orthographic
      dpr={[0.5, 0.75]}
      gl={{ antialias: false, alpha: false, powerPreference: "low-power", stencil: false, depth: false }}
      style={{ position: "absolute", inset: 0 }}
    >
      <AuroraPlane intensity={intensity} animate={animate} />
    </Canvas>
  );
}
