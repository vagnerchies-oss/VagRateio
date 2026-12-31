import {
  Adiantamento,
  Despesa,
  Participante,
  ResumoCategoriaEvento,
  ResumoEvento,
  ResumoParticipante,
  TransferenciaAcerto,
} from '../types';
import { obterCorCategoria } from './categories';
import { calcularPorcentagem, deCentavos, paraCentavos } from './money';

/**
 * Divide um valor inteiro em centavos entre `participantesIds` garantindo soma exata.
 * Funciona tanto para valores positivos quanto negativos (ex.: descontos).
 */
export function dividirCentavosExato(
  valorCentavos: number,
  participantesIds: string[]
): Map<string, number> {
  const resultado = new Map<string, number>();
  const unicos = Array.from(new Set(participantesIds)).sort();
  if (unicos.length === 0) return resultado;

  const sinal = valorCentavos < 0 ? -1 : 1;
  const absoluto = Math.abs(Math.round(valorCentavos));
  const base = Math.floor(absoluto / unicos.length);
  const resto = absoluto % unicos.length;

  unicos.forEach((id, index) => {
    const extra = index < resto ? 1 : 0;
    resultado.set(id, sinal * (base + extra));
  });

  return resultado;
}

/**
 * Divide um valor inteiro em centavos proporcionalmente aos pesos/cotas de cada participante,
 * usando o método do maior resto (Hamilton) para garantir soma EXATA (diferença R$ 0,00).
 */
export function dividirCentavosPorPeso(
  valorCentavos: number,
  participantesIds: string[],
  pesos?: Record<string, number>
): Map<string, number> {
  const unicos = Array.from(new Set(participantesIds)).sort();
  if (unicos.length === 0) return new Map();
  if (!pesos) return dividirCentavosExato(valorCentavos, unicos);

  const entradas = unicos
    .map((id) => {
      const bruto = Object.hasOwn(pesos, id) ? Number(pesos[id]) : 0;
      const peso = Number.isFinite(bruto) && bruto > 0 ? bruto : 0;
      return { id, peso };
    })
    .filter((e) => e.peso > 0);

  if (entradas.length === 0) {
    return dividirCentavosExato(valorCentavos, unicos);
  }

  const todosIguais = entradas.every((e) => e.peso === entradas[0].peso);
  if (todosIguais) {
    return dividirCentavosExato(
      valorCentavos,
      entradas.map((e) => e.id)
    );
  }

  const sinal = valorCentavos < 0 ? -1 : 1;
  const absoluto = Math.abs(Math.round(valorCentavos));

  // Evita overflow em float64 quando absoluto * peso > Number.MAX_SAFE_INTEGER
  const escalaPeso = 1_000_000;
  const pesosInt = entradas.map((e) => BigInt(Math.max(1, Math.round(e.peso * escalaPeso))));
  const somaPesosInt = pesosInt.reduce((acc, p) => acc + p, 0n);
  const absBig = BigInt(absoluto);

  const parciais = entradas.map((e, idx) => {
    const numerador = absBig * pesosInt[idx];
    const inteiro = Number(numerador / somaPesosInt);
    const resto = Number(numerador % somaPesosInt) / Number(somaPesosInt);
    return { id: e.id, inteiro, resto };
  });

  const somaInteiros = parciais.reduce((acc, p) => acc + p.inteiro, 0);
  const faltam = absoluto - somaInteiros;

  parciais.sort((a, b) => b.resto - a.resto || a.id.localeCompare(b.id));

  const resultado = new Map<string, number>();
  parciais.forEach((p, idx) => {
    const extra = idx < faltam ? 1 : 0;
    resultado.set(p.id, sinal * (p.inteiro + extra));
  });

  return resultado;
}

/**
 * Agrupa itens com o mesmo rateio igualitário (sem pesos customizados) antes de dividir,
 * evitando acúmulo de centavos de resto nas mesmas pessoas em cupons com muitos itens.
 * Itens com pesos proporcionais são divididos individualmente pelo método de Hamilton.
 */
