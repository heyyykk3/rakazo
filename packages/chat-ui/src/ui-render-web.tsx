import { defineCatalog } from "@json-render/core";
import type { Spec } from "@json-render/react";
import { defineRegistry, JSONUIProvider, Renderer, schema } from "@json-render/react";
import type { UiSpec } from "@rakazo/contracts";
import { ExternalLink, MapPin } from "lucide-react";
import * as z from "zod";

function safeHttpUrl(raw: unknown): string | undefined {
  if (typeof raw !== "string") return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:"
      ? parsed.toString()
      : undefined;
  } catch {
    return undefined;
  }
}

export const rakazoUiCatalog = defineCatalog(schema, {
  components: {
    Card: {
      props: z.object({
        title: z.string().optional(),
        subtitle: z.string().optional(),
        footer: z.string().optional(),
      }),
      slots: ["default"],
      description:
        "Framed card container for structured results (weather, places, flights, status, comparisons).",
    },
    Stack: {
      props: z.object({
        direction: z.enum(["vertical", "horizontal"]).optional(),
        gap: z.enum(["sm", "md", "lg"]).optional(),
        wrap: z.boolean().optional(),
      }),
      slots: ["default"],
      description: "Flex layout stack for arranging child elements.",
    },
    Grid: {
      props: z.object({
        columns: z.number().int().min(1).max(4).optional(),
        gap: z.enum(["sm", "md", "lg"]).optional(),
      }),
      slots: ["default"],
      description: "Responsive multi-column grid.",
    },
    Text: {
      props: z.object({
        content: z.string(),
        variant: z.enum(["title", "heading", "body", "muted", "mono"]).optional(),
      }),
      description: "Text block with semantic typography variant.",
    },
    Metric: {
      props: z.object({
        label: z.string(),
        value: z.string(),
        change: z.string().optional(),
        detail: z.string().optional(),
      }),
      description: "Prominent key metric (temperature, price, balance, count).",
    },
    Badge: {
      props: z.object({
        label: z.string(),
        tone: z.enum(["default", "success", "warning", "destructive"]).optional(),
      }),
      description: "Compact status pill.",
    },
    KeyValue: {
      props: z.object({
        items: z
          .array(z.object({ label: z.string(), value: z.string() }))
          .min(1)
          .max(16),
      }),
      description: "Key-value detail rows.",
    },
    ListItem: {
      props: z.object({
        title: z.string(),
        subtitle: z.string().optional(),
        meta: z.string().optional(),
        badge: z.string().optional(),
        imageUrl: z.string().optional(),
        url: z.string().optional(),
      }),
      description: "Clickable row for a place, flight, product, transaction, or search result.",
    },
    Map: {
      props: z.object({
        markers: z
          .array(
            z.object({
              label: z.string(),
              lat: z.number().min(-90).max(90),
              lng: z.number().min(-180).max(180),
              subtitle: z.string().optional(),
              url: z.string().optional(),
            }),
          )
          .min(1)
          .max(12),
      }),
      description: "Coordinate map with clickable pin links for places and venues.",
    },
    Table: {
      props: z.object({
        columns: z.array(z.string()).min(1).max(8),
        rows: z.array(z.array(z.string())).max(20),
      }),
      description: "Structured comparison table.",
    },
    LinkButton: {
      props: z.object({
        label: z.string(),
        url: z.string(),
      }),
      description: "External link button.",
    },
    Image: {
      props: z.object({
        src: z.string(),
        alt: z.string().optional(),
      }),
      description: "Sanitized image preview.",
    },
    Divider: {
      props: z.object({}),
      description: "Subtle horizontal divider.",
    },
  },
  actions: {},
});

const GAP_CLASS: Record<string, string> = {
  sm: "gap-1.5",
  md: "gap-3",
  lg: "gap-4",
};

const GRID_COLS_CLASS: Record<number, string> = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 sm:grid-cols-3",
  4: "grid-cols-2 sm:grid-cols-4",
};

const BADGE_TONE_CLASS: Record<string, string> = {
  default: "bg-muted text-foreground border-border",
  success: "bg-success/10 text-success border-success/30",
  warning: "bg-warning/10 text-warning border-warning/30",
  destructive: "bg-destructive/10 text-destructive border-destructive/30",
};

const TEXT_VARIANT_CLASS: Record<string, string> = {
  title: "text-title-sm font-semibold text-foreground",
  heading: "text-body font-semibold text-foreground",
  body: "text-body text-foreground",
  muted: "text-caption text-muted-foreground",
  mono: "font-mono text-caption text-foreground",
};

