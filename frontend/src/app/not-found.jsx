import Button from "@/components/ui/Button";
import EmptyState from "@/components/ui/EmptyState";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <main style={{ minHeight: "80dvh", display: "grid", placeItems: "center", padding: 24 }}>
      <EmptyState
        icon="compass"
        title="This page isn't available"
        action={
          <Button variant="primary" pill href="/">
            Back to reels
          </Button>
        }
      >
        The link may be broken, or the page may have been removed.
      </EmptyState>
    </main>
  );
}
