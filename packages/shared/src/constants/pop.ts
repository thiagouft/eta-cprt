export interface PopStepDef {
  step: number;
  code: string;
  label: string;
  phase?: 'START' | 'FINISH';
  actionType?: 'HYDROMETER_INITIAL' | 'HYDROMETER_FINAL' | 'DRIVER_SIGNATURE';
}

export const POP_SAFETY_ALERTS = {
  epi: 'ATENÇÃO: USO OBRIGATÓRIO DE EPI PARA REALIZAR ESTA ATIVIDADE.',
  emergency:
    'ATENÇÃO OPERADOR: Em caso de vazamento, falha nos equipamentos ou anormalidade no sistema, interrompa imediatamente a operação e comunique a supervisão.',
  sequential: 'SIGA RIGOROSAMENTE TODAS AS ETAPAS EM ORDEM SEQUENCIAL',
} as const;

export const TREATMENT_POP_STEPS: readonly PopStepDef[] = [
  { step: 1, code: '01', phase: 'START', label: 'CERTIFICAR QUE TODOS OS EQUIPAMENTOS ESTÃO DESLIGADOS E EM BOA CONDIÇÃO DE USO' },
  { step: 2, code: '02', phase: 'START', label: 'CONFERIR O CLORADOR' },
  { step: 3, code: '03', phase: 'START', label: 'ABRIR O REGISTRO DA ESTAÇÃO DE TRATAMENTO' },
  { step: 4, code: '04', phase: 'START', label: 'FECHAR O REGISTRO DA USINA DE CONCRETO' },
  {
    step: 5,
    code: '05',
    phase: 'START',
    label: 'FOTOGRAFAR A MEDIÇÃO DO HIDRÔMETRO, POSTAR E ANOTAR NO CHECK-LIST',
    actionType: 'HYDROMETER_INITIAL',
  },
  { step: 6, code: '06', phase: 'START', label: 'ACIONAR A BOMBA DO POÇO' },
  { step: 7, code: '07', phase: 'START', label: 'VERIFICAR VAZAMENTO E FUNCIONAMENTO DA ESTAÇÃO' },
  { step: 8, code: '08', phase: 'START', label: 'ACOMPANHAR O TRATAMENTO — O OPERADOR NÃO PODE SE DISTANCIAR DA ÁREA' },
  { step: 9, code: '09', phase: 'FINISH', label: 'DESLIGAR A BOMBA DO POÇO' },
  { step: 10, code: '10', phase: 'FINISH', label: 'ABRIR O REGISTRO DA USINA' },
  {
    step: 11,
    code: '11',
    phase: 'FINISH',
    label: 'FECHAR O REGISTRO DA ESTAÇÃO DE TRATAMENTO E REGISTRAR MEDIÇÃO FINAL',
    actionType: 'HYDROMETER_FINAL',
  },
] as const;

export const WATER_TRUCK_POP_STEPS: readonly PopStepDef[] = [
  { step: 1, code: '01', label: 'CERTIFICAR QUE TODOS OS EQUIPAMENTOS ESTÃO DESLIGADOS E EM BOA CONDIÇÃO DE USO' },
  { step: 2, code: '02', label: 'CONECTAR AS MANGUEIRAS' },
  { step: 3, code: '03', label: 'VERIFICAR OS REGISTROS DO CAMINHÃO' },
  { step: 4, code: '04', label: 'ABRIR O REGISTRO DA BOMBA DA ESTAÇÃO DE TRATAMENTO' },
  { step: 5, code: '05', label: 'LIBERAR BOTÃO DE EMERGÊNCIA' },
  { step: 6, code: '06', label: 'COMUNICAR COM O MOTORISTA – LIBERAÇÃO' },
  { step: 7, code: '07', label: 'LIGAR A BOMBA DE ABASTECIMENTO' },
  { step: 8, code: '08', label: 'ACOMPANHAR ABASTECIMENTO - O OPERADOR NÃO PODE SE DISTANCIAR DA ÁREA' },
  { step: 9, code: '09', label: 'VERIFICAR FUNCIONAMENTO E VAZAMENTOS' },
  { step: 10, code: '10', label: 'EVITAR O DERRAMAMENTO DE ÁGUA – QUANDO ENCHER' },
  { step: 11, code: '11', label: 'ACIONAR O BOTÃO DE EMERGÊNCIA' },
  { step: 12, code: '12', label: 'DESLIGAR O PAINEL DA BOMBA' },
  {
    step: 13,
    code: '13',
    label: 'ASSINAR O ABASTECIMENTO - MOTORISTA',
    actionType: 'DRIVER_SIGNATURE',
  },
  { step: 14, code: '14', label: 'SINALIZAR MANOBRA DO CAMINHÃO' },
] as const;
