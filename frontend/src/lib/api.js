import { API_BASE_URL } from "./constants";
import { clearAuthState, getAuthState, loadAuthState, setAuthState } from "@/store/authStore";

function resolveUrl(pathOrUrl) {
  if (pathOrUrl.startsWith("http://") || pathOrUrl.startsWith("https://")) {
    return pathOrUrl;
  }
  return `${API_BASE_URL}${pathOrUrl}`;
}

function currentToken() {
  if (typeof window === "undefined") return null;
  return getAuthState().token || loadAuthState().token;
}

let refreshPromise = null;

/**
 * Exchanges the httpOnly refresh cookie for a new access token. Concurrent callers share
 * one request. Resolves to the new token, or null when the session is gone.
 */
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = fetch(resolveUrl("/api/auth/refresh"), { method: "POST", credentials: "include" })
      .then(async (response) => {
        if (!response.ok) {
          if (response.status === 401) clearAuthState();
          return null;
        }
        const payload = await response.json();
        setAuthState({ token: payload.token, user: payload.user });
        return payload.token;
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

async function send(pathOrUrl, options, token) {
  const headers = {
    ...(options.body && !(options.body instanceof FormData) ? { "Content-Type": "application/json" } : {}),
    ...(options.headers || {}),
  };
  if (token && !headers.Authorization) {
    headers.Authorization = `Bearer ${token}`;
  }
  return fetch(resolveUrl(pathOrUrl), { ...options, headers, credentials: "include" });
}

export async function apiRequest(pathOrUrl, options = {}) {
  const token = currentToken();
  let response = await send(pathOrUrl, options, token);

  // Access tokens are short-lived: refresh once and retry.
  const expiredOnPublicRoute = response.headers.get("X-Token-Expired") === "1";
  if (token && (response.status === 401 || expiredOnPublicRoute)) {
    const nextToken = await refreshSession();
    if (nextToken) {
      response = await send(pathOrUrl, options, nextToken);
    } else if (expiredOnPublicRoute) {
      response = await send(pathOrUrl, options, null);
    }
  }

  if (response.status === 204) return null;

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const apiError = new Error(payload?.message || "API request failed");
    apiError.status = response.status;
    apiError.code = payload?.code;
    throw apiError;
  }

  return payload;
}

/** Uploads a file straight to Cloudinary with a server-issued signature. */
export async function uploadToCloudinary(file, kind, onProgress) {
  const signature = await apiRequest("/api/uploads/signature", {
    method: "POST",
    body: JSON.stringify({ kind }),
  });

  if (signature.maxBytes && file.size > signature.maxBytes) {
    throw new Error(`File must be smaller than ${Math.round(signature.maxBytes / 1048576)}MB.`);
  }

  const formData = new FormData();
  Object.entries(signature.params).forEach(([key, value]) => formData.append(key, String(value)));
  formData.append("file", file);

  await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", signature.uploadUrl);
    xhr.upload.addEventListener("progress", (event) => {
      if (event.lengthComputable && onProgress) {
        onProgress(Math.round((event.loaded / event.total) * 100));
      }
    });
    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve();
        return;
      }
      let message = "Upload failed";
      try {
        message = JSON.parse(xhr.responseText || "{}")?.error?.message || message;
      } catch {
        // keep fallback message
      }
      reject(new Error(message));
    });
    xhr.addEventListener("error", () => reject(new Error("Upload failed. Check your connection.")));
    xhr.send(formData);
  });

  return signature.publicId;
}
