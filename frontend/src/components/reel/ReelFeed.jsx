"use client";

import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import useAuth from "@/hooks/useAuth";
import useViewTracker from "@/hooks/useViewTracker";
import { apiRequest } from "@/lib/api";
import { gsap, Observer, useGSAP } from "@/lib/gsap";
import { reelHref } from "@/lib/format";
import { nudgeAmbient } from "@/store/ambientStore";
import { setMuted, usePrefs } from "@/store/prefsStore";
import { toast } from "@/store/toastStore";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import CommentsPanel from "./CommentsPanel";
import ReelMenu from "./ReelMenu";
import ReelSlide from "./ReelSlide";
import styles from "./reel.module.css";

const WINDOW = 2; // slides rendered on each side of the active one

/**
 * Vertical reels pager. One gesture (wheel, swipe, drag or arrow key) moves exactly
 * one reel, animated with GSAP. Only nearby slides are mounted, and only the active
 * one and its neighbours load video.
 */
export default function ReelFeed({
  reels,
  updateReel,
  updateWhere,
  removeReel,
  loadMore,
  hasMore,
  onRefresh,
  header,
  initialIndex = 0,
}) {
  const router = useRouter();
  const pathname = usePathname();
  const { isAuthenticated } = useAuth();
  const { muted } = usePrefs();
  const trackView = useViewTracker();

  const stageRef = useRef(null);
  const trackRef = useRef(null);
  const contentRef = useRef(null);
  const observerRef = useRef(null);
  const animatingRef = useRef(false);

  const [index, setIndex] = useState(initialIndex);
  const [paused, setPaused] = useState(false);
  const [commentsFor, setCommentsFor] = useState(null);
  const [menuFor, setMenuFor] = useState(null);

  const showEnd = !hasMore && reels.length > 0;
  const lastIndex = reels.length - 1 + (showEnd ? 1 : 0);
  // Clamp during render if the list shrank underneath us (deletions, refresh).
  if (index > lastIndex && lastIndex >= 0) setIndex(lastIndex);
  const active = reels[index];

  const stateRef = useRef({ index, lastIndex });
  useEffect(() => {
    stateRef.current = { index, lastIndex };
  });

  const goTo = useCallback((next) => {
    const { index: current, lastIndex: last } = stateRef.current;
    const target = Math.max(0, Math.min(last, next));
    if (target === current || animatingRef.current) return;
    animatingRef.current = true;
    nudgeAmbient(target > current ? 1 : -1);
    setIndex(target);
    setPaused(false);
    gsap.to(trackRef.current, {
      yPercent: -100 * target,
      duration: 0.8,
      ease: "expo.out",
      onComplete: () => {
        animatingRef.current = false;
      },
    });
    // Allow the next gesture slightly before the tween fully settles.
    gsap.delayedCall(0.45, () => {
      animatingRef.current = false;
    });
  }, []);

  // Keep the track in place if the list changes underneath (deletions, refresh).
  useLayoutEffect(() => {
    if (!animatingRef.current) gsap.set(trackRef.current, { yPercent: -100 * index });
  }, [index, reels.length]);


  // Prefetch before reaching the end.
  useEffect(() => {
    if (hasMore && reels.length && index >= reels.length - 3) loadMore?.();
  }, [index, reels.length, hasMore, loadMore]);

  // Wheel / touch / pointer paging.
  useGSAP(
    () => {
      observerRef.current = Observer.create({
        target: stageRef.current,
        type: "wheel,touch,pointer",
        wheelSpeed: -1,
        tolerance: 12,
        dragMinimum: 6,
        preventDefault: true,
        ignore: "[data-no-swipe], input, textarea",
        onUp: () => goTo(stateRef.current.index + 1),
        onDown: () => goTo(stateRef.current.index - 1),
      });
      return () => observerRef.current?.kill();
    },
    { scope: stageRef }
  );

  // Pause paging + shift the stage while comments are open.
  useEffect(() => {
    const obs = observerRef.current;
    const wide = window.matchMedia("(min-width: 1100px)").matches;
    if (commentsFor) {
      obs?.disable();
      if (wide) gsap.to(contentRef.current, { x: -200, duration: 0.6, ease: "expo.out" });
    } else {
      obs?.enable();
      gsap.to(contentRef.current, { x: 0, duration: 0.6, ease: "expo.out" });
    }
  }, [commentsFor]);

  // Keyboard controls.
  useEffect(() => {
    const onKey = (e) => {
      const el = document.activeElement;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (commentsFor || menuFor) return;
      if (e.key === "ArrowDown" || e.key === "j") {
        e.preventDefault();
        goTo(stateRef.current.index + 1);
      } else if (e.key === "ArrowUp" || e.key === "k") {
        e.preventDefault();
        goTo(stateRef.current.index - 1);
      } else if (e.key === " ") {
        e.preventDefault();
        setPaused((p) => !p);
      } else if (e.key === "m") {
        setMuted(!muted);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [goTo, commentsFor, menuFor, muted]);

  // Watch-time tracking for the active reel.
  const watchRef = useRef(null);
  useEffect(() => {
    if (!active?.id) return undefined;
    watchRef.current = { videoId: active.id, startedAt: Date.now(), completed: false };
    return () => {
      const w = watchRef.current;
      if (w) trackView({ videoId: w.videoId, watchMs: Date.now() - w.startedAt, completed: w.completed });
    };
  }, [active?.id, trackView]);

  // ----- Actions -----
  const requireAuth = (message) => {
    if (isAuthenticated) return true;
    toast(message);
    router.push(`/auth/login?next=${encodeURIComponent(pathname)}`);
    return false;
  };

  const toggleLike = async (reel) => {
    if (!requireAuth("Log in to like reels")) return;
    const liked = !reel.viewer?.liked;
    const before = reel.stats?.likes || 0;
    const apply = (l, count) =>
      updateReel(reel.id, (r) => ({ ...r, viewer: { ...r.viewer, liked: l }, stats: { ...r.stats, likes: count } }));
    apply(liked, Math.max(0, before + (liked ? 1 : -1)));
    try {
      const res = await apiRequest(`/api/videos/${reel.id}/like`, { method: liked ? "PUT" : "DELETE" });
      apply(res.liked, res.count);
    } catch (err) {
      apply(!liked, before);
      toast(err.message || "Couldn't update like", { tone: "error" });
    }
  };

  const toggleSave = async (reel) => {
    if (!requireAuth("Log in to save reels")) return;
    const saved = !reel.viewer?.saved;
    const apply = (s) => updateReel(reel.id, (r) => ({ ...r, viewer: { ...r.viewer, saved: s } }));
    apply(saved);
    try {
      await apiRequest(`/api/videos/${reel.id}/save`, { method: saved ? "PUT" : "DELETE" });
      toast(saved ? "Saved to your collection" : "Removed from saved");
    } catch (err) {
      apply(!saved);
      toast(err.message || "Couldn't update saved", { tone: "error" });
    }
  };

  const follow = async (reel) => {
    if (!requireAuth("Log in to follow creators")) return;
    const authorId = reel.author.id;
    const set = (v) =>
      updateWhere(
        (r) => r.author?.id === authorId,
        (r) => ({ ...r, viewer: { ...r.viewer, followsAuthor: v } })
      );
    set(true);
    try {
      await apiRequest(`/api/users/${authorId}/follow`, { method: "PUT" });
      toast(`Following ${reel.author.username}`, { tone: "success" });
    } catch (err) {
      set(false);
      toast(err.message || "Couldn't follow", { tone: "error" });
    }
  };

  const share = async (reel) => {
    const url = `${window.location.origin}${reelHref(reel.id)}`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: reel.title || "Watch this reel", url });
      } else {
        await navigator.clipboard.writeText(url);
        toast("Link copied", { tone: "success" });
      }
    } catch {
      /* share sheet dismissed */
    }
  };

  const deleteReel = async (reel) => {
    try {
      await apiRequest(`/api/videos/${reel.id}`, { method: "DELETE" });
      removeReel(reel.id);
      toast("Reel deleted");
    } catch (err) {
      toast(err.message || "Couldn't delete reel", { tone: "error" });
    }
  };

  const start = Math.max(0, index - WINDOW);
  const end = Math.min(lastIndex, index + WINDOW);
  const slides = [];
  for (let i = start; i <= end; i += 1) slides.push(i);

  return (
    <div className={styles.feedRoot}>
      <div ref={stageRef} className={styles.stage}>
        {header ? <div className={styles.feedHeader}>{header}</div> : null}
        <div ref={contentRef} className={styles.stageContent}>
          <div ref={trackRef} className={styles.track}>
            {slides.map((i) => {
              const reel = reels[i];
              return (
                <section key={reel ? reel.id : "end"} className={styles.slide} style={{ "--i": i }}>
                  {reel ? (
                    <ReelSlide
                      reel={reel}
                      active={i === index && !commentsFor}
                      load={Math.abs(i - index) <= 1}
                      paused={i === index ? paused || Boolean(menuFor) : false}
                      muted={muted}
                      onTogglePause={() => setPaused((p) => !p)}
                      onLike={() => toggleLike(reel)}
                      onComment={() => setCommentsFor(reel)}
                      onSave={() => toggleSave(reel)}
                      onShare={() => share(reel)}
                      onMore={() => setMenuFor(reel)}
                      onFollow={() => follow(reel)}
                      onCompleted={() => {
                        if (watchRef.current?.videoId === reel.id) watchRef.current.completed = true;
                      }}
                    />
                  ) : (
                    <div className={styles.endCard} data-no-swipe>
                      <span className={styles.endIcon}>
                        <Icon name="check" size={34} strokeWidth={2.2} />
                      </span>
                      <h3>You&apos;re all caught up</h3>
                      <p>You&apos;ve seen the newest reels. Check back soon or explore more creators.</p>
                      <div className={styles.endActions}>
                        <Button variant="gradient" pill onClick={onRefresh}>
                          Refresh feed
                        </Button>
                        <Button variant="outline" pill href="/explore">
                          Explore
                        </Button>
                      </div>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        </div>

        <div className={styles.pager} aria-hidden="true">
          <button type="button" onClick={() => goTo(index - 1)} disabled={index === 0} data-no-swipe>
            <Icon name="chevronDown" size={22} style={{ transform: "rotate(180deg)" }} />
          </button>
          <button type="button" onClick={() => goTo(index + 1)} disabled={index >= lastIndex} data-no-swipe>
            <Icon name="chevronDown" size={22} />
          </button>
        </div>
      </div>

      {commentsFor ? (
        <CommentsPanel
          reel={commentsFor}
          onClose={() => setCommentsFor(null)}
          onCountChange={(delta) =>
            updateReel(commentsFor.id, (r) => ({
              ...r,
              stats: { ...r.stats, comments: Math.max(0, (r.stats?.comments || 0) + delta) },
            }))
          }
          requireAuth={requireAuth}
        />
      ) : null}

      <ReelMenu
        reel={menuFor}
        onClose={() => setMenuFor(null)}
        onDelete={deleteReel}
      />
    </div>
  );
}
