import { describe, expect, it } from 'vitest';
import { CHECKLIST_QUESTIONS, createChecklistSchema } from '../../index.js';

function buildAllConformItems() {
  return CHECKLIST_QUESTIONS.map((q) => ({
    itemCode: q.code,
    answer: !q.triggerObservationOn,
    equipmentName: null,
    defectDescription: null,
    observation: null,
  }));
}

describe('createChecklistSchema', () => {
  it('accepts a checklist when all 17 items are conformant without observations', () => {
    const result = createChecklistSchema.safeParse({
      items: buildAllConformItems(),
    });
    expect(result.success).toBe(true);
  });

  it('requires equipmentName and defectDescription when item 1.1 is SIM', () => {
    const items = buildAllConformItems();
    items[0] = { itemCode: '1.1', answer: true, equipmentName: '', defectDescription: '', observation: null };

    const invalid = createChecklistSchema.safeParse({ items });
    expect(invalid.success).toBe(false);

    items[0] = {
      itemCode: '1.1',
      answer: true,
      equipmentName: 'Bomba 01',
      defectDescription: 'Ruído anormal no rolamento',
      observation: null,
    };
    const valid = createChecklistSchema.safeParse({ items });
    expect(valid.success).toBe(true);
  });

  it('requires observation when a negative-trigger question (e.g., 2.10 EPI) is answered NÃO', () => {
    const items = buildAllConformItems();
    const epiIndex = items.findIndex((i) => i.itemCode === '2.10');
    items[epiIndex] = { ...items[epiIndex], answer: false, observation: '' };

    const invalid = createChecklistSchema.safeParse({ items });
    expect(invalid.success).toBe(false);

    items[epiIndex] = { ...items[epiIndex], answer: false, observation: 'Luva rasgou durante operação' };
    const valid = createChecklistSchema.safeParse({ items });
    expect(valid.success).toBe(true);
  });

  it('requires observation when a positive-trigger question (e.g., 2.3 Vazamentos) is answered SIM', () => {
    const items = buildAllConformItems();
    const leakIndex = items.findIndex((i) => i.itemCode === '2.3');
    items[leakIndex] = { ...items[leakIndex], answer: true, observation: '' };

    expect(createChecklistSchema.safeParse({ items }).success).toBe(false);

    items[leakIndex] = { ...items[leakIndex], answer: true, observation: 'Pequeno vazamento na válvula' };
    expect(createChecklistSchema.safeParse({ items }).success).toBe(true);
  });
});
