import { gradeCustomQuiz, studentQuiz, validateCustomQuiz, validatePdf } from './practice-quiz';

const quiz = {
  title: 'SQL',
  questions: [
    {
      id: 'q1',
      type: 'MULTIPLE' as const,
      prompt: 'Keys',
      options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: id })),
      correctOptionIds: ['A', 'B'],
      explanation: 'Two keys',
    },
    {
      id: 'q2',
      type: 'SINGLE' as const,
      prompt: 'Join',
      options: ['A', 'B', 'C', 'D'].map((id) => ({ id, text: id })),
      correctOptionIds: ['C'],
      explanation: 'C',
    },
  ],
};

describe('CP011 custom practice quiz', () => {
  it('scores exact multiple selections independent of order and counts each question equally', () => {
    const result = gradeCustomQuiz(quiz, [
      { questionId: 'q1', optionIds: ['B', 'A'] },
      { questionId: 'q2', optionIds: ['D'] },
    ]);
    expect(result.score).toBe(50);
    expect(result.correctAnswers).toBe(1);
    expect(result.review[0].isCorrect).toBe(true);
  });
  it.each([['A'], ['A', 'B', 'C']])(
    'marks incomplete/extra multiple answers wrong: %j',
    (...optionIds) => {
      expect(
        gradeCustomQuiz(quiz, [
          { questionId: 'q1', optionIds },
          { questionId: 'q2', optionIds: ['D'] },
        ]).score,
      ).toBe(0);
    },
  );
  it('rejects duplicate, foreign and missing question answers', () => {
    for (const answers of [
      [
        { questionId: 'q1', optionIds: ['A', 'A'] },
        { questionId: 'q2', optionIds: ['C'] },
      ],
      [
        { questionId: 'q1', optionIds: ['X'] },
        { questionId: 'q2', optionIds: ['C'] },
      ],
      [{ questionId: 'q1', optionIds: ['A'] }],
    ])
      expect(() => gradeCustomQuiz(quiz, answers)).toThrow();
  });
  it('allows incomplete authoring drafts but rejects publication without correct answers', () => {
    const incomplete = { title: '', questions: [] };
    expect(() => validateCustomQuiz(incomplete, false)).not.toThrow();
    expect(() => validateCustomQuiz(incomplete, true)).toThrow();
    expect(() =>
      validateCustomQuiz(
        { ...quiz, questions: [{ ...quiz.questions[0], correctOptionIds: ['A'] }] },
        true,
      ),
    ).toThrow();
  });
  it('requires exactly four options with distinct A-D identifiers', () => {
    expect(() =>
      validateCustomQuiz(
        {
          ...quiz,
          questions: [{ ...quiz.questions[0], options: quiz.questions[0].options.slice(1) }],
        },
        true,
      ),
    ).toThrow();
  });
  it('removes correct answers and explanations before Student receives the quiz', () => {
    const safe = studentQuiz(quiz);
    expect(safe.questions[0]).not.toHaveProperty('correctOptionIds');
    expect(safe.questions[0]).not.toHaveProperty('explanation');
    expect(quiz.questions[0].correctOptionIds).toEqual(['A', 'B']);
  });
  it('validates actual PDF signature, EOF and size', () => {
    expect(() => validatePdf(Buffer.from('%PDF-1.4\nminimal\n%%EOF'))).not.toThrow();
    expect(() => validatePdf(Buffer.from('not a pdf'))).toThrow();
    expect(() => validatePdf(Buffer.alloc(10 * 1024 * 1024 + 1))).toThrow();
  });
});
