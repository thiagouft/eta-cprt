import { describe, expect, it } from 'vitest';
import { hasPermission, resolvePermissions } from '../../index.js';

describe('RBAC permissions', () => {
  it('grants full permissions to MASTER', () => {
    const perms = resolvePermissions('MASTER');
    expect(perms.operate).toBe(true);
    expect(perms.editRecords).toBe(true);
    expect(perms.deleteRecords).toBe(true);
    expect(perms.exportReports).toBe(true);
    expect(perms.manageEmployees).toBe(true);
    expect(perms.manageUsers).toBe(true);
  });

  it('prevents OPERATOR from editing, deleting or exporting reports by default', () => {
    expect(hasPermission('OPERATOR', null, 'operate')).toBe(true);
    expect(hasPermission('OPERATOR', null, 'editRecords')).toBe(false);
    expect(hasPermission('OPERATOR', null, 'deleteRecords')).toBe(false);
    expect(hasPermission('OPERATOR', null, 'exportReports')).toBe(false);
  });

  it('supports granular overrides on non-MASTER roles', () => {
    expect(hasPermission('OPERATOR', { exportReports: true }, 'exportReports')).toBe(true);
    expect(hasPermission('VIEWER', null, 'operate')).toBe(false);
    expect(hasPermission('VIEWER', null, 'exportReports')).toBe(true);
  });
});
