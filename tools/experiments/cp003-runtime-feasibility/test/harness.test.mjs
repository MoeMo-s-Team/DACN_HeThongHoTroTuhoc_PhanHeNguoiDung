import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDigest, resolveGenerationOptions, validateOutput } from '../harness.mjs';

const schema = {
  type: 'object',
  required: ['tasks'],
  additionalProperties: false,
  properties: {
    tasks: {
      type: 'array', maxItems: 1,
      items: {
        type: 'object',
        required: ['slotRef', 'title', 'priority'],
        additionalProperties: false,
        properties: {
          slotRef: { type: 'string', enum: ['slot-1'] },
          title: { type: 'string', minLength: 1, maxLength: 3 },
          priority: { type: 'string', enum: ['LOW', 'HIGH'] },
        },
      },
    },
  },
};

const valid = { tasks: [{ slotRef: 'slot-1', title: 'Ôn', priority: 'LOW' }] };

test('accepts a valid candidate and rejects each requested schema violation', () => {
  assert.deepEqual(validateOutput(JSON.stringify(valid), schema), { valid: true, duplicateSlots: [] });
  assert.equal(validateOutput(JSON.stringify({ tasks: [valid.tasks[0], valid.tasks[0]] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ ...valid.tasks[0], title: 'quá dài' }] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ ...valid.tasks[0], title: '' }] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ ...valid, extra: true }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ slotRef: 'slot-1', title: 'Ôn' }] }), schema).valid, false);
  assert.equal(validateOutput(JSON.stringify({ tasks: [{ ...valid.tasks[0], priority: 'URGENT' }] }), schema).valid, false);
});

test('flags repeated slots after schema validation and blocks unverified output budgets', () => {
  const repeated = { tasks: [valid.tasks[0], { ...valid.tasks[0], title: 'Học' }] };
  const result = validateOutput(JSON.stringify(repeated), { ...schema, properties: {
    tasks: { ...schema.properties.tasks, maxItems: 2 },
  } });
  assert.equal(result.valid, true);
  assert.deepEqual(result.duplicateSlots, ['slot-1']);
  assert.throws(() => resolveGenerationOptions({ CP003_NUM_PREDICT: '2434' }), /tokenizer equivalence is not verified/);
  assert.throws(() => resolveGenerationOptions({ CP003_TOKENIZER_EQUIVALENCE: 'VERIFIED', CP003_NUM_PREDICT: '-1' }), /finite positive integer/);
  assert.equal(resolveGenerationOptions({ CP003_TOKENIZER_EQUIVALENCE: 'VERIFIED', CP003_NUM_PREDICT: '37' }).num_predict, 37);
});

test('compares Ollama API digests with or without the sha256 prefix', () => {
  const digest = '65ec06548149b04c096a120e4a6da9d4017ea809c91734ea5631e89f96ddc57b';
  assert.equal(normalizeDigest(digest), digest);
  assert.equal(normalizeDigest(`sha256:${digest}`), digest);
});
