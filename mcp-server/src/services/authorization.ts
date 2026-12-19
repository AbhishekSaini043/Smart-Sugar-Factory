import type { McpUserContext } from '../types/context.js';

export const TOOL_PERMISSIONS: Record<string, { permission: string; isMutation: boolean }> = {
  get_all_farmers: { permission: 'farmers:read', isMutation: false },
  get_farmer_by_id: { permission: 'farmers:read', isMutation: false },
  search_farmer: { permission: 'farmers:read', isMutation: false },
  get_farmers_by_village: { permission: 'farmers:read', isMutation: false },
  create_farmer: { permission: 'farmers:write', isMutation: true },
  update_farmer: { permission: 'farmers:write', isMutation: true },
  get_farmer_supply_history: { permission: 'supply:read', isMutation: false },
  get_total_sugarcane_supply: { permission: 'supply:read', isMutation: false },
  get_weighment_records: { permission: 'weighment:read', isMutation: false },
  get_farmer_payment_history: { permission: 'payments:read', isMutation: false },
  get_pending_payments: { permission: 'payments:read', isMutation: false },
  get_total_factory_payments: { permission: 'payments:read', isMutation: false },
  get_top_sugarcane_suppliers: { permission: 'supply:read', isMutation: false },
  generate_farmer_report: { permission: 'reports:read', isMutation: false },
  get_dashboard_statistics: { permission: 'dashboard:read', isMutation: false },
};

export class AuthorizationError extends Error {
  public readonly code = 'FORBIDDEN';
  constructor(message: string) {
    super(message);
    this.name = 'AuthorizationError';
  }
}

export function hasPermission(user: McpUserContext, permission: string): boolean {
  if (user.role === 'SUPER_ADMIN') return true;
  return user.permissions.includes(permission);
}

export function assertToolPermission(user: McpUserContext, toolName: string): void {
  const meta = TOOL_PERMISSIONS[toolName];
  if (!meta) {
    throw new AuthorizationError(`Unknown or disallowed tool: ${toolName}`);
  }
  if (!hasPermission(user, meta.permission)) {
    throw new AuthorizationError(
      `Role ${user.role} lacks required permission '${meta.permission}' for tool '${toolName}'.`
    );
  }
}
