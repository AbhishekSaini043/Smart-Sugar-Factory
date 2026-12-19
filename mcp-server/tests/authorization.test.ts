import { describe, expect, it } from 'vitest';
import { assertToolPermission, AuthorizationError, TOOL_PERMISSIONS } from '../src/services/authorization.js';
import type { McpUserContext } from '../src/types/context.js';

const baseUser = (role: McpUserContext['role'], permissions: string[]): McpUserContext => ({
  userId: '11111111-1111-4111-8111-111111111111',
  email: 'user@kopargaonsugar.example',
  fullName: 'Test User',
  role,
  permissions,
  assignedModules: [],
});

describe('MCP Server Tools & RBAC Authorization', () => {
  it('registers all 15 required authorized MCP tools', () => {
    const expected = [
      'get_all_farmers',
      'get_farmer_by_id',
      'search_farmer',
      'get_farmers_by_village',
      'create_farmer',
      'update_farmer',
      'get_farmer_supply_history',
      'get_total_sugarcane_supply',
      'get_weighment_records',
      'get_farmer_payment_history',
      'get_pending_payments',
      'get_total_factory_payments',
      'get_top_sugarcane_suppliers',
      'generate_farmer_report',
      'get_dashboard_statistics',
    ];
    for (const name of expected) {
      expect(TOOL_PERMISSIONS[name]).toBeDefined();
    }
    expect(Object.keys(TOOL_PERMISSIONS)).toHaveLength(15);
  });

  it('marks only create_farmer and update_farmer as mutations requiring confirmation', () => {
    const mutations = Object.entries(TOOL_PERMISSIONS)
      .filter(([, v]) => v.isMutation)
      .map(([k]) => k)
      .sort();
    expect(mutations).toEqual(['create_farmer', 'update_farmer']);
  });

  it('allows SUPER_ADMIN to invoke any known tool', () => {
    const admin = baseUser('SUPER_ADMIN', []);
    expect(() => assertToolPermission(admin, 'get_pending_payments')).not.toThrow();
    expect(() => assertToolPermission(admin, 'create_farmer')).not.toThrow();
  });

  it('blocks EMPLOYEE without payments:read from payment tools', () => {
    const emp = baseUser('EMPLOYEE', ['dashboard:read', 'farmers:read', 'supply:read']);
    expect(() => assertToolPermission(emp, 'get_all_farmers')).not.toThrow();
    expect(() => assertToolPermission(emp, 'get_pending_payments')).toThrow(AuthorizationError);
    expect(() => assertToolPermission(emp, 'create_farmer')).toThrow(AuthorizationError);
  });

  it('blocks unknown or arbitrary SQL execution tool names', () => {
    const admin = baseUser('SUPER_ADMIN', []);
    expect(() => assertToolPermission(admin, 'execute_raw_sql')).toThrow(AuthorizationError);
    expect(() => assertToolPermission(admin, 'drop_table')).toThrow(AuthorizationError);
  });
});
