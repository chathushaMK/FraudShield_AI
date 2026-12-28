import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import { useClickOutside } from '@shared/hooks/useClickOutside';
import { cn } from '@shared/utils/cn';

export interface FilterOption<T extends string> {
  value: T;
  label: string;
}

interface FilterDropdownProps<T extends string> {
  label: string;
  value: T;
  options: FilterOption<T>[];
  onChange: (value: T) => void;
  icon?: ReactNode;
  className?: string;
  align?: 'left' | 'right';
  /** Value considered "no filter" â€“ the button is highlighted when the value differs */
  defaultValue?: T;
}

export default function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  icon,
  className,
  align = 'left',
  defaultValue,
}: FilterDropdownProps<T>) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useClickOutside(ref, close, open);

  const selected = options.find((o) => o.value === value);
  const active = defaultValue !== undefined && value !== defaultValue;

  return (
    <div ref={ref} className={cn('relative', className)}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={cn(
          'inline-flex h-9 w-full items-center justify-between gap-2 rounded-lg border bg-white px-3 text-sm shadow-sm transition-colors hover:bg-slate-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/30',
          active ? 'border-brand-300 text-brand-700' : 'border-slate-300 text-slate-700',
        )}
      >
        <span className="flex min-w-0 items-center gap-2">
          {icon}
          <span className="hidden text-slate-500 xl:inline">{label}:</span>
          <span className="truncate font-medium">{selected?.label ?? label}</span>
        </span>
        <ChevronDown className={cn('h-4 w-4 shrink-0 text-slate-400 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={label}
          className={cn(
            'absolute z-30 mt-1.5 max-h-72 min-w-full animate-pop-in overflow-auto rounded-lg border border-slate-200 bg-white p-1 shadow-lg',
            align === 'right' ? 'right-0' : 'left-0',
          )}
        >
          {options.map((option) => (
            <li key={option.value}>
              <button
                type="button"
                role="option"
                aria-selected={option.value === value}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className={cn(
                  'flex w-full items-center justify-between gap-6 whitespace-nowrap rounded-md px-2.5 py-1.5 text-left text-sm',
                  option.value === value ? 'bg-brand-50 text-brand-700' : 'text-slate-700 hover:bg-slate-50',
                )}
              >
                {option.label}
                {option.value === value && <Check className="h-4 w-4" />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
