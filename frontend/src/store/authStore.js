/**
 * Auth state shared by every component (via useSyncExternalStore in useAuth).
 * Persists to localStorage and stays in sync across tabs.
 */
const STORAGE_KEY = "authState";
const EMPTY = Object.freeze({ user: null, token: null });

let state = EMPTY;
let loaded = false;
const listeners = new Set();

function read() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY;
    const parsed = JSON.parse(raw);
    return { user: parsed.user || null, token: parsed.token || null };
  } catch {
    return EMPTY;
  }
}

function emit() {
  listeners.forEach((listener) => listener());
}

function ensureLoaded() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  state = read();
  localStorage.removeItem("authToken"); // legacy key
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) {
      state = read();
      emit();
    }
  });
}

export function getAuthState() {
  ensureLoaded();
  return state;
}

export const loadAuthState = getAuthState;
export const getServerAuthState = () => EMPTY;

export function subscribeAuth(listener) {
  ensureLoaded();
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function setAuthState(next) {
  state = { user: next.user || null, token: next.token || null };
  if (typeof window !== "undefined") localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  emit();
  return state;
}

/** Merge fields into the current user (e.g. after editing the profile). */
export function patchAuthUser(fields) {
  if (!state.user) return state;
  return setAuthState({ token: state.token, user: { ...state.user, ...fields } });
}

export function clearAuthState() {
  state = EMPTY;
  if (typeof window !== "undefined") localStorage.removeItem(STORAGE_KEY);
  emit();
  return state;
}
