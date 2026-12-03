"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import useAuth from "@/hooks/useAuth";
import usePaginated from "@/hooks/usePaginated";
import { toast } from "@/store/toastStore";
import FeedState from "@/components/reel/FeedState";
import ReelFeed from "@/components/reel/ReelFeed";
import reelStyles from "@/components/reel/reel.module.css";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import Segmented from "@/components/ui/Segmented";

const TABS = [
  { value: "for-you", label: "For you" },
  { value: "following", label: "Following" },
];

export default function HomePage() {
  const router = useRouter();
  const { isAuthenticated } = useAuth();
  const [tab, setTab] = useState("for-you");
  const path = tab === "following" && !isAuthenticated ? null : `/api/feed/${tab}`;
  const feed = usePaginated(path, { limit: 8 });

  const header = (
    <Segmented
      className={reelStyles.feedTabs}
      options={TABS}
      value={tab}
      onChange={(next) => {
        if (next === "following" && !isAuthenticated) {
          toast("Log in to see reels from people you follow");
          router.push("/auth/login?next=/");
          return;
        }
        setTab(next);
      }}
    />
  );

  if (feed.isLoading) return <FeedState header={header} loading />;

  if (feed.error) {
    return (
      <FeedState header={header}>
        <EmptyState icon="reels" title="Couldn't load reels" action={<Button onClick={feed.refresh}>Try again</Button>}>
          {feed.error}
        </EmptyState>
      </FeedState>
    );
  }

  if (!feed.items.length) {
    return (
      <FeedState header={header}>
        {tab === "following" ? (
          <EmptyState
            icon="user"
            title="Nothing here yet"
            action={
              <Button variant="primary" pill href="/explore">
                Find creators
              </Button>
            }
          >
            Follow creators to see their newest reels here.
          </EmptyState>
        ) : (
          <EmptyState
            icon="reels"
            title="No reels yet"
            action={
              <Button variant="gradient" pill href="/upload">
                Upload the first one
              </Button>
            }
          >
            Be the first to share something.
          </EmptyState>
        )}
      </FeedState>
    );
  }

  return (
    <ReelFeed
      key={tab}
      reels={feed.items}
      updateReel={feed.updateItem}
      updateWhere={feed.updateWhere}
      removeReel={feed.removeItem}
      loadMore={feed.loadMore}
      hasMore={feed.hasMore}
      onRefresh={feed.refresh}
      header={header}
    />
  );
}
