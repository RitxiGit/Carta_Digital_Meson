// Security TDD specification for firestore.rules ("Dirty Dozen" test matrix)
export const DIRTY_DOZEN_CASES = [
  { name: 'Unauthenticated create producto', expected: 'PERMISSION_DENIED' },
  { name: 'Unauthenticated update producto', expected: 'PERMISSION_DENIED' },
  { name: 'Unauthenticated delete producto', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin create producto', expected: 'PERMISSION_DENIED' },
  { name: 'Unverified admin email create producto', expected: 'PERMISSION_DENIED' },
  { name: 'Shadow field injection on producto', expected: 'PERMISSION_DENIED' },
  { name: 'Oversized nombreEs > 160 chars', expected: 'PERMISSION_DENIED' },
  { name: 'Negative precioEntero', expected: 'PERMISSION_DENIED' },
  { name: 'Invalid categoria enum', expected: 'PERMISSION_DENIED' },
  { name: 'Client-forged createdAt timestamp', expected: 'PERMISSION_DENIED' },
  { name: 'Mutating immutable createdAt on update', expected: 'PERMISSION_DENIED' },
  { name: 'Non-admin privilege escalation on admins', expected: 'PERMISSION_DENIED' }
];
