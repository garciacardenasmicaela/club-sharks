import { ComponentFixture, TestBed } from '@angular/core/testing';
import type { IconNode } from 'lucide';
import { IconComponent } from './icon.component';

const NODO_SIMPLE: IconNode = [
  ['path', { d: 'M12 2L2 7' }],
  ['circle', { cx: '12', cy: '12', r: '10' }],
];

describe('IconComponent', () => {
  let fixture: ComponentFixture<IconComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [IconComponent] });
    fixture = TestBed.createComponent(IconComponent);
  });

  it('se crea correctamente', () => {
    fixture.componentRef.setInput('node', NODO_SIMPLE);
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('arma un <svg> con un elemento hijo por cada tag del nodo, y tamaño por default (24)', () => {
    fixture.componentRef.setInput('node', NODO_SIMPLE);
    fixture.detectChanges();

    const svg: SVGSVGElement = fixture.nativeElement.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('24');
    expect(svg.getAttribute('height')).toBe('24');
    expect(svg.querySelector('path')?.getAttribute('d')).toBe('M12 2L2 7');
    expect(svg.querySelector('circle')?.getAttribute('cx')).toBe('12');
  });

  it('respeta el size si se lo pasan', () => {
    fixture.componentRef.setInput('node', NODO_SIMPLE);
    fixture.componentRef.setInput('size', 16);
    fixture.detectChanges();

    const svg: SVGSVGElement = fixture.nativeElement.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('16');
    expect(svg.getAttribute('height')).toBe('16');
  });

  it('descarta atributos undefined en vez de escribirlos como texto literal', () => {
    fixture.componentRef.setInput('node', [['path', { d: 'M0 0', key: undefined }]] as IconNode);
    fixture.detectChanges();

    const path = fixture.nativeElement.querySelector('svg path');
    expect(path.getAttribute('key')).toBeNull();
  });
});
