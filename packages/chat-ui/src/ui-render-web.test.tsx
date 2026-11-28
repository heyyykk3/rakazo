import type { UiSpec } from "@rakazo/contracts";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { UiSpecView } from "./ui-render-web";

describe("UiSpecView", () => {
  it("renders structured cards, metrics, maps, and links from one json-render spec", () => {
    const spec: UiSpec = {
      root: "card",
      elements: {
        card: {
          type: "Card",
          props: { title: "Toronto Coffee" },
          children: ["metric", "map", "badlink"],
        },
        metric: {
          type: "Metric",
          props: { label: "Top Rated", value: "4.8", detail: "3 spots nearby" },
        },
        map: {
          type: "Map",
          props: {
            markers: [
              { label: "Pilot Coffee", lat: 43.6532, lng: -79.3832, subtitle: "Ossington" },
            ],
          },
        },
        badlink: {
          type: "LinkButton",
          props: { label: "Unsafe", url: "javascript:alert(1)" },
        },
      },
    };
    const html = renderToStaticMarkup(<UiSpecView spec={spec} />);
    expect(html).toContain("Toronto Coffee");
    expect(html).toContain("4.8");
    expect(html).toContain("Pilot Coffee");
    expect(html).toContain("google.com/maps");
    expect(html).not.toContain("javascript:");
  });
});
