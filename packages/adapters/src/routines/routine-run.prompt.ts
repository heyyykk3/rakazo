export function routineRunInstruction(
  name: string | undefined,
  alongsideChat: boolean,
  lastRun = false,
): string {
  const scheduled = `This is one scheduled run of your routine${name ? ` "${name}"` : ""}: do the work now, and do not schedule it again. Use routine_state_get and routine_state_set to store cursors, last seen IDs, or checkpoints between runs. If nothing new happened and there is nothing actionable to report, reply with NO_RESPONSE unless this routine specifically asks for a regular briefing or all-clear. When there is news, lead with it in a sentence or two and report only what changed. If only the user can unblock you, ask for the one specific action you need. Use ask_user if available.`;
  const run = lastRun
    ? `${scheduled} It is the last run: the routine reaches its end date and is deleted after it, so say that it has ended when you report.`
    : scheduled;
  if (!alongsideChat) return run;
  return `${run} It runs alongside the chat, so you see only the chat's latest messages and this routine's earlier results; search the chat's history when you need more. When an earlier result already reported something, say what changed rather than repeating it.`;
}
