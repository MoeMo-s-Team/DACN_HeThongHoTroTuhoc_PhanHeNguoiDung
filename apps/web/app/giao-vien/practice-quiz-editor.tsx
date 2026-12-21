'use client';

import { PracticeQuiz, practiceButton, practiceInput } from '../practice/practice-ui';

export function PracticeQuizEditor({
  value,
  onChange,
}: Readonly<{ value: PracticeQuiz; onChange: (quiz: PracticeQuiz) => void }>) {
  function question(index: number, fields: Partial<PracticeQuiz['questions'][number]>) {
    onChange({
      ...value,
      questions: value.questions.map((q, i) => (i === index ? { ...q, ...fields } : q)),
    });
  }
  return (
    <section className="space-y-4 border border-teal p-4">
      <label className="block font-semibold">
        Tên quiz
        <input
          className={practiceInput}
          value={value.title}
          maxLength={200}
          onChange={(e) => onChange({ ...value, title: e.target.value })}
        />
      </label>
      {value.questions.map((q, index) => (
        <details key={q.id} open className="space-y-3 border border-ink p-3">
          <summary className="cursor-pointer font-semibold">
            Câu {index + 1} · {q.prompt || 'Đang soạn'}
          </summary>
          <label className="block">
            Loại câu hỏi
            <select
              className={practiceInput}
              value={q.type}
              onChange={(e) =>
                question(index, {
                  type: e.target.value as 'SINGLE' | 'MULTIPLE',
                  correctOptionIds: [],
                })
              }
            >
              <option value="SINGLE">Một đáp án đúng</option>
              <option value="MULTIPLE">Nhiều đáp án đúng</option>
            </select>
          </label>
          <label className="block">
            Nội dung câu hỏi
            <textarea
              className={practiceInput}
              value={q.prompt}
              maxLength={2000}
              onChange={(e) => question(index, { prompt: e.target.value })}
            />
          </label>
          <p className="text-sm">
            {q.type === 'SINGLE'
              ? 'Chọn một đáp án đúng.'
              : 'Câu hỏi có nhiều đáp án đúng. Chọn tất cả đáp án đúng.'}
          </p>
          <fieldset className="space-y-2">
            <legend>Phương án và đáp án đúng</legend>
            {q.options.map((option, oi) => (
              <div key={option.id} className="flex items-center gap-2">
                <input
                  aria-label={`Đáp án đúng ${option.id} câu ${index + 1}`}
                  type={q.type === 'SINGLE' ? 'radio' : 'checkbox'}
                  name={`correct-${q.id}`}
                  checked={q.correctOptionIds.includes(option.id)}
                  onChange={(e) =>
                    question(index, {
                      correctOptionIds:
                        q.type === 'SINGLE'
                          ? [option.id]
                          : e.target.checked
                            ? [...q.correctOptionIds, option.id]
                            : q.correctOptionIds.filter((id) => id !== option.id),
                    })
                  }
                />
                <label className="flex flex-1 items-center gap-2">
                  {option.id}
                  <input
                    className={practiceInput}
                    maxLength={1000}
                    value={option.text}
                    onChange={(e) =>
                      question(index, {
                        options: q.options.map((o, i) =>
                          i === oi ? { ...o, text: e.target.value } : o,
                        ),
                      })
                    }
                  />
                </label>
              </div>
            ))}
          </fieldset>
          <label className="block">
            Lời giải sau khi nộp
            <textarea
              className={practiceInput}
              maxLength={3000}
              value={q.explanation}
              onChange={(e) => question(index, { explanation: e.target.value })}
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={practiceButton}
              onClick={() => {
                if (window.confirm('Xóa câu hỏi này?'))
                  onChange({ ...value, questions: value.questions.filter((_, i) => i !== index) });
              }}
            >
              Xóa câu hỏi
            </button>
          </div>
        </details>
      ))}
      <button
        type="button"
        className={practiceButton}
        disabled={value.questions.length >= 50}
        onClick={() =>
          onChange({
            ...value,
            questions: [
              ...value.questions,
              {
                id: crypto.randomUUID(),
                type: 'SINGLE',
                prompt: '',
                options: (['A', 'B', 'C', 'D'] as const).map((id) => ({ id, text: '' })),
                correctOptionIds: [],
                explanation: '',
              },
            ],
          })
        }
      >
        Thêm câu hỏi
      </button>
    </section>
  );
}
