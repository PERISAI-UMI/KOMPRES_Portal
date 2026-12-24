// Sumber: docs/perisai-kompres-web-spec.json → auth_rbac.permissions
// Format kunci sama dengan CMS (domain:aksi) dan PSDM (domain:objek:aksi).

export const KOMPRES_PERMISSIONS = [
  'kompres:self:read',
  'kompres:self:write',
  'kompres:read_all',
  'kompres:verify',
  'kompres:capaian:manage',
  'kompres:points:set',
  'kompres:notify',
  'kompres:monev:manage',
  'kompres:monev:read',
  'kompres:monev:sensitive',
  'kompres:mentoring:manage',
  'kompres:aid:decide',
  'kompres:categories:manage',
  'kompres:report:read',
] as const;

// Dipakai ulang dari CMS agar peluang lomba konsisten dengan web sistem informasi.
export const OPPORTUNITY_PERMISSIONS = [
  'opportunities:read',
  'opportunities:create',
  'opportunities:update',
  'opportunities:delete',
] as const;

export const ALL_PERMISSIONS = [...KOMPRES_PERMISSIONS, ...OPPORTUNITY_PERMISSIONS] as const;
export type PermissionKey = (typeof ALL_PERMISSIONS)[number];

/** Izin diambil dari M_Role.permissions (JSON array) milik semua role akun. */
export function hasPermission(granted: readonly string[], required: PermissionKey): boolean {
  return granted.includes(required);
}
