import { applyAdminEdits } from './admin-edit';
const source = { summary: 'Gốc', priorityAreas: ['A'], recommendations: [{ title: 'T', description: 'D' }] };
test('normalizes sparse edits without changing source', () => {
  expect(applyAdminEdits(source, { summary: '  Mới  ' })).toEqual({ ...source, summary: 'Mới' });
  expect(source.summary).toBe('Gốc');
});
test.each([{summary:' '},{summary:'a'.repeat(4001)},{priorityAreas:[{index:1,text:'x'}]},{priorityAreas:[{index:0,text:'a'},{index:0,text:'b'}]}])('rejects invalid edits', edits => {
  expect(() => applyAdminEdits(source, edits)).toThrow();
});

test('normalizes Unicode and preserves a semantically unchanged original', () => {
  expect(applyAdminEdits(source, {summary: source.summary.normalize('NFD')})).toEqual(source);
  expect(applyAdminEdits(source, {summary: '🟢'.repeat(4000)}).summary).toHaveLength(8000);
});
test('rejects the aggregate limit even when individual fields fit', () => {
  const recommendations = Array.from({length: 9}, () => ({title: 'Title', description: 'Initial'}));
  const edits = recommendations.map((_, index) => ({index, description: 'x'.repeat(2000)}));
  expect(() => applyAdminEdits({...source, recommendations}, {recommendations: edits})).toThrow();
});
