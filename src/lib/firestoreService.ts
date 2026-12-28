import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { DEFAULT_PREGUNTAS, DEFAULT_SECCIONES } from '../data/defaultForm';
import type {
  AbcProducto,
  AdminUser,
  ConfiguracionAbc,
  ConfiguracionFormulario,
  CriterioAbc,
  Entrevista,
  Pregunta,
  PreguntaSnapshot,
  RespuestaDetalle,
  Seccion,
  SeccionSnapshot,
  VersionFormulario,
} from '../types/sileva';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  generateAccessToken,
  generateSafeId,
  handleFirestoreError,
  OperationType,
} from './firebase';

// ---------------------------------------------------------------------------
// Defensive sanitizers matching firebase-blueprint.json & firestore.rules
// ---------------------------------------------------------------------------
function cleanText(value: string | undefined, maxLen: number): string {
  return (value ?? '').trim().slice(0, maxLen);
}

function cleanOptionalText(value: string | undefined, maxLen: number): string | undefined {
  const t = (value ?? '').trim().slice(0, maxLen);
  return t.length > 0 ? t : undefined;
}

function toSeccionSnapshot(s: Seccion | SeccionSnapshot): SeccionSnapshot {
  const snap: SeccionSnapshot = {
    id: s.id,
    nombre: cleanText(s.nombre, 160),
    orden: Number.isFinite(s.orden) ? Math.max(0, Math.min(1000, Number(s.orden))) : 0,
    estado: s.estado === 'archivada' ? 'archivada' : 'activa',
  };
  const desc = cleanOptionalText(s.descripcion, 600);
  if (desc) snap.descripcion = desc;
  return snap;
}

function toPreguntaSnapshot(p: Pregunta | PreguntaSnapshot): PreguntaSnapshot {
  const snap: PreguntaSnapshot = {
    id: p.id,
    texto: cleanText(p.texto, 600),
    tipo: p.tipo,
    opciones: (p.opciones ?? [])
      .map((o) => cleanText(o, 160))
      .filter((o) => o.length > 0)
      .slice(0, 30),
    seccionId: p.seccionId,
    orden: Number.isFinite(p.orden) ? Math.max(0, Math.min(5000, Number(p.orden))) : 0,
    estado: p.estado === 'archivada' ? 'archivada' : 'activa',
    obligatoria: Boolean(p.obligatoria),
  };

  const desc = cleanOptionalText(p.descripcion, 600);
  if (desc) snap.descripcion = desc;

  if (typeof p.maxSeleccion === 'number' && p.maxSeleccion >= 1 && p.maxSeleccion <= 30) {
    snap.maxSeleccion = Math.round(p.maxSeleccion);
  }
  if (p.permitirNoConoce) {
    snap.permitirNoConoce = true;
    const etiq = cleanOptionalText(p.etiquetaNoConoce, 100);
    if (etiq) snap.etiquetaNoConoce = etiq;
  }
  const extraLabel = cleanOptionalText(p.textoAdicionalEtiqueta, 160);
  if (extraLabel) snap.textoAdicionalEtiqueta = extraLabel;

  if (p.textoAdicionalOpciones && p.textoAdicionalOpciones.length > 0) {
    snap.textoAdicionalOpciones = p.textoAdicionalOpciones
      .map((o) => cleanText(o, 160))
      .filter((o) => o.length > 0)
      .slice(0, 30);
  }
  const minLabel = cleanOptionalText(p.escalaMinLabel, 80);
  if (minLabel) snap.escalaMinLabel = minLabel;
  const maxLabel = cleanOptionalText(p.escalaMaxLabel, 80);
  if (maxLabel) snap.escalaMaxLabel = maxLabel;

  return snap;
}

