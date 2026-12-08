import { GoogleGenAI, Type } from '@google/genai';

export { Type };

export const SAFE_CLAIM_NOTE =
  'Only state facts provided by the business owner. Never invent health, nutritional, organic, certification or medical claims.';

const FORBIDDEN_CLAIM_PATTERNS = [
  /\bcures?\b/i,
  /\btreats?\s+(?:any|all|disease|cancer|diabetes|arthritis)\b/i,
  /\bguaranteed\s+(?:cure|results?|weight\s+loss)\b/i,
  /\b100%\s+(?:organic|natural|certified|guaranteed)\b/i,
  /\bFSSAI\s+certified\b/i,
  /\bISO\s+certified\b/i,
  /\bclinically\s+proven\b/i,
  /\bno\s+side\s+effects?\b/i,
  /\bdoctor[- ]recommended\b/i,
  /\bimmune[- ]booster\b/i,
  /\banti[- ]aging\b/i,
  /\bdetox(?:ify)?s?\b/i,
  /\bweight\s+loss\b/i,
  /\bdiabet[ei]c\s+(?:patients?|cure|control)\b/i,
  /\bchemical[- ]free\b/i,
  /\bapproved\s+by\s+(?:FSSAI|AYUSH|WHO|FDA)\b/i,
];

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim());
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    const err = new Error(
      'Gemini API is not configured. Add GEMINI_API_KEY to your environment secrets to enable AI features.'
    ) as Error & { status?: number; code?: string };
    err.status = 503;
    err.code = 'not_configured';
    throw err;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getModel(): string {
  const envModel = process.env.GEMINI_MODEL?.trim();
  const deprecated = new Set([
    'gemini-1.5-flash',
    'gemini-1.5-pro',
    'gemini-pro',
    'gemini-2.0-flash',
    'gemini-2.0-pro',
    'gemini-2.0-flash-thinking',
  ]);
  if (!envModel || deprecated.has(envModel)) {
    return 'gemini-4-hydrogen';
  }
  return envModel;
}

export async function generateJson<T = Record<string, any>>(
  prompt: string,
  options: {
    systemInstruction?: string;
    responseSchema?: any;
  } = {}
): Promise<T> {
  const ai = getClient();
  const model = getModel();

  const config: Record<string, any> = {
    responseMimeType: 'application/json',
  };
  if (options.systemInstruction) {
    config.systemInstruction = options.systemInstruction;
  }
  if (options.responseSchema) {
    config.responseSchema = options.responseSchema;
  }

  const response = await ai.models.generateContent({
    model,
    contents: prompt,
    config,
  });

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    const err = new Error('Gemini returned an empty response') as Error & {
      status?: number;
      code?: string;
    };
    err.status = 502;
    err.code = 'upstream_error';
    throw err;
  }

  try {
    return JSON.parse(rawText) as T;
  } catch {
    const fence = rawText.match(/```(?:json)?\s*([\s\S]*?)```/);
    if (fence) {
      return JSON.parse(fence[1].trim()) as T;
    }
    const start = rawText.indexOf('{');
    const end = rawText.lastIndexOf('}');
    if (start !== -1 && end > start) {
      return JSON.parse(rawText.slice(start, end + 1)) as T;
    }
    const err = new Error('Gemini returned JSON that could not be parsed') as Error & {
      status?: number;
      code?: string;
    };
    err.status = 502;
    err.code = 'upstream_error';
    throw err;
  }
}

export function screenClaims<T>(obj: T): { cleaned: T; flaggedCount: number } {
  let flaggedCount = 0;

  function walk(val: any): any {
    if (typeof val === 'string') {
      let out = val;
      for (const re of FORBIDDEN_CLAIM_PATTERNS) {
        if (re.test(out)) {
          flaggedCount++;
          out = out.replace(new RegExp(re.source, 'gi'), '').replace(/\s{2,}/g, ' ').trim();
        }
      }
      return out;
    }
    if (Array.isArray(val)) return val.map(walk);
    if (val && typeof val === 'object') {
      const next: Record<string, any> = {};
      for (const [k, v] of Object.entries(val)) {
        next[k] = walk(v);
      }
      return next;
    }
    return val;
  }

  return { cleaned: walk(obj), flaggedCount };
}

export function enforceSchema<T extends Record<string, any>>(
  data: Record<string, any>,
  defaults: T
): T {
  const result: Record<string, any> = {};
  for (const [key, fallback] of Object.entries(defaults)) {
    const val = data?.[key];
    if (val === undefined || val === null || (typeof val === 'string' && !val.trim())) {
      result[key] = fallback;
    } else {
      result[key] = val;
    }
  }
  for (const [key, val] of Object.entries(data || {})) {
    if (!(key in result)) {
      result[key] = val;
    }
  }
  return result as T;
}
