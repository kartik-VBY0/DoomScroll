"use client";

import { useCallback, useEffect, useRef } from "react";

import { API_BASE_URL } from "@/lib/constants";
import { getAuthState } from "@/store/authStore";

const FLUSH_AT = 5;
const FLUSH_EVERY_MS = 15000;

/**
 * Collects { videoId, watchMs, completed } events and sends them in batches to
 * POST /api/views (also on tab hide, using keepalive so the request survives unload).
 */
export default function useViewTracker() {
  const queueRef = useRef([]);

  const flush = useCallback(() => {
    const events = queueRef.current.splice(0, 50);
    if (!events.length) return;
    const token = getAuthState().token;
    fetch(`${API_BASE_URL}/api/views`, {
      method: "POST",
      keepalive: true,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ events }),
    }).catch(() => null);
  }, []);

  const track = useCallback(
    (event) => {
      if (!event?.videoId || event.watchMs < 1000) return; // ignore quick skips
      queueRef.current.push({
        videoId: String(event.videoId),
        watchMs: Math.min(Math.round(event.watchMs), 10 * 60 * 1000),
        completed: Boolean(event.completed),
      });
      if (queueRef.current.length >= FLUSH_AT) flush();
    },
    [flush]
  );

  useEffect(() => {
    const interval = setInterval(flush, FLUSH_EVERY_MS);
    const onHide = () => {
      if (document.visibilityState === "hidden") flush();
    };
    document.addEventListener("visibilitychange", onHide);
    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  return track;
}
