import type { CallableRequest } from 'firebase-functions/v2/https';
import { describe, expect, it, vi } from 'vitest';
import { crearFirestoreFalso } from './test-fake-firestore.js';

const firestoreFalso = crearFirestoreFalso();

/** Fake mínimo del bucket de Storage: solo lo que usan subirFoto/borrarFoto. */
function crearStorageFalso() {
  const archivos = new Map<string, { contentType: string; buffer: Buffer }>();
  const saveMock = vi.fn(async (path: string, buffer: Buffer, contentType: string) => {
    archivos.set(path, { contentType, buffer });
  });
  const deleteMock = vi.fn(async (path: string) => {
    if (!archivos.has(path)) {
      const error = new Error('No existe') as Error & { code: number };
      error.code = 404;
      throw error;
    }
    archivos.delete(path);
  });

  return {
    archivos,
    saveMock,
    deleteMock,
    bucket() {
      return {
        name: 'club-sharks.firebasestorage.app',
        file(path: string) {
          return {
            save: (buffer: Buffer, opciones: { metadata: { contentType: string } }) =>
              saveMock(path, buffer, opciones.metadata.contentType),
            delete: () => deleteMock(path),
          };
        },
      };
    },
  };
}

const storageFalso = crearStorageFalso();

vi.mock('./admin.js', () => ({
  db: firestoreFalso,
  storage: storageFalso,
}));

const { subirFoto, borrarFoto } = await import('./fotos.js');

function pedido(uid: string | undefined, data: Record<string, unknown>): CallableRequest {
  return { auth: uid ? { uid, token: {} as never } : undefined, data } as CallableRequest;
}

async function crearUsuario(uid: string, role: 'admin' | 'socio') {
  await firestoreFalso.collection('users').doc(uid).set({ uid, role });
}

const PNG_1X1_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

describe('subirFoto', () => {
  it('exige sesión iniciada', async () => {
    await expect(
      subirFoto.run(pedido(undefined, { coleccion: 'premios', id: '1', contenidoBase64: 'x', contentType: 'image/png' })),
    ).rejects.toThrow('Necesitás iniciar sesión.');
  });

  it('exige que el llamador sea admin', async () => {
    await crearUsuario('socio-1', 'socio');
    await expect(
      subirFoto.run(
        pedido('socio-1', { coleccion: 'premios', id: '1', contenidoBase64: 'x', contentType: 'image/png' }),
      ),
    ).rejects.toThrow('Solo un administrador puede hacer esto.');
  });

  it('exige una colección válida', async () => {
    await crearUsuario('admin-1', 'admin');
    await expect(
      subirFoto.run(
        pedido('admin-1', { coleccion: 'otracosa', id: '1', contenidoBase64: 'x', contentType: 'image/png' }),
      ),
    ).rejects.toThrow('Colección inválida.');
  });

  it('exige que el content-type sea de imagen', async () => {
    await crearUsuario('admin-2', 'admin');
    await expect(
      subirFoto.run(
        pedido('admin-2', {
          coleccion: 'premios',
          id: '1',
          contenidoBase64: PNG_1X1_BASE64,
          contentType: 'application/pdf',
        }),
      ),
    ).rejects.toThrow('El archivo tiene que ser una imagen.');
  });

  it('rechaza un archivo de más de 5MB (ya decodificado)', async () => {
    await crearUsuario('admin-3', 'admin');
    const grande = Buffer.alloc(5 * 1024 * 1024 + 1).toString('base64');
    await expect(
      subirFoto.run(
        pedido('admin-3', { coleccion: 'premios', id: '1', contenidoBase64: grande, contentType: 'image/png' }),
      ),
    ).rejects.toThrow('La imagen no puede pesar más de 5MB.');
  });

  it('sube el archivo al path de la colección y guarda la URL pública en el documento', async () => {
    await crearUsuario('admin-4', 'admin');
    await firestoreFalso.collection('rewards').doc('premio-1').set({ nombre: 'Medias', fotoUrl: null });

    const resultado = await subirFoto.run(
      pedido('admin-4', {
        coleccion: 'premios',
        id: 'premio-1',
        contenidoBase64: PNG_1X1_BASE64,
        contentType: 'image/png',
      }),
    );

    expect(storageFalso.saveMock).toHaveBeenCalledWith(
      'premios/premio-1',
      expect.any(Buffer),
      'image/png',
    );
    const urlEsperada =
      'https://firebasestorage.googleapis.com/v0/b/club-sharks.firebasestorage.app/o/premios%2Fpremio-1?alt=media';
    expect(resultado).toEqual({ fotoUrl: urlEsperada });

    const doc = await firestoreFalso.collection('rewards').doc('premio-1').get();
    expect(doc.data()?.['fotoUrl']).toBe(urlEsperada);
  });

  it('funciona igual para comercios, contra la colección "comercios" de Firestore', async () => {
    await crearUsuario('admin-5', 'admin');
    await firestoreFalso.collection('comercios').doc('comercio-1').set({ nombre: 'Gimnasio', fotoUrl: null });

    await subirFoto.run(
      pedido('admin-5', {
        coleccion: 'comercios',
        id: 'comercio-1',
        contenidoBase64: PNG_1X1_BASE64,
        contentType: 'image/png',
      }),
    );

    expect(storageFalso.saveMock).toHaveBeenCalledWith('comercios/comercio-1', expect.any(Buffer), 'image/png');
    const doc = await firestoreFalso.collection('comercios').doc('comercio-1').get();
    expect(doc.data()?.['fotoUrl']).toContain('comercios%2Fcomercio-1');
  });
});

describe('borrarFoto', () => {
  it('exige que el llamador sea admin', async () => {
    await crearUsuario('socio-2', 'socio');
    await expect(borrarFoto.run(pedido('socio-2', { coleccion: 'premios', id: '1' }))).rejects.toThrow(
      'Solo un administrador puede hacer esto.',
    );
  });

  it('borra el archivo y limpia el campo en el documento', async () => {
    await crearUsuario('admin-6', 'admin');
    await firestoreFalso.collection('rewards').doc('premio-2').set({ nombre: 'Gorra', fotoUrl: 'algo' });
    storageFalso.archivos.set('premios/premio-2', { contentType: 'image/png', buffer: Buffer.from('x') });

    const resultado = await borrarFoto.run(pedido('admin-6', { coleccion: 'premios', id: 'premio-2' }));

    expect(resultado).toEqual({ ok: true });
    expect(storageFalso.archivos.has('premios/premio-2')).toBe(false);
    const doc = await firestoreFalso.collection('rewards').doc('premio-2').get();
    expect(doc.data()?.['fotoUrl']).toBeNull();
  });

  it('si nunca tuvo foto (404 en Storage), igual limpia el campo sin romperse', async () => {
    await crearUsuario('admin-7', 'admin');
    await firestoreFalso.collection('rewards').doc('premio-3').set({ nombre: 'Bolso', fotoUrl: null });

    await expect(borrarFoto.run(pedido('admin-7', { coleccion: 'premios', id: 'premio-3' }))).resolves.toEqual({
      ok: true,
    });
  });
});
