/**
 * Role-based access control matrix for shop devices and shared sync.
 * Roles: owner, cutter, tailor, helper (limited views), accountant (read-only).
 */
import type { Role } from '../types/domain';

export type Permission =
  | 'view_customers'
  | 'edit_customers'
  | 'view_measurements'
  | 'edit_measurements'
  | 'view_orders'
  | 'create_orders'
  | 'update_stage'
  | 'view_money'
  | 'write_ledger'
  | 'reverse_ledger'
  | 'manage_pricing'
  | 'view_reports'
  | 'export_data'
  | 'manage_settings'
  | 'manage_sync'
  | 'manage_status_links'
  | 'send_messages'
  | 'manage_workers'
  | 'delete_records';

const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  owner: [
    'view_customers', 'edit_customers', 'view_measurements', 'edit_measurements',
    'view_orders', 'create_orders', 'update_stage', 'view_money', 'write_ledger',
    'reverse_ledger', 'manage_pricing', 'view_reports', 'export_data',
    'manage_settings', 'manage_sync', 'manage_status_links', 'send_messages',
    'manage_workers', 'delete_records',
  ],
  cutter: [
    'view_customers', 'view_measurements', 'edit_measurements',
    'view_orders', 'update_stage', 'manage_workers',
  ],
  tailor: [
    'view_customers', 'view_measurements', 'view_orders', 'update_stage',
  ],
  helper: [
    'view_orders', 'update_stage',
  ],
  accountant: [
    'view_customers', 'view_orders', 'view_money', 'view_reports', 'export_data',
  ],
};

export function hasPermission(role: Role, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

export function getRolePermissions(role: Role): readonly Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

export function canAccessNavTab(role: Role, tab: string): boolean {
  switch (tab) {
    case 'today':
      return true;
    case 'orders':
      return hasPermission(role, 'view_orders');
    case 'customers':
      return hasPermission(role, 'view_customers');
    case 'ledger':
      return hasPermission(role, 'view_money');
    case 'workload':
      return hasPermission(role, 'view_orders');
    case 'workers':
      return role !== 'accountant';
    case 'pricing':
      return hasPermission(role, 'manage_pricing') || hasPermission(role, 'create_orders');
    case 'messages':
      return hasPermission(role, 'send_messages');
    case 'reports':
      return hasPermission(role, 'view_reports');
    case 'gallery':
      return hasPermission(role, 'view_orders');
    case 'settings':
      return role === 'owner' || role === 'accountant';
    default:
      return role === 'owner';
  }
}

export const ROLE_LABELS: Record<Role, { en: string; ta: string }> = {
  owner: { en: 'Owner', ta: 'உரிமையாளர்' },
  cutter: { en: 'Cutter', ta: 'வெட்டுநர்' },
  tailor: { en: 'Tailor', ta: 'தையல்காரர்' },
  helper: { en: 'Helper', ta: 'உதவியாளர்' },
  accountant: { en: 'Accountant (Read-only)', ta: 'கணக்காளர் (படிக்க மட்டும்)' },
};
