export type AdminIssueGroupCandidate = {
  title: string;
  summary: string;
  feedbackIds: string[];
};

export type AdminIssueGroup = AdminIssueGroupCandidate & { count: number };

export function projectAdminIssueGroups(groups: AdminIssueGroupCandidate[]): AdminIssueGroup[] {
  const seen = new Set<string>();
  return groups.flatMap((group) => {
    const feedbackIds = group.feedbackIds.filter((id) => {
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return feedbackIds.length ? [{ title: group.title, summary: group.summary, feedbackIds, count: feedbackIds.length }] : [];
  });
}
