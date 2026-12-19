export type RoleName =
  | 'SUPER_ADMIN'
  | 'FACTORY_ADMIN'
  | 'EMPLOYEE'
  | 'ACCOUNTS_MANAGER'
  | 'DATA_ENTRY_OPERATOR';

export interface McpUserContext {
  userId: string;
  email: string;
  fullName: string;
  role: RoleName;
  permissions: string[];
  assignedModules: string[];
  ipAddress?: string;
}

export interface ToolExecutionError {
  error: string;
  code: string;
}
