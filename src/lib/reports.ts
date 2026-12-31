import type {
  Adiantamento,
  Despesa,
  Evento,
  Participante,
  ResumoEvento,
  ResumoParticipante,
  StatusAdiantamento,
  StatusDespesa,
} from '../types';
import { obterCorCategoria } from './categories';
import { formatarDataBR, formatarPeriodoEvento } from './date';
import { calcularPorcentagem, deCentavos, formatarBRL, paraCentavos } from './money';
import { calcularCotasDespesa, dividirCentavosPorPeso } from './split';

export interface ItemRelatorioCategoria {
  id: string;
  despesa_id: string;
  descricao: string;
  estabelecimento: string;
  data_despesa: string;
  pagador_nome: string;
  status: StatusDespesa;
  quantidade: number;
  unidade: string;
  valor_centavos: number;
  valor: number;
  participantes_nomes: string[];
}

export interface GrupoCategoriaRelatorio {
  categoria: string;
  cor: string;
  valor_centavos: number;
  valor: number;
  quantidade_itens: number;
  porcentagem: number;
  itens: ItemRelatorioCategoria[];
}

export interface RelatorioCategorias {
  total_centavos: number;
  total: number;
  total_itens: number;
  grupos: GrupoCategoriaRelatorio[];
}

export function agruparItensPorCategoria(
  despesas: Despesa[],
  participantes: Participante[],
  opcoes?: { status?: 'todas' | 'pagas' | 'pendentes' }
): RelatorioCategorias {
  const filtroStatus = opcoes?.status ?? 'todas';
  const mapaNome = new Map(participantes.map((p) => [p.id, p.nome]));
  const mapaGrupos = new Map<
    string,
    { valor_centavos: number; itens: ItemRelatorioCategoria[] }
  >();

  let totalCentavos = 0;
  let totalItens = 0;

  for (const despesa of despesas) {
    const status: StatusDespesa = despesa.status === 'pendente' ? 'pendente' : 'paga';
    if (filtroStatus === 'pagas' && status === 'pendente') continue;
    if (filtroStatus === 'pendentes' && status !== 'pendente') continue;

    const pagadorNome = despesa.pagador_id
      ? mapaNome.get(despesa.pagador_id) ?? 'Desconhecido'
      : 'A definir';

    for (const item of despesa.itens) {
      const cat = item.categoria?.trim() || 'Outros';
      const itemCentavos = paraCentavos(item.valor_total);
      totalCentavos += itemCentavos;
      totalItens += 1;

      const grupo = mapaGrupos.get(cat) ?? { valor_centavos: 0, itens: [] };
      grupo.valor_centavos += itemCentavos;
      grupo.itens.push({
        id: item.id,
        despesa_id: despesa.id,
        descricao: item.descricao,
        estabelecimento: despesa.estabelecimento,
        data_despesa: despesa.data_despesa,
        pagador_nome: pagadorNome,
        status,
        quantidade: item.quantidade,
        unidade: item.unidade,
        valor_centavos: itemCentavos,
        valor: deCentavos(itemCentavos),
        participantes_nomes: item.participantes_ids.map((id) => mapaNome.get(id) ?? '?'),
      });
      mapaGrupos.set(cat, grupo);
    }
  }

  const total = deCentavos(totalCentavos);
  const grupos: GrupoCategoriaRelatorio[] = Array.from(mapaGrupos.entries())
    .map(([categoria, info]) => ({
      categoria,
      cor: obterCorCategoria(categoria),
      valor_centavos: info.valor_centavos,
      valor: deCentavos(info.valor_centavos),
      quantidade_itens: info.itens.length,
      porcentagem: calcularPorcentagem(deCentavos(info.valor_centavos), total),
      itens: info.itens.sort(
        (a, b) =>
          b.data_despesa.localeCompare(a.data_despesa) ||
          b.valor_centavos - a.valor_centavos
      ),
    }))
    .sort((a, b) => b.valor_centavos - a.valor_centavos);

  return {
    total_centavos: totalCentavos,
    total,
    total_itens: totalItens,
    grupos,
  };
}

export interface ItemRateadoPessoa {
  id: string;
  descricao: string;
  estabelecimento: string;
  data_despesa: string;
  categoria: string;
  status: StatusDespesa;
  valor_item: number;
  dividido_entre_qtd: number;
  minha_parte_centavos: number;
  minha_parte: number;
}

export interface AdiantamentoRelatorio {
  id: string;
  data: string;
  origem_id: string;
  origem_nome: string;
  destino_id: string;
  destino_nome: string;
  valor_centavos: number;
  valor: number;
  forma_pagamento: string;
  status: StatusAdiantamento;
  observacoes?: string;
  despesa_id?: string;
  despesa_nome?: string;
}