function buildSeccionWritePayload(s: SeccionSnapshot, includeCreatedAt: boolean) {
  const payload: Record<string, unknown> = {
    id: s.id,
    nombre: cleanText(s.nombre, 160),
    orden: Math.max(0, Math.min(1000, Number(s.orden) || 0)),
    estado: s.estado,
    updatedAt: serverTimestamp(),
  };
  if (s.descripcion) payload.descripcion = cleanText(s.descripcion, 600);
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function buildPreguntaWritePayload(p: PreguntaSnapshot, includeCreatedAt: boolean) {
  const clean = toPreguntaSnapshot(p);
  const payload: Record<string, unknown> = {
    id: clean.id,
    texto: clean.texto,
    tipo: clean.tipo,
    opciones: clean.opciones,
    seccionId: clean.seccionId,
    orden: clean.orden,
    estado: clean.estado,
    obligatoria: clean.obligatoria,
    updatedAt: serverTimestamp(),
  };
  if (clean.descripcion) payload.descripcion = clean.descripcion;
  if (clean.maxSeleccion !== undefined) payload.maxSeleccion = clean.maxSeleccion;
  if (clean.permitirNoConoce !== undefined) payload.permitirNoConoce = clean.permitirNoConoce;
  if (clean.etiquetaNoConoce) payload.etiquetaNoConoce = clean.etiquetaNoConoce;
  if (clean.textoAdicionalEtiqueta) payload.textoAdicionalEtiqueta = clean.textoAdicionalEtiqueta;
  if (clean.textoAdicionalOpciones) payload.textoAdicionalOpciones = clean.textoAdicionalOpciones;
  if (clean.escalaMinLabel) payload.escalaMinLabel = clean.escalaMinLabel;
  if (clean.escalaMaxLabel) payload.escalaMaxLabel = clean.escalaMaxLabel;
  if (includeCreatedAt) payload.createdAt = serverTimestamp();
  return payload;
}

function sanitizeRespuestas(raw: Record<string, RespuestaDetalle>): Record<string, RespuestaDetalle> {
  const result: Record<string, RespuestaDetalle> = {};
  const entries = Object.entries(raw).slice(0, 150);
  for (const [k, v] of entries) {
    if (!v || typeof v !== 'object') continue;
    const item: RespuestaDetalle = {
      valor: v.valor === undefined ? null : v.valor,
    };
    if (v.noConoce) item.noConoce = true;
    if (typeof v.adicional === 'string' && v.adicional.trim().length > 0) {
      item.adicional = v.adicional.trim().slice(0, 2000);
    }
    if (typeof item.valor === 'string') {
      item.valor = item.valor.slice(0, 4000);
    } else if (Array.isArray(item.valor)) {
      item.valor = item.valor.map((x) => String(x).slice(0, 200)).slice(0, 30);
    }
    result[k] = item;
  }
  return result;
}

// ---------------------------------------------------------------------------
// Admin Authorization check
// ---------------------------------------------------------------------------
export async function checkIsAuthorizedAdmin(uid: string, email: string | null, emailVerified: boolean): Promise<boolean> {
  if (!uid || !emailVerified) return false;
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `admins/${uid}`);
  }
}

export async function listAdmins(): Promise<AdminUser[]> {
  try {
    const q = query(collection(db, 'admins'), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AdminUser);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'admins');
  }
}

export async function addAuthorizedAdmin(uid: string, email: string, nombre?: string): Promise<void> {
  const cleanUid = cleanText(uid, 128);
  const cleanEmail = cleanText(email, 200);
  if (!/^[a-zA-Z0-9_-]+$/.test(cleanUid)) {
    throw new Error('El UID debe contener solo letras, números, guiones o guiones bajos.');
  }
  if (!auth.currentUser) throw new Error('Debes iniciar sesión como administrador.');
  try {
    const payload: Record<string, unknown> = {
      uid: cleanUid,
      email: cleanEmail,
      addedBy: auth.currentUser.uid,
      createdAt: serverTimestamp(),
    };
    const n = cleanOptionalText(nombre, 160);
    if (n) payload.nombre = n;
    await setDoc(doc(db, 'admins', cleanUid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `admins/${cleanUid}`);
  }
}

export async function removeAuthorizedAdmin(uid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'admins', uid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `admins/${uid}`);
  }
}

// ---------------------------------------------------------------------------
// Real-time Form Subscriptions (Public reads ONLY active items; Admin reads all)
// ---------------------------------------------------------------------------
export function subscribeActiveSecciones(
  onData: (secciones: Seccion[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'secciones'),
    where('estado', '==', 'activa'),
    limit(30)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Seccion)
        .sort((a, b) => a.orden - b.orden);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'secciones');
    }
  );
}

export function subscribeActivePreguntas(
  onData: (preguntas: Pregunta[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(
    collection(db, 'preguntas'),
    where('estado', '==', 'activa'),
    limit(120)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Pregunta)
        .sort((a, b) => a.orden - b.orden);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'preguntas');
    }
  );
}

export function subscribeAllSeccionesAdmin(
  onData: (secciones: Seccion[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'secciones'), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Seccion)
        .sort((a, b) => a.orden - b.orden);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'secciones');
    }
  );
}

