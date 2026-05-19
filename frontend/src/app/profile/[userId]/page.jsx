"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";

import { apiRequest } from "@/lib/api";
import useAuth from "@/hooks/useAuth";
import styles from "./page.module.css";

export default function ProfilePage() {
  const params = useParams();
  const userId = params?.userId;
  const { user: authUser, fetchMe } = useAuth();
  const [user, setUser] = useState(null);
  const [videos, setVideos] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isDeleting, setIsDeleting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");

  useEffect(() => {
    if (!userId) return;
    let isMounted = true;

    const loadProfile = async () => {
      setIsLoading(true);
      setError("");

      try {
        const payload = await apiRequest(`/api/users/${userId}`);
        if (!isMounted) return;
        setUser(payload?.user || null);
        setVideos(Array.isArray(payload?.videos) ? payload.videos : []);
      } catch (err) {
        if (!isMounted) return;
        setError(err?.message || "Unable to load profile.");
        setUser(null);
        setVideos([]);
      } finally {
        if (isMounted) setIsLoading(false);
      }
    };

    loadProfile();
    return () => {
      isMounted = false;
    };
  }, [userId]);

  const headline = useMemo(() => {
    if (isLoading) return "Loading profile...";
    if (error) return error;
    if (!user) return "Profile not found";
    return `@${user.username}`;
  }, [error, isLoading, user]);

  const isOwner = useMemo(
    () => Boolean(authUser?.id && userId && String(authUser.id) === String(userId)),
    [authUser, userId]
  );

  const handleDelete = useCallback(
    async (videoId) => {
      if (!videoId || isDeleting) return;
      const confirmed = window.confirm("Delete this reel? This cannot be undone.");
      if (!confirmed) return;

      setIsDeleting(true);
      setError("");
      try {
        await apiRequest(`/api/videos/${videoId}`, { method: "DELETE" });
        setVideos((prev) => prev.filter((video) => video.id !== videoId));
      } catch (err) {
        setError(err?.message || "Unable to delete reel.");
      } finally {
        setIsDeleting(false);
      }
    },
    [isDeleting]
  );

  const handleAvatarChange = useCallback(
    async (event) => {
      const file = event.target.files?.[0];
      if (!file || !userId) return;

      setIsUploading(true);
      setUploadError("");
      const formData = new FormData();
      formData.append("avatar", file);

      try {
        const payload = await apiRequest(`/api/users/${userId}/avatar`, {
          method: "POST",
          body: formData,
        });
        setUser(payload?.user || null);
        if (fetchMe) {
          await fetchMe();
        }
      } catch (err) {
        setUploadError(err?.message || "Unable to upload avatar.");
      } finally {
        setIsUploading(false);
        event.target.value = "";
      }
    },
    [fetchMe, userId]
  );

  const avatarUrl = user?.avatarUrl || user?.avatar_url || null;
  const avatarInitial = user?.username?.[0]?.toUpperCase() || "U";
  const joinedLabel = useMemo(() => {
    if (!user?.createdAt && !user?.created_at) return null;
    const raw = user?.createdAt || user?.created_at;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return null;
    const formatted = new Intl.DateTimeFormat("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
    }).format(date);
    return `Joined ${formatted}`;
  }, [user]);

  return (
    <main className={styles.page}>
      <div className={styles.glowTop} />
      <div className={styles.glowRight} />

      <section className={styles.headerCard}>
        <div className={styles.headerAura} />
        <div className={styles.avatarWrap}>
          {isOwner ? (
            <label className={styles.avatarLabel}>
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className={styles.avatarInput}
                onChange={handleAvatarChange}
                disabled={isUploading}
              />
              <span className={styles.avatarRing} aria-hidden="true" />
              <span className={styles.avatarCircle}>
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`${user?.username || "User"} avatar`}
                    className={styles.avatarImage}
                  />
                ) : (
                  avatarInitial
                )}
              </span>
              <span className={styles.avatarBadge}>{isUploading ? "Uploading..." : "Edit"}</span>
            </label>
          ) : (
            <div className={styles.avatarLabel} aria-hidden="true">
              <span className={styles.avatarRing} />
              <span className={styles.avatarCircle}>
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt=""
                    className={styles.avatarImage}
                  />
                ) : (
                  avatarInitial
                )}
              </span>
            </div>
          )}
        </div>
        <div className={styles.headerInfo}>
          <p className={styles.eyebrow}>Profile</p>
          <h1 className={styles.username}>{headline}</h1>
          <p className={styles.bio}>Sharing moments, one reel at a time.</p>
          {uploadError ? <p className={styles.uploadError}>{uploadError}</p> : null}
          {user ? (
            <div className={styles.metaRow}>
              <div className={styles.metaItem}>
                <span className={styles.metaIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24" role="img" focusable="false">
                    <rect
                      x="3.5"
                      y="5"
                      width="17"
                      height="15"
                      rx="3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M8 5V3.5M16 5V3.5M7 11.5h10"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span>{videos.length} reels uploaded</span>
              </div>
              <div className={styles.metaItem}>
                <span className={styles.metaIcon} aria-hidden="true">
                  <svg viewBox="0 0 24 24" role="img" focusable="false">
                    <rect
                      x="4.5"
                      y="4.5"
                      width="15"
                      height="15"
                      rx="3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                    />
                    <path
                      d="M4.5 9.5h15M9 4.5v3M15 4.5v3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.6"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
                <span>{joinedLabel || "Joined"}</span>
              </div>
            </div>
          ) : null}
        </div>
      </section>

      <section className={styles.gridSection}>
        <div className={styles.sectionTitle}>
          <span className={styles.sectionIcon} aria-hidden="true">
            <svg viewBox="0 0 24 24" role="img" focusable="false">
              <rect
                x="4"
                y="5"
                width="16"
                height="14"
                rx="3"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              <path
                d="M9 9.5h6M9 14h4"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
          </span>
          <h2>Your Reels</h2>
        </div>
        {isLoading ? (
          <div className={styles.stateCard}>Loading reels...</div>
        ) : null}
        {!isLoading && error ? <div className={styles.stateCard}>{error}</div> : null}
        {!isLoading && !error && videos.length === 0 ? (
          <div className={styles.stateCard}>No reels yet</div>
        ) : null}

        {!isLoading && !error && videos.length > 0 ? (
          <div className={styles.reelGrid}>
            {videos.map((video) => (
              <article key={video.id} className={styles.reelTile}>
                <div className={styles.reelMedia}>
                  <video
                    className={styles.reelVideo}
                    src={video.video_url}
                    preload="metadata"
                    muted
                    playsInline
                    controls
                  />
                  <div className={styles.reelDuration}>0:06</div>
                  <button type="button" className={styles.moreButton} aria-label="More options">
                    <span aria-hidden="true">...</span>
                  </button>
                  {isOwner ? (
                    <button
                      type="button"
                      className={styles.deleteButton}
                      onClick={() => handleDelete(video.id)}
                      disabled={isDeleting}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
                <div className={styles.reelCaption}>
                  <p>{video.caption || "Untitled reel"}</p>
                  <span className={styles.reelDate}>May 28, 2024</span>
                </div>
              </article>
            ))}
          </div>
        ) : null}
      </section>
    </main>
  );
}
