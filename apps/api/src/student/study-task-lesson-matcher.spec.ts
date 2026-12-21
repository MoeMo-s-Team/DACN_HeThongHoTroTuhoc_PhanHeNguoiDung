import { matchStudyTaskLesson } from './study-task-lesson-matcher';

const lesson = (id: string, topicId: string, title: string, description: string, isPublished = true) => ({ id, topicId, title, description, isPublished });

describe('matchStudyTaskLesson', () => {
  it('chooses relevant published lesson only from the same Topic', () => {
    expect(matchStudyTaskLesson({ topicId: 'db', title: 'Practice SQL joins', goal: 'Compare INNER and LEFT JOIN' }, [
      lesson('wrong-topic', 'algo', 'INNER JOIN and LEFT JOIN', 'SQL table joins'),
      lesson('hidden', 'db', 'SQL joins', 'Relational table joins', false),
      lesson('right', 'db', 'INNER JOIN and LEFT JOIN', 'Combine rows using matching keys'),
    ])?.id).toBe('right');
  });

  it('returns null when no lesson has sufficient relevance and breaks ties by stable ID', () => {
    expect(matchStudyTaskLesson({ topicId: 'db', title: 'Practice a topic', goal: 'Review key ideas' }, [
      lesson('a', 'db', 'Transactions', 'Commit and rollback database changes'),
    ])).toBeNull();
    expect(matchStudyTaskLesson({ topicId: 'db', title: 'SQL joins', goal: 'Compare joins' }, [
      lesson('z', 'db', 'SQL joins', 'Join database tables'),
      lesson('a', 'db', 'SQL joins', 'Join database tables'),
    ])?.id).toBe('a');
  });
});
