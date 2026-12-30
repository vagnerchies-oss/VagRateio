import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  Adiantamento,
  Despesa,
  Evento,
  PacoteBackupCompletoJson,
  PacoteEventoJson,
  Participante,
} from '../types';
import { limparCacheImagensPdf } from './pdf-to-image';

const DB_NAME = 'rateio-de-despesas-db';
const DB_VERSION = 1;
const KEY_GEMINI_API = 'rateio_gemini_api_key';
const KEY_EVENTO_ATIVO = 'rateio_evento_ativo_id';

interface RateioDB extends DBSchema {
  eventos: {
    key: string;
    value: Evento;
    indexes: { 'by-updated': string };
  };
  participantes: {
    key: string;
    value: Participante;
    indexes: { 'by-evento': string };
  };
  despesas: {
    key: string;
    value: Despesa;
    indexes: { 'by-evento': string };
  };
  adiantamentos: {
    key: string;
    value: Adiantamento;
    indexes: { 'by-evento': string };
  };
}

let dbPromise: Promise<IDBPDatabase<RateioDB>> | null = null;

function getDB(): Promise<IDBPDatabase<RateioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<RateioDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('eventos')) {
          const evStore = db.createObjectStore('eventos', { keyPath: 'id' });
          evStore.createIndex('by-updated', 'updated_at');
        }
        if (!db.objectStoreNames.contains('participantes')) {
          const pStore = db.createObjectStore('participantes', { keyPath: 'id' });
          pStore.createIndex('by-evento', 'evento_id');
        }
        if (!db.objectStoreNames.contains('despesas')) {
          const dStore = db.createObjectStore('despesas', { keyPath: 'id' });
          dStore.createIndex('by-evento', 'evento_id');
        }
        if (!db.objectStoreNames.contains('adiantamentos')) {
          const aStore = db.createObjectStore('adiantamentos', { keyPath: 'id' });
          aStore.createIndex('by-evento', 'evento_id');
        }
      },
    });
  }
  return dbPromise;
}

export function gerarId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

// ---------- Configurações locais (nunca exportadas junto com eventos) ----------

export function lerGeminiApiKey(): string {
  if (typeof window === 'undefined') return '';
  try {
    return sessionStorage.getItem(KEY_GEMINI_API) ?? localStorage.getItem(KEY_GEMINI_API) ?? '';
  } catch {
    return '';
  }
}

export function lerGeminiApiKeyEfetiva(chaveSalva?: string): string {
  const limpa = (chaveSalva ?? lerGeminiApiKey()).trim();
  if (limpa) return limpa;
  if (import.meta.env.DEV) {
    return (import.meta.env.VITE_GEMINI_API_KEY ?? '').trim();
  }
  return '';
}

export function usandoChaveGeminiDeAmbiente(): boolean {
  return (
    !lerGeminiApiKey().trim() &&
    import.meta.env.DEV &&
    Boolean((import.meta.env.VITE_GEMINI_API_KEY ?? '').trim())
  );
}

export function isGeminiApiKeySomenteSessao(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(KEY_GEMINI_API) !== null && localStorage.getItem(KEY_GEMINI_API) === null;
  } catch {
    return false;
  }
}

export function salvarGeminiApiKey(chave: string, somenteSessao: boolean = false): void {
  if (typeof window === 'undefined') return;
  try {
    const limpa = chave.trim();
    if (!limpa) {
      sessionStorage.removeItem(KEY_GEMINI_API);
      localStorage.removeItem(KEY_GEMINI_API);
      return;
    }
    if (somenteSessao) {
      localStorage.removeItem(KEY_GEMINI_API);
      sessionStorage.setItem(KEY_GEMINI_API, limpa);
    } else {
      sessionStorage.removeItem(KEY_GEMINI_API);
      localStorage.setItem(KEY_GEMINI_API, limpa);
    }
  } catch {
    // ignore storage errors
  }
}

export async function limparTodosDadosLocais(incluirChaveApi: boolean = true): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['eventos', 'participantes', 'despesas', 'adiantamentos'], 'readwrite');
  await tx.objectStore('eventos').clear();
  await tx.objectStore('participantes').clear();
  await tx.objectStore('despesas').clear();
  await tx.objectStore('adiantamentos').clear();
  await tx.done;

  limparCacheImagensPdf();

  if (typeof window !== 'undefined') {
    try {
      localStorage.removeItem(KEY_EVENTO_ATIVO);
      if (incluirChaveApi) {
        localStorage.removeItem(KEY_GEMINI_API);
        sessionStorage.removeItem(KEY_GEMINI_API);
      }
    } catch {
      // ignore storage errors
    }
  }
}

