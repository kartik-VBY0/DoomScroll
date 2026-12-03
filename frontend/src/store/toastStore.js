"use client";

import { useSyncExternalStore } from "react";
import { createStore } from "./createStore";

export const toastStore = createStore([]);
let nextId = 1;

export function toast(message, { tone = "default", duration = 2800 } = {}) {
  const id = nextId++;
  toastStore.set((list) => [...list.slice(-2), { id, message, tone }]);
  setTimeout(() => dismissToast(id), duration);
  return id;
}

export function dismissToast(id) {
  toastStore.set((list) => list.filter((t) => t.id !== id));
}

export function useToasts() {
  return useSyncExternalStore(toastStore.subscribe, toastStore.get, toastStore.getServer);
}
