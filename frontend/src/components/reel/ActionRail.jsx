"use client";

import { useRef } from "react";

import { gsap } from "@/lib/gsap";
import { formatCount } from "@/lib/format";
import Icon from "@/components/ui/Icon";
import styles from "./reel.module.css";

function RailButton({ icon, label, count, active, activeClass, onClick, popOnActivate }) {
  const iconRef = useRef(null);
  const handle = (e) => {
    e.stopPropagation();
    if (popOnActivate && !active) {
      gsap.fromTo(iconRef.current, { scale: 0.55 }, { scale: 1, duration: 0.6, ease: "back.out(3.2)" });
    } else {
      gsap.fromTo(iconRef.current, { scale: 0.85 }, { scale: 1, duration: 0.35, ease: "power3.out" });
    }
    onClick?.(e);
  };
  return (
    <button type="button" className={styles.railButton} onClick={handle} aria-label={label} aria-pressed={active}>
      <span ref={iconRef} className={`${styles.railIcon} ${active ? activeClass || "" : ""}`}>
        <Icon name={icon} size={27} strokeWidth={1.9} />
      </span>
      {count !== undefined ? <span className={styles.railCount}>{formatCount(count)}</span> : null}
    </button>
  );
}

export default function ActionRail({ reel, onLike, onComment, onSave, onShare, onMore }) {
  const liked = reel.viewer?.liked;
  const saved = reel.viewer?.saved;
  return (
    <div className={styles.rail} data-no-swipe>
      <RailButton
        icon={liked ? "heartFill" : "heart"}
        label={liked ? "Unlike" : "Like"}
        count={reel.stats?.likes}
        active={liked}
        activeClass={styles.liked}
        onClick={onLike}
        popOnActivate
      />
      <RailButton icon="comment" label="Comments" count={reel.stats?.comments} onClick={onComment} />
      <RailButton
        icon={saved ? "bookmarkFill" : "bookmark"}
        label={saved ? "Remove from saved" : "Save"}
        active={saved}
        activeClass={styles.saved}
        onClick={onSave}
        popOnActivate
      />
      <RailButton icon="send" label="Share" onClick={onShare} />
      <RailButton icon="more" label="More options" onClick={onMore} />
    </div>
  );
}
