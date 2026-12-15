import { mascararTelefone, telefoneValido, formatarTelefoneGuardado } from './telefone';
import { pinFraco, validarPinNovo } from './pin';
import { diaSeguinte } from './data';

describe('telefone', () => {
  it('aplica a máscara enquanto digita', () => {
    expect(mascararTelefone('1')).toBe('(1');
    expect(mascararTelefone('11')).toBe('(11');
    expect(mascararTelefone('119')).toBe('(11) 9');
    expect(mascararTelefone('11987654321')).toBe('(11) 98765-4321');
    expect(mascararTelefone('1134567890')).toBe('(11) 3456-7890');
  });

  it('aceita colar com +55, espaços e traços', () => {
    expect(mascararTelefone('+55 11 98765-4321')).toBe('(11) 98765-4321');
    expect(mascararTelefone('5511987654321')).toBe('(11) 98765-4321');
  });

  it('limita a 11 dígitos', () => {
    expect(mascararTelefone('119876543219999')).toBe('(11) 98765-4321');
  });

  it('confere o telefone no mesmo critério do backend', () => {
    expect(telefoneValido('(11) 98765-4321')).toBe(true);
    expect(telefoneValido('(11) 3456-7890')).toBe(true);
    expect(telefoneValido('(11) 8765-4321')).toBe(false);
    expect(telefoneValido('(11) 1456-7890')).toBe(false);
    expect(telefoneValido('123')).toBe(false);
    expect(telefoneValido('')).toBe(false);
    expect(telefoneValido('(01) 98765-4321')).toBe(false);
  });

  it('formata o telefone guardado no servidor', () => {
    expect(formatarTelefoneGuardado('+5511987654321')).toBe('(11) 98765-4321');
  });
});

describe('pin', () => {
  it.each(['123456', '654321', '111111', '000000', '121212', '123123', '12345', '12a456', ''])(
    'recusa %s',
    (pin) => expect(pinFraco(pin)).toBe(true),
  );

  it.each(['483915', '135790', '908172'])('aceita %s', (pin) => expect(pinFraco(pin)).toBe(false));

  it('explica o erro em português simples', () => {
    expect(validarPinNovo('12')).toBe('O PIN precisa ter 6 números.');
    expect(validarPinNovo('123456')).toContain('muito fácil');
    expect(validarPinNovo('483915')).toBeNull();
  });
});

describe('diaSeguinte', () => {
  it('soma um dia, inclusive na virada de mês e de ano', () => {
    expect(diaSeguinte('2026-12-15')).toBe('2026-12-16');
    expect(diaSeguinte('2026-12-31')).toBe('2027-01-01');
    expect(diaSeguinte('2028-02-28')).toBe('2028-02-29');
  });
});
