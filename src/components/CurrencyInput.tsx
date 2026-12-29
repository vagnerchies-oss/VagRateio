import React from 'react';
import { formatarMoedaInput, parseMoedaDigitada } from '../lib/money';

interface CurrencyInputProps {
  value: number;
  onChange: (novoValor: number) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  autoFocus?: boolean;
  allowNegative?: boolean;
  ariaLabel?: string;
}

export function CurrencyInput({
  value,
  onChange,
  placeholder = '0,00',
  className = '',
  disabled = false,
  autoFocus = false,
  allowNegative = false,
  ariaLabel,
}: CurrencyInputProps) {
  const isNegativo = allowNegative && value < 0;
  const displayValue = formatarMoedaInput(Math.abs(value));

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const abs = parseMoedaDigitada(e.target.value);
    onChange(isNegativo ? -abs : abs);
  };

  const toggleSinal = () => {
    if (!allowNegative || disabled) return;
    onChange(value === 0 ? 0 : -value);
  };

  return (
    <div className="relative flex items-center">
      {allowNegative && (
        <button
          type="button"
          onClick={toggleSinal}
          disabled={disabled}
          title={isNegativo ? 'Desconto (negativo) — clique para positivo' : 'Valor positivo — clique para desconto'}
          className={`absolute left-1.5 z-10 px-1.5 py-0.5 rounded text-[11px] font-bold transition-colors ${
            isNegativo
              ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
              : 'bg-slate-800 text-slate-400 border border-slate-700 hover:text-white'
          }`}
        >
          {isNegativo ? '−' : '+'}
        </button>
      )}
      <span
        className={`pointer-events-none absolute text-xs font-mono text-slate-400 ${
          allowNegative ? 'left-8' : 'left-3'
        }`}
      >
        R$
      </span>
      <input
        type="text"
        inputMode="numeric"
        aria-label={ariaLabel}
        value={displayValue}
        onChange={handleChange}
        placeholder={placeholder}
        disabled={disabled}
        autoFocus={autoFocus}
        className={`w-full rounded-xl bg-slate-900 border border-slate-700/80 py-2.5 pr-3 text-right font-mono tabular-nums text-white placeholder:text-slate-600 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500/40 disabled:opacity-50 ${
          allowNegative ? 'pl-14' : 'pl-9'
        } ${className}`}
      />
    </div>
  );
}
