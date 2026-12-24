import { describe, expect, it } from 'vitest';
import { hasPermission } from './index';

describe('hasPermission', () => {
  it('mengizinkan kunci yang dimiliki', () => {
    expect(hasPermission(['kompres:verify'], 'kompres:verify')).toBe(true);
  });
  it('menolak kunci yang tidak dimiliki', () => {
    expect(hasPermission(['kompres:self:read'], 'kompres:verify')).toBe(false);
  });
});