function acumularCotasItens(
  itens: Despesa['itens'],
  mapaValidos: Set<string>,
  todosIds: string[],
  destino: Map<string, number>,
  gruposIguaisExterno?: Map<string, { ids: string[]; totalCentavos: number }>
): void {
  const gruposIguais =
    gruposIguaisExterno ?? new Map<string, { ids: string[]; totalCentavos: number }>();

  for (const item of itens) {
    const itemCentavos = paraCentavos(item.valor_total);
    const validos = item.participantes_ids.filter((id) => mapaValidos.has(id));
    const alvoIds = Array.from(new Set(validos.length > 0 ? validos : todosIds)).sort();
    if (alvoIds.length === 0) continue;

    if (!item.pesos) {
      const chave = alvoIds.join('|');
      const atual = gruposIguais.get(chave);
      if (atual) {
        atual.totalCentavos += itemCentavos;
      } else {
        gruposIguais.set(chave, { ids: alvoIds, totalCentavos: itemCentavos });
      }
      continue;
    }

    const divisao = dividirCentavosPorPeso(itemCentavos, alvoIds, item.pesos);
    for (const [pid, parteCents] of divisao.entries()) {
      destino.set(pid, (destino.get(pid) ?? 0) + parteCents);
    }
  }

  if (!gruposIguaisExterno) {
    for (const grupo of gruposIguais.values()) {
      const divisao = dividirCentavosExato(grupo.totalCentavos, grupo.ids);
      for (const [pid, parteCents] of divisao.entries()) {
        destino.set(pid, (destino.get(pid) ?? 0) + parteCents);
      }
    }
  }
}

/**
 * Calcula a cota exata em centavos de cada participante que entra no rateio de uma despesa.
 */
export function calcularCotasDespesa(
  despesa: Despesa,
  participantes: Participante[]
): Map<string, number> {
  const resultado = new Map<string, number>();
  const mapaValidos = new Set(participantes.map((p) => p.id));
  const todosIds = participantes.map((p) => p.id);
  acumularCotasItens(despesa.itens, mapaValidos, todosIds, resultado);
  return resultado;
}

/**
 * Calcula o resumo completo do evento em inteiros de centavos:
 * - Total geral e por categoria
 * - Cota, despesas pagas, adiantamentos enviados/recebidos e saldo líquido por pessoa
 * - Algoritmo guloso de acerto mínimo de contas
 */
