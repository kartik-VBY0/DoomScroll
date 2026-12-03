"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { gsap } from "@/lib/gsap";
import { profileHref } from "@/lib/format";
import { setMuted } from "@/store/prefsStore";
import Avatar from "@/components/ui/Avatar";
import Icon from "@/components/ui/Icon";
import ActionRail from "./ActionRail";
import VideoPlayer from "./VideoPlayer";
import styles from "./reel.module.css";

const HEART_SVG = `<svg viewBox="0 0 24 24" width="96" height="96"><defs><linearGradient id="hb" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".35" stop-color="#fa7e1e"/><stop offset=".6" stop-color="#d62976"/><stop offset="1" stop-color="#962fbf"/></linearGradient></defs><path fill="url(#hb)" d="M12 20.25c-.3 0-.59-.11-.81-.31l-7.2-6.63A5.4 5.4 0 0 1 12 4.5a5.4 5.4 0 0 1 8.01 8.81l-7.2 6.63c-.22.2-.51.31-.81.31Z"/></svg>`;

function burstHeart(container, x, y) {
  const el = document.createElement("div");
  el.className = styles.heartBurst;
  el.innerHTML = HEART_SVG;
  el.style.left = `${x}px`;
  el.style.top = `${y}px`;
  container.appendChild(el);
  const rot = gsap.utils.random(-22, 22);
  gsap
    .timeline({ onComplete: () => el.remove() })
    .fromTo(el, { scale: 0, rotate: rot, opacity: 1 }, { scale: 1.15, duration: 0.35, ease: "back.out(3)" })
    .to(el, { scale: 1, duration: 0.15 })
    .to(el, { y: -90, scale: 0.6, opacity: 0, duration: 0.5, ease: "power2.in" }, "+=0.15");
}

export default function ReelSlide({
  reel,
  active,
  load,
  paused,
  muted,
  onTogglePause,
  onLike,
  onComment,
  onSave,
  onShare,
  onMore,
  onFollow,
  onCompleted,
}) {
  const frameRef = useRef(null);
  const videoRef = useRef(null);
  const progressRef = useRef(null);
  const indicatorRef = useRef(null);
  const tapRef = useRef({ time: 0, timer: null });
  const [buffering, setBuffering] = useState(false);
  const [expanded, setExpanded] = useState(false);

  const playing = active && !paused;

  // Progress bar: rAF while active (cheaper than re-rendering on timeupdate).
  useEffect(() => {
    if (!active) return undefined;
    let raf;
    const tick = () => {
      const v = videoRef.current;
      if (v && v.duration && progressRef.current) {
        progressRef.current.style.transform = `scaleX(${v.currentTime / v.duration})`;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);

  // Rewind when scrolled back to.
  useEffect(() => {
    if (active && videoRef.current) videoRef.current.currentTime = 0;
  }, [active]);

  // Brief play/pause indicator.
  useEffect(() => {
    if (!active || !indicatorRef.current) return;
    gsap.fromTo(
      indicatorRef.current,
      { scale: 0.6, opacity: 0 },
      { scale: 1, opacity: paused ? 1 : 0, duration: paused ? 0.35 : 0.6, ease: paused ? "back.out(2)" : "power2.out" }
    );
  }, [paused, active]);

  const handlePointerUp = (e) => {
    if (e.target.closest("[data-no-swipe], a, button")) return;
    const now = Date.now();
    const rect = frameRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    if (now - tapRef.current.time < 280) {
      // Double tap: like (never unlike), heart burst at the tap point.
      clearTimeout(tapRef.current.timer);
      tapRef.current.time = 0;
      burstHeart(frameRef.current, x, y);
      if (!reel.viewer?.liked) onLike();
      return;
    }
    tapRef.current.time = now;
    tapRef.current.timer = setTimeout(() => onTogglePause(), 260);
  };

  const seek = (e) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v?.duration) return;
    const rect = e.currentTarget.getBoundingClientRect();
    v.currentTime = ((e.clientX - rect.left) / rect.width) * v.duration;
  };

  const author = reel.author || {};
  const text = reel.caption || "";
  const showFollow = !reel.viewer?.isOwner && !reel.viewer?.followsAuthor;

  return (
    <div className={styles.slideInner}>
      <div className={styles.frameWrap}>
        <article ref={frameRef} className={styles.frame} onPointerUp={handlePointerUp}>
          <VideoPlayer
            reel={reel}
            videoRef={videoRef}
            load={load}
            playing={playing}
            muted={muted}
            onBuffering={setBuffering}
            onCompleted={onCompleted}
          />

          <div className={styles.shadeTop} />
          <div className={styles.shadeBottom} />

          <button
            type="button"
            className={styles.muteButton}
            onClick={(e) => {
              e.stopPropagation();
              setMuted(!muted);
            }}
            aria-label={muted ? "Unmute" : "Mute"}
            data-no-swipe
          >
            <Icon name={muted ? "mute" : "volume"} size={18} strokeWidth={2} />
          </button>

          <div ref={indicatorRef} className={styles.playIndicator} aria-hidden="true">
            <Icon name="play" size={34} />
          </div>
          {active && buffering && !paused ? <span className={styles.buffering} /> : null}

          <div className={styles.info} data-no-swipe>
            <div className={styles.authorRow}>
              <Link href={profileHref(author.id)} className={styles.authorLink}>
                <Avatar src={author.avatarUrl} name={author.username} size={34} />
                <span className={styles.username}>{author.username}</span>
              </Link>
              {showFollow ? (
                <button type="button" className={styles.followPill} onClick={onFollow}>
                  Follow
                </button>
              ) : null}
            </div>
            {reel.title ? <h2 className={styles.title}>{reel.title}</h2> : null}
            {text ? (
              <p
                className={`${styles.caption} ${expanded ? styles.captionOpen : ""}`}
                onClick={() => setExpanded((v) => !v)}
              >
                {text}
              </p>
            ) : null}
            {reel.tags?.length ? (
              <div className={styles.tags}>
                {reel.tags.slice(0, 4).map((tag) => (
                  <Link key={tag} href={`/tags/${tag}`} className={styles.tag}>
                    #{tag}
                  </Link>
                ))}
              </div>
            ) : null}
          </div>

          <div className={styles.progressTrack} onClick={seek} data-no-swipe>
            <div ref={progressRef} className={styles.progressBar} />
          </div>
        </article>

        <ActionRail
          reel={reel}
          onLike={onLike}
          onComment={onComment}
          onSave={onSave}
          onShare={onShare}
          onMore={onMore}
        />
      </div>
    </div>
  );
}