export function subscribeAllPreguntasAdmin(
  onData: (preguntas: Pregunta[]) => void,
  onError?: (err: Error) => void
): Unsubscribe {
  const q = query(collection(db, 'preguntas'), limit(120));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => d.data() as Pregunta)
        .sort((a, b) => a.orden - b.orden);
      onData(items);
    },
    (error) => {
      if (onError) onError(error);
      else handleFirestoreError(error, OperationType.LIST, 'preguntas');
    }
  );
}

export async function getConfigFormulario(): Promise<ConfiguracionFormulario | null> {
  try {
    const snap = await getDoc(doc(db, 'configuracion', 'formulario'));
    if (!snap.exists()) return null;
    return snap.data() as ConfiguracionFormulario;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'configuracion/formulario');
  }
}

export async function getConfigAbc(): Promise<ConfiguracionAbc> {
  try {
    const snap = await getDoc(doc(db, 'configuracion', 'abc'));
    if (!snap.exists()) {
      return {
        id: 'abc',
        limiteA: 80,
        limiteB: 15,
        moneda: 'COP',
        criterioPrincipal: 'valor_ventas',
      };
    }
    return snap.data() as ConfiguracionAbc;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, 'configuracion/abc');
  }
}

export async function saveConfigAbc(
  limiteA: number,
  limiteB: number,
  moneda: string,
  criterioPrincipal: CriterioAbc
): Promise<void> {
  const cleanA = Math.max(1, Math.min(98, Math.round(limiteA)));
  const cleanB = Math.max(1, Math.min(99 - cleanA, Math.round(limiteB)));
  try {
    await setDoc(doc(db, 'configuracion', 'abc'), {
      id: 'abc',
      limiteA: cleanA,
      limiteB: cleanB,
      moneda: cleanText(moneda || 'COP', 16),
      criterioPrincipal,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'configuracion/abc');
  }
}

// ---------------------------------------------------------------------------
// Initial Seed (Explicit Admin Action ONLY — never runs automatically on mount)
// ---------------------------------------------------------------------------
export async function seedInitialForm(): Promise<VersionFormulario> {
  if (!auth.currentUser) throw new Error('Debes iniciar sesión como administrador.');
  try {
    const existingCfg = await getDoc(doc(db, 'configuracion', 'formulario'));
    if (existingCfg.exists() && (existingCfg.data() as ConfiguracionFormulario).seeded) {
      throw new Error('El formulario inicial ya fue creado anteriormente.');
    }

    const batch = writeBatch(db);
    for (const sec of DEFAULT_SECCIONES) {
      batch.set(doc(db, 'secciones', sec.id), buildSeccionWritePayload(sec, true));
    }
    for (const preg of DEFAULT_PREGUNTAS) {
      batch.set(doc(db, 'preguntas', preg.id), buildPreguntaWritePayload(preg, true));
    }

    const versionId = 'ver_0001_inicial';
    const versionPayload = {
      id: versionId,
      numeroVersion: 1,
      descripcionCambios: 'Estructura inicial del formulario SILEVA STORE (6 secciones y 35 preguntas).',
      totalPreguntas: DEFAULT_PREGUNTAS.length,
      totalSecciones: DEFAULT_SECCIONES.length,
      preguntasIncluidas: DEFAULT_PREGUNTAS.map(toPreguntaSnapshot),
      seccionesIncluidas: DEFAULT_SECCIONES.map(toSeccionSnapshot),
      autorUid: auth.currentUser.uid,
      autorEmail: auth.currentUser.email ?? '',
      createdAt: serverTimestamp(),
    };
    batch.set(doc(db, 'versiones', versionId), versionPayload);

    batch.set(doc(db, 'configuracion', 'formulario'), {
      id: 'formulario',
      versionActual: versionId,
      numeroVersion: 1,
      totalPreguntas: DEFAULT_PREGUNTAS.length,
      totalSecciones: DEFAULT_SECCIONES.length,
      seeded: true,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    return {
      ...versionPayload,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    if (error instanceof Error && error.message.includes('ya fue creado')) {
      throw error;
    }
    handleFirestoreError(error, OperationType.WRITE, 'secciones/preguntas/versiones');
  }
}

// ---------------------------------------------------------------------------
// Admin Form CRUD (Sections, Questions, Reordering, Version Creation)
// ---------------------------------------------------------------------------
export async function saveSeccion(
  seccion: SeccionSnapshot,
  isNew: boolean
): Promise<void> {
  try {
    const ref = doc(db, 'secciones', seccion.id);
    if (isNew) {
      await setDoc(ref, buildSeccionWritePayload(seccion, true));
    } else {
      await updateDoc(ref, buildSeccionWritePayload(seccion, false));
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `secciones/${seccion.id}`
    );
  }
}

export async function deleteEmptySeccion(seccionId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'secciones', seccionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `secciones/${seccionId}`);
  }
}

export async function savePregunta(
  pregunta: PreguntaSnapshot,
  isNew: boolean
): Promise<void> {
  try {
    const ref = doc(db, 'preguntas', pregunta.id);
    if (isNew) {
      await setDoc(ref, buildPreguntaWritePayload(pregunta, true));
    } else {
      await updateDoc(ref, buildPreguntaWritePayload(pregunta, false));
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `preguntas/${pregunta.id}`
    );
  }
}

export async function archivePregunta(preguntaId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'preguntas', preguntaId), {
      estado: 'archivada',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `preguntas/${preguntaId}`);
  }
}

