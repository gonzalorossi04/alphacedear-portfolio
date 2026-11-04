// src/utils/formatters.ts
/**
 * Formateadores numéricos unificados según el estándar argentino/europeo:
 * - USD: Punto (.) para miles y coma (,) para exactamente 2 decimales: 1.000,00 (ej: $7.222,18, +$1.341,25, -$161,00)
 * - ARS: Punto (.) para miles y 0 decimales: 1.000 (ej: $45.230, +$1.341, -$161)
 * - Porcentajes: Coma (,) para decimales y signo explícito: +14,8%, -4,1%
 * - Signo negativo '-' estrictamente antes del símbolo '$' y antes del porcentaje (ej: -$161,00, -4,1%)
 */

const usdFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const arsFormatter = new Intl.NumberFormat('es-AR', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export const formatMoney = (
  val: number | undefined | null,
  showPlus = false,
  forceCurrency?: 'ARS' | 'USD',
  currentCurrency: 'ARS' | 'USD' = 'USD'
): string => {
  const isUSD = (forceCurrency || currentCurrency) === 'USD';
  if (typeof val !== 'number' || isNaN(val)) {
    return isUSD ? '$0,00' : '$0';
  }

  const isNeg = val < -0.00001;
  const isPos = val > 0.00001;
  const absVal = Math.abs(val);

  const formattedNum = isUSD
    ? usdFormatter.format(absVal)
    : arsFormatter.format(absVal);

  if (isNeg) return `-$${formattedNum}`;
  if (showPlus && isPos) return `+$${formattedNum}`;
  return `$${formattedNum}`;
};

export const formatPct = (
  val: number | undefined | null,
  showPlus = true,
  decimals = 1
): string => {
  if (typeof val !== 'number' || isNaN(val)) {
    const zeros = decimals > 0 ? `,${'0'.repeat(decimals)}` : '';
    return `0${zeros}%`;
  }

  const isNeg = val < -0.00001;
  const isPos = val > 0.00001;
  const absVal = Math.abs(val);

  const formattedNum = absVal.toLocaleString('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

  if (isNeg) return `-${formattedNum}%`;
  if (showPlus && isPos) return `+${formattedNum}%`;
  return `${formattedNum}%`;
};

export const formatNumber = (
  val: number | undefined | null,
  decimals = 2
): string => {
  if (typeof val !== 'number' || isNaN(val)) {
    const zeros = decimals > 0 ? `,${'0'.repeat(decimals)}` : '';
    return `0${zeros}`;
  }
  return val.toLocaleString('es-AR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
};

export const formatQuantity = (val: number | undefined | null, maxDecimals = 4): string => {
  if (typeof val !== 'number' || isNaN(val)) return '0';
  return val.toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  });
};
