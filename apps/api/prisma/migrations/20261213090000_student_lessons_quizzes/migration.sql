CREATE TABLE "lessons" (
  "id" UUID NOT NULL,
  "topic_id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT NOT NULL,
  "expected_minutes" INTEGER,
  "theory_content" TEXT NOT NULL,
  "example_content" TEXT NOT NULL,
  "practice_guide" TEXT,
  "is_published" BOOLEAN NOT NULL DEFAULT true,
  CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quizzes" (
  "id" UUID NOT NULL,
  "lesson_id" UUID NOT NULL,
  "title" TEXT NOT NULL,
  CONSTRAINT "quizzes_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quiz_questions" (
  "id" UUID NOT NULL,
  "quiz_id" UUID NOT NULL,
  "prompt" TEXT NOT NULL,
  "options" JSONB NOT NULL,
  "correct_option_id" TEXT NOT NULL,
  "explanation" TEXT NOT NULL,
  "position" INTEGER NOT NULL,
  CONSTRAINT "quiz_questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "quiz_attempts" (
  "id" UUID NOT NULL,
  "student_id" UUID NOT NULL,
  "quiz_id" UUID NOT NULL,
  "correct_answers" INTEGER NOT NULL,
  "total_questions" INTEGER NOT NULL,
  "score" DECIMAL(5,2) NOT NULL,
  "review" JSONB NOT NULL,
  "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "quiz_attempts_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "study_tasks" ADD COLUMN "lesson_id" UUID;

CREATE UNIQUE INDEX "quizzes_lesson_id_key" ON "quizzes"("lesson_id");
CREATE INDEX "lessons_topic_id_is_published_idx" ON "lessons"("topic_id", "is_published");
CREATE UNIQUE INDEX "quiz_questions_quiz_id_position_key" ON "quiz_questions"("quiz_id", "position");
CREATE INDEX "quiz_attempts_student_id_submitted_at_idx" ON "quiz_attempts"("student_id", "submitted_at" DESC);
CREATE INDEX "quiz_attempts_student_id_quiz_id_submitted_at_idx" ON "quiz_attempts"("student_id", "quiz_id", "submitted_at" DESC);
CREATE INDEX "study_tasks_lesson_id_idx" ON "study_tasks"("lesson_id");

ALTER TABLE "lessons" ADD CONSTRAINT "lessons_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quizzes" ADD CONSTRAINT "quizzes_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quiz_questions" ADD CONSTRAINT "quiz_questions_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "quiz_attempts" ADD CONSTRAINT "quiz_attempts_quiz_id_fkey" FOREIGN KEY ("quiz_id") REFERENCES "quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "study_tasks" ADD CONSTRAINT "study_tasks_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE SET NULL ON UPDATE CASCADE;