export async function batchReorderPreguntas(
  updates: Array<{ id: string; orden: number; seccionId: string }>
): Promise<void> {
  if (updates.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const u of updates) {
      batch.update(doc(db, 'preguntas', u.id), {
        orden: Math.max(0, Math.min(5000, u.orden)),
        seccionId: u.seccionId,
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'preguntas');
  }
}

export async function batchReorderSecciones(
  updates: Array<{ id: string; orden: number }>
): Promise<void> {
  if (updates.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const u of updates) {
      batch.update(doc(db, 'secciones', u.id), {
        orden: Math.max(0, Math.min(1000, u.orden)),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, 'secciones');
  }
}

export async function publishFormVersion(
  seccionesActivas: SeccionSnapshot[],
  preguntasActivas: PreguntaSnapshot[],
  descripcionCambios: string
): Promise<VersionFormulario> {
  if (!auth.currentUser) throw new Error('Debes iniciar sesión como administrador.');
  try {
    const cfgSnap = await getDoc(doc(db, 'configuracion', 'formulario'));
    const currentNum = cfgSnap.exists()
      ? Number((cfgSnap.data() as ConfiguracionFormulario).numeroVersion ?? 0)
      : 0;
    const nextNum = currentNum + 1;
    const versionId = generateSafeId(`ver_${String(nextNum).padStart(4, '0')}`);

    const cleanSecs = [...seccionesActivas]
      .filter((s) => s.estado === 'activa')
      .sort((a, b) => a.orden - b.orden)
      .slice(0, 30)
      .map(toSeccionSnapshot);
    const cleanPregs = [...preguntasActivas]
      .filter((p) => p.estado === 'activa')
      .sort((a, b) => a.orden - b.orden)
      .slice(0, 120)
      .map(toPreguntaSnapshot);

    const versionDoc = {
      id: versionId,
      numeroVersion: nextNum,
      descripcionCambios: cleanText(
        descripcionCambios || 'Actualización de estructura del formulario.',
        500
      ),
      totalPreguntas: cleanPregs.length,
      totalSecciones: cleanSecs.length,
      preguntasIncluidas: cleanPregs,
      seccionesIncluidas: cleanSecs,
      autorUid: auth.currentUser.uid,
      autorEmail: auth.currentUser.email ?? '',
      createdAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(doc(db, 'versiones', versionId), versionDoc);
    batch.set(doc(db, 'configuracion', 'formulario'), {
      id: 'formulario',
      versionActual: versionId,
      numeroVersion: nextNum,
      totalPreguntas: cleanPregs.length,
      totalSecciones: cleanSecs.length,
      seeded: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...versionDoc,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'versiones');
  }
}

export async function listVersiones(): Promise<VersionFormulario[]> {
  try {
    const q = query(
      collection(db, 'versiones'),
      orderBy('numeroVersion', 'desc'),
      limit(50)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as VersionFormulario);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'versiones');
  }
}

export async function restoreFormVersion(
  targetVersion: VersionFormulario,
  currentSecciones: Seccion[],
  currentPreguntas: Pregunta[]
): Promise<VersionFormulario> {
  if (!auth.currentUser) throw new Error('Debes iniciar sesión como administrador.');
  try {
    const targetSecIds = new Set(targetVersion.seccionesIncluidas.map((s) => s.id));
    const targetPregIds = new Set(targetVersion.preguntasIncluidas.map((p) => p.id));

    const batch = writeBatch(db);

    // Restore sections from target version
    for (const sec of targetVersion.seccionesIncluidas) {
      const exists = currentSecciones.some((c) => c.id === sec.id);
      batch.set(
        doc(db, 'secciones', sec.id),
        buildSeccionWritePayload({ ...sec, estado: 'activa' }, !exists),
        { merge: true }
      );
    }
    // Archive sections not present in target version (preserving historical integrity)
    for (const curSec of currentSecciones) {
      if (!targetSecIds.has(curSec.id) && curSec.estado !== 'archivada') {
        batch.update(doc(db, 'secciones', curSec.id), {
          estado: 'archivada',
          updatedAt: serverTimestamp(),
        });
      }
    }

    // Restore questions from target version
    for (const preg of targetVersion.preguntasIncluidas) {
      const exists = currentPreguntas.some((c) => c.id === preg.id);
      batch.set(
        doc(db, 'preguntas', preg.id),
        buildPreguntaWritePayload({ ...preg, estado: 'activa' }, !exists),
        { merge: true }
      );
    }
    // Archive questions not in target version
    for (const curPreg of currentPreguntas) {
      if (!targetPregIds.has(curPreg.id) && curPreg.estado !== 'archivada') {
        batch.update(doc(db, 'preguntas', curPreg.id), {
          estado: 'archivada',
          updatedAt: serverTimestamp(),
        });
      }
    }

    await batch.commit();

    // Create a brand new immutable version entry for the restoration
    return await publishFormVersion(
      targetVersion.seccionesIncluidas,
      targetVersion.preguntasIncluidas,
      `Restauración de la versión #${targetVersion.numeroVersion} (${targetVersion.descripcionCambios.slice(0, 120)}).`
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'versiones/restore');
  }
}

// ---------------------------------------------------------------------------
// Interviews (Respondent create/resume/submit + Admin management)
// ---------------------------------------------------------------------------
export async function saveEntrevista(params: {
  id?: string;
  accessToken?: string;
  estado: 'en_progreso' | 'completada';
  versionFormularioId: string;
  numeroVersion: number;
  nombreEntrevistada?: string;
  progresoPorcentaje: number;
  seccionActualIndex: number;
  respuestas: Record<string, RespuestaDetalle>;
  preguntasSnapshot: PreguntaSnapshot[];
  seccionesSnapshot: SeccionSnapshot[];
  isExistingDoc: boolean;
}): Promise<{ id: string; accessToken: string }> {
  const id = params.id && /^[a-zA-Z0-9_-]+$/.test(params.id) ? params.id : generateSafeId('ent');
  const accessToken =
    params.accessToken && params.accessToken.length >= 16
      ? params.accessToken
      : generateAccessToken();
  const nowIso = new Date().toISOString();

  const cleanRespuestas = sanitizeRespuestas(params.respuestas);
  const cleanNombre = cleanOptionalText(params.nombreEntrevistada, 160);

  try {
    const ref = doc(db, 'entrevistas', id);
    if (params.isExistingDoc) {
      const updatePayload: Record<string, unknown> = {
        id,
        accessToken,
        estado: params.estado,
        fechaRealizacion: nowIso,
        versionFormularioId: params.versionFormularioId,
        numeroVersion: params.numeroVersion,
        progresoPorcentaje: Math.max(0, Math.min(100, Math.round(params.progresoPorcentaje))),
        seccionActualIndex: Math.max(0, Math.min(100, Math.round(params.seccionActualIndex))),
        respuestas: cleanRespuestas,
        updatedAt: serverTimestamp(),
      };
      if (cleanNombre) updatePayload.nombreEntrevistada = cleanNombre;
      if (params.estado === 'completada') {
        updatePayload.fechaFinalizacion = nowIso;
      }
      await updateDoc(ref, updatePayload);
    } else {
      const createPayload: Record<string, unknown> = {
        id,
        accessToken,
        fechaRealizacion: nowIso,
        estado: params.estado,
        versionFormularioId: params.versionFormularioId || 'ver_0001_inicial',
        numeroVersion: Math.max(0, Number(params.numeroVersion) || 1),
        progresoPorcentaje: Math.max(0, Math.min(100, Math.round(params.progresoPorcentaje))),
        seccionActualIndex: Math.max(0, Math.min(100, Math.round(params.seccionActualIndex))),
        respuestas: cleanRespuestas,
        preguntasSnapshot: params.preguntasSnapshot.slice(0, 120).map(toPreguntaSnapshot),
        seccionesSnapshot: params.seccionesSnapshot.slice(0, 30).map(toSeccionSnapshot),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (cleanNombre) createPayload.nombreEntrevistada = cleanNombre;
      if (params.estado === 'completada') {
        createPayload.fechaFinalizacion = nowIso;
      }
      await setDoc(ref, createPayload);
    }
    return { id, accessToken };
  } catch (error) {
    handleFirestoreError(
      error,
      params.isExistingDoc ? OperationType.UPDATE : OperationType.CREATE,
      `entrevistas/${id}`
    );
  }
}

export async function getEntrevistaById(id: string): Promise<Entrevista | null> {
  const cleanId = id.trim();
  if (!/^[a-zA-Z0-9_-]{4,128}$/.test(cleanId)) {
    throw new Error('Código de entrevista inválido.');
  }
  try {
    const snap = await getDoc(doc(db, 'entrevistas', cleanId));
    if (!snap.exists()) return null;
    return snap.data() as Entrevista;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `entrevistas/${cleanId}`);
  }
}

export async function listEntrevistas(): Promise<Entrevista[]> {
  try {
    const q = query(
      collection(db, 'entrevistas'),
      orderBy('fechaRealizacion', 'desc'),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as Entrevista);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'entrevistas');
  }
}

export async function deleteEntrevista(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'entrevistas', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `entrevistas/${id}`);
  }
}

