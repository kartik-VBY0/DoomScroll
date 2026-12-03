"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import usePaginated from "@/hooks/usePaginated";
import { apiRequest } from "@/lib/api";
import { formatCount } from "@/lib/format";
import ReelGrid from "@/components/grid/ReelGrid";
import EmptyState from "@/components/ui/EmptyState";
import Icon from "@/components/ui/Icon";
import Spinner from "@/components/ui/Spinner";
import UserRow from "@/components/ui/UserRow";
import styles from "./explore.module.css";

function SearchBox() {
  const [q, setQ] = useState("");
  const [results, setResults] = useState(null);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  const term = q.trim();

  useEffect(() => {
    if (!term) return undefined;
    let cancelled = false;
    const t = setTimeout(() => {
      setLoading(true);
      apiRequest(`/api/search?q=${encodeURIComponent(term)}`)
        .then((res) => !cancelled && setResults(res))
        .catch(() => !cancelled && setResults({ users: [], hashtags: [] }))
        .finally(() => !cancelled && setLoading(false));
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [term]);

  useEffect(() => {
    const onDown = (e) => {
      if (!wrapRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  const show = open && term && (results || loading);
  const empty = results && !results.users.length && !results.hashtags.length;

  return (
    <div className={styles.searchWrap} ref={wrapRef}>
      <label className={styles.search}>
        <Icon name="search" size={20} />
        <input
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            if (!e.target.value.trim()) setResults(null);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => e.key === "Escape" && setOpen(false)}
          placeholder="Search people or #hashtags"
          aria-label="Search"
        />
        {loading ? <Spinner size={18} /> : null}
        {q && !loading ? (
          <button
            type="button"
            className={styles.clear}
            onClick={() => {
              setQ("");
              setResults(null);
            }}
            aria-label="Clear search"
          >
            <Icon name="close" size={14} />
          </button>
        ) : null}
      </label>

      {show ? (
        <div className={`${styles.results} scroll-thin`}>
          {empty ? <div className={styles.noResults}>No results for “{term}”</div> : null}
          {results?.users.length ? <div className={styles.resultsLabel}>Accounts</div> : null}
          {results?.users.map((u) => (
            <UserRow key={u.id} user={u} onNavigate={() => setOpen(false)} />
          ))}
          {results?.hashtags.length ? <div className={styles.resultsLabel}>Hashtags</div> : null}
          {results?.hashtags.map((h) => (
            <Link key={h.tag} href={`/tags/${encodeURIComponent(h.tag)}`} className={styles.tagRow} onClick={() => setOpen(false)}>
              <span className={styles.tagIcon}>
                <Icon name="hash" size={20} />
              </span>
              <span className={styles.tagText}>
                <strong>#{h.tag}</strong>
                <span>{formatCount(h.videoCount)} reels</span>
              </span>
            </Link>
          ))}
        </div>
      ) : null}
    </div>
  );
}

export default function ExplorePage() {
  const feed = usePaginated("/api/feed/for-you", { limit: 24 });

  return (
    <main className={styles.page}>
      <header className={styles.hero}>
        <div>
          <h1 className={styles.title}>
            Explore <span className="gradient-text">what’s trending</span>
          </h1>
          <p className={styles.subtitle}>Find creators, hashtags and reels picked for you.</p>
        </div>
        <SearchBox />
      </header>

      <div className={styles.sectionHead}>
        <Icon name="sparkle" size={18} /> For you
      </div>
      <ReelGrid
        items={feed.items}
        isLoading={feed.isLoading}
        isLoadingMore={feed.isLoadingMore}
        hasMore={feed.hasMore}
        loadMore={feed.loadMore}
        empty={
          <EmptyState icon="compass" title={feed.error ? "Couldn't load reels" : "Nothing to explore yet"}>
            {feed.error || "Reels will show up here as people start posting."}
          </EmptyState>
        }
      />
    </main>
  );
}
