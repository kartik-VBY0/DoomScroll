"use client";

import { useEffect, useRef } from "react";

import { gsap, ScrollTrigger, useGSAP, prefersReducedMotion } from "@/lib/gsap";
import Spinner from "@/components/ui/Spinner";
import ReelTile from "./ReelTile";
import styles from "./grid.module.css";

function SkeletonGrid({ count = 8 }) {
  return (
    <div className={styles.grid}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className={`${styles.tile} ${styles.skeleton}`} />
      ))}
    </div>
  );
}

/**
 * Responsive grid of 9:16 reel tiles. New tiles fade/slide in with ScrollTrigger as
 * they enter the viewport; a sentinel loads the next page before the end.
 */
export default function ReelGrid({ items, isLoading, isLoadingMore, hasMore, loadMore, empty }) {
  const rootRef = useRef(null);
  const sentinelRef = useRef(null);

  useGSAP(
    () => {
      const fresh = gsap.utils.toArray("[data-tile]:not([data-revealed])", rootRef.current);
      if (!fresh.length) return;
      fresh.forEach((el) => el.setAttribute("data-revealed", ""));
      if (prefersReducedMotion()) return;
      gsap.set(fresh, { opacity: 0, y: 36, rotationX: -8, transformPerspective: 900 });
      ScrollTrigger.batch(fresh, {
        start: "top 92%",
        once: true,
        onEnter: (batch) =>
          gsap.to(batch, {
            opacity: 1,
            y: 0,
            rotationX: 0,
            duration: 0.8,
            ease: "expo.out",
            stagger: 0.06,
            overwrite: true,
          }),
      });
      ScrollTrigger.refresh();
    },
    { scope: rootRef, dependencies: [items.length] }
  );

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore) return undefined;
    const io = new IntersectionObserver((entries) => entries[0].isIntersecting && loadMore?.(), {
      rootMargin: "600px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [hasMore, loadMore, items.length]);

  if (isLoading) return <SkeletonGrid />;
  if (!items.length) return empty || null;

  return (
    <div ref={rootRef}>
      <div className={styles.grid}>
        {items.map((reel) => (
          <ReelTile key={reel.id} reel={reel} />
        ))}
      </div>
      <div ref={sentinelRef} className={styles.sentinel}>
        {isLoadingMore ? <Spinner /> : null}
      </div>
    </div>
  );
}
