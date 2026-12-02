export const DEFAULT_APPROVAL =
  "Do not send messages, spend money, publish content, or delete data without explicit user approval.";
export const DEFAULT_FAILURE =
  "If a step fails or the expected screen is not visible, re-check the screen and retry a reversible step once yourself; if it still fails, stop and tell the user what blocked you.";
export const DEFAULT_STEP = "Repeat the demonstrated workflow using the same navigation pattern.";
export const DEFAULT_WHEN_TO_USE = "When the user asks to repeat the demonstrated task.";
export const DEFAULT_WHAT_TO_RETURN =
  "What got done, up front in a sentence or two, and where the outputs were saved.";

export function playbookHowToCheck(finalScreen: string | undefined): string {
  return finalScreen
    ? `The final screen should match: ${finalScreen}.`
    : "Confirm the outcome matches the user's goal before reporting success.";
}