// ---------------------------------------------------------------------------
// ABC Products CRUD (Admin only)
// ---------------------------------------------------------------------------
export async function listAbcProductos(): Promise<AbcProducto[]> {
  try {
    const q = query(collection(db, 'abc_productos'), limit(300));
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as AbcProducto);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'abc_productos');
  }
}

export async function saveAbcProducto(
  producto: Omit<AbcProducto, 'createdBy' | 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  if (!auth.currentUser) throw new Error('Debes iniciar sesión como administrador.');
  try {
    const ref = doc(db, 'abc_productos', producto.id);
    const payload: Record<string, unknown> = {
      id: producto.id,
      codigo: cleanText(producto.codigo, 80),
      nombre: cleanText(producto.nombre, 200),
      categoria: cleanText(producto.categoria || 'Sin categoría', 120),
      cantidadVendida: Math.max(0, Number(producto.cantidadVendida) || 0),
      precioUnitario: Math.max(0, Number(producto.precioUnitario) || 0),
      periodo: cleanText(producto.periodo || 'Periodo actual', 80),
      updatedAt: serverTimestamp(),
    };
    if (typeof producto.costoUnitario === 'number' && producto.costoUnitario >= 0) {
      payload.costoUnitario = producto.costoUnitario;
    }
    if (isNew) {
      payload.createdBy = auth.currentUser.uid;
      payload.createdAt = serverTimestamp();
      await setDoc(ref, payload);
    } else {
      await updateDoc(ref, payload);
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      `abc_productos/${producto.id}`
    );
  }
}

