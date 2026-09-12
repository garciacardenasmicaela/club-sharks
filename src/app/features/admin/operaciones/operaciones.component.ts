import { DecimalPipe } from '@angular/common';
import { Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import jsQR from 'jsqr';
import { puntosPorCompra, tierDef } from '../../../core/config/club-rules';
import { Coupon } from '../../../core/models/coupon.model';
import { AppUser, nombreCompleto } from '../../../core/models/user.model';
import { AlertService } from '../../../core/services/alert.service';
import { AuthService } from '../../../core/services/auth.service';
import { CouponService } from '../../../core/services/coupon.service';
import { PointsService } from '../../../core/services/points.service';
import { UserService } from '../../../core/services/user.service';
import { mensajeDeError } from '../../../core/utils/firebase-errors';
import { dominioDeCorreoValidator, telefonoArgentinoValidator } from '../../../core/utils/validators';
import { InlineAlertComponent } from '../../../shared/components/inline-alert/inline-alert.component';
import { SelectorFechaComponent } from '../../../shared/components/selector-fecha/selector-fecha.component';
import { PREFIJO_QR_CARNET } from '../../socio/carnet/carnet.component';

/**
 * Pantalla de caja: acreditar compras, validar cupones y dar de alta socios en el momento.
 * Es la que más se usa, así que las tres operaciones están a la vista sin navegar.
 */
@Component({
  selector: 'app-operaciones',
  imports: [DecimalPipe, ReactiveFormsModule, SelectorFechaComponent, InlineAlertComponent],
  styleUrl: './operaciones.component.scss',
  template: `
    <section class="page">

      <h1>Operaciones</h1>
      <p class="lead">Cargá compras, validá cupones y dá de alta socios en el local.</p>

      <div class="grid dos-columnas">
        <article class="card">
          <h2>Cargar compra</h2>

          <form [formGroup]="busquedaForm" (ngSubmit)="buscar()">
            <div class="field">
              <label for="termino">DNI o correo del socio</label>
              <div class="row junto">
                <input id="termino" formControlName="termino" placeholder="30123456" />
                <button class="btn" type="submit" [disabled]="busquedaForm.invalid || buscando()">
                  @if (buscando()) {
                    <span class="spinner" aria-hidden="true"></span>
                  }
                  {{ buscando() ? 'Buscando…' : 'Buscar' }}
                </button>
              </div>
              @if (invalido(busquedaForm, 'termino')) {
                <span class="error">Ingresá un DNI o correo para buscar.</span>
              }
            </div>
          </form>

          <div class="row separador-o">
            <span class="muted">o</span>
          </div>

          @if (!escaneando()) {
            <button class="btn ghost" type="button" (click)="iniciarEscaneo()">
              📷 Escanear carnet
            </button>
          } @else {
            <div class="escaner">
              <video #video muted playsinline></video>
              <button class="btn ghost sm" type="button" (click)="detenerEscaneo()">Cancelar</button>
            </div>
          }

          @if (errorEscaneo()) {
            <app-inline-alert>{{ errorEscaneo() }}</app-inline-alert>
          }

          @if (errorBusqueda()) {
            <app-inline-alert>{{ errorBusqueda() }}</app-inline-alert>
          }

          @if (socio(); as s) {
            <div class="ficha">
              <div class="spread">
                <div>
                  <strong>{{ nombre(s) }}</strong>
                  <p class="muted sin-margen">DNI {{ s.dni }} · {{ s.email }}</p>
                </div>
                <span class="badge" [class]="s.tier">{{ tierNombre(s) }}</span>
              </div>
              <p class="muted saldo">
                {{ s.puntosDisponibles | number: '1.0-0' }} créditos disponibles ·
                {{ descuentoTexto(s) }}
                @if (!s.emailVerificado) {
                  · <span class="sin-verificar">sin verificar</span>
                }
              </p>
            </div>

            <form [formGroup]="compraForm" (ngSubmit)="registrarCompra()">
              <div class="field">
                <label for="monto">Monto abonado</label>
                <input
                  id="monto"
                  type="number"
                  formControlName="monto"
                  min="1"
                  [max]="MONTO_MAXIMO"
                  placeholder="50000"
                  (input)="limitarMonto($event)"
                />
                @if (compraForm.controls.monto.hasError('max')) {
                  <span class="error">El monto máximo por compra es \${{ MONTO_MAXIMO | number: '1.0-0' }}.</span>
                } @else if (invalido(compraForm, 'monto')) {
                  <span class="error">Ingresá un monto mayor a cero.</span>
                } @else if (montoIngresado() > 0) {
                  <span class="muted">
                    Otorga {{ puntosPreview() | number: '1.0-0' }} puntos y {{ puntosPreview() | number: '1.0-0' }} créditos.
                  </span>
                } @else {
                  <span class="muted">Hasta \${{ MONTO_MAXIMO | number: '1.0-0' }} por compra.</span>
                }
              </div>
              <button class="btn" type="submit" [disabled]="compraForm.invalid || registrando()">
                @if (registrando()) {
                  <span class="spinner" aria-hidden="true"></span>
                }
                {{ registrando() ? 'Registrando…' : 'Registrar compra' }}
              </button>
            </form>
          }
        </article>

        <article class="card">
          <h2>Validar cupón</h2>
          <p class="muted descripcion-card">Ingresá el código que muestra el socio para autorizar la entrega.</p>

          <form [formGroup]="cuponForm" (ngSubmit)="validarCupon()">
            <div class="field">
              <label for="codigo">Código</label>
              <div class="row junto">
                <input id="codigo" class="mono" formControlName="codigo" placeholder="SHARK-89X2" />
                <button class="btn" type="submit" [disabled]="cuponForm.invalid || validando()">
                  @if (validando()) {
                    <span class="spinner" aria-hidden="true"></span>
                  }
                  {{ validando() ? 'Validando…' : 'Validar' }}
                </button>
              </div>
              @if (invalido(cuponForm, 'codigo')) {
                <span class="error">Ingresá el código del cupón.</span>
              }
            </div>
          </form>
        </article>

        <article class="card alta">
          <h2>Alta de socio en caja</h2>
          <p class="muted descripcion-card">
            El socio recibe un correo para elegir su contraseña — ya queda verificado, sin
            ningún código de por medio.
          </p>

          <form [formGroup]="altaForm" (ngSubmit)="darDeAlta()">
            <div class="grid cols">
              <div class="field">
                <label for="alta-nombre">Nombre</label>
                <input id="alta-nombre" formControlName="nombre" />
                @if (invalido(altaForm, 'nombre')) {
                  <span class="error">Ingresá el nombre.</span>
                }
              </div>
              <div class="field">
                <label for="alta-apellido">Apellido</label>
                <input id="alta-apellido" formControlName="apellido" />
                @if (invalido(altaForm, 'apellido')) {
                  <span class="error">Ingresá el apellido.</span>
                }
              </div>
              <div class="field">
                <label for="alta-dni">DNI</label>
                <input id="alta-dni" formControlName="dni" inputmode="numeric" />
                @if (invalido(altaForm, 'dni')) {
                  <span class="error">Ingresá un DNI válido, solo números.</span>
                }
              </div>
              <div class="field">
                <label for="alta-telefono">Teléfono</label>
                <input id="alta-telefono" formControlName="telefono" inputmode="tel" placeholder="3815551234" />
                @if (altaForm.controls.telefono.hasError('required') && altaForm.controls.telefono.touched) {
                  <span class="error">Ingresá un teléfono de contacto.</span>
                } @else if (altaForm.controls.telefono.hasError('telefonoInvalido') && altaForm.controls.telefono.touched) {
                  <span class="error">Ese teléfono no parece válido. Revisá el código de área y que no tenga letras.</span>
                }
              </div>
              <div class="field">
                <label>Fecha de nacimiento</label>
                <app-selector-fecha formControlName="fechaNacimiento" />
                @if (invalido(altaForm, 'fechaNacimiento')) {
                  <span class="error">Ingresá la fecha de nacimiento.</span>
                }
              </div>
              <div class="field">
                <label for="alta-email">Correo</label>
                <input id="alta-email" type="email" formControlName="email" />
                @if (altaForm.controls.email.hasError('dominioSospechoso') && altaForm.controls.email.touched) {
                  <span class="error">¿Quisiste decir {{ altaForm.controls.email.errors?.['dominioSospechoso'] }}? Revisá el dominio del correo.</span>
                } @else if (invalido(altaForm, 'email')) {
                  <span class="error">Ingresá un correo válido.</span>
                }
              </div>
            </div>

            <button class="btn" type="submit" [disabled]="altaForm.invalid || dandoAlta()">
              @if (dandoAlta()) {
                <span class="spinner" aria-hidden="true"></span>
              }
              {{ dandoAlta() ? 'Creando…' : 'Dar de alta' }}
            </button>
          </form>
        </article>
      </div>

      <div class="ayuda-admin">
        <strong>Cómo funciona</strong>
        <ul>
          <li>Buscá al socio por DNI o correo, o escaneá su carnet.</li>
          <li>Cada $1.000 de compra otorga 100 puntos y 100 créditos — nacen juntos, del mismo número.</li>
          <li><em>Créditos</em>: es el saldo canjeable. Se descuentan solo al canjear un premio; mientras no se usan, no vencen.</li>
          <li><em>Puntos</em>: es el progreso de nivel, sumado en la ventana vigente. Niveles: Cobre 0-49.999 · Silver 50.000-299.999 · Gold 300.000-599.999 · Elite 600.000+.</li>
          <li>Para mantener el nivel hay que comprar al menos una vez cada 6 meses en Cobre/Silver, o cada 3 en Gold/Elite (la exigencia sube con el nivel). El sistema lo revisa solo todos los días y baja de categoría al vencerse el plazo.</li>
          <li>Para entregar un premio canjeado, pedile el código y validalo en "Validar cupón".</li>
          <li>"Alta de socio en caja" crea la cuenta en el momento, ya verificada; el socio solo recibe un correo para elegir su contraseña.</li>
        </ul>
      </div>
    </section>
  `,
})
export class OperacionesComponent implements OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly users = inject(UserService);
  private readonly points = inject(PointsService);
  private readonly coupons = inject(CouponService);
  private readonly auth = inject(AuthService);
  private readonly alerts = inject(AlertService);
  private readonly video = viewChild<ElementRef<HTMLVideoElement>>('video');
  readonly nombre = nombreCompleto;

  readonly socio = signal<AppUser | null>(null);
  readonly buscando = signal(false);
  readonly errorBusqueda = signal('');

  readonly escaneando = signal(false);
  readonly errorEscaneo = signal('');
  private streamActivo: MediaStream | null = null;
  private cuadroAnimacion: number | null = null;

  readonly registrando = signal(false);
  readonly validando = signal(false);
  readonly dandoAlta = signal(false);

  /** Tope de un solo pago en caja: 7 cifras, $9.999.999. Ver limitarMonto() más abajo. */
  readonly MONTO_MAXIMO = 9_999_999;

  readonly busquedaForm = this.fb.nonNullable.group({
    termino: ['', Validators.required],
  });

  readonly compraForm = this.fb.nonNullable.group({
    monto: [null as number | null, [Validators.required, Validators.min(1), Validators.max(this.MONTO_MAXIMO)]],
  });

  readonly cuponForm = this.fb.nonNullable.group({
    codigo: ['', Validators.required],
  });

  readonly altaForm = this.fb.nonNullable.group({
    nombre: ['', Validators.required],
    apellido: ['', Validators.required],
    dni: ['', [Validators.required, Validators.pattern(/^\d{7,9}$/)]],
    telefono: ['', [Validators.required, telefonoArgentinoValidator()]],
    fechaNacimiento: ['', Validators.required],
    email: ['', [Validators.required, Validators.email, dominioDeCorreoValidator()]],
  });

  invalido(form: { get(campo: string): AbstractControl | null }, campo: string): boolean {
    const control = form.get(campo);
    return !!control && control.invalid && control.touched;
  }

  montoIngresado(): number {
    return Number(this.compraForm.getRawValue().monto ?? 0);
  }

  /**
   * Bloquea el campo en $9.999.999 (7 cifras) apenas se pasa de ahí, en vez de solo avisar
   * después de tocarlo: un input type="number" no tiene forma nativa de limitar cuántos
   * dígitos se pueden escribir (a diferencia de un maxlength en uno de texto), así que sin
   * esto se podía tipear cualquier cantidad de cifras y recién enterarse del error al
   * mandar el formulario.
   */
  limitarMonto(evento: Event): void {
    const input = evento.target as HTMLInputElement;
    if (Number(input.value) > this.MONTO_MAXIMO) {
      input.value = String(this.MONTO_MAXIMO);
      this.compraForm.controls.monto.setValue(this.MONTO_MAXIMO);
    }
  }

  puntosPreview(): number {
    return puntosPorCompra(this.montoIngresado());
  }

  tierNombre(socio: AppUser): string {
    return tierDef(socio.tier).nombre;
  }

  nombreDeTier(tier: AppUser['tier']): string {
    return tierDef(tier).nombre;
  }

  descuento(socio: AppUser): number {
    return tierDef(socio.tier).descuento;
  }

  /** Texto para la caja: el % de descuento, y el tope si el nivel lo tiene (Gold/Elite). */
  descuentoTexto(socio: AppUser): string {
    const pct = this.descuento(socio);
    if (pct === 0) return 'sin descuento fijo';
    const tope = tierDef(socio.tier).descuentoTopeMonto;
    return tope ? `${pct}% de descuento (hasta $${tope.toLocaleString('es-AR')})` : `${pct}% de descuento`;
  }

  detalleCupon(cupon: Coupon): string {
    return cupon.tipo === 'cumpleanos'
      ? `Aplicar ${cupon.descuentoPorcentaje}% OFF por cumpleaños. Entregá el descuento.`
      : `${cupon.rewardNombre}. Entregá el premio.`;
  }

  async buscar(): Promise<void> {
    this.busquedaForm.markAllAsTouched();
    if (this.busquedaForm.invalid || this.buscando()) return;

    this.buscando.set(true);
    this.errorBusqueda.set('');
    this.socio.set(null);

    try {
      const encontrados = await this.users.buscar(this.busquedaForm.getRawValue().termino);
      if (encontrados.length === 0) {
        this.errorBusqueda.set('No encontramos un socio con ese DNI o correo.');
        return;
      }
      this.socio.set(encontrados[0]);
      this.compraForm.reset();
    } catch (error) {
      this.errorBusqueda.set(mensajeDeError(error));
    } finally {
      this.buscando.set(false);
    }
  }

  /**
   * Abre la cámara y busca un carnet (QR con prefijo `SHARKS:`) en cada cuadro. Es la
   * alternativa a tipear el DNI o correo: al reconocer un carnet válido, hace exactamente
   * lo mismo que `buscar()` pero a partir del uid en vez del término de búsqueda.
   */
  async iniciarEscaneo(): Promise<void> {
    this.errorEscaneo.set('');
    this.errorBusqueda.set('');

    try {
      this.streamActivo = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
    } catch {
      this.errorEscaneo.set('No se pudo acceder a la cámara. Revisá los permisos del navegador.');
      return;
    }

    this.escaneando.set(true);
    await this.esperarProximoCiclo();

    const video = this.video()?.nativeElement;
    if (!video) {
      this.detenerEscaneo();
      return;
    }
    video.srcObject = this.streamActivo;

    // Sin try/catch, un video.play() rechazado (rarísimo con muted, pero pasa: hay
    // navegadores que igual lo bloquean bajo ciertas políticas de autoplay) dejaba
    // escaneando() trabado en true — la cámara prendida, el botón "Cancelar" a la vista,
    // pero sin leer nunca un cuadro ni avisar qué pasó.
    try {
      await video.play();
    } catch {
      this.errorEscaneo.set('No se pudo iniciar la cámara. Probá de nuevo o escribí el DNI a mano.');
      this.detenerEscaneo();
      return;
    }

    const canvas = document.createElement('canvas');
    const contexto = canvas.getContext('2d', { willReadFrequently: true });
    if (!contexto) {
      this.detenerEscaneo();
      return;
    }

    const leerCuadro = () => {
      if (!this.escaneando()) return;

      if (video.readyState === video.HAVE_ENOUGH_DATA) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        contexto.drawImage(video, 0, 0, canvas.width, canvas.height);
        const imagen = contexto.getImageData(0, 0, canvas.width, canvas.height);
        const resultado = jsQR(imagen.data, imagen.width, imagen.height);

        if (resultado?.data.startsWith(PREFIJO_QR_CARNET)) {
          const uid = resultado.data.slice(PREFIJO_QR_CARNET.length);
          this.detenerEscaneo();
          this.buscarPorUid(uid);
          return;
        }
      }

      this.cuadroAnimacion = requestAnimationFrame(leerCuadro);
    };
    this.cuadroAnimacion = requestAnimationFrame(leerCuadro);
  }

  detenerEscaneo(): void {
    if (this.cuadroAnimacion !== null) {
      cancelAnimationFrame(this.cuadroAnimacion);
      this.cuadroAnimacion = null;
    }
    this.streamActivo?.getTracks().forEach((track) => track.stop());
    this.streamActivo = null;
    this.escaneando.set(false);
  }

  private esperarProximoCiclo(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }

  private async buscarPorUid(uid: string): Promise<void> {
    this.buscando.set(true);
    this.errorBusqueda.set('');
    this.socio.set(null);

    try {
      const ficha = await this.users.obtener(uid);
      if (!ficha) {
        this.errorEscaneo.set('El carnet no corresponde a ningún socio registrado.');
        return;
      }
      this.socio.set(ficha);
      this.compraForm.reset();
    } catch (error) {
      this.errorBusqueda.set(mensajeDeError(error));
    } finally {
      this.buscando.set(false);
    }
  }

  ngOnDestroy(): void {
    this.detenerEscaneo();
  }

  async registrarCompra(): Promise<void> {
    this.compraForm.markAllAsTouched();
    const socio = this.socio();
    const operadorUid = this.auth.appUser()?.uid;
    const monto = Number(this.compraForm.getRawValue().monto);
    if (!socio || !operadorUid || this.compraForm.invalid || this.registrando()) return;

    // Confirmación antes de acreditar: es plata real, y un typo en el monto (ej. un cero de
    // más) queda mal hecho hasta que alguien lo note y lo corrija a mano. Cancelar deja el
    // monto tal cual está escrito, para corregirlo sin perder lo demás. AlertService.
    // confirmar(), no window.confirm(): ver el comentario en el propio servicio — Chrome
    // puede silenciar los diálogos nativos por completo después de varios seguidos, y ahí
    // "Registrar compra" dejaría de hacer algo, sin ningún aviso de por qué.
    const confirmado = await this.alerts.confirmar(
      `¿El monto abonado es $${monto.toLocaleString('es-AR')}?`,
      {
        sugerencia: `Se van a acreditar ${this.puntosPreview()} puntos y ${this.puntosPreview()} créditos.`,
        textoConfirmar: 'Sí, acreditar',
      },
    );
    if (!confirmado) return;

    this.registrando.set(true);

    try {
      const resultado = await this.points.registrarCompra(socio.uid, monto, operadorUid);
      let mensaje = `Se acreditaron ${resultado.puntosOtorgados.toLocaleString('es-AR')} puntos y ${resultado.puntosOtorgados.toLocaleString('es-AR')} créditos a ${nombreCompleto(socio)}. Saldo: ${resultado.puntosDisponibles.toLocaleString('es-AR')}.`;
      if (resultado.subioDeNivel) {
        mensaje += ` ¡Subió a nivel ${this.nombreDeTier(resultado.tierNuevo)}!`;
      }
      this.alerts.ok(mensaje);
      // Vuelve todo el bloque "Cargar compra" al estado inicial de búsqueda, listo para la
      // próxima — no solo el monto: si quedaba el socio anterior en pantalla, parecía que
      // la próxima compra se le fuera a cargar a él sin buscar de nuevo.
      this.socio.set(null);
      this.busquedaForm.reset();
      this.compraForm.reset();
    } catch (error) {
      this.alerts.error(
        `No pudimos acreditar la compra de ${nombreCompleto(socio)}. ${mensajeDeError(error)}`,
        'Si el socio ya abonó, avisale a soporte para que corrija el saldo a mano mientras se resuelve.',
      );
    } finally {
      this.registrando.set(false);
    }
  }

  /**
   * A diferencia de "Registrar compra" y "Dar de alta" (las otras dos acciones
   * irreversibles de esta misma pantalla), esto quemaba el cupón directo, sin confirmar
   * nada — un typo en el código de otro socio, o apretar "Validar" antes de tiempo,
   * marcaba un cupón ajeno como usado sin vuelta atrás. Ahora primero busca el cupón
   * (buscarPorCodigo, de solo lectura) y muestra a quién y qué se le va a entregar antes
   * de confirmar; recién ahí lo quema de verdad. Si alguien más lo quema en el medio (dos
   * cajas a la vez), quemar() lo vuelve a chequear y avisa igual — esto no abre una
   * ventana para quemarlo dos veces.
   */
  async validarCupon(): Promise<void> {
    this.cuponForm.markAllAsTouched();
    const operadorUid = this.auth.appUser()?.uid;
    if (!operadorUid || this.cuponForm.invalid || this.validando()) return;

    this.validando.set(true);
    const codigo = this.cuponForm.getRawValue().codigo;

    try {
      const cupon = await this.coupons.buscarPorCodigo(codigo);
      if (!cupon) {
        this.alerts.error('Ese código no existe.', 'Revisá que esté bien escrito.');
        return;
      }
      if (cupon.estado === 'usado') {
        this.alerts.error('Ese cupón ya fue utilizado.', 'Revisá "Mis cupones" en la cuenta del socio antes de entregar el premio de nuevo.');
        return;
      }
      if (cupon.estado === 'vencido' || new Date(cupon.vencimiento) < new Date()) {
        this.alerts.error('Ese cupón está vencido.');
        return;
      }

      const confirmado = await this.alerts.confirmar(`¿Entregar a ${cupon.socioNombre}?`, {
        sugerencia: this.detalleCupon(cupon),
        textoConfirmar: 'Sí, entregar y marcar usado',
      });
      if (!confirmado) return;

      const quemado = await this.coupons.quemar(codigo, operadorUid);
      this.alerts.ok(`Cupón válido y marcado como usado. ${this.detalleCupon(quemado)} — ${quemado.socioNombre}.`);
      this.cuponForm.reset();
    } catch (error) {
      this.alerts.error(
        mensajeDeError(error),
        'Si el socio insiste en que el cupón es válido, revisá "Mis cupones" en su cuenta y avisale a soporte antes de entregar el premio.',
      );
    } finally {
      this.validando.set(false);
    }
  }

  async darDeAlta(): Promise<void> {
    this.altaForm.markAllAsTouched();
    if (this.altaForm.invalid || this.dandoAlta()) return;

    // Crea cuenta de Auth + ficha en Firestore: un DNI o correo mal tipeados quedan
    // registrados así, y corregirlos después implica borrar la cuenta y volver a cargarla.
    const confirmado = await this.alerts.confirmar('¿Verificaste que los datos ingresados son correctos?', {
      textoConfirmar: 'Sí, dar de alta',
    });
    if (!confirmado) return;

    this.dandoAlta.set(true);

    try {
      const datos = this.altaForm.getRawValue();
      if (await this.users.existeDni(datos.dni)) {
        this.alerts.error('Ese DNI ya está registrado en el club.');
        return;
      }

      const ficha = await this.auth.altaEnCaja(datos);
      this.alerts.ok(`${nombreCompleto(ficha)} quedó dado de alta. Le enviamos un correo a ${ficha.email} para elegir su contraseña.`);
      this.altaForm.reset();
      // Ya NO lo deja seleccionado en "Cargar compra": el alta no siempre termina en una
      // compra en el momento (alguien mayor que pidió que le crearan la cuenta, o que se
      // va a quedar pensando qué comprar y vuelve después) — asumir que sí generaba
      // justo la confusión contraria a la que arregla esto: el socio aparecía ahí sin
      // que el operador lo buscara. Se limpia igual la búsqueda (valor Y estado touched):
      // si el operador había tocado el campo antes sin buscar nada, el error "Ingresá un
      // DNI o correo" quedaba pegado y parecía que algo había salido mal con el alta.
      this.busquedaForm.reset();
      this.errorBusqueda.set('');
    } catch (error) {
      this.alerts.error(
        mensajeDeError(error),
        'Si el socio ya te dio sus datos, avisale a soporte antes de volver a intentar el alta.',
      );
    } finally {
      this.dandoAlta.set(false);
    }
  }
}
