type TaskText = { topicId: string; title: string; goal: string };
type LessonText = { id: string; topicId: string; title: string; description: string; isPublished: boolean };

const ignoredWords = new Set(['and', 'the', 'for', 'with', 'from', 'into', 'practice', 'review', 'learn', 'study', 'bai', 'hoc', 'tap', 've', 'va', 'cho', 'cua', 'cac', 'mot']);

function words(value: string): Set<string> {
  return new Set(value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .split(/[^a-z0-9]+/).filter((word) => word.length > 2 && !ignoredWords.has(word))
    .map((word) => word.length > 4 && word.endsWith('s') ? word.slice(0, -1) : word));
}

export function matchStudyTaskLesson(task: TaskText, lessons: readonly LessonText[]): LessonText | null {
  const taskWords = words(`${task.title} ${task.goal}`);
  const candidates = lessons.flatMap((lesson) => {
    if (!lesson.isPublished || lesson.topicId !== task.topicId) return [];
    const titleWords = words(lesson.title);
    const descriptionWords = words(lesson.description);
    const titleOverlap = [...titleWords].filter((word) => taskWords.has(word)).length;
    const descriptionOverlap = [...descriptionWords].filter((word) => taskWords.has(word)).length;
    const score = titleOverlap * 3 + descriptionOverlap;
    return score >= 2 ? [{ lesson, score }] : [];
  }).sort((left, right) => right.score - left.score || left.lesson.id.localeCompare(right.lesson.id));
  return candidates[0]?.lesson ?? null;
}