export function lerEventoAtivoId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return localStorage.getItem(KEY_EVENTO_ATIVO);
  } catch {
    return null;
  }
}

export function salvarEventoAtivoId(id: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (id) {
      localStorage.setItem(KEY_EVENTO_ATIVO, id);
    } else {
      localStorage.removeItem(KEY_EVENTO_ATIVO);
    }
  } catch {
    // ignore storage errors
  }
}

// ---------- Eventos ----------

export async function listarEventos(): Promise<Evento[]> {
  const db = await getDB();
  const todos = await db.getAll('eventos');
  return todos.sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
}

export async function salvarEvento(evento: Evento): Promise<void> {
  const db = await getDB();
  await db.put('eventos', evento);
}

export async function tocarEvento(eventoId: string): Promise<void> {
  const db = await getDB();
  const ev = await db.get('eventos', eventoId);
  if (ev) {
    ev.updated_at = new Date().toISOString();
    await db.put('eventos', ev);
  }
}

export async function excluirEvento(eventoId: string): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['eventos', 'participantes', 'despesas', 'adiantamentos'], 'readwrite');
  await tx.objectStore('eventos').delete(eventoId);

  for (const storeName of ['participantes', 'despesas', 'adiantamentos'] as const) {
    const store = tx.objectStore(storeName);
    const keys = await store.index('by-evento').getAllKeys(eventoId);
    for (const k of keys) {
      await store.delete(k);
    }
  }

  await tx.done;
}

// ---------- Dados por evento ----------

