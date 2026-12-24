'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { toast } from 'sonner';
import { IconEye, IconEyeOff } from '@/components/icons';
import { Alert, Button, FormField, Input } from '@/components/ui';

interface LoginFormProps {
  turnstileSiteKey: string;
}

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          theme: 'dark' | 'light';
          callback: (token: string) => void;
          'expired-callback': () => void;
          'error-callback': () => void;
        },
      ) => string;
      reset: (widgetId?: string) => void;
      remove: (widgetId: string) => void;
    };
  }
}

export function LoginForm({ turnstileSiteKey }: LoginFormProps) {
  const identifierId = useId();
  const passwordId = useId();
  const errorId = useId();

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!turnstileSiteKey) return;

    const mountWidget = () => {
      if (!turnstileContainerRef.current || !window.turnstile || turnstileWidgetIdRef.current) {
        return;
      }
      const currentTheme =
        document.documentElement.dataset.theme === 'light' ? 'light' : 'dark';
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey: turnstileSiteKey,
        theme: currentTheme,
        callback: (token) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
        'error-callback': () => setTurnstileToken(''),
      });
    };

    if (window.turnstile) {
      mountWidget();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = mountWidget;
    document.head.appendChild(script);

    return () => {
      if (turnstileWidgetIdRef.current && window.turnstile) {
        window.turnstile.remove(turnstileWidgetIdRef.current);
        turnstileWidgetIdRef.current = null;
      }
    };
  }, [turnstileSiteKey]);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    if (!identifier.trim()) {
      setError('Masukkan ID PERISAI atau alamat email Anda.');
      return;
    }
    if (!password) {
      setError('Masukkan kata sandi Anda.');
      return;
    }
    if (turnstileSiteKey && !turnstileToken) {
      setError('Selesaikan verifikasi keamanan terlebih dahulu sebelum masuk.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: identifier.trim(),
          password,
          turnstileToken: turnstileToken || undefined,
        }),
      });

      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        redirectTo?: string;
        error?: string;
      };

      if (!res.ok || !data.ok) {
        const msg = data.error ?? 'Gagal masuk. Periksa ID PERISAI/email dan kata sandi Anda.';
        setError(msg);
        toast.error(msg);
        if (turnstileWidgetIdRef.current && window.turnstile) {
          window.turnstile.reset(turnstileWidgetIdRef.current);
          setTurnstileToken('');
        }
        return;
      }

      toast.success('Berhasil masuk ke Portal Kompres.');
      window.location.assign(data.redirectTo || '/');
    } catch {
      const msg = 'Tidak dapat terhubung ke server. Periksa koneksi internet lalu coba lagi.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate aria-describedby={error ? errorId : undefined}>
      {error ? (
        <div id={errorId}>
          <Alert variant="danger" title="Gagal masuk" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        </div>
      ) : null}

      <FormField id={identifierId} label="ID PERISAI atau email">
        <Input
          id={identifierId}
          name="identifier"
          type="text"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
          disabled={submitting}
          placeholder="PRN0238 atau nama@email.com"
          required
        />
      </FormField>

      <FormField id={passwordId} label="Kata sandi">
        <div className="relative">
          <Input
            id={passwordId}
            name="password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            disabled={submitting}
            placeholder="Masukkan kata sandi"
            className="pr-12"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'}
            className="absolute top-1/2 right-1 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-control text-muted hover:text-text"
          >
            {showPassword ? <IconEyeOff /> : <IconEye />}
          </button>
        </div>
      </FormField>

      {turnstileSiteKey ? (
        <div ref={turnstileContainerRef} className="min-h-16" aria-label="Verifikasi keamanan" />
      ) : null}

      <Button type="submit" variant="primary" size="lg" fullWidth disabled={submitting}>
        {submitting ? 'Memeriksa akun...' : 'Masuk'}
      </Button>
    </form>
  );
}
