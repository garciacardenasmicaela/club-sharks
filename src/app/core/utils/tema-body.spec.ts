import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { aplicarTemaBody } from './tema-body';

@Component({ selector: 'app-test-tema', template: '' })
class ComponenteDePrueba {
  constructor() {
    aplicarTemaBody('tema-de-prueba');
  }
}

describe('aplicarTemaBody', () => {
  let fixture: ComponentFixture<ComponenteDePrueba>;

  afterEach(() => {
    // Por si un test falla antes de destruir el fixture y deja la clase pegada al body real.
    document.body.classList.remove('tema-de-prueba');
  });

  it('agrega la clase al <body> real al crear el componente', () => {
    fixture = TestBed.createComponent(ComponenteDePrueba);
    fixture.detectChanges();
    expect(document.body.classList.contains('tema-de-prueba')).toBe(true);
  });

  it('saca la clase del <body> al destruirse el componente', () => {
    fixture = TestBed.createComponent(ComponenteDePrueba);
    fixture.detectChanges();
    expect(document.body.classList.contains('tema-de-prueba')).toBe(true);

    fixture.destroy();
    expect(document.body.classList.contains('tema-de-prueba')).toBe(false);
  });

  it('no rompe si el body ya tenía otras clases (no las toca)', () => {
    document.body.classList.add('otra-clase-cualquiera');
    fixture = TestBed.createComponent(ComponenteDePrueba);
    fixture.detectChanges();
    fixture.destroy();

    expect(document.body.classList.contains('tema-de-prueba')).toBe(false);
    expect(document.body.classList.contains('otra-clase-cualquiera')).toBe(true);
    document.body.classList.remove('otra-clase-cualquiera');
  });
});
