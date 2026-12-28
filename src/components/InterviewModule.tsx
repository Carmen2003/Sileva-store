import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Loader2,
  Printer,
  RotateCcw,
  Save,
} from 'lucide-react';
import {
  formatRespuestaTexto,
} from '../lib/exportUtils';
import {
  generateAccessToken,
  generateSafeId,
} from '../lib/firebase';
import {
  getConfigFormulario,
  getEntrevistaById,
  saveEntrevista,
  subscribeActivePreguntas,
  subscribeActiveSecciones,
} from '../lib/firestoreService';
import type {
  Pregunta,
  PreguntaSnapshot,
  RespuestaDetalle,
  SaveStatus,
  Seccion,
  SeccionSnapshot,
} from '../types/sileva';
import { ConfirmModal } from './ConfirmModal';
import { QuestionField } from './QuestionField';

const LOCAL_DRAFT_KEY = 'sileva_store_active_draft_v1';

interface LocalDraft {
  entrevistaId: string;
  accessToken: string;
  isExistingDoc: boolean;
  versionFormularioId: string;
  numeroVersion: number;
  respuestas: Record<string, RespuestaDetalle>;
  seccionActualIndex: number;
  updatedAt: string;
}

interface InterviewModuleProps {
  onBackHome: () => void;
  onGoAdmin: () => void;
}

function isRespuestaCompleta(resp: RespuestaDetalle | undefined, preg: PreguntaSnapshot): boolean {
  if (!resp) return false;
  if (preg.permitirNoConoce && resp.noConoce) return true;
  const v = resp.valor;
  if (v === null || v === undefined) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (Array.isArray(v)) return v.length > 0;
  if (typeof v === 'number') return Number.isFinite(v);
  if (typeof v === 'boolean') return true;
  return false;
}

function toPreguntaSnap(p: Pregunta): PreguntaSnapshot {
  const s: PreguntaSnapshot = {
    id: p.id,
    texto: p.texto,
    tipo: p.tipo,
    opciones: p.opciones ?? [],
    seccionId: p.seccionId,
    orden: p.orden,
    estado: p.estado,
    obligatoria: p.obligatoria,
  };
  if (p.descripcion) s.descripcion = p.descripcion;
  if (p.maxSeleccion !== undefined) s.maxSeleccion = p.maxSeleccion;
  if (p.permitirNoConoce !== undefined) s.permitirNoConoce = p.permitirNoConoce;
  if (p.etiquetaNoConoce) s.etiquetaNoConoce = p.etiquetaNoConoce;
  if (p.textoAdicionalEtiqueta) s.textoAdicionalEtiqueta = p.textoAdicionalEtiqueta;
  if (p.textoAdicionalOpciones) s.textoAdicionalOpciones = p.textoAdicionalOpciones;
  if (p.escalaMinLabel) s.escalaMinLabel = p.escalaMinLabel;
  if (p.escalaMaxLabel) s.escalaMaxLabel = p.escalaMaxLabel;
  return s;
}

function toSeccionSnap(s: Seccion): SeccionSnapshot {
  const out: SeccionSnapshot = {
    id: s.id,
    nombre: s.nombre,
    orden: s.orden,
    estado: s.estado,
  };
  if (s.descripcion) out.descripcion = s.descripcion;
  return out;
}

