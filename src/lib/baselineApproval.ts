/**
 * The approval state of a baseline.
 *
 * Why-late decomposes slippage against the most recently APPROVED baseline.
 * Capturing one has always been possible, approving one was not - the POST
 * accepted an `approve` flag but nothing ever sent it and no endpoint could
 * change a baseline afterwards - so every baseline stayed DRAFT and the
 * root-cause engine answered "no approved baseline" on every project.
 *
 * Approval is kept a deliberate, separate act rather than folded into
 * capture: a planner may take several snapshots and approve one of them as
 * the programme the job is measured against.
 */

export interface ApprovalPatch {
  status: "APPROVED" | "DRAFT";
  approvedAt: Date | null;
  approvedBy: string | null;
}

export function approvalPatch(
  approve: boolean,
  approvedBy: string | null | undefined,
  now: Date
): ApprovalPatch {
  if (!approve) {
    // Withdrawing leaves no stamp behind: a baseline that is no longer
    // approved must not still name who approved it.
    return { status: "DRAFT", approvedAt: null, approvedBy: null };
  }
  const named = (approvedBy ?? "").trim();
  return {
    status: "APPROVED",
    approvedAt: now,
    // There is no signed-in user to take a name from, so this stays optional.
    approvedBy: named === "" ? null : named,
  };
}
