import { describe, expect, it } from 'vitest';
import * as XLSX from 'xlsx';
import { parseEmployeesSpreadsheet } from '../services/employee-import.service.js';

describe('parseEmployeesSpreadsheet', () => {
  it('parses Chapa with leading zeros, Nome Funcão, and identifies Demitido rows', () => {
    const data = [
      {
        Chapa: '00400100001',
        Nome: 'MARCOS DOUGLAS',
        'Nome Funcão': 'MOTORISTA',
        'Situação na Competência Corrente': 'A',
        'Descrição da Situação': 'Ativo',
      },
      {
        Chapa: '30019000001',
        Nome: 'ALEXANDRE SILVA',
        'Nome Funcão': 'PEDREIRO',
        'Situação na Competência Corrente': 'D',
        'Descrição da Situação': 'Demitido',
      },
    ];

    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.json_to_sheet(data);
    XLSX.utils.book_append_sheet(wb, ws, 'Sheet');
    const buffer = XLSX.write(wb, { type: 'buffer', bookType: 'xlsx' }) as Buffer;

    const result = parseEmployeesSpreadsheet(buffer);
    expect(result.errors).toBe(0);
    expect(result.rows).toHaveLength(2);
    expect(result.rows[0]).toEqual({
      chapa: '00400100001',
      name: 'MARCOS DOUGLAS',
      roleTitle: 'MOTORISTA',
      isDismissed: false,
    });
    expect(result.rows[1].isDismissed).toBe(true);
  });
});
