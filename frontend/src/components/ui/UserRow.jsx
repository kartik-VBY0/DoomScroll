"use client";

import Link from "next/link";
import { useState } from "react";

import useAuth from "@/hooks/useAuth";
import { apiRequest } from "@/lib/api";
import { formatCount, profileHref } from "@/lib/format";
import { toast } from "@/store/toastStore";
import Avatar from "./Avatar";
import Button from "./Button";
import styles from "./userRow.module.css";

/** A user in a list (search results, followers…) with an optional follow toggle. */
export default function UserRow({ user, onNavigate, showFollow = true }) {
  const { user: me, isAuthenticated } = useAuth();
  const [follows, setFollows] = useState(Boolean(user.viewer?.follows));
  const [busy, setBusy] = useState(false);
  const isMe = me && String(me.id) === String(user.id);

  const toggle = async () => {
    if (!isAuthenticated) {
      toast("Log in to follow creators");
      return;
    }
    const next = !follows;
    setFollows(next);
    setBusy(true);
    try {
      await apiRequest(`/api/users/${user.id}/follow`, { method: next ? "PUT" : "DELETE" });
    } catch (err) {
      setFollows(!next);
      toast(err.message || "Couldn't update follow", { tone: "error" });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.row}>
      <Link href={profileHref(user.id)} className={styles.main} onClick={onNavigate}>
        <Avatar src={user.avatarUrl} name={user.username} size={44} />
        <span className={styles.text}>
          <strong>{user.username}</strong>
          <span>
            {user.displayName ? `${user.displayName} · ` : ""}
            {formatCount(user.followers ?? 0)} followers
          </span>
        </span>
      </Link>
      {showFollow && !isMe ? (
        <Button size="sm" variant={follows ? "secondary" : "primary"} onClick={toggle} disabled={busy}>
          {follows ? "Following" : "Follow"}
        </Button>
      ) : null}
    </div>
  );
}
