import { z } from 'zod'

export const variableTypeSchema = z.enum(['text', 'textarea', 'select', 'number', 'boolean'])
export type VariableType = z.infer<typeof variableTypeSchema>

export const templateVariableSchema = z.object({
  key: z
    .string()
    .regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'key 只能包含字母、数字、下划线，且以字母开头'),
  label: z.string().min(1, 'label 不能为空'),
  type: variableTypeSchema,
  description: z.string().optional(),
  placeholder: z.string().optional(),
  /** 默认值统一存字符串；number/boolean 在表单里再转换 */
  default: z.string().optional(),
  /** type=select 时必填 */
  options: z.array(z.string().min(1)).optional(),
  min: z.number().optional(),
  max: z.number().optional(),
})
export type TemplateVariable = z.infer<typeof templateVariableSchema>

export const difficultySchema = z.enum(['入门', '进阶', '挑战'])
export type Difficulty = z.infer<typeof difficultySchema>

export const templateSchema = z.object({
  id: z
    .string()
    .regex(/^[a-z0-9][a-z0-9-]*$/, 'id 只能包含小写字母、数字、连字符'),
  title: z.string().min(1, 'title 不能为空'),
  description: z.string().min(1, 'description 不能为空'),
  category: z.string().min(1, 'category 不能为空'),
  tags: z.array(z.string().min(1)).min(1, 'tags 至少 1 个'),
  difficulty: difficultySchema,
  /** 相对 public/ 的路径，如 previews/mood-weather.svg */
  preview: z.string().min(1, 'preview 不能为空'),
  variables: z.array(templateVariableSchema),
  /** 提示词全文，用 {{key}} 占位 */
  prompt: z.string().min(50, 'prompt 太短，至少 50 字'),
  constraints: z.array(z.string().min(1)),
  acceptance: z.array(z.string().min(1)).min(1, 'acceptance 至少 1 条'),
  author: z.string().optional(),
  version: z.string().optional(),
})
export type PromptTemplate = z.infer<typeof templateSchema>
