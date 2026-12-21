-- CreateTable
CREATE TABLE "practice_recommendations" (
    "id" UUID NOT NULL,
    "teacher_id" UUID NOT NULL,
    "class_id" UUID NOT NULL,
    "student_id" UUID NOT NULL,
    "topic_id" UUID NOT NULL,
    "lesson_id" UUID,
    "selected_quiz_id" UUID,
    "title" TEXT NOT NULL,
    "instructions" TEXT NOT NULL,
    "expected_minutes" INTEGER NOT NULL,
    "target_date" VARCHAR(10) NOT NULL,
    "quiz_mode" TEXT NOT NULL DEFAULT 'NONE',
    "custom_quiz" JSONB NOT NULL DEFAULT '{"title":"","questions":[]}',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "version" INTEGER NOT NULL DEFAULT 0,
    "request_id" TEXT NOT NULL,
    "request_fingerprint" TEXT NOT NULL,
    "source_report_id" UUID,
    "recommendation_index" INTEGER,
    "published_at" TIMESTAMPTZ(3),
    "completed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "practice_recommendations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practice_attachments" (
    "recommendation_id" UUID NOT NULL,
    "filename" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "content" BYTEA NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_attachments_pkey" PRIMARY KEY ("recommendation_id")
);

-- CreateTable
CREATE TABLE "practice_quiz_attempts" (
    "id" UUID NOT NULL,
    "recommendation_id" UUID NOT NULL,
    "request_id" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "score" DECIMAL(5,2) NOT NULL,
    "correct_answers" INTEGER NOT NULL,
    "total_questions" INTEGER NOT NULL,
    "review" JSONB NOT NULL,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "practice_quiz_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "practice_recommendations_class_id_student_id_created_at_idx" ON "practice_recommendations"("class_id", "student_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "practice_recommendations_student_id_status_published_at_idx" ON "practice_recommendations"("student_id", "status", "published_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "practice_recommendations_teacher_id_class_id_request_id_key" ON "practice_recommendations"("teacher_id", "class_id", "request_id");

-- CreateIndex
CREATE INDEX "practice_quiz_attempts_recommendation_id_submitted_at_idx" ON "practice_quiz_attempts"("recommendation_id", "submitted_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "practice_quiz_attempts_recommendation_id_request_id_key" ON "practice_quiz_attempts"("recommendation_id", "request_id");

-- AddForeignKey
ALTER TABLE "practice_recommendations" ADD CONSTRAINT "practice_recommendations_teacher_id_fkey" FOREIGN KEY ("teacher_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_recommendations" ADD CONSTRAINT "practice_recommendations_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_recommendations" ADD CONSTRAINT "practice_recommendations_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "classes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_recommendations" ADD CONSTRAINT "practice_recommendations_topic_id_fkey" FOREIGN KEY ("topic_id") REFERENCES "topics"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_recommendations" ADD CONSTRAINT "practice_recommendations_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_recommendations" ADD CONSTRAINT "practice_recommendations_selected_quiz_id_fkey" FOREIGN KEY ("selected_quiz_id") REFERENCES "quizzes"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_recommendations" ADD CONSTRAINT "practice_recommendations_source_report_id_fkey" FOREIGN KEY ("source_report_id") REFERENCES "class_analysis_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_attachments" ADD CONSTRAINT "practice_attachments_recommendation_id_fkey" FOREIGN KEY ("recommendation_id") REFERENCES "practice_recommendations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practice_quiz_attempts" ADD CONSTRAINT "practice_quiz_attempts_recommendation_id_fkey" FOREIGN KEY ("recommendation_id") REFERENCES "practice_recommendations"("id") ON DELETE CASCADE ON UPDATE CASCADE;