export interface ResumoPessoaAdiantamento {
  participante: Participante;
  enviado_centavos: number;
  enviado: number;
  previsto_envio_centavos: number;
  previsto_envio: number;
  recebido_centavos: number;
  recebido: number;
  liquido_centavos: number;
  liquido: number;
}

export interface RelatorioAdiantamentos {
  total_centavos: number;
  total: number;
  total_previsto_centavos: number;
  total_previsto: number;
  total_gerais_centavos: number;
  total_gerais: number;
  total_parciais_centavos: number;
  total_parciais: number;
  lista: AdiantamentoRelatorio[];
  gerais: AdiantamentoRelatorio[];
  parciais_despesas: AdiantamentoRelatorio[];
  por_pessoa: ResumoPessoaAdiantamento[];
}

export function montarRelatorioAdiantamentos(
  participantes: Participante[],
  adiantamentos: Adiantamento[],
  despesas: Despesa[] = []
): RelatorioAdiantamentos {
  const mapaNome = new Map(participantes.map((p) => [p.id, p.nome]));
  const mapaDespesaNome = new Map(despesas.map((d) => [d.id, d.estabelecimento]));
  const envMap = new Map<string, number>();
  const prevEnvMap = new Map<string, number>();
  const recMap = new Map<string, number>();

  for (const p of participantes) {
    envMap.set(p.id, 0);
    prevEnvMap.set(p.id, 0);
    recMap.set(p.id, 0);
  }

  let totalCentavos = 0;
  let totalPrevistoCentavos = 0;
  const lista: AdiantamentoRelatorio[] = adiantamentos
    .filter((a) => paraCentavos(a.valor) > 0 && envMap.has(a.origem_id) && recMap.has(a.destino_id))
    .map((a) => {
      const valorCents = paraCentavos(a.valor);
      const status: StatusAdiantamento = a.status === 'previsto' ? 'previsto' : 'confirmado';
      if (status === 'previsto') {
        totalPrevistoCentavos += valorCents;
        if (prevEnvMap.has(a.origem_id)) {
          prevEnvMap.set(a.origem_id, (prevEnvMap.get(a.origem_id) ?? 0) + valorCents);
        }
      } else {
        totalCentavos += valorCents;
        if (envMap.has(a.origem_id)) {
          envMap.set(a.origem_id, (envMap.get(a.origem_id) ?? 0) + valorCents);
        }
        if (recMap.has(a.destino_id)) {
          recMap.set(a.destino_id, (recMap.get(a.destino_id) ?? 0) + valorCents);
        }
      }
      const despesaNome = a.despesa_id ? mapaDespesaNome.get(a.despesa_id) : undefined;
      return {
        id: a.id,
        data: a.data,
        origem_id: a.origem_id,
        origem_nome: mapaNome.get(a.origem_id) ?? '?',
        destino_id: a.destino_id,
        destino_nome: mapaNome.get(a.destino_id) ?? '?',
        valor_centavos: valorCents,
        valor: deCentavos(valorCents),
        forma_pagamento: a.forma_pagamento,
        status,
        observacoes: a.observacoes?.trim() || (despesaNome ? `Ref.: ${despesaNome}` : undefined),
        despesa_id: a.despesa_id,
        despesa_nome: despesaNome,
      };
    })
    .sort((a, b) => {
      const obsA = (a.observacoes ?? '').trim();
      const obsB = (b.observacoes ?? '').trim();
      if (obsA && !obsB) return -1;
      if (!obsA && obsB) return 1;
      const cmpObs = obsA.localeCompare(obsB, 'pt-BR', { sensitivity: 'base' });
      if (cmpObs !== 0) return cmpObs;
      const cmpData = b.data.localeCompare(a.data);
      if (cmpData !== 0) return cmpData;
      return a.origem_nome.localeCompare(b.origem_nome, 'pt-BR', { sensitivity: 'base' });
    });

  const porPessoa: ResumoPessoaAdiantamento[] = participantes.map((p) => {
    const env = envMap.get(p.id) ?? 0;
    const prevEnv = prevEnvMap.get(p.id) ?? 0;
    const rec = recMap.get(p.id) ?? 0;
    const liq = env - rec;
    return {
      participante: p,
      enviado_centavos: env,
      enviado: deCentavos(env),
      previsto_envio_centavos: prevEnv,
      previsto_envio: deCentavos(prevEnv),
      recebido_centavos: rec,
      recebido: deCentavos(rec),
      liquido_centavos: liq,
      liquido: deCentavos(liq),
    };
  });

  const gerais = lista.filter((a) => !a.despesa_id);
  const parciaisDespesas = lista.filter((a) => Boolean(a.despesa_id));
  const totalGeraisCentavos = gerais
    .filter((a) => a.status !== 'previsto')
    .reduce((acc, a) => acc + a.valor_centavos, 0);
  const totalParciaisCentavos = parciaisDespesas
    .filter((a) => a.status !== 'previsto')
    .reduce((acc, a) => acc + a.valor_centavos, 0);

  return {
    total_centavos: totalCentavos,
    total: deCentavos(totalCentavos),
    total_previsto_centavos: totalPrevistoCentavos,
    total_previsto: deCentavos(totalPrevistoCentavos),
    total_gerais_centavos: totalGeraisCentavos,
    total_gerais: deCentavos(totalGeraisCentavos),
    total_parciais_centavos: totalParciaisCentavos,
    total_parciais: deCentavos(totalParciaisCentavos),
    lista,
    gerais,
    parciais_despesas: parciaisDespesas,
    por_pessoa: porPessoa,
  };
}

