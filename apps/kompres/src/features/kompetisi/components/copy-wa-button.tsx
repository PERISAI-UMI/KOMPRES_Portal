'use client';

import { toast } from 'sonner';
import { IconCopy } from '@/components/icons';
import { Button } from '@/components/ui';

interface CopyWhatsAppButtonProps {
  text: string;
  label?: string;
  size?: 'md' | 'lg';
}

export function CopyWhatsAppButton({
  text,
  label = 'Salin teks',
  size = 'md',
}: CopyWhatsAppButtonProps) {
  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Teks peluang disalin.');
    } catch {
      toast.error('Gagal menyalin teks. Salin secara manual dari detail peluang.');
    }
  }

  return (
    <Button type="button" variant="secondary" size={size} onClick={() => void handleCopy()}>
      <IconCopy size={18} />
      <span>{label}</span>
    </Button>
  );
}
