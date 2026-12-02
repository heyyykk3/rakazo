import { describe, expect, it } from "vitest";
import { gradeReplyShape } from "./reply-shape.js";

describe("reply-shape eval suite", () => {
  it("accepts a detailed answer in chat without a Page", () => {
    const text = "Here is the explanation you requested. ".repeat(40);
    expect(gradeReplyShape({ text, toolCalls: [] }, "chat").every((c) => c.pass)).toBe(true);
  });

  it("rejects an unsolicited Page for a chat question", () => {
    const toolCalls = [{ name: "save_page", step: 1, args: { source: "<Page />" } }];
    expect(gradeReplyShape({ text: "Saved your answer.", toolCalls }, "chat")).toContainEqual({
      id: "requested-delivery",
      pass: false,
    });
  });

  it("requires a Page write for a report, beyond reading the tool guide", () => {
    const toolCalls = [{ name: "save_page", step: 1, args: { help: true } }];
    expect(gradeReplyShape({ text: "Your report is ready.", toolCalls }, "page")).toContainEqual({
      id: "requested-delivery",
      pass: false,
    });
  });
});