export function InterviewModule({ onBackHome, onGoAdmin }: InterviewModuleProps) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [secciones, setSecciones] = useState<Seccion[]>([]);
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [versionId, setVersionId] = useState('ver_0001_inicial');
  const [numeroVersion, setNumeroVersion] = useState(1);

  const [stage, setStage] = useState<'intro' | 'form' | 'review' | 'completed'>('intro');
  const [seccionIndex, setSeccionIndex] = useState(0);
  const [respuestas, setRespuestas] = useState<Record<string, RespuestaDetalle>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [entrevistaId, setEntrevistaId] = useState<string>('');
  const [accessToken, setAccessToken] = useState<string>('');
  const [isExistingDoc, setIsExistingDoc] = useState(false);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const [savedLocalDraft, setSavedLocalDraft] = useState<LocalDraft | null>(null);
  const [recoveryCode, setRecoveryCode] = useState('');
  const [recoveryError, setRecoveryError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  // Load live active sections, questions, and form version metadata from Firestore
  useEffect(() => {
    let mounted = true;
    let secLoaded = false;
    let pregLoaded = false;

    const markReady = () => {
      if (mounted && secLoaded && pregLoaded) setLoading(false);
    };

    getConfigFormulario()
      .then((cfg) => {
        if (!mounted || !cfg) return;
        if (cfg.versionActual) setVersionId(cfg.versionActual);
        if (typeof cfg.numeroVersion === 'number') setNumeroVersion(cfg.numeroVersion);
      })
      .catch(() => {
        // Non-blocking; defaults remain until admin initializes
      });

    const unsubSec = subscribeActiveSecciones(
      (items) => {
        if (!mounted) return;
        setSecciones(items);
        secLoaded = true;
        markReady();
      },
      (err) => {
        if (!mounted) return;
        setLoadError(err.message);
        setLoading(false);
      }
    );

    const unsubPreg = subscribeActivePreguntas(
      (items) => {
        if (!mounted) return;
        setPreguntas(items);
        pregLoaded = true;
        markReady();
      },
      (err) => {
        if (!mounted) return;
        setLoadError(err.message);
        setLoading(false);
      }
    );

    try {
      const raw = localStorage.getItem(LOCAL_DRAFT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as LocalDraft;
        if (parsed && parsed.entrevistaId && parsed.respuestas) {
          setSavedLocalDraft(parsed);
        }
      }
    } catch {
      // Ignore corrupt local draft
    }

    return () => {
      mounted = false;
      unsubSec();
      unsubPreg();
    };
  }, []);

  // Build ordered numbering across all active sections
  const numberedPreguntas = useMemo(() => {
    const orderedSecs = [...secciones].sort((a, b) => a.orden - b.orden);
    const list: Array<{ pregunta: Pregunta; numero: number; seccionId: string }> = [];
    let counter = 1;
    for (const sec of orderedSecs) {
      const secPregs = preguntas
        .filter((p) => p.seccionId === sec.id)
        .sort((a, b) => a.orden - b.orden);
      for (const p of secPregs) {
        list.push({ pregunta: p, numero: counter++, seccionId: sec.id });
      }
    }
    return list;
  }, [secciones, preguntas]);

  const preguntasPorSeccion = useMemo(() => {
    const map = new Map<string, Array<{ pregunta: Pregunta; numero: number }>>();
    for (const item of numberedPreguntas) {
      const arr = map.get(item.seccionId) ?? [];
      arr.push({ pregunta: item.pregunta, numero: item.numero });
      map.set(item.seccionId, arr);
    }
    return map;
  }, [numberedPreguntas]);

  const totalPreguntas = numberedPreguntas.length;
  const answeredCount = useMemo(
    () =>
      numberedPreguntas.filter((item) =>
        isRespuestaCompleta(respuestas[item.pregunta.id], item.pregunta)
      ).length,
    [numberedPreguntas, respuestas]
  );

  const progresoPct = totalPreguntas > 0 ? Math.round((answeredCount / totalPreguntas) * 100) : 0;

  // Keep local backup synced whenever user answers inside form (zero Firestore writes per keystroke!)
  useEffect(() => {
    if (stage !== 'form' && stage !== 'review') return;
    if (!entrevistaId) return;
    const draft: LocalDraft = {
      entrevistaId,
      accessToken,
      isExistingDoc,
      versionFormularioId: versionId,
      numeroVersion,
      respuestas,
      seccionActualIndex: seccionIndex,
      updatedAt: new Date().toISOString(),
    };
    try {
      localStorage.setItem(LOCAL_DRAFT_KEY, JSON.stringify(draft));
    } catch {
      // Ignore storage quota issues
    }
  }, [stage, entrevistaId, accessToken, isExistingDoc, versionId, numeroVersion, respuestas, seccionIndex]);

  const currentSeccion = secciones[seccionIndex];
  const currentItems = currentSeccion ? preguntasPorSeccion.get(currentSeccion.id) ?? [] : [];

  const getNombreEntrevistada = (): string | undefined => {
    const namePreg =
      numberedPreguntas.find((x) => x.pregunta.id === 'preg_01')?.pregunta ??
      numberedPreguntas.find(
        (x) =>
          x.pregunta.tipo === 'corta' &&
          x.pregunta.texto.toLowerCase().includes('nombre')
      )?.pregunta;
    if (!namePreg) return undefined;
    const val = respuestas[namePreg.id]?.valor;
    return typeof val === 'string' && val.trim() ? val.trim() : undefined;
  };

  const handleStartNew = () => {
    const newId = generateSafeId('ent');
    const newToken = generateAccessToken();
    setEntrevistaId(newId);
    setAccessToken(newToken);
    setIsExistingDoc(false);
    setRespuestas({});
    setErrors({});
    setSeccionIndex(0);
    setSaveStatus('idle');
    setSaveMessage('');
    setSubmitError(null);
    setStage('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleResumeLocal = () => {
    if (!savedLocalDraft) return;
    setEntrevistaId(savedLocalDraft.entrevistaId);
    setAccessToken(savedLocalDraft.accessToken || generateAccessToken());
    setIsExistingDoc(Boolean(savedLocalDraft.isExistingDoc));
    setRespuestas(savedLocalDraft.respuestas || {});
    setSeccionIndex(
      Math.min(
        Math.max(0, savedLocalDraft.seccionActualIndex || 0),
        Math.max(0, secciones.length - 1)
      )
    );
    setErrors({});
    setSaveStatus('idle');
    setStage('form');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleRecoverFromCloud = async () => {
    setRecoveryError(null);
    const code = recoveryCode.trim();
    if (!code) {
      setRecoveryError('Ingresa el código de tu entrevista guardada.');
      return;
    }
    setRecovering(true);
    try {
      const found = await getEntrevistaById(code);
      if (!found) {
        setRecoveryError('No se encontró una entrevista en progreso con ese código.');
        return;
      }
      if (found.estado === 'completada') {
        setRecoveryError('Esta entrevista ya fue finalizada y no puede editarse.');
        return;
      }
      setEntrevistaId(found.id);
      setAccessToken(found.accessToken);
      setIsExistingDoc(true);
      setRespuestas(found.respuestas || {});
      setSeccionIndex(
        Math.min(
          Math.max(0, found.seccionActualIndex || 0),
          Math.max(0, secciones.length - 1)
        )
      );
      setErrors({});
      setSaveStatus('saved');
      setSaveMessage('Entrevista recuperada desde la nube.');
      setStage('form');
    } catch (err) {
      setRecoveryError(
        err instanceof Error
          ? err.message.includes('permission')
            ? 'No fue posible consultar ese código. Verifica que la entrevista esté en progreso.'
            : 'No se pudo recuperar la entrevista. Verifica el código e intenta de nuevo.'
          : 'Error al recuperar la entrevista.'
      );
    } finally {
      setRecovering(false);
    }
  };

  const handleSaveProgress = async () => {
    if (!entrevistaId) return;
    setSaveStatus('saving');
    setSaveMessage('Guardando...');
    try {
      const result = await saveEntrevista({
        id: entrevistaId,
        accessToken,
        estado: 'en_progreso',
        versionFormularioId: versionId,
        numeroVersion,
        nombreEntrevistada: getNombreEntrevistada(),
        progresoPorcentaje: progresoPct,
        seccionActualIndex: seccionIndex,
        respuestas,
        preguntasSnapshot: numberedPreguntas.map((n) => toPreguntaSnap(n.pregunta)),
        seccionesSnapshot: secciones.map(toSeccionSnap),
        isExistingDoc,
      });
      setEntrevistaId(result.id);
      setAccessToken(result.accessToken);
      setIsExistingDoc(true);
      setSaveStatus('saved');
      setSaveMessage('Cambios guardados');
    } catch {
      setSaveStatus('error');
      setSaveMessage('Error al guardar');
    }
  };

  const validateSection = (idx: number): boolean => {
    const sec = secciones[idx];
    if (!sec) return true;
    const items = preguntasPorSeccion.get(sec.id) ?? [];
    const nextErrors: Record<string, string> = { ...errors };
    let valid = true;

    for (const { pregunta } of items) {
      if (pregunta.obligatoria && !isRespuestaCompleta(respuestas[pregunta.id], pregunta)) {
        nextErrors[pregunta.id] = 'Esta pregunta es obligatoria.';
        valid = false;
      } else {
        delete nextErrors[pregunta.id];
      }
    }
    setErrors(nextErrors);
    return valid;
  };

  const validateAll = (): { valid: boolean; firstInvalidSection: number } => {
    const nextErrors: Record<string, string> = {};
    let firstInvalidSection = -1;
    secciones.forEach((sec, idx) => {
      const items = preguntasPorSeccion.get(sec.id) ?? [];
      for (const { pregunta } of items) {
        if (pregunta.obligatoria && !isRespuestaCompleta(respuestas[pregunta.id], pregunta)) {
          nextErrors[pregunta.id] = 'Esta pregunta es obligatoria.';
          if (firstInvalidSection === -1) firstInvalidSection = idx;
        }
      }
    });
    setErrors(nextErrors);
    return { valid: Object.keys(nextErrors).length === 0, firstInvalidSection };
  };

  const handleNextSection = () => {
    validateSection(seccionIndex);
    if (seccionIndex < secciones.length - 1) {
      setSeccionIndex(seccionIndex + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setStage('review');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handlePrevSection = () => {
    if (seccionIndex > 0) {
      setSeccionIndex(seccionIndex - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleFinalize = async () => {
    setSubmitError(null);
    const { valid, firstInvalidSection } = validateAll();
    if (!valid) {
      setSubmitError(
        'Por favor completa las preguntas obligatorias pendientes antes de finalizar.'
      );
      if (firstInvalidSection >= 0) {
        setSeccionIndex(firstInvalidSection);
        setStage('form');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
      return;
    }

    setSubmitting(true);
    setSaveStatus('saving');
    try {
      const result = await saveEntrevista({
        id: entrevistaId || generateSafeId('ent'),
        accessToken: accessToken || generateAccessToken(),
        estado: 'completada',
        versionFormularioId: versionId,
        numeroVersion,
        nombreEntrevistada: getNombreEntrevistada(),
        progresoPorcentaje: 100,
        seccionActualIndex: secciones.length - 1,
        respuestas,
        preguntasSnapshot: numberedPreguntas.map((n) => toPreguntaSnap(n.pregunta)),
        seccionesSnapshot: secciones.map(toSeccionSnap),
        isExistingDoc,
      });
      setEntrevistaId(result.id);
      setIsExistingDoc(true);
      setSaveStatus('saved');
      setSaveMessage('Entrevista finalizada y guardada');
      localStorage.removeItem(LOCAL_DRAFT_KEY);
      setSavedLocalDraft(null);
      setStage('completed');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch {
      setSaveStatus('error');
      setSaveMessage('Error al guardar');
      setSubmitError(
        'No fue posible guardar la entrevista en Cloud Firestore. Verifica tu conexión e intenta nuevamente.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Loading state
  if (loading) {
    return (
      <div className="max-w-4xl mx-auto px-5 py-20 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#C4938E] mx-auto mb-3" />
        <p className="text-sm text-[#6E5D55]">
          Cargando formulario actualizado desde Cloud Firestore...
        </p>
      </div>
    );
  }

  // Connection/load error state
  if (loadError) {
    return (
      <div className="max-w-xl mx-auto px-5 py-16">
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-8 text-center">
          <CloudOff className="w-9 h-9 text-[#A65B56] mx-auto mb-3" />
          <h2 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-2">
            No se pudo conectar con la base de datos
          </h2>
          <p className="text-sm text-[#6E5D55] leading-relaxed mb-6">{loadError}</p>
          <button
            type="button"
            onClick={onBackHome}
            className="px-5 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium cursor-pointer"
          >
            Volver al inicio
          </button>
        </div>
      </div>
    );
  }

  // Honest empty state when admin hasn't initialized the Firestore form yet
  if (secciones.length === 0 || preguntas.length === 0) {
    return (
      <div className="max-w-xl mx-auto px-5 py-16">
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-8 text-center shadow-[0_8px_28px_rgba(59,47,42,0.04)]">
          <AlertCircle className="w-9 h-9 text-[#9B7B4E] mx-auto mb-3" />
          <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A] mb-2">
            Formulario pendiente de activación
          </h2>
          <p className="text-sm text-[#6E5D55] leading-relaxed mb-6">
            La base de datos de Cloud Firestore está conectada, pero el
            administrador aún no ha inicializado las secciones y preguntas de la
            entrevista. Ingresa al panel de administración para activar las 6
            secciones y 35 preguntas oficiales de SILEVA STORE.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={onGoAdmin}
              className="px-6 py-2.5 rounded-xl bg-[#C4938E] text-white text-sm font-medium hover:bg-[#B27E79] transition-colors cursor-pointer"
            >
              Ir a administración
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="px-5 py-2.5 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer"
            >
              Volver al inicio
            </button>
          </div>
        </div>
      </div>
    );
  }

  // INTRO stage
  if (stage === 'intro') {
    return (
      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-12 animate-fade-up">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-1.5 text-sm text-[#6E5D55] hover:text-[#3B2F2A] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Volver al inicio
        </button>

        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-7 sm:p-10 shadow-[0_12px_36px_rgba(59,47,42,0.05)]">
          <p className="text-xs tracking-[0.16em] text-[#9B7B4E] font-medium mb-2">
            Entrevista diagnóstica · Versión {numeroVersion}
          </p>
          <h1 className="font-editorial text-4xl font-semibold text-[#3B2F2A] mb-4">
            Diagnóstico de distribución en planta
          </h1>
          <p className="text-[15px] text-[#6E5D55] leading-relaxed mb-6">
            Esta entrevista está dirigida exclusivamente a la propietaria de{' '}
            <strong className="text-[#3B2F2A] font-medium">SILEVA STORE</strong>.
            Sus respuestas nos ayudarán a analizar la organización actual del
            establecimiento, el flujo de mercancía y los criterios iniciales
            para aplicar la metodología ABC.
          </p>

          <div className="border-t border-b border-[#EFE6DC] py-5 mb-7 space-y-2.5">
            <p className="text-xs font-medium text-[#9B7B4E] mb-3">
              Estructura del formulario ({secciones.length} secciones · {totalPreguntas} preguntas)
            </p>
            {secciones.map((sec, idx) => {
              const count = preguntasPorSeccion.get(sec.id)?.length ?? 0;
              return (
                <div
                  key={sec.id}
                  className="flex items-center justify-between gap-4 text-sm"
                >
                  <span className="text-[#3B2F2A]">
                    <span className="text-[#9B7B4E] font-medium mr-2 tabular-nums">
                      0{idx + 1}.
                    </span>
                    {sec.nombre}
                  </span>
                  <span className="text-xs text-[#948279] tabular-nums whitespace-nowrap shrink-0">
                    {count} {count === 1 ? 'pregunta' : 'preguntas'}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <button
              type="button"
              onClick={handleStartNew}
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-xl bg-[#C4938E] text-white text-sm font-medium hover:bg-[#B27E79] transition-colors cursor-pointer"
            >
              <span>Comenzar</span>
              <ArrowRight className="w-4 h-4" />
            </button>

            {savedLocalDraft && (
              <button
                type="button"
                onClick={handleResumeLocal}
                className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl border border-[#D8CBB9] bg-[#FBF8F4] text-[#3B2F2A] text-sm font-medium hover:bg-[#F2EAE1] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4 text-[#9B7B4E]" />
                <span>Continuar entrevista guardada</span>
              </button>
            )}
          </div>

          {/* Resume from cloud code */}
          <div className="mt-8 pt-6 border-t border-[#EFE6DC]">
            <p className="text-xs font-medium text-[#6E5D55] mb-2">
              ¿Guardaste tu progreso en otro dispositivo? Recupera tu entrevista con su código:
            </p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <input
                type="text"
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value)}
                placeholder="Ej. ent_..."
                className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm text-[#3B2F2A] placeholder:text-[#948279] focus:bg-white focus:border-[#C4938E] focus:outline-none font-mono"
              />
              <button
                type="button"
                disabled={recovering}
                onClick={handleRecoverFromCloud}
                className="px-4 py-2.5 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
              >
                {recovering ? 'Buscando...' : 'Recuperar'}
              </button>
            </div>
            {recoveryError && (
              <p className="mt-2 text-xs text-[#A65B56]">{recoveryError}</p>
            )}
          </div>
        </div>
      </main>
    );
  }

  // COMPLETED stage
  if (stage === 'completed') {
    return (
      <main className="max-w-3xl mx-auto px-5 sm:px-8 py-12 animate-fade-up">
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-8 sm:p-10 text-center shadow-[0_12px_36px_rgba(59,47,42,0.05)] print-container">
          <div className="w-14 h-14 rounded-full bg-[#EFE6D6] text-[#9B7B4E] mx-auto flex items-center justify-center mb-5">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <h1 className="font-editorial text-4xl font-semibold text-[#3B2F2A] mb-3">
            Entrevista registrada con éxito
          </h1>
          <p className="text-sm sm:text-[15px] text-[#6E5D55] leading-relaxed max-w-lg mx-auto mb-6">
            Muchas gracias por compartir la información de{' '}
            <strong className="text-[#3B2F2A] font-medium">SILEVA STORE</strong>.
            Las respuestas quedaron almacenadas en Cloud Firestore conservando
            la versión exacta del formulario ({`v${numeroVersion}`}).
          </p>
          <div className="inline-block px-4 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E7DDD2] text-xs text-[#6E5D55] mb-8">
            Código de registro:{' '}
            <span className="font-mono text-[#3B2F2A] font-medium">{entrevistaId}</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 no-print">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-[#D8CBB9] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Imprimir comprobante
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="px-6 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium hover:bg-[#52433C] transition-colors cursor-pointer"
            >
              Volver al inicio
            </button>
          </div>
        </div>
      </main>
    );
  }

  // REVIEW stage
  if (stage === 'review') {
    return (
      <main className="max-w-4xl mx-auto px-5 sm:px-8 py-10 animate-fade-up">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <p className="text-xs tracking-[0.16em] text-[#9B7B4E] font-medium mb-1">
              Revisión final
            </p>
            <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#3B2F2A]">
              Revisar respuestas
            </h1>
          </div>
          <span className="text-xs text-[#6E5D55] tabular-nums">
            {answeredCount} de {totalPreguntas} respondidas ({progresoPct}%)
          </span>
        </div>

        {submitError && (
          <div className="mb-5 p-4 rounded-xl bg-[#FBEFED] border border-[#E5B8B4] text-sm text-[#8E4B46] flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{submitError}</span>
          </div>
        )}

        <div className="space-y-6 mb-8">
          {secciones.map((sec, idx) => {
            const items = preguntasPorSeccion.get(sec.id) ?? [];
            return (
              <section
                key={sec.id}
                className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden"
              >
                <div className="px-6 py-4 bg-[#F6F0E9]/70 border-b border-[#EFE6DC] flex items-center justify-between gap-4">
                  <h2 className="font-editorial text-xl font-semibold text-[#3B2F2A]">
                    Sección {idx + 1}. {sec.nombre}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setSeccionIndex(idx);
                      setStage('form');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-xs font-medium text-[#9B7B4E] hover:text-[#3B2F2A] whitespace-nowrap cursor-pointer"
                  >
                    Editar sección
                  </button>
                </div>
                <div className="divide-y divide-[#F0E8DE]">
                  {items.map(({ pregunta, numero }) => {
                    const txt = formatRespuestaTexto(respuestas[pregunta.id]);
                    const missingRequired =
                      pregunta.obligatoria &&
                      !isRespuestaCompleta(respuestas[pregunta.id], pregunta);
                    return (
                      <div key={pregunta.id} className="px-6 py-4">
                        <p className="text-xs text-[#6E5D55] mb-1">
                          <span className="font-medium text-[#9B7B4E] mr-1.5 tabular-nums">
                            {numero}.
                          </span>
                          {pregunta.texto}
                          {pregunta.obligatoria && <span className="text-[#A65B56] ml-1">*</span>}
                        </p>
                        <p
                          className={`text-sm ${
                            missingRequired
                              ? 'text-[#A65B56] font-medium'
                              : txt
                                ? 'text-[#3B2F2A]'
                                : 'text-[#948279] italic'
                          }`}
                        >
                          {txt || (missingRequired ? 'Obligatoria — sin responder' : 'Sin respuesta')}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 sticky bottom-4 shadow-[0_12px_36px_rgba(59,47,42,0.10)]">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setStage('form');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              Anterior
            </button>
            <button
              type="button"
              onClick={handleSaveProgress}
              disabled={saveStatus === 'saving'}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#6E5D55] hover:text-[#3B2F2A] hover:bg-[#FBF8F4] transition-colors cursor-pointer disabled:opacity-50"
            >
              <Save className="w-4 h-4" />
              Guardar progreso
            </button>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={handleFinalize}
            className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-[#C4938E] text-white text-sm font-medium hover:bg-[#B27E79] transition-colors cursor-pointer disabled:opacity-60"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <ClipboardCheck className="w-4 h-4" />
            )}
            <span>{submitting ? 'Guardando entrevista...' : 'Finalizar entrevista'}</span>
          </button>
        </div>
      </main>
    );
  }

  // FORM stage (active 6-section interview)
  return (
    <main className="max-w-4xl mx-auto px-5 sm:px-8 py-8 sm:py-10 animate-fade-up">
      {/* Progress & save status */}
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5 mb-6 shadow-[0_6px_22px_rgba(59,47,42,0.03)]">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
          <div className="text-xs text-[#6E5D55] flex items-center gap-2 flex-wrap">
            <span className="font-medium text-[#3B2F2A] tabular-nums">
              Sección {seccionIndex + 1} de {secciones.length}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">
              {answeredCount}/{totalPreguntas} respondidas
            </span>
            {entrevistaId && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px] text-[#948279]" title="Código para recuperar tu entrevista">
                  Código: {entrevistaId}
                </span>
              </>
            )}
          </div>

          <div className="flex items-center gap-3 text-xs">
            {saveStatus === 'saving' && (
              <span className="inline-flex items-center gap-1.5 text-[#9B7B4E]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                Guardando...
              </span>
            )}
            {saveStatus === 'saved' && (
              <span className="inline-flex items-center gap-1.5 text-[#5E7C64]">
                <Cloud className="w-3.5 h-3.5" />
                {saveMessage || 'Cambios guardados'}
              </span>
            )}
            {saveStatus === 'error' && (
              <span className="inline-flex items-center gap-1.5 text-[#A65B56]">
                <CloudOff className="w-3.5 h-3.5" />
                {saveMessage || 'Error al guardar'}
              </span>
            )}
            <span className="font-semibold text-[#3B2F2A] tabular-nums">
              {progresoPct}%
            </span>
          </div>
        </div>

        <div className="w-full h-2 rounded-full bg-[#F2EAE1] overflow-hidden">
          <div
            className="h-full rounded-full bg-[#C4938E] transition-all duration-300"
            style={{ width: `${progresoPct}%` }}
          />
        </div>

        {/* Section jump tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-4 pb-0.5">
          {secciones.map((sec, idx) => {
            const active = idx === seccionIndex;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => {
                  setSeccionIndex(idx);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#3B2F2A] text-white'
                    : 'bg-[#FBF8F4] text-[#6E5D55] hover:bg-[#F2EAE1] hover:text-[#3B2F2A]'
                }`}
              >
                {idx + 1}. {sec.nombre.split(' ').slice(0, 2).join(' ')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Section header */}
      {currentSeccion && (
        <div className="mb-6">
          <p className="text-xs tracking-[0.16em] text-[#9B7B4E] font-medium mb-1">
            Sección {seccionIndex + 1}
          </p>
          <h1 className="font-editorial text-3xl sm:text-4xl font-semibold text-[#3B2F2A] mb-2">
            {currentSeccion.nombre}
          </h1>
          {currentSeccion.descripcion && (
            <p className="text-sm text-[#6E5D55] leading-relaxed max-w-2xl">
              {currentSeccion.descripcion}
            </p>
          )}
        </div>
      )}

      {submitError && (
        <div className="mb-5 p-4 rounded-xl bg-[#FBEFED] border border-[#E5B8B4] text-sm text-[#8E4B46] flex items-center gap-2.5">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{submitError}</span>
        </div>
      )}

      {/* Questions list */}
      <div className="space-y-5 mb-8">
        {currentItems.map(({ pregunta, numero }) => (
          <QuestionField
            key={pregunta.id}
            pregunta={pregunta}
            numero={numero}
            respuesta={respuestas[pregunta.id]}
            error={errors[pregunta.id]}
            onChange={(next) => {
              setRespuestas((prev) => ({ ...prev, [pregunta.id]: next }));
              if (errors[pregunta.id]) {
                setErrors((prev) => {
                  const copy = { ...prev };
                  delete copy[pregunta.id];
                  return copy;
                });
              }
            }}
          />
        ))}
      </div>

      {/* Navigation bar */}
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-4 sm:p-5 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shadow-[0_8px_28px_rgba(59,47,42,0.06)]">
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={seccionIndex === 0}
            onClick={handlePrevSection}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <ArrowLeft className="w-4 h-4" />
            Anterior
          </button>

          <button
            type="button"
            onClick={handleSaveProgress}
            disabled={saveStatus === 'saving'}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#6E5D55] hover:text-[#3B2F2A] hover:bg-[#FBF8F4] transition-colors cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            Guardar progreso
          </button>

          <button
            type="button"
            onClick={() => setConfirmResetOpen(true)}
            className="text-xs text-[#948279] hover:text-[#A65B56] px-2 py-2 cursor-pointer"
          >
            Reiniciar
          </button>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setStage('review');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#D8CBB9] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer whitespace-nowrap"
          >
            Revisar respuestas
          </button>

          <button
            type="button"
            onClick={handleNextSection}
            className="inline-flex items-center justify-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#C4938E] text-white text-sm font-medium hover:bg-[#B27E79] transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>
              {seccionIndex === secciones.length - 1 ? 'Ir a revisar' : 'Siguiente'}
            </span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <ConfirmModal
        open={confirmResetOpen}
        title="¿Reiniciar la entrevista actual?"
        message="Se limpiarán las respuestas locales de esta sesión en pantalla. Las entrevistas ya guardadas en Cloud Firestore no se eliminarán."
        confirmLabel="Reiniciar"
        destructive
        onCancel={() => setConfirmResetOpen(false)}
        onConfirm={() => {
          localStorage.removeItem(LOCAL_DRAFT_KEY);
          setSavedLocalDraft(null);
          setConfirmResetOpen(false);
          handleStartNew();
        }}
      />
    </main>
  );
}
