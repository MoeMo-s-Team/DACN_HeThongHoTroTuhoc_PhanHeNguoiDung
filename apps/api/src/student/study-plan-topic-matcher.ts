export type StudyTopic = { id: string; name: string; lessons: readonly { title: string; description: string }[] };
export type StudyTaskText = { title: string; goal: string };

const ignored = new Set(['and', 'the', 'for', 'with', 'from', 'into', 'practice', 'review', 'learn', 'study', 'bai', 'hoc', 'tap', 've', 'va', 'cho', 'cua', 'cac', 'mot', 'thuc', 'hanh']);
const words = (value: string) => new Set(value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase()
  .split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !ignored.has(word))
  .map((word) => word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word));

export function inferStudyTaskTopic(task: StudyTaskText, topics: readonly StudyTopic[]): StudyTopic | null | undefined {
  const taskWords = words(`${task.title} ${task.goal}`);
  const ranked = topics.map((topic) => {
    const nameWords = words(topic.name);
    const lessons = topic.lessons ?? [];
    const titleWords = words(lessons.map((lesson) => lesson.title).join(' '));
    const descriptionWords = words(lessons.map((lesson) => lesson.description).join(' '));
    const overlap = (evidence: Set<string>) => [...evidence].filter((word) => taskWords.has(word)).length;
    return { topic, score: overlap(nameWords) * 3 + overlap(titleWords) * 3 + overlap(descriptionWords) };
  }).sort((a, b) => b.score - a.score || a.topic.id.localeCompare(b.topic.id));
  if (!ranked[0] || ranked[0].score < 2) return undefined;
  return ranked[0].score > (ranked[1]?.score ?? 0) ? ranked[0].topic : null;
}
