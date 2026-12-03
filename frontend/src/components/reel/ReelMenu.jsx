"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { downloadUrl, profileHref, reelHref } from "@/lib/format";
import { toast } from "@/store/toastStore";
import Modal, { MenuItem, MenuList } from "@/components/ui/Modal";

export default function ReelMenu({ reel, onClose, onDelete }) {
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const open = Boolean(reel);

  const close = (fn) => () => {
    setConfirming(false);
    fn();
  };

  return (
    <Modal open={open} onClose={close(onClose)} title={confirming ? "Delete reel?" : "Options"} width={380}>
      {({ close: animateClose }) =>
        reel ? (
          confirming ? (
            <MenuList>
              <p style={{ padding: "4px 16px 12px", color: "var(--muted)" }}>
                This removes the reel and its likes and comments. This can&apos;t be undone.
              </p>
              <MenuItem
                icon="trash"
                danger
                onClick={() => {
                  animateClose();
                  onDelete(reel);
                }}
              >
                Delete
              </MenuItem>
              <MenuItem icon="close" onClick={() => setConfirming(false)}>
                Cancel
              </MenuItem>
            </MenuList>
          ) : (
            <MenuList>
              <MenuItem
                icon="download"
                onClick={() => {
                  const a = document.createElement("a");
                  a.href = downloadUrl(reel.videoUrl);
                  a.download = `${(reel.title || "reel").replace(/[^a-z0-9]+/gi, "-").toLowerCase()}-${reel.id}.mp4`;
                  a.rel = "noopener";
                  document.body.appendChild(a);
                  a.click();
                  a.remove();
                  animateClose();
                  toast("Download started");
                }}
              >
                Download
              </MenuItem>
              <MenuItem
                icon="link"
                onClick={async () => {
                  await navigator.clipboard
                    .writeText(`${window.location.origin}${reelHref(reel.id)}`)
                    .catch(() => null);
                  animateClose();
                  toast("Link copied", { tone: "success" });
                }}
              >
                Copy link
              </MenuItem>
              <MenuItem
                icon="user"
                onClick={() => {
                  animateClose();
                  router.push(profileHref(reel.author.id));
                }}
              >
                Go to @{reel.author.username}
              </MenuItem>
              {reel.viewer?.isOwner ? (
                <MenuItem icon="trash" danger onClick={() => setConfirming(true)}>
                  Delete reel
                </MenuItem>
              ) : null}
            </MenuList>
          )
        ) : null
      }
    </Modal>
  );
}
