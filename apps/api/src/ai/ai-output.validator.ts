import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import Ajv2020 from 'ajv/dist/2020';
import addFormats from 'ajv-formats';
import { AI_TASK_KEYS, getAiTaskDefinition } from './ai-task.registry';

const RELEASED_SCHEMA_FILES = [
  'admin-feedback-grouping-stage1.input.schema.json',
  'admin-feedback-grouping-stage1.output.schema.json',
  'admin-feedback-summary-stage2.input.schema.json',
  'admin-feedback-summary-stage2.output.schema.json',
  'inference-error-envelope.schema.json',
  'inference-request-envelope.schema.json',
  'inference-success-envelope.schema.json',
  'student-learning-analysis.input.schema.json',
  'student-learning-analysis.output.schema.json',
  'student-study-plan-adjustment.input.schema.json',
  'student-study-plan-adjustment.output.schema.json',
  'student-study-plan-generation.input.schema.json',
  'student-study-plan-generation.output.schema.json',
  'teacher-class-analysis.input.schema.json',
  'teacher-class-analysis.output.schema.json',
].sort();
const TEACHER_EVIDENCE_SCHEMA_FILES = [
  'teacher-class-analysis.input.schema.json',
  'teacher-class-analysis.output.schema.json',
].sort();
const RELEASE2_SCHEMA_FILES = [
  'student-study-plan-adjustment.input.schema.json',
  'student-study-plan-adjustment.output.schema.json',
].sort();

type ValidationIssue = { path: string; keyword: string };
export type AiOutputValidation =
  | { valid: true }
  | { valid: false; code: 'AI_INCOMPLETE_DATA' | 'AI_INVALID_STRUCTURE'; category: 'input_schema' | 'output_schema' | 'semantic'; issues: ValidationIssue[]; reason?: string };

function validationIssues(errors: NonNullable<ReturnType<Ajv2020['compile']>['errors']>): ValidationIssue[] {
  return errors.map(({ instancePath, keyword, params }) => ({
    path: keyword === 'required' && typeof params.missingProperty === 'string'
      ? `${instancePath}/${params.missingProperty.replace(/~/g, '~0').replace(/\//g, '~1')}`
      : instancePath,
    keyword,
  }));
}

export class AiOutputValidator {
  private readonly validators = new Map<string, ReturnType<Ajv2020['compile']>>();
  private readonly ajv: Ajv2020;

  constructor(
    schemaDirectory = join(__dirname, 'schemas', 'release1'),
    teacherEvidenceSchemaDirectory = join(__dirname, 'schemas', 'teacher-evidence1'),
    release2SchemaDirectory = join(__dirname, 'schemas', 'release2'),
  ) {
    this.ajv = new Ajv2020({
      strict: true,
      allErrors: true,
      coerceTypes: false,
      removeAdditional: false,
      useDefaults: false,
    });
    addFormats(this.ajv);

    this.loadSchemaPack(schemaDirectory, 'release1', RELEASED_SCHEMA_FILES);
    this.loadSchemaPack(release2SchemaDirectory, 'release2', RELEASE2_SCHEMA_FILES);
    this.loadSchemaPack(teacherEvidenceSchemaDirectory, 'teacher-evidence1', TEACHER_EVIDENCE_SCHEMA_FILES);
    for (const task of AI_TASK_KEYS) {
      const definition = getAiTaskDefinition(task);
      if (!definition || !this.validators.has(this.validatorKey(definition.schemaPackVersion, definition.inputSchema))
        || !this.validators.has(this.validatorKey(definition.schemaPackVersion, definition.outputSchema))) {
        throw new Error(`AI schema registration is incomplete for ${task}`);
      }
    }
  }

  private validatorKey(pack: string, file: string): string {
    return `${pack}/${file}`;
  }

  private loadSchemaPack(directory: string, pack: 'release1' | 'release2' | 'teacher-evidence1', expectedFiles: string[]): void {
    const files = readdirSync(directory).filter((name) => name.endsWith('.schema.json')).sort();
    if (JSON.stringify(files) !== JSON.stringify(expectedFiles)) throw new Error(`AI ${pack} schema inventory is invalid`);
    for (const file of files) {
      const schema = JSON.parse(readFileSync(join(directory, file), 'utf8'));
      if (schema.$schema !== 'https://json-schema.org/draft/2020-12/schema'
        || typeof schema.$id !== 'string'
        || !schema.$id.startsWith(`urn:dacn:ai-contract:v1.0:schema-pack-${pack}:`)) {
        throw new Error(`Invalid AI ${pack} schema: ${file}`);
      }
      this.ajv.addSchema(schema);
      const validate = this.ajv.getSchema(schema.$id);
      if (!validate) throw new Error(`Could not compile AI ${pack} schema: ${file}`);
      this.validators.set(this.validatorKey(pack, file), validate);
    }
  }

  validate(task: string, input: unknown, output: unknown): AiOutputValidation {
    const definition = getAiTaskDefinition(task);
    if (!definition) throw new Error(`Unknown AI task key: ${task}`);

    const validateInput = this.validators.get(this.validatorKey(definition.schemaPackVersion, definition.inputSchema));
    if (!validateInput) throw new Error(`Missing AI input schema for ${task}`);
    if (!validateInput(input)) {
      return {
        valid: false,
        code: 'AI_INVALID_STRUCTURE',
        category: 'input_schema',
        issues: validationIssues(validateInput.errors ?? []),
      };
    }

    const validateOutput = this.validators.get(this.validatorKey(definition.schemaPackVersion, definition.outputSchema));
    if (!validateOutput) throw new Error(`Missing AI output schema for ${task}`);
    if (!validateOutput(output)) {
      const errors = validateOutput.errors ?? [];
      const incomplete = errors.some((error) => error.keyword === 'required'
        || (error.keyword === 'minItems' && ['/tasks', '/changes', '/recommendations'].includes(error.instancePath)));
      return {
        valid: false,
        code: incomplete ? 'AI_INCOMPLETE_DATA' : 'AI_INVALID_STRUCTURE',
        category: 'output_schema',
        issues: validationIssues(errors),
      };
    }

    const failure = definition.validateSemantics(input as Record<string, unknown>, output as Record<string, unknown>);
    if (failure) return {
      valid: false,
      code: failure.code,
      category: 'semantic',
      issues: [{ path: failure.path, keyword: failure.rule }],
      reason: failure.reason,
    };
    return { valid: true };
  }

}
