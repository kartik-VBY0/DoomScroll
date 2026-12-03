"use client";

import Link from "next/link";
import { useRef, useState } from "react";

import { gsap } from "@/lib/gsap";
import { formatCount, formatDuration, reelHref } from "@/lib/format";
import Icon from "@/components/ui/Icon";
import styles from "./grid.module.css";

/** 9:16 tile with a subtle 3D tilt and a muted preview on hover (pointer devices). */
export default function ReelTile({ reel }) {
  const ref = useRef(null);
  const [preview, setPreview] = useState(false);
  const quick = useRef(null);

  const canHover = () => window.matchMedia("(hover: hover)").matches;

  const onEnter = () => {
    if (!canHover()) return;
    setPreview(true);
    quick.current = quick.current || {
      rx: gsap.quickTo(ref.current, "rotationX", { duration: 0.5, ease: "power3.out" }),
      ry: gsap.quickTo(ref.current, "rotationY", { duration: 0.5, ease: "power3.out" }),
    };
    gsap.to(ref.current, { scale: 1.025, duration: 0.5, ease: "power3.out" });
  };

  const onMove = (e) => {
    if (!quick.current) return;
    const r = ref.current.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width - 0.5;
    const py = (e.clientY - r.top) / r.height - 0.5;
    quick.current.ry(px * 10);
    quick.current.rx(-py * 10);
  };

  const onLeave = () => {
    setPreview(false);
    quick.current?.rx(0);
    quick.current?.ry(0);
    gsap.to(ref.current, { scale: 1, duration: 0.5, ease: "power3.out" });
  };

  return (
    <Link
      href={reelHref(reel.id)}
      ref={ref}
      className={styles.tile}
      onPointerEnter={onEnter}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      data-tile
    >
      {reel.thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={reel.thumbUrl} alt={reel.title || ""} loading="lazy" className={styles.media} />
      ) : (
        <video src={`${reel.videoUrl}#t=0.5`} muted playsInline preload="metadata" className={styles.media} />
      )}
      {preview ? (
        <video src={reel.videoUrl} muted autoPlay loop playsInline className={`${styles.media} ${styles.preview}`} />
      ) : null}
      <span className={styles.shade} />
      <span className={styles.hoverStats}>
        <span>
          <Icon name="heartFill" size={20} /> {formatCount(reel.stats?.likes)}
        </span>
        <span>
          <Icon name="comment" size={20} strokeWidth={2.2} /> {formatCount(reel.stats?.comments)}
        </span>
      </span>
      <span className={styles.views}>
        <Icon name="play" size={14} /> {formatCount(reel.stats?.views)}
      </span>
      {reel.durationMs ? <span className={styles.duration}>{formatDuration(reel.durationMs)}</span> : null}
      {reel.title ? <span className={styles.tileTitle}>{reel.title}</span> : null}
    </Link>
  );
}