export async function carregarDadosEvento(eventoId: string): Promise<{
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
}> {
  const db = await getDB();
  const [participantes, despesas, adiantamentos] = await Promise.all([
    db.getAllFromIndex('participantes', 'by-evento', eventoId),
    db.getAllFromIndex('despesas', 'by-evento', eventoId),
    db.getAllFromIndex('adiantamentos', 'by-evento', eventoId),
  ]);

  participantes.sort((a, b) => (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  despesas.sort(
    (a, b) =>
      (b.data_despesa ?? '').localeCompare(a.data_despesa ?? '') ||
      (b.created_at ?? '').localeCompare(a.created_at ?? '')
  );
  adiantamentos.sort(
    (a, b) =>
      (b.data ?? '').localeCompare(a.data ?? '') ||
      (b.created_at ?? '').localeCompare(a.created_at ?? '')
  );

  return { participantes, despesas, adiantamentos };
}

export async function listarTodosDados(): Promise<{
  eventos: Evento[];
  participantes: Participante[];
  despesas: Despesa[];
  adiantamentos: Adiantamento[];
}> {
  const db = await getDB();
  const [eventos, participantes, despesas, adiantamentos] = await Promise.all([
    db.getAll('eventos'),
    db.getAll('participantes'),
    db.getAll('despesas'),
    db.getAll('adiantamentos'),
  ]);
  eventos.sort((a, b) => (b.updated_at ?? '').localeCompare(a.updated_at ?? ''));
  return { eventos, participantes, despesas, adiantamentos };
}

// ---------- Participantes ----------

export async function salvarParticipante(participante: Participante): Promise<void> {
  const db = await getDB();
  await db.put('participantes', participante);
  await tocarEvento(participante.evento_id);
}

export async function salvarParticipantes(lista: Participante[]): Promise<void> {
  if (lista.length === 0) return;
  const db = await getDB();
  const tx = db.transaction(['participantes', 'eventos'], 'readwrite');
  for (const p of lista) {
    await tx.objectStore('participantes').put(p);
  }
  const eventoId = lista[0].evento_id;
  const ev = await tx.objectStore('eventos').get(eventoId);
  if (ev) {
    ev.updated_at = new Date().toISOString();
    await tx.objectStore('eventos').put(ev);
  }
  await tx.done;
}

export async function excluirParticipante(participanteId: string, eventoId: string): Promise<void> {
  const db = await getDB();
  await db.delete('participantes', participanteId);
  await tocarEvento(eventoId);
}

// ---------- Despesas ----------

export async function salvarDespesa(despesa: Despesa): Promise<void> {
  const db = await getDB();
  await db.put('despesas', despesa);
  await tocarEvento(despesa.evento_id);
}

export async function excluirDespesa(despesaId: string, eventoId: string): Promise<void> {
  const db = await getDB();
  await db.delete('despesas', despesaId);
  await tocarEvento(eventoId);
}

// ---------- Adiantamentos ----------

export async function salvarAdiantamentos(lista: Adiantamento[]): Promise<void> {
  if (lista.length === 0) return;
  const db = await getDB();
  const tx = db.transaction('adiantamentos', 'readwrite');
  for (const ad of lista) {
    await tx.store.put(ad);
  }
  await tx.done;
  await tocarEvento(lista[0].evento_id);
}

export async function excluirAdiantamento(id: string, eventoId: string): Promise<void> {
  const db = await getDB();
  await db.delete('adiantamentos', id);
  await tocarEvento(eventoId);
}

// ---------- Importação de Pacote JSON ----------

export async function importarPacoteEvento(
  pacote: PacoteEventoJson,
  modo: 'substituir' | 'copia'
): Promise<Evento> {
  const db = await getDB();
  const agora = new Date().toISOString();

  let eventoFinal: Evento;
  let participantesFinais: Participante[];
  let despesasFinais: Despesa[];
  let adiantamentosFinais: Adiantamento[];

  if (modo === 'substituir') {
    const eventoId = pacote.evento.id;
    const pertenceAoEvento =
      pacote.participantes.every((p) => p.evento_id === eventoId) &&
      pacote.despesas.every((d) => d.evento_id === eventoId) &&
      pacote.adiantamentos.every((a) => a.evento_id === eventoId);
    if (!pertenceAoEvento) {
      throw new Error('Pacote inválido: contém registros pertencentes a outro evento.');
    }

    eventoFinal = { ...pacote.evento, updated_at: agora };
    participantesFinais = pacote.participantes;
    despesasFinais = pacote.despesas;
    adiantamentosFinais = pacote.adiantamentos;

    // Transação única atômica: checa conflitos cross-event, remove registros antigos e grava os novos
    const tx = db.transaction(['eventos', 'participantes', 'despesas', 'adiantamentos'], 'readwrite');
    void tx.done.catch(() => {});
    for (const p of participantesFinais) {
      const existente = await tx.objectStore('participantes').get(p.id);
      if (existente && existente.evento_id !== eventoId) {
        tx.abort();
        throw new Error('Conflito de identificador de participante com outro evento local.');
      }
    }
    for (const d of despesasFinais) {
      const existente = await tx.objectStore('despesas').get(d.id);
      if (existente && existente.evento_id !== eventoId) {
        tx.abort();
        throw new Error('Conflito de identificador de despesa com outro evento local.');
      }
    }
    for (const a of adiantamentosFinais) {
      const existente = await tx.objectStore('adiantamentos').get(a.id);
      if (existente && existente.evento_id !== eventoId) {
        tx.abort();
        throw new Error('Conflito de identificador de adiantamento com outro evento local.');
      }
    }

    const oldPartKeys = await tx.objectStore('participantes').index('by-evento').getAllKeys(eventoId);
    for (const k of oldPartKeys) await tx.objectStore('participantes').delete(k);
    const oldDespKeys = await tx.objectStore('despesas').index('by-evento').getAllKeys(eventoId);
    for (const k of oldDespKeys) await tx.objectStore('despesas').delete(k);
    const oldAdKeys = await tx.objectStore('adiantamentos').index('by-evento').getAllKeys(eventoId);
    for (const k of oldAdKeys) await tx.objectStore('adiantamentos').delete(k);

    await tx.objectStore('eventos').put(eventoFinal);
    for (const p of participantesFinais) await tx.objectStore('participantes').put(p);
    for (const d of despesasFinais) await tx.objectStore('despesas').put(d);
    for (const a of adiantamentosFinais) await tx.objectStore('adiantamentos').put(a);
    await tx.done;

    return eventoFinal;
  } else {
    const novoEventoId = gerarId();
    const mapaPart = new Map<string, string>();
    for (const p of pacote.participantes) {
      mapaPart.set(p.id, gerarId());
    }
    const mapaDesp = new Map<string, string>();
    for (const d of pacote.despesas) {
      mapaDesp.set(d.id, gerarId());
    }

    eventoFinal = {
      ...pacote.evento,
      id: novoEventoId,
      nome: `${pacote.evento.nome} (Cópia)`,
      created_at: agora,
      updated_at: agora,
    };

    participantesFinais = pacote.participantes.map((p) => ({
      ...p,
      id: mapaPart.get(p.id) ?? gerarId(),
      evento_id: novoEventoId,
    }));

    despesasFinais = pacote.despesas.map((d) => ({
      ...d,
      id: mapaDesp.get(d.id) ?? gerarId(),
      evento_id: novoEventoId,
      pagador_id: mapaPart.get(d.pagador_id) ?? d.pagador_id,
      anexos: d.anexos?.map((ax) => ({ ...ax, id: gerarId() })),
      itens: d.itens.map((item) => {
        let pesosRemapeados: Record<string, number> | undefined;
        if (item.pesos) {
          pesosRemapeados = {};
          for (const [oldPid, peso] of Object.entries(item.pesos)) {
            if (oldPid === '__proto__' || oldPid === 'constructor' || oldPid === 'prototype') {
              continue;
            }
            const newPid = mapaPart.get(oldPid);
            if (!newPid) continue;
            pesosRemapeados[newPid] = peso;
          }
        }
        return {
          ...item,
          id: gerarId(),
          participantes_ids: item.participantes_ids.map((id) => mapaPart.get(id) ?? id),
          ...(pesosRemapeados ? { pesos: pesosRemapeados } : {}),
        };
      }),
    }));

    adiantamentosFinais = pacote.adiantamentos.map((a) => ({
      ...a,
      id: gerarId(),
      evento_id: novoEventoId,
      origem_id: mapaPart.get(a.origem_id) ?? a.origem_id,
      destino_id: mapaPart.get(a.destino_id) ?? a.destino_id,
      ...(a.anexos ? { anexos: a.anexos.map((ax) => ({ ...ax, id: gerarId() })) } : {}),
      ...(a.despesa_id ? { despesa_id: mapaDesp.get(a.despesa_id) ?? a.despesa_id } : {}),
    }));
  }

  const tx = db.transaction(['eventos', 'participantes', 'despesas', 'adiantamentos'], 'readwrite');
  await tx.objectStore('eventos').put(eventoFinal);
  for (const p of participantesFinais) await tx.objectStore('participantes').put(p);
  for (const d of despesasFinais) await tx.objectStore('despesas').put(d);
  for (const a of adiantamentosFinais) await tx.objectStore('adiantamentos').put(a);
  await tx.done;

  return eventoFinal;
}

export async function restaurarBackupCompleto(pacote: PacoteBackupCompletoJson): Promise<void> {
  const db = await getDB();
  const tx = db.transaction(['eventos', 'participantes', 'despesas', 'adiantamentos'], 'readwrite');
  void tx.done.catch(() => {});

  for (const p of pacote.participantes) {
    const existente = await tx.objectStore('participantes').get(p.id);
    if (existente && existente.evento_id !== p.evento_id) {
      tx.abort();
      throw new Error('Conflito de participante com outro evento local no backup.');
    }
  }
  for (const d of pacote.despesas) {
    const existente = await tx.objectStore('despesas').get(d.id);
    if (existente && existente.evento_id !== d.evento_id) {
      tx.abort();
      throw new Error('Conflito de despesa com outro evento local no backup.');
    }
  }
  for (const a of pacote.adiantamentos) {
    const existente = await tx.objectStore('adiantamentos').get(a.id);
    if (existente && existente.evento_id !== a.evento_id) {
      tx.abort();
      throw new Error('Conflito de adiantamento com outro evento local no backup.');
    }
  }

  for (const ev of pacote.eventos) {
    for (const storeName of ['participantes', 'despesas', 'adiantamentos'] as const) {
      const oldKeys = await tx.objectStore(storeName).index('by-evento').getAllKeys(ev.id);
      for (const k of oldKeys) await tx.objectStore(storeName).delete(k);
    }
  }

  for (const ev of pacote.eventos) await tx.objectStore('eventos').put(ev);
  for (const p of pacote.participantes) await tx.objectStore('participantes').put(p);
  for (const d of pacote.despesas) await tx.objectStore('despesas').put(d);
  for (const a of pacote.adiantamentos) await tx.objectStore('adiantamentos').put(a);
  await tx.done;
}
