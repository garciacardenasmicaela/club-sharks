import type { CallableRequest } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();
vi.mock('./admin.js', () => ({ db: firestoreFalso }));

const batchSendMock = vi.fn().mockResolvedValue({ error: null });
vi.mock('./resend.js', () => ({
  REMITENTE: 'Club Sharks <club@clubsharks.com.ar>',
  RESEND_API_KEY: { name: 'RESEND_API_KEY' },
  resendClient: () => ({ batch: { send: batchSendMock } }),
}));

const { enviarCampana } = await import('./campanas.js');

function pedido(uid: string | undefined, data: Record<string, unknown>): CallableRequest {
  return { auth: uid ? { uid, token: {} as never } : undefined, data } as CallableRequest;
}

async function crearUsuario(uid: string, datos: Record<string, unknown>) {
  await firestoreFalso.collection('users').doc(uid).set({ uid, ...datos });
}

describe('enviarCampana', () => {
  it('exige sesión iniciada', async () => {
    await expect(enviarCampana.run(pedido(undefined, {}))).rejects.toThrow('Necesitás iniciar sesión.');
  });

  it('exige que el llamador sea admin', async () => {
    await crearUsuario('socio-1', { role: 'socio' });
    await expect(
      enviarCampana.run(pedido('socio-1', { asunto: 'Hola', cuerpo: 'Mensaje', tiersDestino: [] })),
    ).rejects.toThrow('Solo un administrador puede enviar campañas.');
  });

  it('exige asunto y cuerpo', async () => {
    await crearUsuario('admin-1', { role: 'admin' });
    await expect(
      enviarCampana.run(pedido('admin-1', { asunto: '', cuerpo: '', tiersDestino: [] })),
    ).rejects.toThrow('Faltan el asunto o el cuerpo del correo.');
  });

  // Bug real de producción que este test evita reintroducir: un envío directo (sin pasar
  // antes por "Guardar borrador") manda un campanaId que el cliente generó pero NUNCA
  // escribió en Firestore — el documento no existe todavía cuando llega acá. Antes se
  // guardaba con `.update()`, que tira "NOT_FOUND" sobre un doc inexistente: los correos ya
  // se habían mandado (Resend no se deshace), pero la campaña nunca quedaba en el
  // historial y la admin veía un error como si el envío entero hubiera fallado.
  it('un campanaId que todavía no existe en Firestore no rompe: crea la campaña igual', async () => {
    await crearUsuario('admin-2', { role: 'admin' });
    await crearUsuario('silver-1', {
      role: 'socio',
      activo: true,
      emailVerificado: true,
      tier: 'silver',
      email: 'silver@test.com',
    });

    const campanaId = 'id-generado-en-el-cliente-nunca-escrito';
    const resultado = await enviarCampana.run(
      pedido('admin-2', { asunto: 'Hola', cuerpo: 'Mensaje', tiersDestino: [], campanaId }),
    );

    expect(resultado).toEqual({ campanaId, destinatarios: 1 });
    expect(batchSendMock).toHaveBeenCalled();

    const doc = await firestoreFalso.collection('campaigns').doc(campanaId).get();
    expect(doc.exists).toBe(true);
    expect(doc.data()).toMatchObject({ estado: 'enviada', destinatarios: 1, asunto: 'Hola' });
  });

  it('enviar sobre un borrador ya guardado lo pasa a "enviada" preservando su creadaEn original', async () => {
    await crearUsuario('admin-3', { role: 'admin' });
    await crearUsuario('gold-1', {
      role: 'socio',
      activo: true,
      emailVerificado: true,
      tier: 'gold',
      email: 'gold@test.com',
    });

    const campanaId = 'borrador-existente';
    await firestoreFalso.collection('campaigns').doc(campanaId).set({
      asunto: 'Borrador viejo',
      cuerpo: 'Texto viejo',
      tiersDestino: [],
      estado: 'borrador',
      destinatarios: 0,
      creadaEn: '2026-01-01T00:00:00.000Z',
      enviadaEn: null,
    });

    await enviarCampana.run(pedido('admin-3', { asunto: 'Nuevo asunto', cuerpo: 'Nuevo texto', tiersDestino: [], campanaId }));

    const doc = await firestoreFalso.collection('campaigns').doc(campanaId).get();
    expect(doc.data()).toMatchObject({
      estado: 'enviada',
      asunto: 'Nuevo asunto',
      creadaEn: '2026-01-01T00:00:00.000Z', // no se pisa
    });
  });

  it('reintentar sobre una campaña que ya se había mandado no vuelve a mandar los correos', async () => {
    await crearUsuario('admin-4', { role: 'admin' });
    batchSendMock.mockClear();

    const campanaId = 'ya-enviada';
    await firestoreFalso.collection('campaigns').doc(campanaId).set({
      asunto: 'Ya se mandó',
      cuerpo: 'Texto',
      tiersDestino: [],
      estado: 'enviada',
      destinatarios: 42,
      creadaEn: '2026-01-01T00:00:00.000Z',
      enviadaEn: '2026-01-01T00:05:00.000Z',
    });

    const resultado = await enviarCampana.run(
      pedido('admin-4', { asunto: 'Ya se mandó', cuerpo: 'Texto', tiersDestino: [], campanaId }),
    );

    expect(resultado).toEqual({ campanaId, destinatarios: 42 });
    expect(batchSendMock).not.toHaveBeenCalled();
  });
});
