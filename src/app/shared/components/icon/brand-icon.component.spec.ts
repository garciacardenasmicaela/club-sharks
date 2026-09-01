import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BrandIconComponent } from './brand-icon.component';

describe('BrandIconComponent', () => {
  let fixture: ComponentFixture<BrandIconComponent>;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [BrandIconComponent] });
    fixture = TestBed.createComponent(BrandIconComponent);
  });

  it('se crea correctamente', () => {
    fixture.componentRef.setInput('path', 'M0 0h24v24H0z');
    fixture.detectChanges();
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('arma un <svg> con el path pedido y tamaño por default (20)', () => {
    fixture.componentRef.setInput('path', 'M12 2L2 7');
    fixture.detectChanges();

    const svg: SVGSVGElement = fixture.nativeElement.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('20');
    expect(svg.getAttribute('height')).toBe('20');
    expect(svg.querySelector('path')?.getAttribute('d')).toBe('M12 2L2 7');
  });

  it('respeta el size si se lo pasan', () => {
    fixture.componentRef.setInput('path', 'M0 0');
    fixture.componentRef.setInput('size', 32);
    fixture.detectChanges();

    const svg: SVGSVGElement = fixture.nativeElement.querySelector('svg');
    expect(svg.getAttribute('width')).toBe('32');
    expect(svg.getAttribute('height')).toBe('32');
  });
});
