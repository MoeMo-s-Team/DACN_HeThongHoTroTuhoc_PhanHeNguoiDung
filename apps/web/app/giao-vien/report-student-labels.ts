function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

export function reportStudentNames(inputSnapshot: unknown): ReadonlyMap<string, string> {
  const snapshot = record(inputSnapshot);
  const names = new Map<string, string>();
  // Historical labels must come from this report, never from the current roster.
  for (const source of [snapshot.needsAttentionStudents, snapshot.progressWarnings]) {
    if (!Array.isArray(source)) continue;
    for (const value of source) {
      const { studentId, fullName } = record(value);
      if (typeof studentId === 'string' && studentId.trim() && typeof fullName === 'string' && fullName.trim()) {
        names.set(studentId, fullName.trim());
      }
    }
  }
  return names;
}

export function reportStudentLabel(studentId: unknown, names: ReadonlyMap<string, string>): string {
  if (typeof studentId !== 'string' || !studentId.trim()) return 'N/A';
  return `${names.get(studentId) ?? 'Tên chưa được lưu'} (ID: ${studentId})`;
}
