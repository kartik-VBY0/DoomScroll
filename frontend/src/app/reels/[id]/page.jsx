"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";

import usePaginated from "@/hooks/usePaginated";
import { apiRequest } from "@/lib/api";
import FeedState from "@/components/reel/FeedState";
import ReelFeed from "@/components/reel/ReelFeed";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";

/** A shared reel, followed by the regular For You feed. */
export default function ReelPage() {
  const { id } = useParams();
  const [seed, setSeed] = useState(null);
  const [status, setStatus] = useState("loading");
  const feed = usePaginated(status === "ready" ? "/api/feed/for-you" : null, { limit: 8 });

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/api/videos/${id}`)
      .then((res) => {
        if (cancelled) return;
        setSeed(res.video);
        setStatus("ready");
      })
      .catch((err) => !cancelled && setStatus(err.status === 404 || err.status === 400 ? "missing" : "error"));
    return () => {
      cancelled = true;
    };
  }, [id]);

  const reels = useMemo(
    () => (seed ? [seed, ...feed.items.filter((r) => r.id !== seed.id)] : []),
    [seed, feed.items]
  );

  const updateReel = useCallback(
    (reelId, updater) => {
      setSeed((s) => (s && s.id === reelId ? updater(s) : s));
      feed.updateItem(reelId, updater);
    },
    [feed]
  );
  const updateWhere = useCallback(
    (pred, updater) => {
      setSeed((s) => (s && pred(s) ? updater(s) : s));
      feed.updateWhere(pred, updater);
    },
    [feed]
  );
  const removeReel = useCallback(
    (reelId) => {
      setSeed((s) => (s && s.id === reelId ? null : s));
      feed.removeItem(reelId);
    },
    [feed]
  );

  if (status === "loading") return <FeedState loading />;
  if (status !== "ready" || !reels.length) {
    return (
      <FeedState>
        <EmptyState
          icon="reels"
          title={status === "missing" ? "This reel isn't available" : "Couldn't load this reel"}
          action={
            <Button variant="primary" pill href="/">
              Back to reels
            </Button>
          }
        >
          {status === "missing" ? "It may have been deleted, or the link is wrong." : "Please try again in a moment."}
        </EmptyState>
      </FeedState>
    );
  }

  return (
    <ReelFeed
      reels={reels}
      updateReel={updateReel}
      updateWhere={updateWhere}
      removeReel={removeReel}
      loadMore={feed.loadMore}
      hasMore={feed.hasMore || feed.isLoading}
      onRefresh={feed.refresh}
    />
  );
}
