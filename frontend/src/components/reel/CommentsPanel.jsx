"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import useAuth from "@/hooks/useAuth";
import { apiRequest } from "@/lib/api";
import { gsap, useGSAP } from "@/lib/gsap";
import { formatCount, profileHref, timeAgo } from "@/lib/format";
import { toast } from "@/store/toastStore";
import Avatar from "@/components/ui/Avatar";
import Icon from "@/components/ui/Icon";
import Spinner from "@/components/ui/Spinner";
import styles from "./comments.module.css";

function Comment({ comment, canDelete, onDelete, onReply, onLoadReplies }) {
  const ref = useRef(null);
  useGSAP(() => {
    gsap.from(ref.current, { opacity: 0, y: 10, duration: 0.4, ease: "power3.out" });
  });
  return (
    <div ref={ref} className={styles.comment}>
      <Link href={profileHref(comment.author.id)}>
        <Avatar src={comment.author.avatarUrl} name={comment.author.username} size={34} />
      </Link>
      <div className={styles.commentBody}>
        <p>
          <Link href={profileHref(comment.author.id)} className={styles.commentAuthor}>
            {comment.author.username}
          </Link>{" "}
          {comment.body}
        </p>
        <div className={styles.commentMeta}>
          <span>{timeAgo(comment.createdAt)}</span>
          {onReply ? (
            <button type="button" onClick={() => onReply(comment)}>
              Reply
            </button>
          ) : null}
          {canDelete(comment) ? (
            <button type="button" onClick={() => onDelete(comment)}>
              Delete
            </button>
          ) : null}
        </div>
        {onLoadReplies && comment.replyCount > 0 && !comment.replies ? (
          <button type="button" className={styles.viewReplies} onClick={() => onLoadReplies(comment)}>
            <span /> View {comment.replyCount} {comment.replyCount === 1 ? "reply" : "replies"}
          </button>
        ) : null}
        {comment.replies?.length ? (
          <div className={styles.replies}>
            {comment.replies.map((reply) => (
              <Comment key={reply.id} comment={reply} canDelete={canDelete} onDelete={onDelete} />
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function CommentsPanel({ reel, onClose, onCountChange, requireAuth }) {
  const { user } = useAuth();
  const panelRef = useRef(null);
  const backdropRef = useRef(null);
  const inputRef = useRef(null);
  const [items, setItems] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState(null);
  const [posting, setPosting] = useState(false);

  const isSheet = () => window.matchMedia("(max-width: 767px)").matches;

  useGSAP(() => {
    gsap.fromTo(backdropRef.current, { opacity: 0 }, { opacity: 1, duration: 0.3 });
    gsap.fromTo(
      panelRef.current,
      isSheet() ? { yPercent: 100 } : { xPercent: 110 },
      { yPercent: 0, xPercent: 0, duration: 0.6, ease: "expo.out" }
    );
  });

  const close = () => {
    gsap.to(backdropRef.current, { opacity: 0, duration: 0.2 });
    gsap.to(panelRef.current, {
      ...(isSheet() ? { yPercent: 100 } : { xPercent: 110 }),
      duration: 0.3,
      ease: "power2.in",
      onComplete: onClose,
    });
  };

  const load = useCallback(
    async (next) => {
      const params = new URLSearchParams({ limit: "20" });
      if (next) params.set("cursor", next);
      const res = await apiRequest(`/api/videos/${reel.id}/comments?${params}`).catch((err) => {
        toast(err.message || "Couldn't load comments", { tone: "error" });
        return null;
      });
      if (res) {
        setItems((prev) => (next ? [...prev, ...res.items] : res.items));
        setCursor(res.nextCursor);
      }
      setLoading(false);
    },
    [reel.id]
  );

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/api/videos/${reel.id}/comments?limit=20`)
      .then((res) => {
        if (cancelled) return;
        setItems(res.items);
        setCursor(res.nextCursor);
      })
      .catch((err) => !cancelled && toast(err.message || "Couldn't load comments", { tone: "error" }))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [reel.id]);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && close();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  });

  const loadReplies = async (comment) => {
    try {
      const res = await apiRequest(`/api/comments/${comment.id}/replies?limit=50`);
      setItems((prev) => prev.map((c) => (c.id === comment.id ? { ...c, replies: res.items } : c)));
    } catch (err) {
      toast(err.message || "Couldn't load replies", { tone: "error" });
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || !requireAuth("Log in to comment")) return;
    setPosting(true);
    try {
      const res = await apiRequest(`/api/videos/${reel.id}/comments`, {
        method: "POST",
        body: JSON.stringify({ body, ...(replyTo ? { parentId: replyTo.id } : {}) }),
      });
      if (replyTo) {
        setItems((prev) =>
          prev.map((c) =>
            c.id === replyTo.id
              ? { ...c, replyCount: c.replyCount + 1, replies: [...(c.replies || []), res.comment] }
              : c
          )
        );
      } else {
        setItems((prev) => [res.comment, ...prev]);
      }
      onCountChange(1);
      setText("");
      setReplyTo(null);
    } catch (err) {
      toast(err.message || "Couldn't post comment", { tone: "error" });
    } finally {
      setPosting(false);
    }
  };

  const remove = async (comment) => {
    try {
      await apiRequest(`/api/comments/${comment.id}`, { method: "DELETE" });
      setItems((prev) =>
        prev
          .filter((c) => c.id !== comment.id)
          .map((c) =>
            c.id === comment.parentId
              ? { ...c, replies: (c.replies || []).filter((r) => r.id !== comment.id), replyCount: c.replyCount - 1 }
              : c
          )
      );
      // The server decrements the video's count by one per deleted comment.
      onCountChange(-1);
    } catch (err) {
      toast(err.message || "Couldn't delete comment", { tone: "error" });
    }
  };

  const isVideoOwner = Boolean(reel.viewer?.isOwner);
  const canDelete = (c) => isVideoOwner || (user && c.author.id === String(user.id));

  return (
    <>
      <div ref={backdropRef} className={styles.backdrop} onClick={close} data-no-swipe />
      <aside ref={panelRef} className={styles.panel} data-no-swipe aria-label="Comments">
        <span className={styles.handle} />
        <header className={styles.header}>
          <h3>
            Comments <span>{formatCount(reel.stats?.comments)}</span>
          </h3>
          <button type="button" className={styles.close} onClick={close} aria-label="Close comments">
            <Icon name="close" size={20} />
          </button>
        </header>

        <div className={`${styles.list} scroll-thin`}>
          {items.map((c) => (
            <Comment
              key={c.id}
              comment={c}
              canDelete={canDelete}
              onDelete={remove}
              onReply={(comment) => {
                setReplyTo(comment);
                inputRef.current?.focus();
              }}
              onLoadReplies={loadReplies}
            />
          ))}
          {loading ? <Spinner center /> : null}
          {!loading && !items.length ? (
            <div className={styles.empty}>
              <strong>No comments yet</strong>
              <span>Start the conversation.</span>
            </div>
          ) : null}
          {cursor && !loading ? (
            <button
              type="button"
              className={styles.more}
              onClick={() => {
                setLoading(true);
                load(cursor);
              }}
            >
              Load more comments
            </button>
          ) : null}
        </div>

        <form className={styles.composer} onSubmit={submit}>
          {replyTo ? (
            <div className={styles.replyingTo}>
              Replying to <strong>@{replyTo.author.username}</strong>
              <button type="button" onClick={() => setReplyTo(null)} aria-label="Cancel reply">
                <Icon name="close" size={14} />
              </button>
            </div>
          ) : null}
          <div className={styles.composerRow}>
            <Avatar src={user?.avatarUrl} name={user?.username} size={34} />
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={user ? "Add a comment…" : "Log in to comment"}
              maxLength={2200}
              className={styles.input}
            />
            <button type="submit" className={styles.post} disabled={!text.trim() || posting}>
              {posting ? "…" : "Post"}
            </button>
          </div>
        </form>
      </aside>
    </>
  );
}