export function calcularResumoEvento(
  participantes: Participante[],
  despesas: Despesa[],
  adiantamentos: Adiantamento[]
): ResumoEvento {
  const mapaParticipantes = new Map<string, Participante>();
  const cotaMap = new Map<string, number>();
  const cotaPendenteMap = new Map<string, number>();
  const pagosMap = new Map<string, number>();
  const envMap = new Map<string, number>();
  const prevEnvMap = new Map<string, number>();
  const recMap = new Map<string, number>();

  const participantesUnicos: Participante[] = [];
  for (const p of participantes) {
    if (mapaParticipantes.has(p.id)) continue;
    mapaParticipantes.set(p.id, p);
    participantesUnicos.push(p);
    cotaMap.set(p.id, 0);
    cotaPendenteMap.set(p.id, 0);
    pagosMap.set(p.id, 0);
    envMap.set(p.id, 0);
    prevEnvMap.set(p.id, 0);
    recMap.set(p.id, 0);
  }

  let totalCentavos = 0;
  let totalPendenteCentavos = 0;
  let totalItens = 0;
  const catTotais = new Map<string, { valor: number; qtd: number }>();
  const mapaValidosIds = new Set(participantesUnicos.map((p) => p.id));
  const todosIdsUnicos = participantesUnicos.map((p) => p.id);
  const gruposIguaisPagas = new Map<string, { ids: string[]; totalCentavos: number }>();

  // Soma dos adiantamentos confirmados já vinculados a cada despesa pendente, por participante (origem)
  const pagoParcialPorDespesaPessoa = new Map<string, number>();
  for (const ad of adiantamentos) {
    if (ad.status === 'previsto') continue;
    if (!ad.despesa_id) continue;
    if (!mapaParticipantes.has(ad.origem_id)) continue;
    const valorCents = paraCentavos(ad.valor);
    if (valorCents <= 0) continue;
    const chave = `${ad.despesa_id}::${ad.origem_id}`;
    pagoParcialPorDespesaPessoa.set(
      chave,
      (pagoParcialPorDespesaPessoa.get(chave) ?? 0) + valorCents
    );
  }

  for (const despesa of despesas) {
    const ehPendente = despesa.status === 'pendente';
    let despesaCentavos = 0;
    const cotaPendDespesa = new Map<string, number>();

    for (const item of despesa.itens) {
      const itemCentavos = paraCentavos(item.valor_total);
      despesaCentavos += itemCentavos;

      if (ehPendente) continue;

      totalItens += 1;

      const catNome = item.categoria?.trim() || 'Outros';
      const atualCat = catTotais.get(catNome) ?? { valor: 0, qtd: 0 };
      catTotais.set(catNome, {
        valor: atualCat.valor + itemCentavos,
        qtd: atualCat.qtd + 1,
      });
    }

    if (ehPendente) {
      acumularCotasItens(despesa.itens, mapaValidosIds, todosIdsUnicos, cotaPendDespesa);

      const parciais = despesa.pagamentos_parciais ?? [];
      // 1) Separa pagamentos individuais feitos diretamente ao fornecedor (quitando_participante_id)
      //    dos pagamentos parciais gerais do caixa (ex.: R$ 400 pagos por Marcio Lanes).
      let somaDiretosCents = 0;
      let somaGeraisCents = 0;
      const cotaRestanteDespesa = new Map<string, number>(cotaPendDespesa);

      for (const pp of parciais) {
        const ppCents = paraCentavos(pp.valor);
        if (ppCents <= 0) continue;

        if (pp.quitando_participante_id && cotaRestanteDespesa.has(pp.quitando_participante_id)) {
          const alvo = pp.quitando_participante_id;
          const faltaAlvo = cotaRestanteDespesa.get(alvo) ?? 0;
          const aplicado = Math.min(ppCents, faltaAlvo);
          if (aplicado > 0) {
            somaDiretosCents += aplicado;
            cotaMap.set(alvo, (cotaMap.get(alvo) ?? 0) + aplicado);
            cotaRestanteDespesa.set(alvo, faltaAlvo - aplicado);
            if (mapaParticipantes.has(pp.pagador_id)) {
              pagosMap.set(pp.pagador_id, (pagosMap.get(pp.pagador_id) ?? 0) + aplicado);
            }
          }
          continue;
        }

        somaGeraisCents += ppCents;
        if (mapaParticipantes.has(pp.pagador_id)) {
          pagosMap.set(pp.pagador_id, (pagosMap.get(pp.pagador_id) ?? 0) + ppCents);
        }
      }

      const restanteAposDiretosCents = Math.max(0, despesaCentavos - somaDiretosCents);
      const geralEfetivoCents = Math.min(somaGeraisCents, restanteAposDiretosCents);
      const efetivoPagoCents = somaDiretosCents + geralEfetivoCents;
      const restanteDespesaCents = Math.max(0, despesaCentavos - efetivoPagoCents);

      if (efetivoPagoCents > 0 && despesaCentavos > 0) {
        totalCentavos += efetivoPagoCents;
        totalPendenteCentavos += restanteDespesaCents;

        // 2) Distribui os pagamentos parciais gerais proporcionalmente às cotas ainda não quitadas
        const pesosCota: Record<string, number> = {};
        const idsCota: string[] = [];
        for (const [pid, faltaCents] of cotaRestanteDespesa.entries()) {
          if (faltaCents > 0) {
            pesosCota[pid] = faltaCents;
            idsCota.push(pid);
          }
        }
        const divisaoGeral =
          geralEfetivoCents > 0 && idsCota.length > 0
            ? dividirCentavosPorPeso(geralEfetivoCents, idsCota, pesosCota)
            : new Map<string, number>();

        for (const [pid, parteCents] of cotaPendDespesa.entries()) {
          const faltaAposDireto = cotaRestanteDespesa.get(pid) ?? 0;
          const parteGeral = divisaoGeral.get(pid) ?? 0;
          if (parteGeral > 0) {
            cotaMap.set(pid, (cotaMap.get(pid) ?? 0) + parteGeral);
          }

          const parteRestante = Math.max(0, faltaAposDireto - parteGeral);
          const pagoParcial = pagoParcialPorDespesaPessoa.get(`${despesa.id}::${pid}`) ?? 0;
          const sobraNaoCoberta = Math.max(0, parteCents - pagoParcial);
          const pendenteLiquido = Math.min(parteRestante, sobraNaoCoberta);
          cotaPendenteMap.set(pid, (cotaPendenteMap.get(pid) ?? 0) + pendenteLiquido);
        }
      } else {
        totalPendenteCentavos += despesaCentavos;
        // Abate do "previsto" individual o que a pessoa já pagou vinculado a esta despesa
        for (const [pid, parteCents] of cotaPendDespesa.entries()) {
          const pagoParcial = pagoParcialPorDespesaPessoa.get(`${despesa.id}::${pid}`) ?? 0;
          const restante = Math.max(0, parteCents - pagoParcial);
          cotaPendenteMap.set(pid, (cotaPendenteMap.get(pid) ?? 0) + restante);
        }
      }
      continue;
    }

    acumularCotasItens(
      despesa.itens,
      mapaValidosIds,
      todosIdsUnicos,
      cotaMap,
      gruposIguaisPagas
    );
    totalCentavos += despesaCentavos;

    if (mapaParticipantes.has(despesa.pagador_id)) {
      pagosMap.set(
        despesa.pagador_id,
        (pagosMap.get(despesa.pagador_id) ?? 0) + despesaCentavos
      );
    }
  }

  // Divide uma única vez cada grupo de itens com o mesmo rateio igualitário,
  // mantendo a diferença máxima entre participantes em no máximo R$ 0,01.
  for (const grupo of gruposIguaisPagas.values()) {
    const divisao = dividirCentavosExato(grupo.totalCentavos, grupo.ids);
    for (const [pid, parteCents] of divisao.entries()) {
      cotaMap.set(pid, (cotaMap.get(pid) ?? 0) + parteCents);
    }
  }

  let totalAdiantamentosCentavos = 0;
  let totalAdiantamentosPrevistosCentavos = 0;
  for (const ad of adiantamentos) {
    if (!mapaParticipantes.has(ad.origem_id) || !mapaParticipantes.has(ad.destino_id)) continue;
    const valorCents = paraCentavos(ad.valor);
    if (valorCents <= 0) continue;

    if (ad.status === 'previsto') {
      totalAdiantamentosPrevistosCentavos += valorCents;
      prevEnvMap.set(ad.origem_id, (prevEnvMap.get(ad.origem_id) ?? 0) + valorCents);
      continue;
    }

    totalAdiantamentosCentavos += valorCents;
    envMap.set(ad.origem_id, (envMap.get(ad.origem_id) ?? 0) + valorCents);
    recMap.set(ad.destino_id, (recMap.get(ad.destino_id) ?? 0) + valorCents);
  }

  // Aplica cotas fixas (Opção A: soma fixa para quem contribui com valor fixo e abate
  // exatamente o mesmo montante dos demais participantes, mantendo somaSaldos === 0).
  const cotaFixaMap = new Map<string, number>();
  const abatimentoMap = new Map<string, number>();
  const regularesIds = participantesUnicos
    .filter((p) => !(p.cota_fixa && paraCentavos(p.cota_fixa) > 0))
    .map((p) => p.id);

  if (regularesIds.length > 0) {
    let somaFixasCents = 0;
    for (const p of participantesUnicos) {
      const fixaCents = p.cota_fixa ? paraCentavos(p.cota_fixa) : 0;
      if (fixaCents > 0) {
        cotaFixaMap.set(p.id, fixaCents);
        cotaMap.set(p.id, (cotaMap.get(p.id) ?? 0) + fixaCents);
        somaFixasCents += fixaCents;
      }
    }
    if (somaFixasCents > 0) {
      const descontos = dividirCentavosExato(-somaFixasCents, regularesIds);
      for (const [pid, descCents] of descontos.entries()) {
        abatimentoMap.set(pid, descCents);
        cotaMap.set(pid, (cotaMap.get(pid) ?? 0) + descCents);
      }
    }
  }

  const porParticipante: ResumoParticipante[] = participantesUnicos.map((p) => {
    const cotaCents = cotaMap.get(p.id) ?? 0;
    const cotaFixaCents = cotaFixaMap.get(p.id) ?? 0;
    const abatCents = abatimentoMap.get(p.id) ?? 0;
    const cotaPendenteCents = cotaPendenteMap.get(p.id) ?? 0;
    const pagosCents = pagosMap.get(p.id) ?? 0;
    const envCents = envMap.get(p.id) ?? 0;
    const prevEnvCents = prevEnvMap.get(p.id) ?? 0;
    const recCents = recMap.get(p.id) ?? 0;
    const saldoCents = pagosCents + envCents - (cotaCents + recCents);

    return {
      participante: p,
      cota_centavos: cotaCents,
      cota: deCentavos(cotaCents),
      cota_fixa_centavos: cotaFixaCents,
      cota_fixa: deCentavos(cotaFixaCents),
      abatimento_cota_fixa_centavos: abatCents,
      abatimento_cota_fixa: deCentavos(abatCents),
      cota_pendente_centavos: cotaPendenteCents,
      cota_pendente: deCentavos(cotaPendenteCents),
      despesas_pagas_centavos: pagosCents,
      despesas_pagas: deCentavos(pagosCents),
      adiantamentos_enviados_centavos: envCents,
      adiantamentos_enviados: deCentavos(envCents),
      adiantamentos_previstos_centavos: prevEnvCents,
      adiantamentos_previstos: deCentavos(prevEnvCents),
      adiantamentos_recebidos_centavos: recCents,
      adiantamentos_recebidos: deCentavos(recCents),
      saldo_centavos: saldoCents,
      saldo: deCentavos(saldoCents),
    };
  });

  const somaSaldos = porParticipante.reduce((acc, r) => acc + r.saldo_centavos, 0);
  const invarianteOk = somaSaldos === 0;

  const porCategoria: ResumoCategoriaEvento[] = Array.from(catTotais.entries())
    .map(([categoria, info]) => ({
      categoria,
      valor_centavos: info.valor,
      valor: deCentavos(info.valor),
      quantidade_itens: info.qtd,
      porcentagem: calcularPorcentagem(deCentavos(info.valor), deCentavos(totalCentavos)),
      cor: obterCorCategoria(categoria),
    }))
    .sort((a, b) => b.valor_centavos - a.valor_centavos);

  const acertoMinimo = calcularAcertoMinimo(porParticipante);

  const mediaPorPessoa =
    participantesUnicos.length > 0
      ? deCentavos(Math.round(totalCentavos / participantesUnicos.length))
      : 0;

  const totalPrevistoCentavos = totalCentavos + totalPendenteCentavos;

  return {
    total_centavos: totalCentavos,
    total: deCentavos(totalCentavos),
    total_pendente_centavos: totalPendenteCentavos,
    total_pendente: deCentavos(totalPendenteCentavos),
    total_previsto_centavos: totalPrevistoCentavos,
    total_previsto: deCentavos(totalPrevistoCentavos),
    media_por_pessoa: mediaPorPessoa,
    total_itens: totalItens,
    total_adiantamentos_centavos: totalAdiantamentosCentavos,
    total_adiantamentos: deCentavos(totalAdiantamentosCentavos),
    total_adiantamentos_previstos_centavos: totalAdiantamentosPrevistosCentavos,
    total_adiantamentos_previstos: deCentavos(totalAdiantamentosPrevistosCentavos),
    por_participante: porParticipante,
    por_categoria: porCategoria,
    acerto_minimo: acertoMinimo,
    invariante_ok: invarianteOk,
  };
}

