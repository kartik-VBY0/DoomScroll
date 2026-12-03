"use client";

import { useSyncExternalStore } from "react";
import { createStore } from "./createStore";

// Reels start muted (browsers block autoplay with sound); unmuting once applies to all.
export const prefsStore = createStore({ muted: true });

export function usePrefs() {
  return useSyncExternalStore(prefsStore.subscribe, prefsStore.get, prefsStore.getServer);
}

export const setMuted = (muted) => prefsStore.set((s) => ({ ...s, muted }));
