import { describe, expect, it } from 'vitest';
import { autoCategorizarItem } from '../categories';

describe('autoCategorizarItem', () => {
  it('categoriza itens básicos de café da manhã e despensa em Alimentação', () => {
    expect(autoCategorizarItem('Pão francês')).toBe('Alimentação');
    expect(autoCategorizarItem('PAO_FORMA PULLMAN')).toBe('Alimentação');
    expect(autoCategorizarItem('Pães diversos')).toBe('Alimentação');
    expect(autoCategorizarItem('Açúcar refinado 1kg')).toBe('Alimentação');
    expect(autoCategorizarItem('Pimenta do reino')).toBe('Alimentação');
    expect(autoCategorizarItem('Ovos brancos c/ 12')).toBe('Alimentação');
    expect(autoCategorizarItem('Leite integral 1L')).toBe('Alimentação');
    expect(autoCategorizarItem('Café torrado e moído 500g')).toBe('Alimentação');
    expect(autoCategorizarItem('Chá mate')).toBe('Alimentação');
  });

  it('mantém refrigerantes, água, suco e gelo em Bebidas', () => {
    expect(autoCategorizarItem('Água mineral 1,5L')).toBe('Bebidas');
    expect(autoCategorizarItem('Refrigerante Coca-Cola 2L')).toBe('Bebidas');
    expect(autoCategorizarItem('Suco de laranja 1L')).toBe('Bebidas');
    expect(autoCategorizarItem('Gelo em cubo 5kg')).toBe('Bebidas');
  });
});