export interface RelatorioPessoaDetalhado {
  resumo: ResumoParticipante;
  despesas_pagas: Despesa[];
  despesas_pendentes_resp: Despesa[];
  itens_rateados: ItemRateadoPessoa[];
  adiantamentos_enviados: AdiantamentoRelatorio[];
  adiantamentos_recebidos: AdiantamentoRelatorio[];
}

export function montarRelatorioPorPessoa(
  participantes: Participante[],
  despesas: Despesa[],
  adiantamentos: Adiantamento[],
  resumo: ResumoEvento
): RelatorioPessoaDetalhado[] {
  const todosIds = participantes.map((p) => p.id);
  const relAd = montarRelatorioAdiantamentos(participantes, adiantamentos, despesas);
  const mapaValidIds = new Set(todosIds);

  return resumo.por_participante.map((rp) => {
    const pid = rp.participante.id;
    const despesasPagas = despesas.filter(
      (d) => d.status !== 'pendente' && d.pagador_id === pid
    );
    const despesasPendentesResp = despesas.filter(
      (d) => d.status === 'pendente' && d.pagador_id === pid
    );

    const itensRateados: ItemRateadoPessoa[] = [];
    for (const d of despesas) {
      const status: StatusDespesa = d.status === 'pendente' ? 'pendente' : 'paga';
      for (const item of d.itens) {
        const validos = item.participantes_ids.filter((id) => mapaValidIds.has(id));
        const alvoIds = validos.length > 0 ? validos : todosIds;
        if (!alvoIds.includes(pid)) continue;
        const divisao = dividirCentavosPorPeso(paraCentavos(item.valor_total), alvoIds, item.pesos);
        const minhaParteCents = divisao.get(pid) ?? 0;
        itensRateados.push({
          id: `${d.id}-${item.id}`,
          descricao: item.descricao,
          estabelecimento: d.estabelecimento,
          data_despesa: d.data_despesa,
          categoria: item.categoria,
          status,
          valor_item: item.valor_total,
          dividido_entre_qtd: alvoIds.length,
          minha_parte_centavos: minhaParteCents,
          minha_parte: deCentavos(minhaParteCents),
        });
      }
    }

    itensRateados.sort(
      (a, b) =>
        b.data_despesa.localeCompare(a.data_despesa) ||
        a.status.localeCompare(b.status)
    );

    return {
      resumo: rp,
      despesas_pagas: despesasPagas,
      despesas_pendentes_resp: despesasPendentesResp,
      itens_rateados: itensRateados,
      adiantamentos_enviados: relAd.lista.filter((a) => a.origem_id === pid),
      adiantamentos_recebidos: relAd.lista.filter((a) => a.destino_id === pid),
    };
  });
}

export interface RelatorioPendentes {
  total_centavos: number;
  total: number;
  com_responsavel: Despesa[];
  sem_responsavel: Despesa[];
}

export function montarRelatorioPendentes(despesas: Despesa[]): RelatorioPendentes {
  const pendentes = despesas.filter((d) => d.status === 'pendente');
  const totalCentavos = pendentes.reduce(
    (acc, d) => acc + paraCentavos(d.valor_total),
    0
  );
  return {
    total_centavos: totalCentavos,
    total: deCentavos(totalCentavos),
    com_responsavel: pendentes.filter((d) => Boolean(d.pagador_id)),
    sem_responsavel: pendentes.filter((d) => !d.pagador_id),
  };
}

export interface DetalhePessoaDespesaPendente {
  participante_id: string;
  nome: string;
  cota_centavos: number;
  cota: number;
  pago_centavos: number;
  pago: number;
  falta_centavos: number;
  falta: number;
  quitado: boolean;
  destino_nome?: string;
}

export interface DetalheDespesaPendente {
  despesa: Despesa;
  responsavel_nome: string;
  total_centavos: number;
  total: number;
  recebido_centavos: number;
  recebido: number;
  falta_centavos: number;
  falta: number;
  qtd_pagos: number;
  qtd_total: number;
  pessoas: DetalhePessoaDespesaPendente[];
}

