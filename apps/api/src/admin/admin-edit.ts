import { BadRequestException } from '@nestjs/common';
import type { AdminTextEditsDto } from './admin-feedback.dto';
import type { FeedbackAnalysisResultDto } from './admin-history.dto';

type TextFields = Omit<FeedbackAnalysisResultDto, 'issueGroups'>;

function invalid(): never {
  throw new BadRequestException({ code: 'VALIDATION_ERROR', message: 'Nội dung chỉnh sửa không hợp lệ.', details: null });
}

export function applyAdminEdits(original: TextFields, edits: AdminTextEditsDto): TextFields {
  const result = structuredClone(original);
  let total = 0;
  function text(value: string, max: number, previous: string) {
    const normalized = value.trim().normalize('NFC');
    const length = Array.from(normalized).length;
    total += length;
    if (!length || length > max || total > 16000) invalid();
    return normalized === previous.trim().normalize('NFC') ? previous : normalized;
  }
  function checkIndex(index: number, size: number, seen: Set<number>) {
    if (!Number.isInteger(index) || index < 0 || index >= size || seen.has(index)) invalid();
    seen.add(index);
  }
  if (edits.summary !== undefined) result.summary = text(edits.summary, 4000, original.summary);
  const areas = new Set<number>();
  for (const {index, text: value} of edits.priorityAreas ?? []) {
    checkIndex(index, result.priorityAreas.length, areas);
    result.priorityAreas[index] = text(value, 300, original.priorityAreas[index]);
  }
  const actions = new Set<number>();
  for (const {index, title, description} of edits.recommendations ?? []) {
    checkIndex(index, result.recommendations.length, actions);
    if (title === undefined && description === undefined) invalid();
    const item = result.recommendations[index];
    if (title !== undefined) item.title = text(title, 300, item.title);
    if (description !== undefined) item.description = text(description, 2000, item.description);
  }
  return result;
}
