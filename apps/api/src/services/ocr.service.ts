import { normalizePlate } from '@controle-eta/shared';
import { env } from '../config/env.js';

export interface HydrometerOcrResult {
  reading: number | null;
  rawText: string | null;
  rotationDetected: 0 | 90 | 180 | 270;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
  warning?: string;
}

export interface PlateOcrResult {
  plate: string | null;
  rawText: string | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW' | 'NONE';
  warning?: string;
}

export function parseHydrometerJson(raw: string): HydrometerOcrResult {
  try {
    const cleaned = raw.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const readingRaw = parsed.reading;
    const rawNum =
      typeof readingRaw === 'number'
        ? readingRaw
        : typeof readingRaw === 'string' && readingRaw.trim() !== ''
          ? Number(readingRaw.replace(',', '.').replace(/[^0-9.]/g, ''))
          : null;
    const numericVal =
      rawNum !== null && Number.isFinite(rawNum) ? Math.trunc(rawNum) : null;

    const rot = Number(parsed.rotationDegrees ?? 0);
    const rotationDetected: 0 | 90 | 180 | 270 =
      rot === 90 || rot === 180 || rot === 270 ? rot : 0;

    const conf = String(parsed.confidence ?? 'LOW').toUpperCase();
    const confidence: HydrometerOcrResult['confidence'] =
      conf === 'HIGH' || conf === 'MEDIUM' || conf === 'LOW' ? conf : 'LOW';

    return {
      reading: numericVal !== null && Number.isFinite(numericVal) ? numericVal : null,
      rawText: typeof parsed.rawText === 'string' ? parsed.rawText : null,
      rotationDetected,
      confidence: numericVal !== null && Number.isFinite(numericVal) ? confidence : 'NONE',
      warning: typeof parsed.warning === 'string' ? parsed.warning : undefined,
    };
  } catch {
    return {
      reading: null,
      rawText: null,
      rotationDetected: 0,
      confidence: 'NONE',
      warning: 'Não foi possível interpretar a leitura automaticamente. Digite o número manualmente.',
    };
  }
}

export function parsePlateJson(raw: string): PlateOcrResult {
  try {
    const cleaned = raw.replace(/```json|```/gi, '').trim();
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const rawPlate = typeof parsed.plate === 'string' ? normalizePlate(parsed.plate) : null;
    const isValid = rawPlate !== null && /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(rawPlate);

    const conf = String(parsed.confidence ?? 'LOW').toUpperCase();
    const confidence: PlateOcrResult['confidence'] =
      conf === 'HIGH' || conf === 'MEDIUM' || conf === 'LOW' ? conf : 'LOW';

    return {
      plate: isValid ? rawPlate : null,
      rawText: typeof parsed.rawText === 'string' ? parsed.rawText : rawPlate,
      confidence: isValid ? confidence : 'NONE',
      warning: isValid
        ? typeof parsed.warning === 'string'
          ? parsed.warning
          : undefined
        : 'Placa não reconhecida com segurança. Digite ou corrija manualmente.',
    };
  } catch {
    return {
      plate: null,
      rawText: null,
      confidence: 'NONE',
      warning: 'Não foi possível ler a placa automaticamente. Digite manualmente.',
    };
  }
}

async function callGeminiVision(buffer: Buffer, mimeType: string, prompt: string): Promise<string> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      contents: [
        {
          parts: [
            { text: prompt },
            {
              inline_data: {
                mime_type: mimeType,
                data: buffer.toString('base64'),
              },
            },
          ],
        },
      ],
      generationConfig: {
        temperature: 0,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    throw new Error(`Gemini Vision HTTP ${response.status}`);
  }

  const json = (await response.json()) as {
    candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
  };

  return json.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
}

export async function extractHydrometerReading(
  buffer: Buffer,
  mimeType: string,
): Promise<HydrometerOcrResult> {
  if (!env.GEMINI_API_KEY) {
    return {
      reading: null,
      rawText: null,
      rotationDetected: 0,
      confidence: 'NONE',
      warning:
        'OCR automático aguardando configuração de GEMINI_API_KEY. Digite a leitura manualmente e confirme.',
    };
  }

  const prompt = `Você é um leitor especialista de hidrômetros (medidores de água).
ATENÇÃO CRÍTICA:
1) A foto pode ter sido tirada de cabeça para baixo (180 graus) ou rotacionada (90 ou 270 graus). Primeiro identifique a orientação correta dos dígitos do mostrador (observando marcas, unidade m³, seta de fluxo e formato dos números) ANTES de ler.
2) O valor do hidrômetro é SEMPRE UM NÚMERO INTEIRO (sem vírgula e sem casas decimais). Leia apenas os dígitos inteiros do contador principal em m³ (ignore completamente os ponteiros circulares vermelhos/frações).
Retorne EXCLUSIVAMENTE um JSON válido com o formato:
{
  "reading": 3989,
  "rawText": "003989",
  "rotationDegrees": 0,
  "confidence": "HIGH",
  "warning": ""
}
Regras:
- "reading" deve ser um número inteiro (sem ponto ou vírgula).
- "rotationDegrees" deve ser 0, 90, 180 ou 270 (quantos graus a imagem precisa girar no sentido horário para ficar na orientação correta de leitura).
- Se não for possível ler com segurança, retorne "reading": null e "confidence": "NONE" com explicação em "warning".`;

  try {
    const raw = await callGeminiVision(buffer, mimeType, prompt);
    return parseHydrometerJson(raw);
  } catch {
    return {
      reading: null,
      rawText: null,
      rotationDetected: 0,
      confidence: 'NONE',
      warning: 'Falha temporária no serviço de OCR. Digite a leitura manualmente.',
    };
  }
}

export async function extractTruckPlate(buffer: Buffer, mimeType: string): Promise<PlateOcrResult> {
  if (!env.GEMINI_API_KEY) {
    return {
      plate: null,
      rawText: null,
      confidence: 'NONE',
      warning:
        'OCR automático aguardando configuração de GEMINI_API_KEY. Digite a placa manualmente e confirme.',
    };
  }

  const prompt = `Você é um leitor especialista de placas de veículos brasileiros (padrão antigo AAA1234 e padrão Mercosul AAA1A23).
Extraia a placa frontal do caminhão pipa na imagem.
Retorne EXCLUSIVAMENTE um JSON válido no formato:
{
  "plate": "ABC1D23",
  "rawText": "ABC1D23",
  "confidence": "HIGH",
  "warning": ""
}
Regras:
- Remova hífen e espaços, retorne tudo em maiúsculas.
- Se não houver placa legível, retorne "plate": null e "confidence": "NONE" com explicação em "warning".`;

  try {
    const raw = await callGeminiVision(buffer, mimeType, prompt);
    return parsePlateJson(raw);
  } catch {
    return {
      plate: null,
      rawText: null,
      confidence: 'NONE',
      warning: 'Falha temporária no serviço de OCR. Digite a placa manualmente.',
    };
  }
}
