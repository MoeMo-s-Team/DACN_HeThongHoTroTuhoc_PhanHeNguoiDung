import { inferStudyTaskTopic } from './study-plan-topic-matcher';

describe('inferStudyTaskTopic', () => {
  const topics = [
    { id: 'git', name: 'Git', lessons: [{ title: 'Git: commit, nhánh và tích hợp', description: 'Thực hành commit và branch' }] },
    { id: 'databases', name: 'Databases', lessons: [{ title: 'SELECT cơ bản', description: 'Truy vấn dữ liệu SQL với SELECT và WHERE' }] },
    { id: 'javascript', name: 'JavaScript', lessons: [{ title: 'Hàm JavaScript', description: 'Biến và hàm trong JavaScript' }] },
  ];

  it('maps Git and SQL content to their uniquely supported topic', () => {
    expect(inferStudyTaskTopic({ title: 'Củng cố Git', goal: 'Thực hành commit và nhánh' }, topics)?.id).toBe('git');
    expect(inferStudyTaskTopic({ title: 'Truy vấn SQL cơ bản', goal: 'Viết SELECT và WHERE' }, topics)?.id).toBe('databases');
  });

  it('does not choose between similarly named, equally relevant topics', () => {
    const similar = [
      { id: 'database', name: 'Database', lessons: [{ title: 'SQL SELECT', description: 'Truy vấn SQL' }] },
      { id: 'databases', name: 'Databases', lessons: [{ title: 'SQL SELECT', description: 'Truy vấn SQL' }] },
    ];
    expect(inferStudyTaskTopic({ title: 'SQL SELECT', goal: 'Truy vấn dữ liệu SQL' }, similar)).toBeNull();
  });

  it('returns null for generic tasks without topic evidence', () => {
    expect(inferStudyTaskTopic({ title: 'Ôn tập nội dung', goal: 'Đọc lại kiến thức' }, topics)).toBeUndefined();
    expect(inferStudyTaskTopic({ title: 'Ôn tập nội dung', goal: 'Đọc lại kiến thức' }, [])).toBeUndefined();
  });
});
