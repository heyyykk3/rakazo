import type { MessageBlock, UiElement, UiSpec } from "@rakazo/contracts";
import { Image, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useAppearance } from "../../lib/appearance/appearance";

type UiBlock = Extract<MessageBlock, { kind: "ui" }>;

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

function renderElement(
  spec: UiSpec,
  id: string,
  colors: ReturnType<typeof useAppearance>["tokens"],
  depth = 0,
): React.ReactNode {
  if (depth > 8) return null;
  const el: UiElement | undefined = spec.elements[id];
  if (!el) return null;
  const p = el.props ?? {};
  const children = (el.children ?? []).map((childId) => (
    <View key={childId}>{renderElement(spec, childId, colors, depth + 1)}</View>
  ));

  switch (el.type) {
    case "Card":
      return (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {typeof p.title === "string" ? (
            <Text style={[styles.title, { color: colors.foreground }]}>{p.title}</Text>
          ) : null}
          {typeof p.subtitle === "string" ? (
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>{p.subtitle}</Text>
          ) : null}
          <View style={styles.stack}>{children}</View>
          {typeof p.footer === "string" ? (
            <Text
              style={[
                styles.footer,
                { color: colors.mutedForeground, borderTopColor: colors.border },
              ]}
            >
              {p.footer}
            </Text>
          ) : null}
        </View>
      );
    case "Stack":
    case "Grid":
      return (
        <View
          style={[
            p.direction === "horizontal" ? styles.row : styles.stack,
            p.wrap ? styles.wrap : null,
          ]}
        >
          {children}
        </View>
      );
    case "Text":
      return typeof p.content === "string" ? (
        <Text
          style={[
            p.variant === "title" || p.variant === "heading" ? styles.title : styles.body,
            { color: p.variant === "muted" ? colors.mutedForeground : colors.foreground },
          ]}
        >
          {p.content}
        </Text>
      ) : null;
    case "Metric":
      return (
        <View
          style={[styles.metric, { backgroundColor: colors.muted, borderColor: colors.border }]}
        >
          {typeof p.label === "string" ? (
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>{p.label}</Text>
          ) : null}
          {typeof p.value === "string" ? (
            <Text style={[styles.metricValue, { color: colors.foreground }]}>{p.value}</Text>
          ) : null}
          {typeof p.detail === "string" ? (
            <Text style={[styles.muted, { color: colors.mutedForeground }]}>{p.detail}</Text>
          ) : null}
        </View>
      );
    case "Badge":
      return typeof p.label === "string" ? (
        <View style={[styles.badge, { backgroundColor: colors.muted, borderColor: colors.border }]}>
          <Text style={[styles.badgeText, { color: colors.foreground }]}>{p.label}</Text>
        </View>
      ) : null;
    case "KeyValue": {
      const items = Array.isArray(p.items) ? p.items : [];
      return (
        <View style={[styles.kvBox, { borderColor: colors.border }]}>
          {items.map((item, idx) => {
            const rec = item as { label?: unknown; value?: unknown };
            if (typeof rec.label !== "string" || typeof rec.value !== "string") return null;
            return (
              <View
                key={`${rec.label}-${idx}`}
                style={[
                  styles.kvRow,
                  idx > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : null,
                ]}
              >
                <Text style={[styles.muted, { color: colors.mutedForeground }]}>{rec.label}</Text>
                <Text style={[styles.body, { color: colors.foreground, fontWeight: "600" }]}>
                  {rec.value}
                </Text>
              </View>
            );
          })}
        </View>
      );
    }
    case "ListItem": {
      const href = safeHttpUrl(p.url);
      const img = safeHttpUrl(p.imageUrl);
      const body = (
        <View
          style={[
            styles.listItem,
            { borderColor: colors.border, backgroundColor: colors.background },
          ]}
        >
          {img ? <Image source={{ uri: img }} style={styles.thumb} /> : null}
          <View style={styles.flex}>
            {typeof p.title === "string" ? (
              <Text style={[styles.body, { color: colors.foreground, fontWeight: "600" }]}>
                {p.title}
              </Text>
            ) : null}
            {typeof p.subtitle === "string" ? (
              <Text style={[styles.muted, { color: colors.mutedForeground }]}>{p.subtitle}</Text>
            ) : null}
          </View>
          {typeof p.meta === "string" ? (
            <Text style={[styles.muted, { color: colors.foreground, fontWeight: "600" }]}>
              {p.meta}
            </Text>
          ) : null}
        </View>
      );
      return href ? (
        <Pressable accessibilityRole="link" onPress={() => void Linking.openURL(href)}>
          {body}
        </Pressable>
      ) : (
        body
      );
    }
    case "Map": {
      const markers = Array.isArray(p.markers) ? p.markers : [];
      return (
        <View style={styles.stack}>
          {markers.map((marker, idx) => {
            const m = marker as {
              label?: unknown;
              lat?: unknown;
              lng?: unknown;
              subtitle?: unknown;
              url?: unknown;
            };
            if (
              typeof m.label !== "string" ||
              typeof m.lat !== "number" ||
              typeof m.lng !== "number"
            )
              return null;
            const href =
              safeHttpUrl(m.url) ??
              `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${m.lat},${m.lng}`)}`;
            return (
              <Pressable
                key={`${m.label}-${idx}`}
                accessibilityRole="link"
                onPress={() => void Linking.openURL(href)}
                style={[
                  styles.listItem,
                  { borderColor: colors.border, backgroundColor: colors.muted },
                ]}
              >
                <View style={styles.flex}>
                  <Text style={[styles.body, { color: colors.foreground, fontWeight: "600" }]}>
                    {m.label}
                  </Text>
                  {typeof m.subtitle === "string" ? (
                    <Text style={[styles.muted, { color: colors.mutedForeground }]}>
                      {m.subtitle}
                    </Text>
                  ) : null}
                </View>
                <Text style={[styles.muted, { color: colors.mutedForeground }]}>Map ↗</Text>
              </Pressable>
            );
          })}
        </View>
      );
    }
    case "Table": {
      const columns = Array.isArray(p.columns) ? p.columns.map(String) : [];
      const rows = Array.isArray(p.rows) ? p.rows : [];
      return (
        <View style={[styles.kvBox, { borderColor: colors.border }]}>
          {rows.map((row, rIdx) => {
            const cells = Array.isArray(row) ? row.map(String) : [];
            return (
              <View
                key={rIdx}
                style={[
                  styles.tableRow,
                  rIdx > 0 ? { borderTopWidth: 1, borderTopColor: colors.border } : null,
                ]}
              >
                {cells.map((cell, cIdx) => (
                  <Text key={cIdx} style={[styles.muted, { color: colors.foreground }]}>
                    {columns[cIdx] ? `${columns[cIdx]}: ${cell}` : cell}
                  </Text>
                ))}
              </View>
            );
          })}
        </View>
      );
    }
    case "LinkButton": {
      const href = safeHttpUrl(p.url);
      if (!href || typeof p.label !== "string") return null;
      return (
        <Pressable
          accessibilityRole="link"
          onPress={() => void Linking.openURL(href)}
          style={[styles.badge, { borderColor: colors.border, backgroundColor: colors.background }]}
        >
          <Text style={[styles.badgeText, { color: colors.foreground }]}>{p.label} ↗</Text>
        </Pressable>
      );
    }
    case "Image": {
      const src = safeHttpUrl(p.src);
      return src ? <Image source={{ uri: src }} style={styles.image} /> : null;
    }
    case "Divider":
      return <View style={[styles.divider, { backgroundColor: colors.border }]} />;
    default:
      return null;
  }
}

export function UiSpecCard({ block }: { block: UiBlock }) {
  const { tokens } = useAppearance();
  return <View style={styles.root}>{renderElement(block.spec, block.spec.root, tokens)}</View>;
}

const styles = StyleSheet.create({
  root: { width: "100%" },
  card: { borderWidth: 1, borderRadius: 8, padding: 12, gap: 8 },
  stack: { gap: 8 },
  row: { flexDirection: "row", alignItems: "center", gap: 8 },
  wrap: { flexWrap: "wrap" },
  flex: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: "600" },
  body: { fontSize: 14 },
  muted: { fontSize: 12 },
  footer: { fontSize: 12, borderTopWidth: 1, paddingTop: 8 },
  metric: { borderWidth: 1, borderRadius: 6, padding: 10, gap: 2 },
  metricValue: { fontSize: 20, fontWeight: "700" },
  badge: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  badgeText: { fontSize: 12, fontWeight: "600" },
  kvBox: { borderWidth: 1, borderRadius: 6, overflow: "hidden" },
  kvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 8,
  },
  tableRow: { paddingHorizontal: 10, paddingVertical: 8, gap: 2 },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderRadius: 6,
    padding: 10,
    gap: 10,
  },
  thumb: { width: 40, height: 40, borderRadius: 6 },
  image: { width: "100%", height: 180, borderRadius: 6 },
  divider: { height: 1, width: "100%" },
});
