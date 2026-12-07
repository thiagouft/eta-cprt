import { describe, expect, it } from 'vitest';
import { parseHydrometerJson, parsePlateJson } from '../services/ocr.service.js';

describe('OCR JSON parsers', () => {
  it('parses hydrometer reading as integer with 180-degree upside-down rotation detection', () => {
    const res = parseHydrometerJson(
      JSON.stringify({
        reading: 3989.8,
        rawText: '003989',
        rotationDegrees: 180,
        confidence: 'HIGH',
      }),
    );
    expect(res.reading).toBe(3989);
    expect(res.rotationDetected).toBe(180);
    expect(res.confidence).toBe('HIGH');
  });

  it('gracefully falls back on invalid JSON', () => {
    const res = parseHydrometerJson('not-json');
    expect(res.reading).toBeNull();
    expect(res.confidence).toBe('NONE');
  });

  it('normalizes and validates Mercosul and legacy license plates', () => {
    const mercosul = parsePlateJson(JSON.stringify({ plate: 'abc-1d23', confidence: 'HIGH' }));
    expect(mercosul.plate).toBe('ABC1D23');

    const invalid = parsePlateJson(JSON.stringify({ plate: '123', confidence: 'HIGH' }));
    expect(invalid.plate).toBeNull();
    expect(invalid.confidence).toBe('NONE');
  });
});