function mapLinkFor(lat: number, lng: number, label: string): string {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${lat},${lng}`)}&query_place_id=${encodeURIComponent(label)}`;
}

function projectedMarkers(
  markers: ReadonlyArray<{
    label: string;
    lat: number;
    lng: number;
    subtitle?: string;
    url?: string;
  }>,
) {
  const lats = markers.map((m) => m.lat);
  const lngs = markers.map((m) => m.lng);
  const minLat = Math.min(...lats);
  const maxLat = Math.max(...lats);
  const minLng = Math.min(...lngs);
  const maxLng = Math.max(...lngs);
  const latSpan = Math.max(maxLat - minLat, 0.01);
  const lngSpan = Math.max(maxLng - minLng, 0.01);
  return markers.map((marker, index) => ({
    ...marker,
    index: index + 1,
    x: markers.length === 1 ? 50 : 14 + ((marker.lng - minLng) / lngSpan) * 72,
    y: markers.length === 1 ? 50 : 82 - ((marker.lat - minLat) / latSpan) * 64,
  }));
}

export const { registry: rakazoUiRegistry } = defineRegistry(rakazoUiCatalog, {
  components: {
    Card: ({ props, children }) => (
      <section className="w-full min-w-0 rounded-lg border border-border bg-card p-4 text-card-foreground">
        {props.title || props.subtitle ? (
          <div className="mb-3 space-y-0.5">
            {props.title ? (
              <h3 className="text-body font-semibold text-foreground">{props.title}</h3>
            ) : null}
            {props.subtitle ? (
              <p className="text-caption text-muted-foreground">{props.subtitle}</p>
            ) : null}
          </div>
        ) : null}
        <div className="space-y-3">{children}</div>
        {props.footer ? (
          <div className="mt-3 border-t border-border pt-2 text-caption text-muted-foreground">
            {props.footer}
          </div>
        ) : null}
      </section>
    ),
    Stack: ({ props, children }) => (
      <div
        className={`flex ${props.direction === "horizontal" ? "flex-row items-center" : "flex-col"} ${props.wrap ? "flex-wrap" : ""} ${GAP_CLASS[props.gap ?? "md"] ?? GAP_CLASS.md}`}
      >
        {children}
      </div>
    ),
    Grid: ({ props, children }) => (
      <div
        className={`grid ${GRID_COLS_CLASS[props.columns ?? 2] ?? GRID_COLS_CLASS[2]} ${GAP_CLASS[props.gap ?? "md"] ?? GAP_CLASS.md}`}
      >
        {children}
      </div>
    ),
    Text: ({ props }) => (
      <p className={TEXT_VARIANT_CLASS[props.variant ?? "body"] ?? TEXT_VARIANT_CLASS.body}>
        {props.content}
      </p>
    ),
    Metric: ({ props }) => (
      <div className="rounded-md border border-border/70 bg-muted/40 px-3 py-2.5">
        <div className="text-caption text-muted-foreground">{props.label}</div>
        <div className="mt-0.5 flex items-baseline gap-2">
          <span className="text-title font-semibold text-foreground">{props.value}</span>
          {props.change ? (
            <span className="text-caption font-medium text-muted-foreground">{props.change}</span>
          ) : null}
        </div>
        {props.detail ? (
          <div className="mt-0.5 text-caption text-muted-foreground">{props.detail}</div>
        ) : null}
      </div>
    ),
    Badge: ({ props }) => (
      <span
        className={`inline-flex items-center rounded-md border px-2 py-0.5 text-caption font-medium ${BADGE_TONE_CLASS[props.tone ?? "default"] ?? BADGE_TONE_CLASS.default}`}
      >
        {props.label}
      </span>
    ),
    KeyValue: ({ props }) => (
      <dl className="divide-y divide-border/60 rounded-md border border-border/70">
        {props.items.map((item, index) => (
          <div
            key={`${item.label}-${index}`}
            className="flex items-baseline justify-between gap-4 px-3 py-2 text-body-sm"
          >
            <dt className="text-muted-foreground">{item.label}</dt>
            <dd className="text-right font-medium text-foreground">{item.value}</dd>
          </div>
        ))}
      </dl>
    ),
    ListItem: ({ props }) => {
      const href = safeHttpUrl(props.url);
      const imgSrc = safeHttpUrl(props.imageUrl);
      const inner = (
        <div className="flex items-center gap-3 rounded-md border border-border/70 bg-background px-3 py-2.5 transition-colors hover:bg-muted/50">
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={props.title}
              className="h-11 w-11 shrink-0 rounded-md object-cover"
              loading="lazy"
            />
          ) : null}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <span className="truncate text-body-sm font-medium text-foreground">
                {props.title}
              </span>
              {props.badge ? (
                <span className="shrink-0 rounded border border-border bg-muted px-1.5 py-0.5 text-caption font-medium text-muted-foreground">
                  {props.badge}
                </span>
              ) : null}
            </div>
            {props.subtitle ? (
              <div className="truncate text-caption text-muted-foreground">{props.subtitle}</div>
            ) : null}
          </div>
          {props.meta ? (
            <div className="shrink-0 text-right text-caption font-medium text-foreground">
              {props.meta}
            </div>
          ) : null}
          {href ? (
            <ExternalLink className="h-3.5 w-3.5 shrink-0 text-muted-foreground" aria-hidden />
          ) : null}
        </div>
      );
      return href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="block no-underline">
          {inner}
        </a>
      ) : (
        inner
      );
    },
    Map: ({ props }) => {
      const pins = projectedMarkers(props.markers);
      return (
        <div className="space-y-2">
          <div className="relative h-44 w-full overflow-hidden rounded-md border border-border bg-muted/50">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="h-full w-full text-border"
              aria-hidden="true"
            >
              {[20, 40, 60, 80].map((pos) => (
                <g key={pos}>
                  <line
                    x1={pos}
                    y1={0}
                    x2={pos}
                    y2={100}
                    stroke="currentColor"
                    strokeWidth="0.35"
                  />
                  <line
                    x1={0}
                    y1={pos}
                    x2={100}
                    y2={pos}
                    stroke="currentColor"
                    strokeWidth="0.35"
                  />
                </g>
              ))}
            </svg>
            {pins.map((pin) => {
              const href = safeHttpUrl(pin.url) ?? mapLinkFor(pin.lat, pin.lng, pin.label);
              return (
                <a
                  key={`${pin.label}-${pin.index}`}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={pin.label}
                  style={{ left: `${pin.x}%`, top: `${pin.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full border border-border bg-foreground px-2 py-0.5 text-caption font-medium text-background shadow-sm hover:opacity-90 no-underline"
                >
                  <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                  <span className="max-w-28 truncate">{pin.label}</span>
                </a>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {pins.map((pin) => {
              const href = safeHttpUrl(pin.url) ?? mapLinkFor(pin.lat, pin.lng, pin.label);
              return (
                <a
                  key={`link-${pin.label}-${pin.index}`}
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-md border border-border bg-background px-2 py-1 text-caption font-medium text-foreground hover:bg-muted no-underline"
                >
                  <MapPin className="h-3 w-3 text-muted-foreground" aria-hidden />
                  <span>{pin.label}</span>
                  {pin.subtitle ? (
                    <span className="text-muted-foreground">{pin.subtitle}</span>
                  ) : null}
                </a>
              );
            })}
          </div>
        </div>
      );
    },
    Table: ({ props }) => (
      <div className="w-full overflow-x-auto rounded-md border border-border/70">
        <table className="w-full border-collapse text-left text-caption">
          <thead className="bg-muted/60 text-muted-foreground">
            <tr>
              {props.columns.map((column, index) => (
                <th
                  key={`${column}-${index}`}
                  className="border-b border-border px-3 py-2 font-medium"
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border/60">
            {props.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="px-3 py-2 text-foreground">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    ),
    LinkButton: ({ props }) => {
      const href = safeHttpUrl(props.url);
      if (!href) return null;
      return (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 rounded-md border border-border bg-background px-3 py-1.5 text-caption font-medium text-foreground hover:bg-muted no-underline"
        >
          <span>{props.label}</span>
          <ExternalLink className="h-3 w-3 text-muted-foreground" aria-hidden />
        </a>
      );
    },
    Image: ({ props }) => {
      const src = safeHttpUrl(props.src);
      if (!src) return null;
      return (
        <img
          src={src}
          alt={props.alt ?? ""}
          className="max-h-56 w-full rounded-md border border-border object-cover"
          loading="lazy"
        />
      );
    },
    Divider: () => <hr className="border-border/70" />,
  },
});

export function UiSpecView({ spec }: { spec: UiSpec }) {
  return (
    <div data-testid="ui-spec-card" className="w-full min-w-0">
      <JSONUIProvider registry={rakazoUiRegistry} initialState={spec.state}>
        <Renderer spec={spec as Spec} registry={rakazoUiRegistry} />
      </JSONUIProvider>
    </div>
  );
}
