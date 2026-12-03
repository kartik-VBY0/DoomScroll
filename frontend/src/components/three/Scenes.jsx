"use client";

import dynamic from "next/dynamic";
import { useSyncExternalStore } from "react";

// WebGL scenes are client-only and code-split so they never block first paint.
const AmbientScene = dynamic(() => import("./AmbientScene"), { ssr: false });
const FloatingReelsScene = dynamic(() => import("./FloatingReelsScene"), { ssr: false });

function subscribeMotion(callback) {
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function useReducedMotion() {
  return useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    () => true
  );
}

let webglSupport;
function hasWebGL() {
  if (webglSupport === undefined) {
    try {
      const canvas = document.createElement("canvas");
      webglSupport = Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
    } catch {
      webglSupport = false;
    }
  }
  return webglSupport;
}

const webglSubscribe = () => () => {};

export function AmbientBackground({ intensity }) {
  const reduced = useReducedMotion();
  const webgl = useSyncExternalStore(webglSubscribe, hasWebGL, () => false);
  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: -1,
        pointerEvents: "none",
        background: "var(--gradient-soft)",
      }}
    >
      {webgl ? <AmbientScene intensity={intensity} animate={!reduced} /> : null}
    </div>
  );
}

export function FloatingReels() {
  const reduced = useReducedMotion();
  const webgl = useSyncExternalStore(webglSubscribe, hasWebGL, () => false);
  if (!webgl || reduced) return null;
  return <FloatingReelsScene />;
}
