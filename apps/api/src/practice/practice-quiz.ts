import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';

export type PracticeOption = { id: string; text: string };
export type PracticeQuestion = {
  id: string;
  type: 'SINGLE' | 'MULTIPLE';
  prompt: string;
  options: PracticeOption[];
  correctOptionIds: string[];
  explanation: string;
};
export type PracticeQuiz = { title: string; questions: PracticeQuestion[] };
export type PracticeAnswer = { questionId: string; optionIds: string[] };
export const pdfLimit = 10 * 1024 * 1024;

export function invalidPractice(message: string): never {
  throw new BadRequestException({ code: 'VALIDATION_ERROR', message, details: null });
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown, max: number, required: boolean): value is string {
  return typeof value === 'string' && value.length <= max && (!required || value.trim().length > 0);
}

export function validateCustomQuiz(
  value: unknown,
  complete: boolean,
): asserts value is PracticeQuiz {
  if (
    !object(value) ||
    !text(value.title, 200, complete) ||
    !Array.isArray(value.questions) ||
    value.questions.length > 50 ||
    (complete && !value.questions.length)
  )
    invalidPractice('Quiz cần có tiêu đề và từ 1 đến 50 câu hỏi khi hoàn tất.');
  const ids = new Set<string>();
  for (const q of value.questions) {
    if (
      !object(q) ||
      !text(q.id, 100, true) ||
      ids.has(q.id) ||
      !['SINGLE', 'MULTIPLE'].includes(String(q.type)) ||
      !text(q.prompt, 2000, complete) ||
      !text(q.explanation, 3000, complete) ||
      !Array.isArray(q.options) ||
      q.options.length !== 4 ||
      !Array.isArray(q.correctOptionIds) ||
      q.correctOptionIds.some((id) => !['A', 'B', 'C', 'D'].includes(String(id))) ||
      new Set(q.correctOptionIds).size !== q.correctOptionIds.length
    )
      invalidPractice('Câu hỏi hoặc đáp án quiz không hợp lệ.');
    ids.add(q.id);
    const optionIds = new Set<string>();
    for (const option of q.options) {
      if (
        !object(option) ||
        typeof option.id !== 'string' ||
        !['A', 'B', 'C', 'D'].includes(option.id) ||
        optionIds.has(option.id) ||
        !text(option.text, 1000, complete)
      )
        invalidPractice('Mỗi câu cần đủ bốn phương án A–D.');
      optionIds.add(option.id);
    }
    if (
      complete &&
      (q.type === 'SINGLE' ? q.correctOptionIds.length !== 1 : q.correctOptionIds.length < 2)
    ) {
      invalidPractice(
        'Câu một đáp án cần đúng một đáp án; câu nhiều đáp án cần ít nhất hai đáp án đúng.',
      );
    }
  }
}

export function studentQuiz(quiz: PracticeQuiz) {
  return {
    title: quiz.title,
    questions: quiz.questions.map(({ id, type, prompt, options }) => ({
      id,
      type,
      prompt,
      options,
    })),
  };
}

export function gradeCustomQuiz(quiz: PracticeQuiz, answers: PracticeAnswer[]) {
  validateCustomQuiz(quiz, true);
  if (
    !Array.isArray(answers) ||
    answers.length !== quiz.questions.length ||
    new Set(answers.map((answer) => answer.questionId)).size !== answers.length
  )
    invalidPractice('Cần trả lời đầy đủ các câu hỏi.');
  const byId = new Map(answers.map((answer) => [answer.questionId, answer.optionIds]));
  const review = quiz.questions.map((q) => {
    const selected = byId.get(q.id);
    if (
      !Array.isArray(selected) ||
      !selected.length ||
      selected.length > 4 ||
      new Set(selected).size !== selected.length ||
      selected.some((id) => !q.options.some((option) => option.id === id)) ||
      (q.type === 'SINGLE' && selected.length !== 1)
    )
      invalidPractice('Đáp án gửi lên không hợp lệ.');
    const isCorrect =
      selected.length === q.correctOptionIds.length &&
      selected.every((id) => q.correctOptionIds.includes(id));
    return {
      id: q.id,
      prompt: q.prompt,
      type: q.type,
      options: q.options,
      selectedOptionIds: [...selected],
      correctOptionIds: q.correctOptionIds,
      isCorrect,
      explanation: q.explanation,
    };
  });
  const correctAnswers = review.filter((item) => item.isCorrect).length;
  return {
    totalQuestions: review.length,
    correctAnswers,
    score: Math.round((correctAnswers / review.length) * 10000) / 100,
    review,
  };
}

export function validatePdf(buffer: Buffer): void {
  if (buffer.length > pdfLimit)
    throw new PayloadTooLargeException({
      code: 'FILE_TOO_LARGE',
      message: 'PDF tối đa 10 MiB.',
      details: null,
    });
  if (
    !buffer.subarray(0, 8).toString('ascii').startsWith('%PDF-') ||
    !buffer.subarray(-1024).toString('ascii').includes('%%EOF')
  )
    invalidPractice('Tệp phải có định dạng PDF hợp lệ.');
}
