'use client';

import {
  Children,
  Fragment,
  forwardRef,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ReactElement,
  type ReactNode,
  type SelectHTMLAttributes,
} from 'react';
import { IconCheck, IconChevronDown } from '@/components/icons';
import { cn } from '@/lib/cn';

export interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
}

interface ParsedOption {
  value: string;
  label: string;
  disabled: boolean;
}

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(extractText).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function parseOptions(children: ReactNode): ParsedOption[] {
  const result: ParsedOption[] = [];

  function walk(node: ReactNode) {
    Children.forEach(node, (child) => {
      if (!isValidElement(child)) return;

      if (child.type === Fragment) {
        const frag = child as ReactElement<{ children?: ReactNode }>;
        walk(frag.props.children);
        return;
      }

      if (child.type === 'option') {
        const opt = child as ReactElement<{
          value?: string | number;
          disabled?: boolean;
          children?: ReactNode;
        }>;
        const label = extractText(opt.props.children).trim();
        const value = opt.props.value !== undefined ? String(opt.props.value) : label;
        result.push({
          value,
          label,
          disabled: Boolean(opt.props.disabled),
        });
      }
    });
  }

  walk(children);
  return result;
}

/**
 * Dropdown kustom berbasis token (menggantikan popup bawaan browser/OS yang
 * membesar dan berwarna biru), tetap mempertahankan API <Select><option /></Select>
 * serta kompatibel dengan FormData dan <form method="GET">.
 */
export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(
  {
    id,
    name,
    value,
    defaultValue,
    onChange,
    disabled = false,
    required,
    hasError,
    className,
    children,
    'aria-label': ariaLabel,
    'aria-describedby': ariaDescribedBy,
    'aria-invalid': ariaInvalid,
  },
  forwardedRef,
) {
  const options = useMemo(() => parseOptions(children), [children]);
  const isControlled = value !== undefined;

  const initialUncontrolled =
    defaultValue !== undefined ? String(defaultValue) : (options[0]?.value ?? '');
  const [internalValue, setInternalValue] = useState<string>(initialUncontrolled);
  const currentValue = isControlled ? String(value) : internalValue;

  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const generatedId = useId();
  const triggerId = id ?? generatedId;
  const listboxId = `${triggerId}-listbox`;

  const containerRef = useRef<HTMLDivElement | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);

  const selectedIndex = useMemo(
    () => options.findIndex((o) => o.value === currentValue),
    [options, currentValue],
  );
  const selectedOption = selectedIndex >= 0 ? options[selectedIndex] : options[0];

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: MouseEvent | TouchEvent) {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setOpen(false);
      }
    }

    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    }

    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown, { passive: true });
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  function openMenu() {
    if (disabled) return;
    const rect = triggerRef.current?.getBoundingClientRect();
    if (rect) {
      const spaceBelow = window.innerHeight - rect.bottom;
      setOpenUpward(spaceBelow < 240 && rect.top > spaceBelow);
    }
    setHighlightedIndex(selectedIndex >= 0 ? selectedIndex : 0);
    setOpen(true);
  }

  function selectOption(opt: ParsedOption) {
    if (opt.disabled) return;
    if (!isControlled) {
      setInternalValue(opt.value);
    }
    if (onChange) {
      const syntheticEvent = {
        target: { value: opt.value, name: name ?? '' },
        currentTarget: { value: opt.value, name: name ?? '' },
      } as unknown as ChangeEvent<HTMLSelectElement>;
      onChange(syntheticEvent);
    }
    setOpen(false);
    triggerRef.current?.focus();
  }

  function moveHighlight(step: 1 | -1) {
    if (options.length === 0) return;
    let idx = highlightedIndex < 0 ? Math.max(0, selectedIndex) : highlightedIndex;
    for (let attempts = 0; attempts < options.length; attempts++) {
      idx = (idx + step + options.length) % options.length;
      if (!options[idx]?.disabled) {
        setHighlightedIndex(idx);
        return;
      }
    }
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        moveHighlight(1);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else {
        moveHighlight(-1);
      }
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (!open) {
        openMenu();
      } else if (highlightedIndex >= 0 && options[highlightedIndex]) {
        selectOption(options[highlightedIndex]);
      } else {
        setOpen(false);
      }
    } else if (event.key === 'Home' && open) {
      event.preventDefault();
      const firstEnabled = options.findIndex((o) => !o.disabled);
      if (firstEnabled >= 0) setHighlightedIndex(firstEnabled);
    } else if (event.key === 'End' && open) {
      event.preventDefault();
      for (let i = options.length - 1; i >= 0; i--) {
        if (!options[i]?.disabled) {
          setHighlightedIndex(i);
          break;
        }
      }
    } else if (event.key === 'Tab' && open) {
      setOpen(false);
    }
  }

  function setMergedRef(node: HTMLButtonElement | null) {
    triggerRef.current = node;
    if (typeof forwardedRef === 'function') {
      forwardedRef(node);
    } else if (forwardedRef) {
      forwardedRef.current = node;
    }
  }

  return (
    <div ref={containerRef} className="relative">
      {name ? <input type="hidden" name={name} value={currentValue} disabled={disabled} /> : null}

      <button
        ref={setMergedRef}
        id={triggerId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-required={required ? true : undefined}
        aria-invalid={hasError ? true : ariaInvalid}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openMenu())}
        onKeyDown={handleKeyDown}
        className={cn(
          'flex min-h-10 w-full cursor-pointer items-center justify-between gap-2 rounded-control border bg-surface-2 px-3.5 py-2 text-left text-sm text-text transition-[border-color,background-color,transform] duration-150 active:scale-[0.99] focus:border-accent-border disabled:cursor-not-allowed disabled:opacity-50',
          hasError ? 'border-danger' : open ? 'border-accent-border' : 'border-border hover:border-border-strong',
          className,
        )}
      >
        <span className={cn('truncate', !selectedOption?.value && 'text-muted')}>
          {selectedOption?.label ?? 'Pilih'}
        </span>
        <span
          className={cn(
            'shrink-0 text-muted transition-transform duration-150',
            open && 'rotate-180 text-accent-text',
          )}
        >
          <IconChevronDown size={16} />
        </span>
      </button>

      {open ? (
        <div
          id={listboxId}
          role="listbox"
          aria-labelledby={triggerId}
          className={cn(
            'dropdown-reveal absolute inset-x-0 z-50 max-h-60 overflow-y-auto rounded-control border border-border-strong bg-surface-2 p-1',
            openUpward ? 'bottom-full mb-1.5 origin-bottom' : 'top-full mt-1.5 origin-top',
          )}
        >
          {options.map((opt, idx) => {
            const isSelected = opt.value === currentValue;
            const isHighlighted = idx === highlightedIndex;
            return (
              <button
                key={`${opt.value}-${idx}`}
                type="button"
                role="option"
                aria-selected={isSelected}
                disabled={opt.disabled}
                onMouseEnter={() => setHighlightedIndex(idx)}
                onClick={() => selectOption(opt)}
                className={cn(
                  'flex min-h-9 w-full cursor-pointer items-center justify-between gap-2 rounded-control px-3 py-1.5 text-left text-sm transition-colors duration-100 disabled:cursor-not-allowed disabled:opacity-40',
                  isSelected
                    ? 'bg-surface-3 font-bold text-accent-text'
                    : isHighlighted
                      ? 'bg-surface-3 text-text'
                      : 'text-text hover:bg-surface-3',
                )}
              >
                <span className="truncate">{opt.label}</span>
                {isSelected ? <IconCheck size={15} className="shrink-0 text-accent-text" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
});
