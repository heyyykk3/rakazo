import * as z from "zod";

/**
 * Composable component types supported by the shared json-render UI catalog on web and mobile.
 * One catalog powers weather, places + maps, flights, comparisons, metrics, status cards, and tables.
 */
export const UI_COMPONENT_TYPES = [
  "Card",
  "Stack",
  "Grid",
  "Text",
  "Metric",
  "Badge",
  "KeyValue",
  "ListItem",
  "Map",
  "Table",
  "LinkButton",
  "Image",
  "Divider",
] as const;

export type UiComponentType = (typeof UI_COMPONENT_TYPES)[number];

export const UiElementSchema = z.object({
  type: z.enum(UI_COMPONENT_TYPES),
  props: z.record(z.string(), z.unknown()).default({}),
  children: z.array(z.string().min(1).max(64)).max(40).optional(),
});
export type UiElement = z.infer<typeof UiElementSchema>;

export const UiSpecSchema = z
  .object({
    root: z.string().min(1).max(64),
    elements: z.record(z.string().min(1).max(64), UiElementSchema),
    state: z.record(z.string(), z.unknown()).optional(),
  })
  .refine((spec) => Object.keys(spec.elements).length <= 80, {
    message: "UI spec may contain at most 80 elements",
  })
  .refine((spec) => Boolean(spec.elements[spec.root]), {
    message: "UI spec root element must exist in elements",
  });
export type UiSpec = z.infer<typeof UiSpecSchema>;

/** Plain-text summary of a rendered UI card for quotes, search, history, and speech. */
export function summarizeUiSpec(spec: UiSpec, title?: string): string {
  const pieces: string[] = [];
  if (title?.trim()) pieces.push(title.trim());
  for (const el of Object.values(spec.elements)) {
    const p = el.props ?? {};
    if (el.type === "Card" && typeof p.title === "string" && p.title.trim()) {
      if (!pieces.includes(p.title.trim())) pieces.push(p.title.trim());
    } else if (el.type === "Metric" && typeof p.label === "string" && typeof p.value === "string") {
      pieces.push(`${p.label}: ${p.value}`);
    } else if (el.type === "ListItem" && typeof p.title === "string" && p.title.trim()) {
      pieces.push(p.title.trim());
    } else if (el.type === "Text" && typeof p.content === "string" && p.content.trim()) {
      pieces.push(p.content.trim());
    }
    if (pieces.length >= 6) break;
  }
  return pieces.join(", ") || "Card";
}
