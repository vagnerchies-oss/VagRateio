export interface CategoriaInfo {
  nome: string;
  cor: string;
  palavrasChave: string[];
}

export const CATEGORIAS_EVENTO: readonly CategoriaInfo[] = [
  {
    nome: 'Carnes e Peixes',
    cor: '#f43f5e',
    palavrasChave: [
      'carne', 'picanha', 'alcatra', 'costela', 'maminha', 'fraldinha', 'contra file', 'contrafile',
      'bife', 'cupim', 'frango', 'linguica', 'linguiça', 'salsicha', 'porco', 'suino', 'bacon',
      'peixe', 'salmao', 'tilapia', 'camarao', 'churrasco', 'espetinho', 'coracao', 'coxa', 'sobrecoxa',
      'hamburguer',
    ],
  },
  {
    nome: 'Bebidas Alcoólicas',
    cor: '#f59e0b',
    palavrasChave: [
      'cerveja', 'chopp', 'chope', 'brahma', 'skol', 'heineken', 'budweiser', 'amstel', 'antarctica',
      'spaten', 'corona', 'stella', 'eisenbahn', 'devassa', 'bohemia', 'original', 'vinho', 'espumante',
      'prosecco', 'vodka', 'whisky', 'whiskey', 'gin', 'cachaca', 'cachaça', 'tequila', 'rum',
      'fernet', 'campari', 'aperol', 'licor', 'ice', 'caipirinha', 'drink',
    ],
  },
  {
    nome: 'Bebidas',
    cor: '#38bdf8',
    palavrasChave: [
      'agua', 'água', 'refri', 'refrigerante', 'coca', 'guarana', 'guaraná', 'pepsi', 'fanta',
      'sprite', 'suco', 'tonica', 'tônica', 'energetico', 'energético', 'red bull', 'monster',
      'gelo', 'isotonico', 'isotônico', 'h2oh', 'gatorade', 'powerade', 'soda', 'schweppes',
    ],
  },
  {
    nome: 'Sobremesas e Doces',
    cor: '#ec4899',
    palavrasChave: [
      'sobremesa', 'doce', 'bolo', 'torta', 'pudim', 'sorvete', 'mousse', 'chocolate', 'bombom',
      'brigadeiro', 'acai', 'açaí', 'picole', 'picolé', 'cookie', 'biscoito', 'bolacha', 'wafer',
      'balas', 'chicletes', 'gelatina', 'pavê', 'pave', 'brownie',
    ],
  },
  {
    nome: 'Alimentação',
    cor: '#10b981',
    palavrasChave: [
      'pao', 'pão', 'paes', 'pães', 'paozinho', 'pãozinho', 'torrada', 'bisnaguinha', 'broa',
      'croissant', 'ovo', 'ovos', 'leite', 'cafe', 'café', 'cha', 'chá', 'achocolatado',
      'nescau', 'toddy', 'cappuccino', 'acucar', 'açúcar', 'adocante', 'adoçante', 'mel',
      'geleia', 'pimenta', 'pimentao', 'pimentão', 'paprica', 'páprica', 'oregano', 'orégano',
      'cominho', 'colorau', 'curcuma', 'cúrcuma', 'louro', 'salsinha', 'cebolinha', 'coentro',
      'manjericao', 'manjericão', 'vinagre', 'shoyu', 'queijo', 'mussarela', 'mucarela',
      'presunto', 'salame', 'mortadela', 'peito de peru', 'frios', 'requeijao', 'requeijão',
      'iogurte', 'nata', 'creme de leite', 'leite condensado', 'ricota', 'parmesao', 'parmesão',
      'provolone', 'cheddar', 'hortifruti', 'alface', 'rucula', 'rúcula', 'tomate', 'cebola',
      'alho', 'batata', 'mandioca', 'aipim', 'cenoura', 'beterraba', 'abobrinha', 'pepino',
      'limao', 'limão', 'fruta', 'banana', 'maca', 'maçã', 'uva', 'laranja', 'abacaxi',
      'melancia', 'melao', 'melão', 'morango', 'mamao', 'mamão', 'manga', 'arroz', 'feijao',
      'feijão', 'macarrao', 'macarrão', 'espaguete', 'massa', 'lasanha', 'nhoque', 'farinha',
      'farofa', 'fuba', 'fubá', 'aveia', 'granola', 'tapioca', 'polvilho', 'fermento',
      'amido', 'maizena', 'cuscuz', 'azeite', 'oleo', 'óleo', 'sal', 'tempero', 'caldo',
      'molho', 'extrato', 'ervilha', 'milho', 'palmito', 'azeitona', 'maionese', 'ketchup',
      'mostarda', 'manteiga', 'margarina', 'pizza', 'lanche', 'restaurante', 'janta', 'almoco',
      'almoço', 'cafe da manha', 'padaria', 'mercado', 'salgadinho', 'amendoim', 'castanha',
      'carvao', 'carvão', 'atum', 'sardinha', 'pastel', 'coxinha', 'esfiha', 'empada',
    ],
  },
  {
    nome: 'Hospedagem',
    cor: '#8b5cf6',
    palavrasChave: [
      'hotel', 'pousada', 'airbnb', 'hospedagem', 'chale', 'chalé', 'apartamento', 'resort',
      'diaria', 'diária', 'reserva', 'estadia', 'hostel', 'cabana',
    ],
  },
  {
    nome: 'Combustível',
    cor: '#fb923c',
    palavrasChave: [
      'gasolina', 'etanol', 'alcool', 'álcool', 'diesel', 'gnv', 'combustivel', 'combustível',
      'posto', 'ipiranga', 'shell', 'petrobras', 'abastecimento',
    ],
  },
  {
    nome: 'Transporte',
    cor: '#6366f1',
    palavrasChave: [
      'uber', '99', 'taxi', 'táxi', 'pedagio', 'pedágio', 'estacionamento', 'onibus', 'ônibus',
      'passagem', 'voo', 'aereo', 'aéreo', 'aviao', 'avião', 'aluguel carro', 'locadora',
      'balsa', 'metro', 'metrô', 'transfer',
    ],
  },
  {
    nome: 'Aluguel / Local',
    cor: '#14b8a6',
    palavrasChave: [
      'aluguel', 'salao', 'salão', 'chacara', 'chácara', 'sitio', 'sítio', 'casa', 'espaco',
      'espaço', 'quiosque', 'area gourmet', 'decoracao', 'decoração', 'mesa', 'cadeira', 'som',
    ],
  },
  {
    nome: 'Limpeza',
    cor: '#06b6d4',
    palavrasChave: [
      'limpeza', 'detergente', 'esponja', 'sabao', 'sabão', 'desinfetante', 'papel toalha',
      'papel higienico', 'papel higiênico', 'guardanapo', 'saco lixo', 'saco de lixo',
      'descartavel', 'descartável', 'copo', 'prato', 'talher', 'aluminio', 'alumínio', 'filme pvc',
      'faxina', 'diarista',
    ],
  },
  {
    nome: 'Lazer',
    cor: '#a855f7',
    palavrasChave: [
      'ingresso', 'parque', 'passeio', 'tour', 'museu', 'cinema', 'show', 'festa', 'bar',
      'balada', 'futebol', 'quadra', 'jogo', 'praia', 'barco', 'trilha',
    ],
  },
  {
    nome: 'Desconto / Ajuste',
    cor: '#64748b',
    palavrasChave: ['desconto', 'cupom', 'cashback', 'ajuste', 'taxa de servico', 'taxa de serviço', 'gorjeta'],
  },
  {
    nome: 'Outros',
    cor: '#94a3b8',
    palavrasChave: [],
  },
];

const MAPA_CORES = new Map<string, string>(
  CATEGORIAS_EVENTO.map((c) => [c.nome.toLowerCase(), c.cor])
);

export function obterCorCategoria(categoria: string): string {
  return MAPA_CORES.get(categoria.trim().toLowerCase()) ?? '#94a3b8';
}

function normalizarTexto(texto: string): string {
  return texto
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_/.,;:()-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function autoCategorizarItem(descricao: string): string {
  const norm = normalizarTexto(descricao);
  if (!norm) return 'Outros';

  // Prioriza matches mais específicos antes de categorias amplas
  for (const cat of CATEGORIAS_EVENTO) {
    if (cat.nome === 'Outros') continue;
    for (const kw of cat.palavrasChave) {
      const kwNorm = normalizarTexto(kw);
      const escaped = kwNorm.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const regex = new RegExp(`(?:^|\\b)${escaped}(?:\\b|$)`, 'i');
      if (regex.test(norm)) {
        return cat.nome;
      }
    }
  }

  return 'Outros';
}
