import { type Messages } from '@/messages';

export interface ErrorDetail {
  field?: string;
  code: string;
}

/** Maps API field errors (`details[]`) to translated text per field; the first error wins. */
export function fieldErrors(details: ErrorDetail[], t: Messages): Record<string, string> {
  const result: Record<string, string> = {};
  const texts = t.errors.fields as Record<string, string>;
  for (const detail of details) {
    if (!detail.field || detail.field in result) continue;
    result[detail.field] = texts[detail.code] ?? texts.invalid!;
  }
  return result;
}
