/**
 * Utilitários de precisão financeira usando aritmética inteira em centavos.
 * Evita erros de arredondamento binário IEEE 754 em cálculos monetários.
 */

const MAX_VALOR_SEGURO = Number.MAX_SAFE_INTEGER / 100;

export function paraCentavos(valor: number): number {
  if (!Number.isFinite(valor) || Math.abs(valor) > MAX_VALOR_SEGURO) return 0;
  return Math.round((valor + Math.sign(valor) * Number.EPSILON) * 100);
}

export function deCentavos(centavos: number): number {
  if (!Number.isFinite(centavos)) return 0;
  return Math.round(centavos) / 100;
}

export function arredondarMoeda(valor: number): number {
  return deCentavos(paraCentavos(valor));
}

export function somarCentavos(valores: number[]): number {
  return valores.reduce((acc, val) => acc + paraCentavos(Number(val) || 0), 0);
}

export function somarValores(valores: number[]): number {
  return deCentavos(somarCentavos(valores));
}

export function subtrairValores(a: number, b: number): number {
  return deCentavos(paraCentavos(a) - paraCentavos(b));
}

export function multiplicarValor(valorUnitario: number, quantidade: number): number {
  if (!Number.isFinite(valorUnitario) || !Number.isFinite(quantidade)) return 0;
  const centavosUnit = paraCentavos(valorUnitario);
  return deCentavos(Math.round(centavosUnit * quantidade));
}

export function dividirValor(valorTotal: number, divisor: number): number {
  if (!Number.isFinite(valorTotal) || !Number.isFinite(divisor) || divisor <= 0) {
    return arredondarMoeda(valorTotal);
  }
  const centavosTotal = paraCentavos(valorTotal);
  return deCentavos(Math.round(centavosTotal / divisor));
}

export function diferencaAbsolutaEmCentavos(a: number, b: number): number {
  return Math.abs(paraCentavos(a) - paraCentavos(b));
}

export function calcularPorcentagem(parte: number, total: number, casasDecimais: number = 1): number {
  const parteCents = paraCentavos(parte);
  const totalCents = paraCentavos(total);
  if (totalCents <= 0 || parteCents <= 0) return 0;
  const fator = Math.pow(10, casasDecimais);
  return Math.round((parteCents / totalCents) * 100 * fator) / fator;
}

export function formatarBRL(valor: number): string {
  const numero = deCentavos(paraCentavos(valor));
  return numero.toLocaleString('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  });
}

export function formatarMoedaInput(valor: number): string {
  const centavos = paraCentavos(valor);
  if (centavos === 0) return '';
  return deCentavos(Math.abs(centavos)).toLocaleString('pt-BR', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function parseMoedaDigitada(texto: string): number {
  const apenasDigitos = texto.replace(/\D/g, '').slice(0, 12);
  if (!apenasDigitos) return 0;
  const centavos = parseInt(apenasDigitos, 10);
  return Number.isFinite(centavos) ? deCentavos(centavos) : 0;
}
