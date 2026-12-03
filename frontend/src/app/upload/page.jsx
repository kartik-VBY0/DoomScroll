"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import useAuth from "@/hooks/useAuth";
import { apiRequest, uploadToCloudinary } from "@/lib/api";
import { formatDuration, reelHref } from "@/lib/format";
import { gsap, useGSAP } from "@/lib/gsap";
import { toast } from "@/store/toastStore";
import Button from "@/components/ui/Button";
import { Field, Input } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import Spinner from "@/components/ui/Spinner";
import styles from "./page.module.css";

const MAX_BYTES = 100 * 1024 * 1024;
const MAX_SECONDS = 90;
const TYPES = ["video/mp4", "video/quicktime"];
const CATEGORIES = ["", "comedy", "music", "dance", "travel", "food", "sports", "art", "tech", "fashion"];
const CAPTION_MAX = 2200;

/** Reads duration and dimensions from a local video file. */
function probeVideo(url) {
  return new Promise((resolve, reject) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.onloadedmetadata = () => resolve({ duration: v.duration, width: v.videoWidth, height: v.videoHeight });
    v.onerror = () => reject(new Error("This file can't be read as a video."));
    v.src = url;
  });
}

const normalizeTag = (t) =>
  t
    .trim()
    .replace(/^#/, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "");

export default function UploadPage() {
  const router = useRouter();
  const { isAuthenticated, isReady } = useAuth();
  const inputRef = useRef(null);
  const rootRef = useRef(null);

  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null); // { url, duration, width, height }
  const [dragging, setDragging] = useState(false);
  const [title, setTitle] = useState("");
  const [caption, setCaption] = useState("");
  const [category, setCategory] = useState("");
  const [tags, setTags] = useState([]);
  const [tagDraft, setTagDraft] = useState("");
  const [phase, setPhase] = useState("idle"); // idle | uploading | publishing | done
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [published, setPublished] = useState(null);

  useEffect(() => {
    if (isReady && !isAuthenticated) router.replace(`/auth/login?next=${encodeURIComponent("/upload")}`);
  }, [isReady, isAuthenticated, router]);

  useEffect(() => () => preview && URL.revokeObjectURL(preview.url), [preview]);

  useGSAP(
    () => {
      gsap.from("[data-reveal]", { y: 24, opacity: 0, stagger: 0.08, duration: 0.8 });
    },
    { scope: rootRef, dependencies: [isReady && isAuthenticated] }
  );

  const busy = phase === "uploading" || phase === "publishing";

  const pickFile = async (next) => {
    setError("");
    if (!next) return;
    if (!TYPES.includes(next.type)) return setError("Only MP4 or MOV videos are supported.");
    if (next.size > MAX_BYTES) return setError("Videos must be 100MB or smaller.");
    const url = URL.createObjectURL(next);
    try {
      const meta = await probeVideo(url);
      if (meta.duration > MAX_SECONDS + 0.5) {
        URL.revokeObjectURL(url);
        return setError(`Reels can be up to ${MAX_SECONDS} seconds — this one is ${Math.round(meta.duration)}s.`);
      }
      setFile(next);
      setPreview({ url, ...meta });
      setPhase("idle");
      setPublished(null);
      setProgress(0);
    } catch (err) {
      URL.revokeObjectURL(url);
      setError(err.message);
    }
  };

  const addTag = (raw) => {
    const t = normalizeTag(raw);
    if (!t || t.length > 50) return;
    setTags((cur) => (cur.includes(t) || cur.length >= 10 ? cur : [...cur, t]));
    setTagDraft("");
  };

  const reset = () => {
    setFile(null);
    setPreview(null);
    setTitle("");
    setCaption("");
    setCategory("");
    setTags([]);
    setPhase("idle");
    setProgress(0);
    setPublished(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!file) return setError("Add a video first.");
    if (busy) return;
    setError("");
    setPhase("uploading");
    setProgress(0);
    try {
      const publicId = await uploadToCloudinary(file, "video", (p) => setProgress(Math.min(99, Math.round(p))));
      setPhase("publishing");
      const allTags = [...new Set([...tags, ...(category ? [category] : []), ...(tagDraft ? [normalizeTag(tagDraft)] : [])])].filter(Boolean);
      const res = await apiRequest("/api/videos", {
        method: "POST",
        body: JSON.stringify({ publicId, title: title.trim(), caption: caption.trim(), tags: allTags }),
      });
      setProgress(100);
      setPhase("done");
      setPublished(res.video || res);
      toast("Your reel is live", { tone: "success" });
    } catch (err) {
      setPhase("idle");
      setError(err.message || "Upload failed. Please try again.");
    }
  };

  if (!isReady || !isAuthenticated) return <Spinner center />;

  const vertical = preview && preview.height / Math.max(1, preview.width) >= 1.45;

  return (
    <main className={styles.page} ref={rootRef}>
      <header className={styles.header} data-reveal>
        <h1 className={styles.title}>
          New <span className="gradient-text">reel</span>
        </h1>
        <p className={styles.subtitle}>Vertical 9:16 video, up to {MAX_SECONDS} seconds and 100MB.</p>
      </header>

      <div className={styles.studio}>
        <section className={styles.previewCol} data-reveal>
          <div
            className={`${styles.frame} ${dragging ? styles.dragging : ""} ${preview ? styles.hasVideo : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              if (!busy) setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              if (!busy) pickFile(e.dataTransfer.files?.[0]);
            }}
          >
            {preview ? (
              <>
                {!vertical ? <video className={styles.backdrop} src={preview.url} muted autoPlay loop playsInline aria-hidden /> : null}
                <video
                  className={styles.video}
                  style={{ objectFit: vertical ? "cover" : "contain" }}
                  src={preview.url}
                  muted
                  autoPlay
                  loop
                  playsInline
                  controls
                />
                <span className={styles.durationChip}>{formatDuration(preview.duration * 1000)}</span>
              </>
            ) : (
              <button type="button" className={styles.drop} onClick={() => inputRef.current?.click()}>
                <span className={styles.dropIcon}>
                  <Icon name="upload" size={30} />
                </span>
                <strong>Drag a video here</strong>
                <span>MP4 or MOV · up to {MAX_SECONDS}s</span>
                <span className={styles.dropCta}>Select from computer</span>
              </button>
            )}
          </div>
          {preview && !busy && phase !== "done" ? (
            <div className={styles.fileRow}>
              <span className={styles.fileName}>{file?.name}</span>
              <Button size="sm" variant="ghost" onClick={() => inputRef.current?.click()}>
                Replace
              </Button>
            </div>
          ) : null}
          <input
            ref={inputRef}
            type="file"
            accept="video/mp4,video/quicktime"
            hidden
            onChange={(e) => {
              pickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </section>

        <section className={styles.formCol} data-reveal>
          {phase === "done" && published ? (
            <div className={styles.done}>
              <span className={styles.doneIcon}>
                <Icon name="check" size={34} strokeWidth={2.6} />
              </span>
              <h2>Your reel is live</h2>
              <p>It may take a moment for HD streaming to finish processing.</p>
              <div className={styles.doneActions}>
                <Button variant="gradient" pill href={reelHref(published.id)}>
                  View reel
                </Button>
                <Button pill onClick={reset}>
                  Upload another
                </Button>
              </div>
            </div>
          ) : (
            <form className={styles.form} onSubmit={submit}>
              <Field label="Title" htmlFor="title" hint={`${title.length}/100`}>
                <Input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={100} placeholder="Give it a hook" disabled={busy} />
              </Field>

              <Field label="Caption" htmlFor="caption" hint={`${caption.length}/${CAPTION_MAX} · #hashtags in the caption are added automatically`}>
                <Input
                  id="caption"
                  multiline
                  rows={4}
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  maxLength={CAPTION_MAX}
                  placeholder="Write a caption…"
                  disabled={busy}
                />
              </Field>

              <Field label="Category" htmlFor="category">
                <div className={styles.chips} id="category">
                  {CATEGORIES.map((c) => (
                    <button
                      key={c || "none"}
                      type="button"
                      className={`${styles.chip} ${category === c ? styles.chipActive : ""}`}
                      onClick={() => setCategory(c)}
                      disabled={busy}
                    >
                      {c ? c[0].toUpperCase() + c.slice(1) : "None"}
                    </button>
                  ))}
                </div>
              </Field>

              <Field label="Tags" htmlFor="tags" hint="Press Enter or comma to add · up to 10">
                <div className={styles.tagBox}>
                  {tags.map((t) => (
                    <span key={t} className={styles.tag}>
                      #{t}
                      <button type="button" onClick={() => setTags((cur) => cur.filter((x) => x !== t))} aria-label={`Remove ${t}`} disabled={busy}>
                        <Icon name="close" size={12} />
                      </button>
                    </span>
                  ))}
                  <input
                    id="tags"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === ",") {
                        e.preventDefault();
                        addTag(tagDraft);
                      } else if (e.key === "Backspace" && !tagDraft) {
                        setTags((cur) => cur.slice(0, -1));
                      }
                    }}
                    onBlur={() => tagDraft && addTag(tagDraft)}
                    placeholder={tags.length ? "" : "#travel #sunset"}
                    disabled={busy}
                  />
                </div>
              </Field>

              {error ? (
                <p className={styles.error} role="alert">
                  {error}
                </p>
              ) : null}

              {busy ? (
                <div className={styles.progress}>
                  <div className={styles.progressTrack}>
                    <div className={styles.progressFill} style={{ width: `${phase === "publishing" ? 100 : progress}%` }} />
                  </div>
                  <span>{phase === "publishing" ? "Publishing…" : `Uploading ${progress}%`}</span>
                </div>
              ) : null}

              <Button type="submit" variant="gradient" size="lg" block pill loading={busy} disabled={!file || busy}>
                Share reel
              </Button>
              <p className={styles.note}>
                By sharing, you confirm you own the rights to this video. <Link href="/explore">See what&apos;s trending</Link>
              </p>
            </form>
          )}
        </section>
      </div>
    </main>
  );
}
