import { describe, expect, it } from 'vitest';
import { cn } from '@/lib/cn';

describe('cn', () => {
  it('menggabungkan kelas dan menyelesaikan konflik Tailwind', () => {
    expect(cn('px-2', 'px-4')).toBe('px-4');
  });
});
