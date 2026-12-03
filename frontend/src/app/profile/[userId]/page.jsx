"use client";

import { useParams, usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";

import useAuth from "@/hooks/useAuth";
import usePaginated from "@/hooks/usePaginated";
import { apiRequest, uploadToCloudinary } from "@/lib/api";
import { formatCount } from "@/lib/format";
import { gsap, useGSAP } from "@/lib/gsap";
import { patchAuthUser } from "@/store/authStore";
import { toast } from "@/store/toastStore";
import ReelGrid from "@/components/grid/ReelGrid";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";
import { Field, Input } from "@/components/ui/Field";
import Icon from "@/components/ui/Icon";
import Modal from "@/components/ui/Modal";
import Segmented from "@/components/ui/Segmented";
import Spinner from "@/components/ui/Spinner";
import UserRow from "@/components/ui/UserRow";
import styles from "./page.module.css";

function PeopleList({ userId, kind, onNavigate }) {
  const list = usePaginated(`/api/users/${userId}/${kind}`, { limit: 20 });
  if (list.isLoading) return <Spinner center />;
  if (!list.items.length) {
    return (
      <EmptyState icon="user" title={kind === "followers" ? "No followers yet" : "Not following anyone"}>
        {list.error || null}
      </EmptyState>
    );
  }
  return (
    <div className={styles.people}>
      {list.items.map((u) => (
        <UserRow key={u.id} user={u} onNavigate={onNavigate} />
      ))}
      {list.hasMore ? (
        <Button variant="ghost" block loading={list.isLoadingMore} onClick={list.loadMore}>
          Load more
        </Button>
      ) : null}
    </div>
  );
}

function EditProfileForm({ user, onSaved, close }) {
  const [username, setUsername] = useState(user.username || "");
  const [displayName, setDisplayName] = useState(user.displayName || "");
  const [bio, setBio] = useState(user.bio || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    const body = {};
    if (username.trim() !== user.username) body.username = username.trim().toLowerCase();
    if (displayName.trim() !== (user.displayName || "")) body.displayName = displayName.trim() || null;
    if (bio.trim() !== (user.bio || "")) body.bio = bio.trim() || null;
    if (!Object.keys(body).length) {
      close();
      return;
    }
    setSaving(true);
    try {
      const res = await apiRequest("/api/users/me", { method: "PATCH", body: JSON.stringify(body) });
      onSaved(res.user);
      toast("Profile updated", { tone: "success" });
      close();
    } catch (err) {
      setError(err.message || "Couldn't save changes");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className={styles.editForm} onSubmit={submit}>
      <Field label="Username" htmlFor="edit-username" hint="3–30 characters: letters, numbers, . and _">
        <Input
          id="edit-username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          maxLength={30}
          pattern="[A-Za-z0-9._]{3,30}"
          required
        />
      </Field>
      <Field label="Name" htmlFor="edit-name">
        <Input id="edit-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={50} />
      </Field>
      <Field label="Bio" htmlFor="edit-bio" hint={`${bio.length}/150`}>
        <Input id="edit-bio" multiline rows={3} value={bio} onChange={(e) => setBio(e.target.value)} maxLength={150} />
      </Field>
      {error ? <p className={styles.error}>{error}</p> : null}
      <div className={styles.editActions}>
        <Button type="button" variant="ghost" onClick={close}>
          Cancel
        </Button>
        <Button type="submit" variant="primary" loading={saving}>
          Save
        </Button>
      </div>
    </form>
  );
}

function ProfileContent() {
  const { userId } = useParams();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user: me, isAuthenticated, isReady } = useAuth();

  const [profile, setProfile] = useState(null);
  const [status, setStatus] = useState("loading");
  const [followBusy, setFollowBusy] = useState(false);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [modal, setModal] = useState(null); // "edit" | "followers" | "following"
  const fileRef = useRef(null);
  const rootRef = useRef(null);

  const isMe = Boolean(profile?.viewer?.isMe) || (me && String(me.id) === String(userId));
  const tab = isMe && searchParams.get("tab") === "saved" ? "saved" : "reels";

  useEffect(() => {
    let cancelled = false;
    apiRequest(`/api/users/${encodeURIComponent(userId)}`)
      .then((res) => {
        if (cancelled) return;
        setProfile(res.user);
        setStatus("ready");
      })
      .catch((err) => !cancelled && setStatus(err.status === 404 || err.status === 400 ? "missing" : "error"));
    return () => {
      cancelled = true;
    };
  }, [userId, isAuthenticated]);

  const reels = usePaginated(status === "ready" && tab === "reels" ? `/api/users/${userId}/videos` : null, { limit: 24 });
  const saved = usePaginated(status === "ready" && tab === "saved" ? "/api/users/me/saved" : null, { limit: 24 });
  const grid = tab === "saved" ? saved : reels;

  useGSAP(
    () => {
      if (status !== "ready") return;
      gsap.from("[data-reveal]", { y: 18, opacity: 0, stagger: 0.06, duration: 0.7 });
    },
    { scope: rootRef, dependencies: [status] }
  );

  const setTab = (next) => {
    const params = new URLSearchParams(searchParams);
    if (next === "saved") params.set("tab", "saved");
    else params.delete("tab");
    const qs = params.toString();
    router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
  };

  const toggleFollow = async () => {
    if (!isAuthenticated) {
      toast("Log in to follow creators");
      router.push(`/auth/login?next=${encodeURIComponent(pathname)}`);
      return;
    }
    const next = !profile.viewer.follows;
    const apply = (follows) =>
      setProfile((p) => ({
        ...p,
        viewer: { ...p.viewer, follows },
        stats: { ...p.stats, followers: Math.max(0, p.stats.followers + (follows ? 1 : -1)) },
      }));
    apply(next);
    setFollowBusy(true);
    try {
      await apiRequest(`/api/users/${profile.id}/follow`, { method: next ? "PUT" : "DELETE" });
    } catch (err) {
      apply(!next);
      toast(err.message || "Couldn't update follow", { tone: "error" });
    } finally {
      setFollowBusy(false);
    }
  };

  const onAvatarFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast("Please choose an image", { tone: "error" });
      return;
    }
    setAvatarBusy(true);
    try {
      const publicId = await uploadToCloudinary(file, "avatar");
      const res = await apiRequest("/api/users/me/avatar", { method: "POST", body: JSON.stringify({ publicId }) });
      setProfile((p) => ({ ...p, avatarUrl: res.user.avatarUrl }));
      patchAuthUser({ avatarUrl: res.user.avatarUrl });
      toast("Profile photo updated", { tone: "success" });
    } catch (err) {
      toast(err.message || "Couldn't update photo", { tone: "error" });
    } finally {
      setAvatarBusy(false);
    }
  };

  const onSaved = useCallback((u) => {
    setProfile((p) => ({ ...p, ...u, viewer: p.viewer }));
    patchAuthUser({ username: u.username, displayName: u.displayName, bio: u.bio });
  }, []);

  const share = async () => {
    const url = window.location.origin + pathname;
    try {
      if (navigator.share) await navigator.share({ title: `@${profile.username}`, url });
      else {
        await navigator.clipboard.writeText(url);
        toast("Profile link copied", { tone: "success" });
      }
    } catch {
      /* share cancelled */
    }
  };

  if (status === "loading") return <Spinner center />;
  if (status !== "ready") {
    return (
      <main className={styles.page}>
        <EmptyState
          icon="user"
          title={status === "missing" ? "Profile not found" : "Couldn't load this profile"}
          action={
            <Button variant="primary" pill href="/explore">
              Explore creators
            </Button>
          }
        >
          {status === "missing" ? "The link may be broken, or the account was removed." : "Please try again in a moment."}
        </EmptyState>
      </main>
    );
  }

  const stats = [
    { label: "reels", value: profile.stats.videos },
    { label: "followers", value: profile.stats.followers, onClick: () => setModal("followers") },
    { label: "following", value: profile.stats.following, onClick: () => setModal("following") },
  ];

  return (
    <main className={styles.page} ref={rootRef}>
      <section className={styles.header}>
        <div className={styles.avatarCol} data-reveal>
          <button
            type="button"
            className={styles.avatarBtn}
            onClick={() => isMe && fileRef.current?.click()}
            disabled={!isMe || avatarBusy}
            data-busy={avatarBusy}
            aria-label={isMe ? "Change profile photo" : undefined}
          >
            <Avatar src={profile.avatarUrl} name={profile.username} size={150} ring />
            {isMe ? (
              <span className={styles.avatarOverlay}>
                {avatarBusy ? <Spinner size={26} /> : <Icon name="camera" size={26} />}
              </span>
            ) : null}
          </button>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={onAvatarFile} />
        </div>

        <div className={styles.info}>
          <div className={styles.nameRow} data-reveal>
            <h1 className={styles.username}>{profile.username}</h1>
            <div className={styles.actions}>
              {isMe ? (
                <>
                  <Button size="sm" onClick={() => setModal("edit")}>
                    Edit profile
                  </Button>
                  <Button size="sm" href="/upload" variant="gradient">
                    <Icon name="plus" size={16} /> New reel
                  </Button>
                </>
              ) : isReady ? (
                <Button size="sm" variant={profile.viewer.follows ? "secondary" : "primary"} onClick={toggleFollow} disabled={followBusy}>
                  {profile.viewer.follows ? "Following" : "Follow"}
                </Button>
              ) : null}
              <Button size="sm" variant="ghost" onClick={share} aria-label="Share profile">
                <Icon name="send" size={18} />
              </Button>
            </div>
          </div>

          <ul className={styles.stats} data-reveal>
            {stats.map((s) => (
              <li key={s.label}>
                {s.onClick ? (
                  <button type="button" onClick={s.onClick}>
                    <strong>{formatCount(s.value)}</strong> {s.label}
                  </button>
                ) : (
                  <span>
                    <strong>{formatCount(s.value)}</strong> {s.label}
                  </span>
                )}
              </li>
            ))}
          </ul>

          <div className={styles.bio} data-reveal>
            {profile.displayName ? <strong>{profile.displayName}</strong> : null}
            {profile.bio ? <p>{profile.bio}</p> : isMe ? <p className={styles.muted}>Add a bio so people know what you post.</p> : null}
          </div>
        </div>
      </section>

      <div className={styles.tabsRow} data-reveal>
        {isMe ? (
          <Segmented
            options={[
              { value: "reels", label: "Reels" },
              { value: "saved", label: "Saved" },
            ]}
            value={tab}
            onChange={setTab}
          />
        ) : (
          <span className={styles.tabLabel}>
            <Icon name="grid" size={16} /> Reels
          </span>
        )}
      </div>

      <ReelGrid
        key={tab}
        items={grid.items}
        isLoading={grid.isLoading}
        isLoadingMore={grid.isLoadingMore}
        hasMore={grid.hasMore}
        loadMore={grid.loadMore}
        empty={
          tab === "saved" ? (
            <EmptyState icon="bookmark" title="Nothing saved yet">
              Tap the bookmark on any reel to keep it here. Only you can see what you’ve saved.
            </EmptyState>
          ) : (
            <EmptyState
              icon="camera"
              title={isMe ? "Share your first reel" : "No reels yet"}
              action={
                isMe ? (
                  <Button variant="gradient" pill href="/upload">
                    Upload a reel
                  </Button>
                ) : null
              }
            >
              {isMe ? "Your reels will appear here." : `When @${profile.username} posts, you'll see it here.`}
            </EmptyState>
          )
        }
      />

      <Modal open={modal === "edit"} onClose={() => setModal(null)} title="Edit profile" width={460}>
        {({ close }) => <EditProfileForm user={profile} onSaved={onSaved} close={close} />}
      </Modal>
      <Modal
        open={modal === "followers" || modal === "following"}
        onClose={() => setModal(null)}
        title={modal === "following" ? "Following" : "Followers"}
        width={420}
      >
        {modal === "followers" || modal === "following" ? (
          <PeopleList userId={profile.id} kind={modal} onNavigate={() => setModal(null)} />
        ) : null}
      </Modal>
    </main>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<Spinner center />}>
      <ProfileContent />
    </Suspense>
  );
}
