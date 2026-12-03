"use client";

import { useEffect, useRef, useState } from "react";

import { setMuted } from "@/store/prefsStore";
import styles from "./reel.module.css";

function wantsHls(video) {
  if (video.canPlayType("application/vnd.apple.mpegurl")) return "native";
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  return coarse ? "hlsjs" : null; // desktop: progressive MP4 is fast and simplest
}

/**
 * Plays one reel. Vertical videos fill the 9:16 frame; other aspect ratios are shown
 * whole ("contain") over a blurred copy of their poster. Adaptive HLS is used where it
 * helps (Safari natively, hls.js on mobile) with MP4 as the fallback.
 */
export default function VideoPlayer({ reel, videoRef, load, playing, muted, onBuffering, onCompleted }) {
  const [hlsFailed, setHlsFailed] = useState(false);
  const [meta, setMeta] = useState(null);
  const completedRef = useRef(false);
  const playingRef = useRef(playing);
  useEffect(() => {
    playingRef.current = playing;
  });

  const tryPlay = (video) =>
    video.play()?.catch((err) => {
      if (err?.name !== "NotAllowedError") return;
      // Autoplay with sound blocked: fall back to muted and reflect it in the UI.
      video.muted = true;
      setMuted(true);
      video.play()?.catch(() => null);
    });

  const w = reel.width || meta?.w;
  const h = reel.height || meta?.h;
  const vertical = !w || !h || h / w >= 1.45;

  // Source selection / HLS attachment.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !load) return undefined;
    let hls = null;
    let cancelled = false;
    const mode = reel.hlsUrl && !hlsFailed ? wantsHls(video) : null;

    if (mode === "native") {
      video.src = reel.hlsUrl;
    } else if (mode === "hlsjs") {
      import("hls.js").then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          video.src = reel.videoUrl;
          return;
        }
        hls = new Hls({ capLevelToPlayerSize: true, maxBufferLength: 12 });
        hls.on(Hls.Events.ERROR, (_, data) => {
          if (data.fatal) {
            hls.destroy();
            hls = null;
            setHlsFailed(true);
          }
        });
        hls.loadSource(reel.hlsUrl);
        hls.attachMedia(video);
      });
    } else {
      video.src = reel.videoUrl;
    }

    const onError = () => {
      if (mode === "native" && !hlsFailed) setHlsFailed(true);
    };
    video.addEventListener("error", onError);
    return () => {
      cancelled = true;
      video.removeEventListener("error", onError);
      if (hls) hls.destroy();
    };
  }, [load, reel.hlsUrl, reel.videoUrl, hlsFailed, videoRef]);

  // Play / pause.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !load) return;
    if (playing) {
      tryPlay(video);
    } else {
      video.pause();
    }
  }, [playing, load, videoRef, hlsFailed]);

  useEffect(() => {
    if (videoRef.current) videoRef.current.muted = muted;
  }, [muted, videoRef]);

  // Count completion again each time the reel becomes active.
  useEffect(() => {
    if (playing) completedRef.current = false;
  }, [playing]);

  return (
    <div className={styles.player}>
      {!vertical && reel.thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.backdrop} src={reel.thumbUrl} alt="" aria-hidden="true" />
      ) : null}
      {load ? (
        <video
          ref={videoRef}
          className={`${styles.video} ${vertical ? styles.cover : styles.contain}`}
          poster={reel.thumbUrl || undefined}
          playsInline
          loop
          muted={muted}
          preload={playing ? "auto" : "metadata"}
          onLoadedMetadata={(e) => setMeta({ w: e.currentTarget.videoWidth, h: e.currentTarget.videoHeight })}
          onWaiting={() => onBuffering?.(true)}
          onPlaying={() => onBuffering?.(false)}
          onCanPlay={(e) => {
            onBuffering?.(false);
            // Sources attached asynchronously (hls.js) may become ready after play() ran.
            if (playingRef.current && e.currentTarget.paused) tryPlay(e.currentTarget);
          }}
          onTimeUpdate={(e) => {
            const v = e.currentTarget;
            if (!completedRef.current && v.duration && v.currentTime / v.duration > 0.9) {
              completedRef.current = true;
              onCompleted?.();
            }
          }}
        />
      ) : reel.thumbUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className={`${styles.video} ${vertical ? styles.cover : styles.contain}`}
          src={reel.thumbUrl}
          alt=""
          loading="lazy"
        />
      ) : null}
    </div>
  );
}
