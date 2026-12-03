"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import useAuth from "@/hooks/useAuth";
import { gsap } from "@/lib/gsap";
import { ambient } from "@/store/ambientStore";
import { toast } from "@/store/toastStore";
import { AmbientBackground } from "@/components/three/Scenes";
import Avatar from "@/components/ui/Avatar";
import Button from "@/components/ui/Button";
import Icon from "@/components/ui/Icon";
import Toaster from "@/components/ui/Toaster";
import Logo from "./Logo";
import styles from "./layout.module.css";

const isFeedRoute = (path) => path === "/" || path.startsWith("/reels/");

function NavLink({ href, icon, activeIcon, label, active }) {
  return (
    <Link href={href} className={`${styles.navItem} ${active ? styles.navActive : ""}`}>
      <Icon name={active && activeIcon ? activeIcon : icon} size={26} strokeWidth={active ? 2.2 : 1.8} />
      <span className={styles.navLabel}>{label}</span>
    </Link>
  );
}

function MoreMenu({ onClose }) {
  const ref = useRef(null);
  const router = useRouter();
  const { user, logout } = useAuth();

  useEffect(() => {
    gsap.fromTo(ref.current, { opacity: 0, scale: 0.92, y: 8 }, { opacity: 1, scale: 1, y: 0, duration: 0.35 });
    const onDown = (e) => !ref.current?.parentElement?.contains(e.target) && onClose();
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [onClose]);

  return (
    <div ref={ref} className={styles.popover} role="menu">
      <Link href={`/profile/${user?.id}?tab=saved`} className={styles.popItem} onClick={onClose}>
        <Icon name="bookmark" size={22} /> Saved
      </Link>
      <Link href="/upload" className={styles.popItem} onClick={onClose}>
        <Icon name="upload" size={22} /> Upload a reel
      </Link>
      <div className={styles.popDivider} />
      <button
        type="button"
        className={styles.popItem}
        onClick={async () => {
          onClose();
          await logout();
          toast("Logged out");
          router.push("/auth/login");
        }}
      >
        <Icon name="logout" size={22} /> Log out
      </button>
    </div>
  );
}

function Sidebar({ pathname }) {
  const { user, isAuthenticated, isReady } = useAuth();
  const [moreOpen, setMoreOpen] = useState(false);
  const profilePath = user?.id ? `/profile/${user.id}` : "/auth/login";

  return (
    <aside className={styles.sidebar}>
      <div className={styles.sidebarLogo}>
        <Logo />
      </div>
      <nav className={styles.navList}>
        <NavLink href="/" icon="home" activeIcon="homeFill" label="Home" active={isFeedRoute(pathname)} />
        <NavLink
          href="/explore"
          icon="compass"
          activeIcon="compassFill"
          label="Explore"
          active={pathname.startsWith("/explore") || pathname.startsWith("/tags")}
        />
        <Link href="/upload" className={`${styles.navItem} ${styles.createItem}`}>
          <Icon name="plus" size={24} strokeWidth={2} />
          <span className={styles.navLabel}>Create</span>
        </Link>
        {isReady && isAuthenticated ? (
          <Link
            href={profilePath}
            className={`${styles.navItem} ${pathname === profilePath ? styles.navActive : ""}`}
          >
            <span className={`${styles.navAvatar} ${pathname === profilePath ? styles.navAvatarActive : ""}`}>
              <Avatar src={user?.avatarUrl} name={user?.username} size={26} />
            </span>
            <span className={styles.navLabel}>Profile</span>
          </Link>
        ) : null}
      </nav>

      <div className={styles.sidebarFooter}>
        {isReady && isAuthenticated ? (
          <>
            {moreOpen ? <MoreMenu onClose={() => setMoreOpen(false)} /> : null}
            <button
              type="button"
              className={styles.navItem}
              style={{ width: "100%" }}
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
            >
              <Icon name="menu" size={26} />
              <span className={styles.navLabel}>More</span>
            </button>
          </>
        ) : isReady ? (
          <>
            <div className={styles.authButtons}>
              <Button href="/auth/login" variant="primary" block>
                Log in
              </Button>
              <Button href="/auth/signup" variant="outline" block>
                Sign up
              </Button>
            </div>
            <Link href="/auth/login" className={`${styles.navItem} ${styles.compactLogin}`} aria-label="Log in">
              <Icon name="user" size={26} />
            </Link>
          </>
        ) : null}
      </div>
    </aside>
  );
}

function BottomNav({ pathname }) {
  const { user, isAuthenticated } = useAuth();
  const profilePath = user?.id ? `/profile/${user.id}` : "/auth/login";
  const items = [
    { href: "/", icon: "home", active: "homeFill", on: isFeedRoute(pathname), label: "Home" },
    { href: "/explore", icon: "search", active: "search", on: pathname.startsWith("/explore"), label: "Explore" },
  ];
  return (
    <nav className={styles.bottomNav}>
      {items.map((it) => (
        <Link key={it.href} href={it.href} className={styles.bottomItem} aria-label={it.label}>
          <Icon name={it.on ? it.active : it.icon} size={26} strokeWidth={it.on ? 2.4 : 1.8} />
        </Link>
      ))}
      <Link href="/upload" className={styles.bottomItem} aria-label="Create">
        <span className={styles.bottomCreate}>
          <Icon name="plus" size={22} strokeWidth={2.2} style={{ stroke: "#fff" }} />
        </span>
      </Link>
      <Link
        href={isAuthenticated ? `${profilePath}?tab=saved` : "/auth/login"}
        className={styles.bottomItem}
        aria-label="Saved"
      >
        <Icon name="bookmark" size={25} />
      </Link>
      <Link href={profilePath} className={styles.bottomItem} aria-label="Profile">
        {isAuthenticated ? <Avatar src={user?.avatarUrl} name={user?.username} size={28} /> : <Icon name="user" size={26} />}
      </Link>
    </nav>
  );
}

export default function AppShell({ children }) {
  const pathname = usePathname() || "/";
  const { isAuthenticated, isReady, fetchMe } = useAuth();
  const bare = pathname.startsWith("/auth");
  const immersive = isFeedRoute(pathname);

  // Keep the cached user (avatar, counts) fresh once per app load.
  const syncedRef = useRef(false);
  useEffect(() => {
    if (!isReady || !isAuthenticated || syncedRef.current) return;
    syncedRef.current = true;
    fetchMe().catch(() => null);
  }, [isReady, isAuthenticated, fetchMe]);

  // Pointer drives a subtle parallax in the 3D background.
  useEffect(() => {
    const onMove = (e) => {
      ambient.pointerX = (e.clientX / window.innerWidth) * 2 - 1;
      ambient.pointerY = 1 - (e.clientY / window.innerHeight) * 2;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, []);

  return (
    <div className={`${styles.shell} ${bare ? styles.bare : ""} ${immersive ? styles.immersive : ""}`}>
      {bare ? null : <AmbientBackground intensity={immersive ? 0.42 : 0.26} />}
      {bare ? null : <Sidebar pathname={pathname} />}
      {bare || immersive ? null : (
        <header className={styles.mobileHeader}>
          <Logo />
          <Link href="/explore" className={styles.headerIcon} aria-label="Search">
            <Icon name="search" size={24} />
          </Link>
        </header>
      )}
      <main className={styles.main}>{children}</main>
      {bare ? null : <BottomNav pathname={pathname} />}
      <Toaster />
    </div>
  );
}
