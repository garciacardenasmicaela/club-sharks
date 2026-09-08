/**
 * Fake mínimo de Firestore para testear lógica de negocio que vive en transacciones
 * (`db.runTransaction`) sin pegarle a Firestore real ni levantar el emulador. Cubre
 * exactamente lo que usan las funciones de `puntos.ts`/similares: doc get/set/update,
 * queries de una sola condición encadenadas con `where`, y transacciones que resuelven
 * sus lecturas contra el mismo store en memoria. No pretende ser un mock general de
 * Firestore — si una función nueva necesita algo que no está acá (agregaciones, batches
 * más grandes, cursors), es mejor extenderlo a propósito que generalizar de más.
 */

type Doc = Record<string, unknown>;
type Operador = '==' | '!=' | '>=' | '<=' | '>' | '<';

function cumple(valor: unknown, operador: Operador, esperado: unknown): boolean {
  switch (operador) {
    case '==':
      return valor === esperado;
    case '!=':
      return valor !== esperado;
    case '>=':
      return (valor as never) >= (esperado as never);
    case '<=':
      return (valor as never) <= (esperado as never);
    case '>':
      return (valor as never) > (esperado as never);
    case '<':
      return (valor as never) < (esperado as never);
  }
}

export function crearFirestoreFalso() {
  const coleccion = new Map<string, Map<string, Doc>>();
  let autoId = 0;

  function mapaDe(nombre: string): Map<string, Doc> {
    if (!coleccion.has(nombre)) coleccion.set(nombre, new Map());
    return coleccion.get(nombre)!;
  }

  function snapDoc(id: string, data: Doc | undefined) {
    return { id, exists: data !== undefined, data: () => data };
  }

  function query(nombre: string, filtros: [string, Operador, unknown][]) {
    return {
      where(campo: string, operador: Operador, valor: unknown) {
        return query(nombre, [...filtros, [campo, operador, valor]]);
      },
      limit() {
        return this;
      },
      async get() {
        const docs = [...mapaDe(nombre).entries()]
          .filter(([, data]) => filtros.every(([campo, operador, valor]) => cumple(data[campo], operador, valor)))
          .map(([id, data]) => snapDoc(id, data));
        return { docs, size: docs.length, empty: docs.length === 0 };
      },
    };
  }

  function refDoc(nombre: string, id?: string) {
    const docId = id ?? `auto-${++autoId}`;
    return {
      id: docId,
      async get() {
        return snapDoc(docId, mapaDe(nombre).get(docId));
      },
      async set(data: Doc, _opciones?: { merge?: boolean }) {
        mapaDe(nombre).set(docId, { ...data });
      },
      // Igual que la real: falla si el documento YA existe. Lo usan los patrones de
      // "reservar antes de hacer el trabajo" (códigos de cupón únicos, idempotencia por
      // socio+fecha en cumpleanos.ts) fuera de una transacción — sin esto, un `.create()`
      // sobre un doc ref plano no existía en el fake y tiraba "is not a function", que un
      // `try { ... } catch { continue }` alrededor confundía con "ya existía" en silencio.
      async create(data: Doc) {
        if (mapaDe(nombre).has(docId)) throw new Error(`create sobre doc ya existente: ${nombre}/${docId}`);
        mapaDe(nombre).set(docId, { ...data });
      },
      async update(patch: Doc) {
        const actual = mapaDe(nombre).get(docId);
        if (!actual) throw new Error(`update sobre doc inexistente: ${nombre}/${docId}`);
        mapaDe(nombre).set(docId, { ...actual, ...patch });
      },
      async delete() {
        mapaDe(nombre).delete(docId);
      },
    };
  }

  function collection(nombre: string) {
    return {
      doc(id?: string) {
        return refDoc(nombre, id);
      },
      where(campo: string, operador: Operador, valor: unknown) {
        return query(nombre, [[campo, operador, valor]]);
      },
      async add(data: Doc) {
        const ref = refDoc(nombre);
        await ref.set(data);
        return ref;
      },
      async get() {
        return query(nombre, []).get();
      },
    };
  }

  async function runTransaction(fn: (tx: ReturnType<typeof crearTx>) => Promise<unknown>) {
    const escrituras: Array<() => Promise<void>> = [];
    const tx = crearTx(escrituras);
    const resultado = await fn(tx);
    for (const escritura of escrituras) await escritura();
    return resultado;
  }

  function crearTx(escrituras: Array<() => Promise<void>>) {
    return {
      // Sirve tanto para un docRef como para una query: ambos exponen un `.get()` async
      // con la forma que Firestore espera de `Transaction.get`.
      async get(refOQuery: { get: () => Promise<unknown> }) {
        return refOQuery.get();
      },
      set(ref: ReturnType<typeof refDoc>, data: Doc) {
        escrituras.push(() => ref.set(data));
      },
      update(ref: ReturnType<typeof refDoc>, patch: Doc) {
        escrituras.push(() => ref.update(patch));
      },
      create(ref: ReturnType<typeof refDoc>, data: Doc) {
        escrituras.push(() => ref.set(data));
      },
      delete(ref: ReturnType<typeof refDoc>) {
        escrituras.push(() => ref.delete());
      },
    };
  }

  function batch() {
    const ops: Array<() => Promise<void>> = [];
    return {
      delete(ref: ReturnType<typeof refDoc>) {
        ops.push(() => ref.delete());
      },
      set(ref: ReturnType<typeof refDoc>, data: Doc) {
        ops.push(() => ref.set(data));
      },
      update(ref: ReturnType<typeof refDoc>, patch: Doc) {
        ops.push(() => ref.update(patch));
      },
      async commit() {
        for (const op of ops) await op();
      },
    };
  }

  return { collection, runTransaction, batch };
}
