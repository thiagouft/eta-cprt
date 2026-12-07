export interface ChecklistQuestionDef {
  code: string;
  section: 1 | 2;
  question: string;
  /** Answer value that indicates a non-conformity and requires explanation */
  triggerObservationOn: boolean;
  /** Item 1 requires equipment name (1.1) and defect description (1.2) instead of generic observation */
  hasEquipmentSubfields?: boolean;
}

export const CHECKLIST_SECTIONS = {
  1: '1. INSPEÇÃO GERAL E SEGURANÇA',
  2: '2. VERIFICAÇÃO OPERACIONAL E AMBIENTAL',
} as const;

export const CHECKLIST_QUESTIONS: readonly ChecklistQuestionDef[] = [
  // Seção 1 - Inspeção Geral e Segurança
  {
    code: '1.1',
    section: 1,
    question: '1. Os equipamentos apresentam algum mau funcionamento?',
    triggerObservationOn: true,
    hasEquipmentSubfields: true,
  },
  {
    code: '1.2',
    section: 1,
    question: '2. Há alguma alteração na estrutura?',
    triggerObservationOn: true,
  },
  {
    code: '1.3',
    section: 1,
    question: '3. O operador da ETA está em boas condições para o trabalho?',
    triggerObservationOn: false,
  },
  {
    code: '1.4',
    section: 1,
    question: '4. Há algum problema de segurança operacional? Qual?',
    triggerObservationOn: true,
  },
  {
    code: '1.5',
    section: 1,
    question: '5. A documentação da ETA e do operador está em dia?',
    triggerObservationOn: false,
  },
  {
    code: '1.6',
    section: 1,
    question: '6. Há alguma alteração que seja importante destacar?',
    triggerObservationOn: true,
  },

  // Seção 2 - Verificação Operacional e Ambiental
  {
    code: '2.1',
    section: 2,
    question: 'A área do poço artesiano encontra-se limpa e sem acúmulo de resíduos?',
    triggerObservationOn: false,
  },
  {
    code: '2.2',
    section: 2,
    question: 'As bombas estão funcionando normalmente?',
    triggerObservationOn: false,
  },
  {
    code: '2.3',
    section: 2,
    question: 'Foram identificados vazamentos de água no sistema?',
    triggerObservationOn: true,
  },
  {
    code: '2.4',
    section: 2,
    question: 'O clorador possui pastilhas suficientes e está operando adequadamente?',
    triggerObservationOn: false,
  },
  {
    code: '2.5',
    section: 2,
    question: 'A água tratada apresenta aspecto visual adequado (sem odor forte, espuma ou sólidos excessivos)?',
    triggerObservationOn: false,
  },
  {
    code: '2.6',
    section: 2,
    question: 'O operador realizou e registrou os monitoramentos diários?',
    triggerObservationOn: false,
  },
  {
    code: '2.7',
    section: 2,
    question: 'Os parâmetros monitorados estão dentro dos limites operacionais estabelecidos?',
    triggerObservationOn: false,
  },
  {
    code: '2.8',
    section: 2,
    question: 'O volume/vazão da água tratada foi registrado na planilha operacional?',
    triggerObservationOn: false,
  },
  {
    code: '2.9',
    section: 2,
    question: 'O kit de emergência ambiental encontra-se disponível e adequado?',
    triggerObservationOn: false,
  },
  {
    code: '2.10',
    section: 2,
    question: 'Os EPIs obrigatórios foram utilizados durante a operação?',
    triggerObservationOn: false,
  },
  {
    code: '2.11',
    section: 2,
    question: 'O registro diário da operação da ETA foi preenchido e arquivado?',
    triggerObservationOn: false,
  },
] as const;

export const CHECKLIST_QUESTIONS_MAP = new Map<string, ChecklistQuestionDef>(
  CHECKLIST_QUESTIONS.map((q) => [q.code, q]),
);
