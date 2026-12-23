-- When a task's reminder went out, so it goes out once.
ALTER TABLE "tasks" ADD COLUMN "remindedAt" TIMESTAMP(3);
CREATE INDEX "tasks_dueDate_idx" ON "tasks"("dueDate");
