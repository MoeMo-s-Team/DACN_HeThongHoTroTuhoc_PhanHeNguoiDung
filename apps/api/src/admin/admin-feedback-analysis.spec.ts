import { projectAdminIssueGroups } from './admin-feedback-analysis';

describe('projectAdminIssueGroups', () => {
  it('deduplicates feedback IDs in first-seen order and drops groups emptied by prior ownership', () => {
    const result = projectAdminIssueGroups([
      { title: 'First theme', summary: 'First summary', feedbackIds: ['f-1', 'f-1', 'f-2'] },
      { title: 'Second theme', summary: 'Second summary', feedbackIds: ['f-2', 'f-3'] },
      { title: 'Already owned', summary: 'No remaining IDs', feedbackIds: ['f-1', 'f-3'] },
      { title: 'Initially empty', summary: 'No IDs', feedbackIds: [] },
    ]);

    expect(result).toEqual([
      { title: 'First theme', summary: 'First summary', feedbackIds: ['f-1', 'f-2'], count: 2 },
      { title: 'Second theme', summary: 'Second summary', feedbackIds: ['f-3'], count: 1 },
    ]);
  });
});
