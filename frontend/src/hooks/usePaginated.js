"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { apiRequest } from "@/lib/api";

/**
 * Cursor-paginated list for endpoints returning { items, nextCursor }.
 * Pass path = null to disable. `onFirstPage(response)` can read extra fields (e.g. hashtag info).
 */
export default function usePaginated(path, { limit = 12, onFirstPage } = {}) {
  const [items, setItems] = useState([]);
  const [isLoading, setIsLoading] = useState(Boolean(path));
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(true);
  const cursorRef = useRef(null);
  const hasMoreRef = useRef(true);
  const busyRef = useRef(false);
  const genRef = useRef(0);
  const onFirstPageRef = useRef(onFirstPage);
  useEffect(() => {
    onFirstPageRef.current = onFirstPage;
  });

  const fetchPage = useCallback(
    async (reset) => {
      if (!path) return;
      if (busyRef.current && !reset) return;
      if (!reset && (!hasMoreRef.current || !cursorRef.current)) return;
      const gen = reset ? ++genRef.current : genRef.current;
      busyRef.current = true;
      if (reset) cursorRef.current = null;
      try {
        const sep = path.includes("?") ? "&" : "?";
        const params = new URLSearchParams({ limit: String(limit) });
        if (cursorRef.current) params.set("cursor", cursorRef.current);
        const res = await apiRequest(`${path}${sep}${params}`);
        if (gen !== genRef.current) return; // a newer reset superseded this request
        const page = Array.isArray(res?.items) ? res.items : [];
        cursorRef.current = res?.nextCursor || null;
        hasMoreRef.current = Boolean(res?.nextCursor) && page.length > 0;
        setHasMore(hasMoreRef.current);
        if (reset) onFirstPageRef.current?.(res);
        setItems((prev) => {
          if (reset) return page;
          const seen = new Set(prev.map((x) => x.id));
          return [...prev, ...page.filter((x) => !seen.has(x.id))];
        });
      } catch (err) {
        if (gen !== genRef.current) return;
        if (reset) setItems([]);
        setError(err?.message || "Something went wrong");
      } finally {
        if (gen === genRef.current) {
          busyRef.current = false;
          setIsLoading(false);
          setIsLoadingMore(false);
        }
      }
    },
    [path, limit]
  );

  // When the source changes, reset to a loading state during render (no effect round-trip).
  const sourceKey = `${path}|${limit}`;
  const [prevKey, setPrevKey] = useState(sourceKey);
  if (prevKey !== sourceKey) {
    setPrevKey(sourceKey);
    setItems([]);
    setError("");
    setHasMore(true);
    setIsLoading(Boolean(path));
  }

  useEffect(() => {
    hasMoreRef.current = true;
    fetchPage(true);
  }, [fetchPage]);

  const loadMore = useCallback(() => {
    if (busyRef.current || !hasMoreRef.current || !cursorRef.current) return;
    setIsLoadingMore(true);
    fetchPage(false);
  }, [fetchPage]);
  const refresh = useCallback(() => {
    if (!path) return;
    setIsLoading(true);
    setError("");
    fetchPage(true);
  }, [fetchPage, path]);

  const updateItem = useCallback((id, updater) => {
    setItems((prev) => prev.map((x) => (x.id === id ? updater(x) : x)));
  }, []);
  const updateWhere = useCallback((predicate, updater) => {
    setItems((prev) => prev.map((x) => (predicate(x) ? updater(x) : x)));
  }, []);
  const removeItem = useCallback((id) => {
    setItems((prev) => prev.filter((x) => x.id !== id));
  }, []);

  return useMemo(
    () => ({
      items,
      setItems,
      isLoading,
      isLoadingMore,
      error,
      hasMore,
      loadMore,
      refresh,
      updateItem,
      updateWhere,
      removeItem,
    }),
    [items, isLoading, isLoadingMore, error, hasMore, loadMore, refresh, updateItem, updateWhere, removeItem]
  );
}