export function montarDetalheDespesasPendentes(
  despesas: Despesa[],
  participantes: Participante[],
  adiantamentos: Adiantamento[]
): DetalheDespesaPendente[] {
  const mapaNome = new Map(participantes.map((p) => [p.id, p.nome]));

  return despesas
    .filter((d) => d.status === 'pendente')
    .map((despesa) => {
      const cotas = calcularCotasDespesa(despesa, participantes);
      const adsVinculados = adiantamentos.filter(
        (a) => a.despesa_id === despesa.id && a.status !== 'previsto'
      );
      const diretosFornecedor = (despesa.pagamentos_parciais ?? []).filter((pp) =>
        Boolean(pp.quitando_participante_id)
      );

      let totalCents = 0;
      let recebidoCents = 0;
      let qtdPagos = 0;

      const pessoas: DetalhePessoaDespesaPendente[] = Array.from(cotas.entries())
        .map(([pid, cotaCents]) => {
          const adsPessoa = adsVinculados.filter((a) => a.origem_id === pid);
          const diretosPessoa = diretosFornecedor.filter(
            (pp) => pp.quitando_participante_id === pid
          );
          const pagoCents =
            adsPessoa.reduce((acc, a) => acc + Math.max(0, paraCentavos(a.valor)), 0) +
            diretosPessoa.reduce((acc, pp) => acc + Math.max(0, paraCentavos(pp.valor)), 0);
          const faltaCents = Math.max(0, cotaCents - pagoCents);
          const quitado = faltaCents === 0;
          if (quitado) qtdPagos += 1;
          totalCents += cotaCents;
          recebidoCents += Math.min(Math.max(0, cotaCents), pagoCents);
          const ultimoAd = adsPessoa[adsPessoa.length - 1];
          const destinoNome = ultimoAd
            ? mapaNome.get(ultimoAd.destino_id) ?? '?'
            : diretosPessoa.length > 0
            ? 'Fornecedor'
            : undefined;
          return {
            participante_id: pid,
            nome: mapaNome.get(pid) ?? '?',
            cota_centavos: cotaCents,
            cota: deCentavos(cotaCents),
            pago_centavos: pagoCents,
            pago: deCentavos(pagoCents),
            falta_centavos: faltaCents,
            falta: deCentavos(faltaCents),
            quitado,
            destino_nome: destinoNome,
          };
        })
        .sort((a, b) => Number(a.quitado) - Number(b.quitado) || a.nome.localeCompare(b.nome));

      return {
        despesa,
        responsavel_nome: despesa.pagador_id
          ? mapaNome.get(despesa.pagador_id) ?? 'Desconhecido'
          : 'A definir',
        total_centavos: totalCents,
        total: deCentavos(totalCents),
        recebido_centavos: recebidoCents,
        recebido: deCentavos(recebidoCents),
        falta_centavos: Math.max(0, totalCents - recebidoCents),
        falta: deCentavos(Math.max(0, totalCents - recebidoCents)),
        qtd_pagos: qtdPagos,
        qtd_total: pessoas.length,
        pessoas,
      };
    });
}

export function gerarTextoWhatsAppPendentes(
  evento: Evento,
  participantes: Participante[],
  relatorio: RelatorioPendentes
): string {
  const mapaNome = new Map(participantes.map((p) => [p.id, p.nome]));
  const linhas: string[] = [];
  linhas.push(`*${evento.nome} — Despesas Pendentes*`);
  linhas.push(`📅 ${formatarPeriodoEvento(evento.data_inicio, evento.data_fim)}`);
  linhas.push(`⏳ *Total pendente:* ${formatarBRL(relatorio.total)}`);
  linhas.push('');

  if (relatorio.com_responsavel.length > 0) {
    linhas.push('*Com responsável definido:*');
    for (const d of relatorio.com_responsavel) {
      const resp = mapaNome.get(d.pagador_id) ?? '?';
      linhas.push(
        `• ${d.estabelecimento} (${formatarDataBR(d.data_despesa)}): *${formatarBRL(
          d.valor_total
        )}* — Resp.: ${resp}`
      );
    }
    linhas.push('');
  }

  if (relatorio.sem_responsavel.length > 0) {
    linhas.push('*Sem pagador definido:*');
    for (const d of relatorio.sem_responsavel) {
      linhas.push(
        `• ${d.estabelecimento} (${formatarDataBR(d.data_despesa)}): *${formatarBRL(
          d.valor_total
        )}* — A definir`
      );
    }
  }

  if (
    relatorio.com_responsavel.length === 0 &&
    relatorio.sem_responsavel.length === 0
  ) {
    linhas.push('✅ Nenhuma despesa pendente.');
  }

  return linhas.join('\n');
}
