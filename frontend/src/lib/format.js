const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

export function formatCount(value) {
  const n = Number(value) || 0;
  return n < 1000 ? String(n) : compact.format(n);
}

export function timeAgo(input) {
  const date = new Date(input);
  const seconds = Math.max(0, (Date.now() - date.getTime()) / 1000);
  if (Number.isNaN(seconds)) return "";
  if (seconds < 60) return "now";
  const units = [
    ["y", 31536000],
    ["w", 604800],
    ["d", 86400],
    ["h", 3600],
    ["m", 60],
  ];
  for (const [label, size] of units) {
    if (seconds >= size) return `${Math.floor(seconds / size)}${label}`;
  }
  return "now";
}

export function formatDuration(ms) {
  const total = Math.round((Number(ms) || 0) / 1000);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

/** Cloudinary delivery URL that forces a file download (no CORS/blob round-trip needed). */
export function downloadUrl(videoUrl) {
  if (!videoUrl) return null;
  return videoUrl.includes("res.cloudinary.com") ? videoUrl.replace("/upload/", "/upload/fl_attachment/") : videoUrl;
}

export const reelHref = (id) => `/reels/${id}`;
export const profileHref = (id) => `/profile/${id}`;
