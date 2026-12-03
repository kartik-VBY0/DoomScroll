"use client";

import { useParams } from "next/navigation";
import { useState } from "react";

import usePaginated from "@/hooks/usePaginated";
import { formatCount } from "@/lib/format";
import ReelGrid from "@/components/grid/ReelGrid";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import styles from "../../explore/explore.module.css";

export default function TagPage() {
  const params = useParams();
  const tag = decodeURIComponent(String(params.tag || "")).replace(/^#/, "").toLowerCase();
  const [info, setInfo] = useState(null);
  const feed = usePaginated(`/api/hashtags/${encodeURIComponent(tag)}/videos`, {
    limit: 24,
    onFirstPage: (res) => setInfo(res.hashtag || null),
  });

  return (
    <main className={styles.page}>
      <header className={styles.tagHeader}>
        <span className={styles.tagBadge}>
          <Icon name="hash" size={42} strokeWidth={2.2} />
        </span>
        <div>
          <h1 className={styles.title}>#{tag}</h1>
          <p className={styles.subtitle}>
            {info ? `${formatCount(info.videoCount)} ${info.videoCount === 1 ? "reel" : "reels"}` : " "}
          </p>
        </div>
      </header>
      <ReelGrid
        items={feed.items}
        isLoading={feed.isLoading}
        isLoadingMore={feed.isLoadingMore}
        hasMore={feed.hasMore}
        loadMore={feed.loadMore}
        empty={
          <EmptyState icon="hash" title={feed.error ? "Hashtag not found" : "No reels yet"}>
            {feed.error ? `Nobody has used #${tag} yet.` : `Be the first to post with #${tag}.`}
          </EmptyState>
        }
      />
    </main>
  );
}