export async function batchImportAbcProductos(
  items: Array<Omit<AbcProducto, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>
): Promise<number> {
  if (!auth.currentUser) throw new Error('Debes iniciar sesión como administrador.');
  const uid = auth.currentUser.uid;
  const limited = items.slice(0, 250);
  try {
    const batch = writeBatch(db);
    for (const item of limited) {
      const id = generateSafeId('abc');
      const payload: Record<string, unknown> = {
        id,
        codigo: cleanText(item.codigo, 80),
        nombre: cleanText(item.nombre, 200),
        categoria: cleanText(item.categoria || 'Sin categoría', 120),
        cantidadVendida: Math.max(0, Number(item.cantidadVendida) || 0),
        precioUnitario: Math.max(0, Number(item.precioUnitario) || 0),
        periodo: cleanText(item.periodo || 'Sin periodo', 80),
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      if (typeof item.costoUnitario === 'number' && item.costoUnitario >= 0) {
        payload.costoUnitario = item.costoUnitario;
      }
      batch.set(doc(db, 'abc_productos', id), payload);
    }
    await batch.commit();
    return limited.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'abc_productos/import');
  }
}

export async function deleteAbcProducto(id: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'abc_productos', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `abc_productos/${id}`);
  }
}

export async function deleteAllAbcProductos(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  try {
    const chunks: string[][] = [];
    for (let i = 0; i < ids.length; i += 400) {
      chunks.push(ids.slice(i, i + 400));
    }
    for (const chunk of chunks) {
      const batch = writeBatch(db);
      for (const id of chunk) {
        batch.delete(doc(db, 'abc_productos', id));
      }
      await batch.commit();
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, 'abc_productos');
  }
}
