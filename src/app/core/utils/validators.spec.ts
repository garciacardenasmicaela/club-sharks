import { FormControl } from '@angular/forms';
import { dominioDeCorreoValidator, telefonoArgentinoValidator } from './validators';

describe('dominioDeCorreoValidator', () => {
  const control = new FormControl('', dominioDeCorreoValidator());

  function validar(valor: string) {
    control.setValue(valor);
    return control.errors;
  }

  it('no marca nada con un correo vacío o sin arroba (eso lo cubren otros validadores)', () => {
    expect(validar('')).toBeNull();
    expect(validar('sin-arroba')).toBeNull();
  });

  it('no marca nada con un dominio conocido exacto', () => {
    expect(validar('ana@gmail.com')).toBeNull();
    expect(validar('ana@hotmail.com.ar')).toBeNull();
    expect(validar('ANA@GMAIL.COM')).toBeNull(); // sin distinguir mayúsculas
  });

  // Caso real reportado en vivo: una admin tipeando el correo que le dictaba un socio
  // escribió "gmail.comc" en vez de "gmail.com" — un carácter de más, dominio con forma
  // válida, ninguna validación de formato lo detecta.
  it('detecta un carácter de más al final del dominio y sugiere la corrección', () => {
    expect(validar('ana@gmail.comc')).toEqual({ dominioSospechoso: 'ana@gmail.com' });
  });

  it('detecta letras cambiadas o faltantes en dominios conocidos', () => {
    expect(validar('ana@gmial.com')).toEqual({ dominioSospechoso: 'ana@gmail.com' });
    expect(validar('ana@gmail.con')).toEqual({ dominioSospechoso: 'ana@gmail.com' });
    expect(validar('ana@hotmial.com')).toEqual({ dominioSospechoso: 'ana@hotmail.com' });
    expect(validar('ana@outlok.com')).toEqual({ dominioSospechoso: 'ana@outlook.com' });
  });

  it('no marca un dominio real que simplemente no está en la lista de conocidos', () => {
    expect(validar('ana@sharkstucuman.com.ar')).toBeNull();
    expect(validar('ana@empresa.com')).toBeNull();
  });
});

describe('telefonoArgentinoValidator', () => {
  const control = new FormControl('', telefonoArgentinoValidator());

  function validar(valor: string) {
    control.setValue(valor);
    return control.errors;
  }

  it('no marca nada con el campo vacío (eso lo cubre Validators.required aparte)', () => {
    expect(validar('')).toBeNull();
  });

  it('acepta un número de 10 dígitos tal cual se anota localmente', () => {
    expect(validar('3815551234')).toBeNull();
  });

  it('acepta el mismo número con espacios, guiones o paréntesis', () => {
    expect(validar('381 555-1234')).toBeNull();
    expect(validar('(381) 555-1234')).toBeNull();
  });

  it('acepta el 0 de discado local y el 9 + código de país en formato internacional', () => {
    expect(validar('03815551234')).toBeNull();
    expect(validar('+5493815551234')).toBeNull();
    expect(validar('5493815551234')).toBeNull();
  });

  it('rechaza un teléfono con letras', () => {
    expect(validar('381abcd234')).toEqual({ telefonoInvalido: true });
  });

  it('rechaza un teléfono demasiado corto', () => {
    expect(validar('12345')).toEqual({ telefonoInvalido: true });
  });

  it('rechaza un teléfono demasiado largo', () => {
    expect(validar('381555123456789')).toEqual({ telefonoInvalido: true });
  });
});
