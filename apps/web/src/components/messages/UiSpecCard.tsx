import type { MessageBlock } from "@rakazo/contracts";
import { lazy, Suspense } from "react";

type UiBlock = Extract<MessageBlock, { kind: "ui" }>;

const LazyUiSpecView = lazy(() =>
  import("@rakazo/chat-ui/ui-render-web").then((mod) => ({ default: mod.UiSpecView })),
);

export function UiSpecCard({ block }: { block: UiBlock }) {
  return (
    <Suspense
      fallback={
        <div className="w-full rounded-lg border border-border bg-card p-4 text-caption text-muted-foreground">
          {block.title ?? "Loading card…"}
        </div>
      }
    >
      <LazyUiSpecView spec={block.spec} />
    </Suspense>
  );
}