/**
 * Algoritmo guloso que casa maiores devedores com maiores credores em centavos.
 */
export function calcularAcertoMinimo(
  resumos: ResumoParticipante[]
): TransferenciaAcerto[] {
  const credores = resumos
    .filter((r) => r.saldo_centavos > 0)
    .map((r) => ({ participante: r.participante, saldo: r.saldo_centavos }))
    .sort((a, b) => b.saldo - a.saldo || a.participante.nome.localeCompare(b.participante.nome));

  const devedores = resumos
    .filter((r) => r.saldo_centavos < 0)
    .map((r) => ({ participante: r.participante, saldo: -r.saldo_centavos }))
    .sort((a, b) => b.saldo - a.saldo || a.participante.nome.localeCompare(b.participante.nome));

  const transferencias: TransferenciaAcerto[] = [];
  let i = 0;
  let j = 0;

  while (i < devedores.length && j < credores.length) {
    const dev = devedores[i];
    const cred = credores[j];
    const valor = Math.min(dev.saldo, cred.saldo);

    if (valor > 0) {
      transferencias.push({
        de: dev.participante,
        para: cred.participante,
        valor_centavos: valor,
        valor: deCentavos(valor),
      });
    }

    dev.saldo -= valor;
    cred.saldo -= valor;

    if (dev.saldo === 0) i++;
    if (cred.saldo === 0) j++;
  }

  return transferencias;
}
