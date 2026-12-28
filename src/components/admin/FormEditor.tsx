import { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Cloud,
  CloudOff,
  Eye,
  FolderPlus,
  GripVertical,
  History,
  Loader2,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { generateSafeId } from '../../lib/firebase';
import {
  archivePregunta,
  batchReorderPreguntas,
  batchReorderSecciones,
  deleteEmptySeccion,
  publishFormVersion,
  savePregunta,
  saveSeccion,
  seedInitialForm,
} from '../../lib/firestoreService';
import {
  TIPO_PREGUNTA_LABELS,
  type Pregunta,
  type PreguntaSnapshot,
  type RespuestaDetalle,
  type SaveStatus,
  type Seccion,
  type TipoPregunta,
} from '../../types/sileva';
import { ConfirmModal } from '../ConfirmModal';
import { QuestionField } from '../QuestionField';

interface FormEditorProps {
  secciones: Seccion[];
  preguntas: Pregunta[];
  numeroVersionActual: number;
  onVersionPublished: () => void;
}

const OPTION_TYPES: TipoPregunta[] = ['unica', 'multiple', 'desplegable'];

interface QuestionDraft {
  id: string;
  isNew: boolean;
  texto: string;
  descripcion: string;
  tipo: TipoPregunta;
  opcionesText: string;
  seccionId: string;
  orden: number;
  obligatoria: boolean;
  maxSeleccion: string;
  permitirNoConoce: boolean;
  etiquetaNoConoce: string;
  textoAdicionalEtiqueta: string;
  textoAdicionalOpcionesText: string;
  escalaMinLabel: string;
  escalaMaxLabel: string;
}

export function FormEditor({
  secciones,
  preguntas,
  numeroVersionActual,
  onVersionPublished,
}: FormEditorProps) {
  const [saveStatus, setSaveStatus] = useState<SaveStatus>('idle');
  const [statusMessage, setStatusMessage] = useState('');
  const [seeding, setSeeding] = useState(false);

  const [previewMode, setPreviewMode] = useState(false);
  const [previewAnswers, setPreviewAnswers] = useState<Record<string, RespuestaDetalle>>({});

  // Section create/edit
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSectionId, setEditingSectionId] = useState<string | null>(null);
  const [sectionName, setSectionName] = useState('');
  const [sectionDesc, setSectionDesc] = useState('');
  const [deleteSectionTarget, setDeleteSectionTarget] = useState<Seccion | null>(null);

  // Question create/edit
  const [questionDraft, setQuestionDraft] = useState<QuestionDraft | null>(null);
  const [questionFormError, setQuestionFormError] = useState<string | null>(null);
  const [deleteQuestionTarget, setDeleteQuestionTarget] = useState<Pregunta | null>(null);

  // Publish version dialog
  const [publishOpen, setPublishOpen] = useState(false);
  const [versionNote, setVersionNote] = useState('');
  const [publishing, setPublishing] = useState(false);

  // Drag & drop state
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [dragOverSectionId, setDragOverSectionId] = useState<string | null>(null);

  const activeSecciones = useMemo(
    () => secciones.filter((s) => s.estado === 'activa').sort((a, b) => a.orden - b.orden),
    [secciones]
  );

  const activePreguntas = useMemo(
    () => preguntas.filter((p) => p.estado === 'activa').sort((a, b) => a.orden - b.orden),
    [preguntas]
  );

  const setSaving = () => {
    setSaveStatus('saving');
    setStatusMessage('Guardando...');
  };
  const setSaved = (msg = 'Cambios guardados') => {
    setSaveStatus('saved');
    setStatusMessage(msg);
  };
  const setError = (msg = 'Error al guardar') => {
    setSaveStatus('error');
    setStatusMessage(msg);
  };

  const handleSeedInitial = async () => {
    setSeeding(true);
    setSaving();
    try {
      await seedInitialForm();
      setSaved('Cuestionario inicial creado (6 secciones · 35 preguntas)');
      onVersionPublished();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al inicializar el formulario.');
    } finally {
      setSeeding(false);
    }
  };

  // --- Section handlers ---
  const openNewSection = () => {
    setEditingSectionId(null);
    setSectionName('');
    setSectionDesc('');
    setSectionModalOpen(true);
  };

  const openEditSection = (sec: Seccion) => {
    setEditingSectionId(sec.id);
    setSectionName(sec.nombre);
    setSectionDesc(sec.descripcion || '');
    setSectionModalOpen(true);
  };

  const handleSaveSection = async () => {
    const name = sectionName.trim();
    if (!name) return;
    setSaving();
    try {
      const isNew = !editingSectionId;
      const existing = activeSecciones.find((s) => s.id === editingSectionId);
      const id = editingSectionId || generateSafeId('sec');
      const orden = existing
        ? existing.orden
        : activeSecciones.length > 0
          ? Math.max(...activeSecciones.map((s) => s.orden)) + 1
          : 1;
      await saveSeccion(
        {
          id,
          nombre: name,
          descripcion: sectionDesc.trim() || undefined,
          orden,
          estado: 'activa',
        },
        isNew
      );
      setSectionModalOpen(false);
      setSaved(isNew ? 'Sección creada' : 'Sección actualizada');
    } catch {
      setError('Error al guardar la sección');
    }
  };

  const handleMoveSection = async (idx: number, dir: -1 | 1) => {
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= activeSecciones.length) return;
    const copy = [...activeSecciones];
    const temp = copy[idx];
    copy[idx] = copy[swapIdx];
    copy[swapIdx] = temp;
    setSaving();
    try {
      await batchReorderSecciones(
        copy.map((s, i) => ({ id: s.id, orden: i + 1 }))
      );
      setSaved('Orden de secciones actualizado');
    } catch {
      setError('Error al reordenar secciones');
    }
  };

  const handleConfirmDeleteSection = async () => {
    if (!deleteSectionTarget) return;
    setSaving();
    try {
      await deleteEmptySeccion(deleteSectionTarget.id);
      setDeleteSectionTarget(null);
      setSaved('Sección vacía eliminada');
    } catch {
      setError('Error al eliminar la sección');
    }
  };

  // --- Question handlers ---
  const openNewQuestion = (seccionId?: string) => {
    const targetSecId = seccionId || activeSecciones[0]?.id || '';
    const secPregs = activePreguntas.filter((p) => p.seccionId === targetSecId);
    const maxOrden =
      secPregs.length > 0
        ? Math.max(...secPregs.map((p) => p.orden))
        : activePreguntas.length > 0
          ? Math.max(...activePreguntas.map((p) => p.orden))
          : 0;
    setQuestionFormError(null);
    setQuestionDraft({
      id: generateSafeId('preg'),
      isNew: true,
      texto: '',
      descripcion: '',
      tipo: 'corta',
      opcionesText: '',
      seccionId: targetSecId,
      orden: maxOrden + 1,
      obligatoria: true,
      maxSeleccion: '',
      permitirNoConoce: false,
      etiquetaNoConoce: 'No conozco el dato exacto',
      textoAdicionalEtiqueta: '',
      textoAdicionalOpcionesText: '',
      escalaMinLabel: 'Muy desorganizada',
      escalaMaxLabel: 'Muy organizada',
    });
  };

  const openEditQuestion = (p: Pregunta) => {
    setQuestionFormError(null);
    setQuestionDraft({
      id: p.id,
      isNew: false,
      texto: p.texto,
      descripcion: p.descripcion || '',
      tipo: p.tipo,
      opcionesText: (p.opciones || []).join('\n'),
      seccionId: p.seccionId,
      orden: p.orden,
      obligatoria: p.obligatoria,
      maxSeleccion: p.maxSeleccion ? String(p.maxSeleccion) : '',
      permitirNoConoce: Boolean(p.permitirNoConoce),
      etiquetaNoConoce: p.etiquetaNoConoce || 'No conozco el dato exacto',
      textoAdicionalEtiqueta: p.textoAdicionalEtiqueta || '',
      textoAdicionalOpcionesText: (p.textoAdicionalOpciones || []).join('\n'),
      escalaMinLabel: p.escalaMinLabel || 'Muy bajo',
      escalaMaxLabel: p.escalaMaxLabel || 'Muy alto',
    });
  };

  const handleSaveQuestion = async () => {
    if (!questionDraft) return;
    const texto = questionDraft.texto.trim();
    if (!texto) {
      setQuestionFormError('El texto de la pregunta es obligatorio.');
      return;
    }
    if (!questionDraft.seccionId) {
      setQuestionFormError('Selecciona la sección a la que pertenece.');
      return;
    }

    let opciones: string[] = [];
    if (OPTION_TYPES.includes(questionDraft.tipo)) {
      opciones = questionDraft.opcionesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean)
        .slice(0, 30);
      if (opciones.length < 2) {
        setQuestionFormError('Agrega al menos dos opciones (una por línea).');
        return;
      }
    } else if (questionDraft.tipo === 'si_no') {
      opciones = ['Sí', 'No'];
    } else if (questionDraft.tipo === 'escala') {
      opciones = ['1', '2', '3', '4', '5'];
    }

    const snap: PreguntaSnapshot = {
      id: questionDraft.id,
      texto,
      tipo: questionDraft.tipo,
      opciones,
      seccionId: questionDraft.seccionId,
      orden: questionDraft.orden,
      estado: 'activa',
      obligatoria: questionDraft.obligatoria,
    };

    if (questionDraft.descripcion.trim()) {
      snap.descripcion = questionDraft.descripcion.trim();
    }
    if (questionDraft.tipo === 'multiple' && questionDraft.maxSeleccion.trim()) {
      const m = Number(questionDraft.maxSeleccion);
      if (Number.isFinite(m) && m >= 1) snap.maxSeleccion = Math.min(30, Math.round(m));
    }
    if (questionDraft.tipo === 'numero' && questionDraft.permitirNoConoce) {
      snap.permitirNoConoce = true;
      snap.etiquetaNoConoce = questionDraft.etiquetaNoConoce.trim() || 'No conozco el dato exacto';
    }
    if (questionDraft.textoAdicionalEtiqueta.trim()) {
      snap.textoAdicionalEtiqueta = questionDraft.textoAdicionalEtiqueta.trim();
      const triggers = questionDraft.textoAdicionalOpcionesText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      if (triggers.length > 0) snap.textoAdicionalOpciones = triggers;
    }
    if (questionDraft.tipo === 'escala') {
      snap.escalaMinLabel = questionDraft.escalaMinLabel.trim() || 'Muy bajo';
      snap.escalaMaxLabel = questionDraft.escalaMaxLabel.trim() || 'Muy alto';
    }

    setSaving();
    try {
      await savePregunta(snap, questionDraft.isNew);
      setQuestionDraft(null);
      setSaved(questionDraft.isNew ? 'Pregunta agregada' : 'Cambios guardados');
    } catch {
      setError('Error al guardar la pregunta');
    }
  };

  const handleConfirmDeleteQuestion = async () => {
    if (!deleteQuestionTarget) return;
    setSaving();
    try {
      // Soft-archive to preserve historical versions and past responses!
      await archivePregunta(deleteQuestionTarget.id);
      setDeleteQuestionTarget(null);
      setSaved('Pregunta eliminada del formulario activo (conservada en historial)');
    } catch {
      setError('Error al eliminar la pregunta');
    }
  };

  const handleMoveQuestion = async (secId: string, qIdx: number, dir: -1 | 1) => {
    const secPregs = activePreguntas.filter((p) => p.seccionId === secId);
    const swapIdx = qIdx + dir;
    if (swapIdx < 0 || swapIdx >= secPregs.length) return;
    const copy = [...secPregs];
    const tmp = copy[qIdx];
    copy[qIdx] = copy[swapIdx];
    copy[swapIdx] = tmp;

    // Assign clean sequential orders across section starting at base
    const baseSecIndex = activeSecciones.findIndex((s) => s.id === secId);
    const baseOrder = (baseSecIndex + 1) * 100;
    setSaving();
    try {
      await batchReorderPreguntas(
        copy.map((p, i) => ({
          id: p.id,
          seccionId: secId,
          orden: baseOrder + i + 1,
        }))
      );
      setSaved('Orden actualizado');
    } catch {
      setError('Error al reordenar preguntas');
    }
  };

  const handleDropOnQuestion = async (targetPreg: Pregunta) => {
    if (!draggedId || draggedId === targetPreg.id) {
      setDraggedId(null);
      setDragOverId(null);
      setDragOverSectionId(null);
      return;
    }
    const draggedPreg = activePreguntas.find((p) => p.id === draggedId);
    if (!draggedPreg) return;

    const targetSecId = targetPreg.seccionId;
    const targetSecPregs = activePreguntas
      .filter((p) => p.seccionId === targetSecId && p.id !== draggedId)
      .sort((a, b) => a.orden - b.orden);
    const insertIdx = targetSecPregs.findIndex((p) => p.id === targetPreg.id);
    targetSecPregs.splice(Math.max(0, insertIdx), 0, {
      ...draggedPreg,
      seccionId: targetSecId,
    });

    const baseSecIndex = activeSecciones.findIndex((s) => s.id === targetSecId);
    const baseOrder = (baseSecIndex + 1) * 100;
    setDraggedId(null);
    setDragOverId(null);
    setDragOverSectionId(null);

    setSaving();
    try {
      await batchReorderPreguntas(
        targetSecPregs.map((p, i) => ({
          id: p.id,
          seccionId: targetSecId,
          orden: baseOrder + i + 1,
        }))
      );
      setSaved('Pregunta reorganizada');
    } catch {
      setError('Error al mover la pregunta');
    }
  };

  const handleDropOnSection = async (targetSecId: string) => {
    if (!draggedId) return;
    const draggedPreg = activePreguntas.find((p) => p.id === draggedId);
    if (!draggedPreg) return;

    const targetSecPregs = activePreguntas
      .filter((p) => p.seccionId === targetSecId && p.id !== draggedId)
      .sort((a, b) => a.orden - b.orden);
    targetSecPregs.push({ ...draggedPreg, seccionId: targetSecId });

    const baseSecIndex = activeSecciones.findIndex((s) => s.id === targetSecId);
    const baseOrder = (baseSecIndex + 1) * 100;
    setDraggedId(null);
    setDragOverId(null);
    setDragOverSectionId(null);

    setSaving();
    try {
      await batchReorderPreguntas(
        targetSecPregs.map((p, i) => ({
          id: p.id,
          seccionId: targetSecId,
          orden: baseOrder + i + 1,
        }))
      );
      setSaved('Pregunta movida de sección');
    } catch {
      setError('Error al mover la pregunta');
    }
  };

  const handlePublishVersion = async () => {
    setPublishing(true);
    setSaving();
    try {
      await publishFormVersion(
        activeSecciones,
        activePreguntas,
        versionNote.trim() || 'Actualización del cuestionario desde administración.'
      );
      setPublishOpen(false);
      setVersionNote('');
      setSaved('Nueva versión registrada en el historial');
      onVersionPublished();
    } catch {
      setError('Error al publicar la versión');
    } finally {
      setPublishing(false);
    }
  };

  // Initial empty state with real 1-click Firestore seeding
  if (activeSecciones.length === 0 && activePreguntas.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-8 sm:p-10 text-center shadow-[0_8px_28px_rgba(59,47,42,0.04)]">
        <Sparkles className="w-9 h-9 text-[#9B7B4E] mx-auto mb-3" />
        <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A] mb-2">
          Inicializar formulario en Cloud Firestore
        </h2>
        <p className="text-sm text-[#6E5D55] leading-relaxed max-w-lg mx-auto mb-6">
          Aún no hay secciones ni preguntas guardadas en la base de datos. Haz
          clic en el botón inferior para cargar las <strong>6 secciones</strong>{' '}
          y las <strong>35 preguntas oficiales</strong> de SILEVA STORE junto
          con la versión #1 en el historial.
        </p>
        <div className="flex flex-wrap gap-3 justify-center">
          <button
            type="button"
            disabled={seeding}
            onClick={handleSeedInitial}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C4938E] text-white text-sm font-medium hover:bg-[#B27E79] transition-colors cursor-pointer disabled:opacity-60"
          >
            {seeding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            <span>
              {seeding ? 'Guardando en Firestore...' : 'Cargar 6 secciones y 35 preguntas'}
            </span>
          </button>
          <button
            type="button"
            onClick={openNewSection}
            className="px-5 py-3 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer"
          >
            Crear sección manualmente
          </button>
        </div>
        {saveStatus === 'error' && (
          <p className="mt-4 text-xs text-[#A65B56]">{statusMessage}</p>
        )}
      </div>
    );
  }

  // Interactive preview mode (never saves responses!)
  if (previewMode) {
    let counter = 1;
    return (
      <div className="space-y-6 animate-fade-up">
        <div className="bg-[#EFE6D6] border border-[#DCCBB0] rounded-2xl px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-sm text-[#3B2F2A]">
            <strong>Vista previa activa</strong> — Así verá la propietaria el
            formulario. Las respuestas ingresadas aquí no se guardan.
          </div>
          <button
            type="button"
            onClick={() => {
              setPreviewMode(false);
              setPreviewAnswers({});
            }}
            className="px-4 py-2 rounded-xl bg-[#3B2F2A] text-white text-xs font-medium hover:bg-[#52433C] cursor-pointer whitespace-nowrap"
          >
            Salir de vista previa
          </button>
        </div>

        {activeSecciones.map((sec, sIdx) => {
          const secPregs = activePreguntas.filter((p) => p.seccionId === sec.id);
          return (
            <section key={sec.id} className="space-y-4">
              <div className="pt-2">
                <p className="text-xs tracking-[0.16em] text-[#9B7B4E] font-medium">
                  Sección {sIdx + 1}
                </p>
                <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A]">
                  {sec.nombre}
                </h2>
                {sec.descripcion && (
                  <p className="text-sm text-[#6E5D55] mt-1">{sec.descripcion}</p>
                )}
              </div>
              {secPregs.map((p) => (
                <QuestionField
                  key={p.id}
                  pregunta={p}
                  numero={counter++}
                  respuesta={previewAnswers[p.id]}
                  onChange={(next) =>
                    setPreviewAnswers((prev) => ({ ...prev, [p.id]: next }))
                  }
                />
              ))}
            </section>
          );
        })}
      </div>
    );
  }

  let globalCounter = 1;

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Action toolbar */}
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
        <div>
          <div className="flex items-center gap-3 flex-wrap">
            <span className="text-xs text-[#6E5D55] tabular-nums">
              {activeSecciones.length} secciones · {activePreguntas.length} preguntas · Versión actual v{numeroVersionActual || 1}
            </span>
            {saveStatus === 'saving' && (
              <span className="inline-flex items-center gap-1 text-xs text-[#9B7B4E]">
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                {statusMessage}
              </span>
            )}
            {saveStatus === 'saved' && (
              <span className="inline-flex items-center gap-1 text-xs text-[#5E7C64]">
                <Cloud className="w-3.5 h-3.5" />
                {statusMessage}
              </span>
            )}
            {saveStatus === 'error' && (
              <span className="inline-flex items-center gap-1 text-xs text-[#A65B56]">
                <CloudOff className="w-3.5 h-3.5" />
                {statusMessage}
              </span>
            )}
          </div>
          <p className="text-xs text-[#948279] mt-1">
            Arrastra preguntas para reordenarlas o moverlas entre secciones. Los cambios se sincronizan al instante en Cloud Firestore.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => setPreviewMode(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] text-xs sm:text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Eye className="w-4 h-4 text-[#9B7B4E]" />
            Vista previa
          </button>

          <button
            type="button"
            onClick={openNewSection}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] text-xs sm:text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer whitespace-nowrap"
          >
            <FolderPlus className="w-4 h-4 text-[#9B7B4E]" />
            Nueva sección
          </button>

          <button
            type="button"
            onClick={() => setPublishOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4C3B2] bg-[#FBF8F4] text-xs sm:text-sm font-medium text-[#3B2F2A] hover:bg-[#EFE6D6] transition-colors cursor-pointer whitespace-nowrap"
          >
            <History className="w-4 h-4 text-[#9B7B4E]" />
            Guardar versión
          </button>

          <button
            type="button"
            onClick={() => openNewQuestion()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C4938E] text-white text-xs sm:text-sm font-medium hover:bg-[#B27E79] transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            Agregar pregunta
          </button>
        </div>
      </div>

      {/* Sections & Questions */}
      <div className="space-y-6">
        {activeSecciones.map((sec, sIdx) => {
          const secPregs = activePreguntas.filter((p) => p.seccionId === sec.id);
          const isDropTargetSec = dragOverSectionId === sec.id;
          return (
            <section
              key={sec.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverSectionId(sec.id);
              }}
              onDragLeave={() => setDragOverSectionId(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (!dragOverId) handleDropOnSection(sec.id);
              }}
              className={`bg-white rounded-2xl border overflow-hidden transition-colors shadow-[0_6px_20px_rgba(59,47,42,0.03)] ${
                isDropTargetSec ? 'border-[#C4938E] ring-1 ring-[#C4938E]' : 'border-[#E7DDD2]'
              }`}
            >
              {/* Section header */}
              <div className="px-5 py-4 bg-[#F6F0E9]/80 border-b border-[#EFE6DC] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A] truncate">
                    <span className="text-[#9B7B4E] mr-2 tabular-nums">
                      Sección {sIdx + 1}.
                    </span>
                    {sec.nombre}
                  </h3>
                  {sec.descripcion && (
                    <p className="text-xs text-[#6E5D55] mt-0.5 line-clamp-2">
                      {sec.descripcion}
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={sIdx === 0}
                    onClick={() => handleMoveSection(sIdx, -1)}
                    title="Subir sección"
                    className="p-1.5 rounded-lg text-[#6E5D55] hover:bg-white hover:text-[#3B2F2A] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={sIdx === activeSecciones.length - 1}
                    onClick={() => handleMoveSection(sIdx, 1)}
                    title="Bajar sección"
                    className="p-1.5 rounded-lg text-[#6E5D55] hover:bg-white hover:text-[#3B2F2A] disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditSection(sec)}
                    title="Renombrar sección"
                    className="p-1.5 rounded-lg text-[#6E5D55] hover:bg-white hover:text-[#3B2F2A] cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => openNewQuestion(sec.id)}
                    title="Agregar pregunta en esta sección"
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-[#9B7B4E] hover:bg-white cursor-pointer whitespace-nowrap"
                  >
                    + Pregunta
                  </button>
                  {secPregs.length === 0 && (
                    <button
                      type="button"
                      onClick={() => setDeleteSectionTarget(sec)}
                      title="Eliminar sección vacía"
                      className="p-1.5 rounded-lg text-[#A65B56] hover:bg-[#FBEFED] cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Questions inside section */}
              {secPregs.length === 0 ? (
                <div className="px-6 py-8 text-center text-xs text-[#948279]">
                  Esta sección no tiene preguntas. Arrastra una pregunta aquí o pulsa «+ Pregunta».
                </div>
              ) : (
                <div className="divide-y divide-[#F0E8DE]">
                  {secPregs.map((preg, qIdx) => {
                    const num = globalCounter++;
                    const isDragged = draggedId === preg.id;
                    const isOver = dragOverId === preg.id && draggedId !== preg.id;
                    return (
                      <div
                        key={preg.id}
                        draggable
                        onDragStart={() => setDraggedId(preg.id)}
                        onDragOver={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          setDragOverId(preg.id);
                        }}
                        onDragLeave={() => setDragOverId(null)}
                        onDrop={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleDropOnQuestion(preg);
                        }}
                        onDragEnd={() => {
                          setDraggedId(null);
                          setDragOverId(null);
                          setDragOverSectionId(null);
                        }}
                        className={`px-4 sm:px-5 py-4 flex items-start gap-3 transition-colors ${
                          isDragged ? 'opacity-45 bg-[#FBF8F4]' : 'hover:bg-[#FDFBF9]'
                        } ${isOver ? 'border-t-2 border-t-[#C4938E]' : ''}`}
                      >
                        <div
                          className="pt-1 text-[#C4B5A5] cursor-grab active:cursor-grabbing shrink-0"
                          title="Arrastrar para reordenar"
                        >
                          <GripVertical className="w-4 h-4" />
                        </div>

                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium text-[#3B2F2A] leading-snug">
                            <span className="text-[#9B7B4E] mr-1.5 tabular-nums">
                              {num}.
                            </span>
                            {preg.texto}
                          </p>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#948279]">
                            <span>{TIPO_PREGUNTA_LABELS[preg.tipo]}</span>
                            <span aria-hidden="true">·</span>
                            <span>{preg.obligatoria ? 'Obligatoria' : 'Opcional'}</span>
                            {preg.opciones.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums">
                                  {preg.opciones.length} opciones
                                </span>
                              </>
                            )}
                            {preg.maxSeleccion && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>Máx. {preg.maxSeleccion}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={qIdx === 0}
                            onClick={() => handleMoveQuestion(sec.id, qIdx, -1)}
                            title="Subir pregunta"
                            className="p-1.5 rounded-lg text-[#6E5D55] hover:bg-[#F2EAE1] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={qIdx === secPregs.length - 1}
                            onClick={() => handleMoveQuestion(sec.id, qIdx, 1)}
                            title="Bajar pregunta"
                            className="p-1.5 rounded-lg text-[#6E5D55] hover:bg-[#F2EAE1] disabled:opacity-30 cursor-pointer"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditQuestion(preg)}
                            title="Editar pregunta"
                            className="p-1.5 rounded-lg text-[#6E5D55] hover:bg-[#F2EAE1] hover:text-[#3B2F2A] cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteQuestionTarget(preg)}
                            title="Eliminar pregunta"
                            className="p-1.5 rounded-lg text-[#A65B56] hover:bg-[#FBEFED] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          );
        })}
      </div>

      {/* Modal: Create/Edit Section */}
      {sectionModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3B2F2A]/35 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E7DDD2] p-6 sm:p-7 shadow-[0_24px_60px_rgba(59,47,42,0.16)] animate-fade-up">
            <div className="flex items-center justify-between mb-4">
              <h2 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
                {editingSectionId ? 'Editar sección' : 'Nueva sección'}
              </h2>
              <button
                type="button"
                onClick={() => setSectionModalOpen(false)}
                className="p-1.5 rounded-lg text-[#948279] hover:bg-[#F2EAE1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                  Nombre de la sección *
                </label>
                <input
                  type="text"
                  value={sectionName}
                  onChange={(e) => setSectionName(e.target.value)}
                  maxLength={160}
                  placeholder="Ej. Exhibición y vitrinas"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                  Descripción opcional
                </label>
                <textarea
                  rows={2}
                  value={sectionDesc}
                  onChange={(e) => setSectionDesc(e.target.value)}
                  maxLength={600}
                  placeholder="Breve explicación del objetivo de esta sección..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none resize-y"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setSectionModalOpen(false)}
                className="px-4 py-2.5 rounded-xl border border-[#E7DDD2] text-sm text-[#6E5D55] hover:bg-[#FBF8F4] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveSection}
                disabled={!sectionName.trim()}
                className="px-5 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium hover:bg-[#52433C] cursor-pointer disabled:opacity-50"
              >
                Guardar sección
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Create/Edit Question */}
      {questionDraft && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3B2F2A]/35 backdrop-blur-[2px] overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E7DDD2] p-6 sm:p-7 shadow-[0_24px_60px_rgba(59,47,42,0.16)] my-8 max-h-[90vh] overflow-y-auto animate-fade-up">
            <div className="flex items-center justify-between mb-5">
              <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A]">
                {questionDraft.isNew ? 'Agregar pregunta' : 'Editar pregunta'}
              </h2>
              <button
                type="button"
                onClick={() => setQuestionDraft(null)}
                className="p-1.5 rounded-lg text-[#948279] hover:bg-[#F2EAE1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {questionFormError && (
              <div className="mb-4 p-3 rounded-xl bg-[#FBEFED] border border-[#E5B8B4] text-xs text-[#8E4B46]">
                {questionFormError}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                  Texto de la pregunta *
                </label>
                <textarea
                  rows={2}
                  value={questionDraft.texto}
                  onChange={(e) =>
                    setQuestionDraft({ ...questionDraft, texto: e.target.value })
                  }
                  maxLength={600}
                  placeholder="Escriba la pregunta..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                  Descripción o instrucción opcional
                </label>
                <input
                  type="text"
                  value={questionDraft.descripcion}
                  onChange={(e) =>
                    setQuestionDraft({ ...questionDraft, descripcion: e.target.value })
                  }
                  maxLength={600}
                  placeholder="Texto de ayuda para orientar la respuesta..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                    Tipo de respuesta
                  </label>
                  <select
                    value={questionDraft.tipo}
                    onChange={(e) =>
                      setQuestionDraft({
                        ...questionDraft,
                        tipo: e.target.value as TipoPregunta,
                      })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none"
                  >
                    {(Object.entries(TIPO_PREGUNTA_LABELS) as [TipoPregunta, string][]).map(
                      ([k, label]) => (
                        <option key={k} value={k}>
                          {label}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                    Sección asignada
                  </label>
                  <select
                    value={questionDraft.seccionId}
                    onChange={(e) =>
                      setQuestionDraft({ ...questionDraft, seccionId: e.target.value })
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none"
                  >
                    {activeSecciones.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.nombre}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {OPTION_TYPES.includes(questionDraft.tipo) && (
                <div>
                  <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                    Opciones de respuesta (una por línea, máx. 30) *
                  </label>
                  <textarea
                    rows={4}
                    value={questionDraft.opcionesText}
                    onChange={(e) =>
                      setQuestionDraft({
                        ...questionDraft,
                        opcionesText: e.target.value,
                      })
                    }
                    placeholder={'Opción 1\nOpción 2\nOpción 3'}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none"
                  />
                </div>
              )}

              {questionDraft.tipo === 'multiple' && (
                <div className="max-w-xs">
                  <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                    Máximo de selecciones (opcional)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    value={questionDraft.maxSeleccion}
                    onChange={(e) =>
                      setQuestionDraft({ ...questionDraft, maxSeleccion: e.target.value })
                    }
                    placeholder="Sin límite"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm tabular-nums focus:bg-white focus:border-[#C4938E] focus:outline-none"
                  />
                </div>
              )}

              {questionDraft.tipo === 'numero' && (
                <div className="space-y-2.5 pt-1">
                  <label className="flex items-center gap-2 text-sm text-[#3B2F2A] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={questionDraft.permitirNoConoce}
                      onChange={(e) =>
                        setQuestionDraft({
                          ...questionDraft,
                          permitirNoConoce: e.target.checked,
                        })
                      }
                      className="w-4 h-4 accent-[#C4938E]"
                    />
                    Permitir marcar «No conoce el dato exacto»
                  </label>
                  {questionDraft.permitirNoConoce && (
                    <input
                      type="text"
                      value={questionDraft.etiquetaNoConoce}
                      onChange={(e) =>
                        setQuestionDraft({
                          ...questionDraft,
                          etiquetaNoConoce: e.target.value,
                        })
                      }
                      maxLength={100}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-xs"
                    />
                  )}
                </div>
              )}

              {questionDraft.tipo === 'escala' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                      Etiqueta valor 1
                    </label>
                    <input
                      type="text"
                      value={questionDraft.escalaMinLabel}
                      onChange={(e) =>
                        setQuestionDraft({
                          ...questionDraft,
                          escalaMinLabel: e.target.value,
                        })
                      }
                      maxLength={80}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-[#6E5D55] mb-1.5">
                      Etiqueta valor 5
                    </label>
                    <input
                      type="text"
                      value={questionDraft.escalaMaxLabel}
                      onChange={(e) =>
                        setQuestionDraft({
                          ...questionDraft,
                          escalaMaxLabel: e.target.value,
                        })
                      }
                      maxLength={80}
                      className="w-full px-3.5 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
                    />
                  </div>
                </div>
              )}

              {/* Optional follow-up text prompt */}
              <div className="pt-3 border-t border-[#EFE6DC] space-y-3">
                <p className="text-xs font-medium text-[#9B7B4E]">
                  Campo adicional opcional (ej. «¿Por qué?» o «Explique su respuesta»)
                </p>
                <input
                  type="text"
                  value={questionDraft.textoAdicionalEtiqueta}
                  onChange={(e) =>
                    setQuestionDraft({
                      ...questionDraft,
                      textoAdicionalEtiqueta: e.target.value,
                    })
                  }
                  maxLength={160}
                  placeholder="Etiqueta del campo adicional (dejar vacío si no aplica)"
                  className="w-full px-3.5 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
                />
                {questionDraft.textoAdicionalEtiqueta.trim() && (
                  <textarea
                    rows={2}
                    value={questionDraft.textoAdicionalOpcionesText}
                    onChange={(e) =>
                      setQuestionDraft({
                        ...questionDraft,
                        textoAdicionalOpcionesText: e.target.value,
                      })
                    }
                    placeholder="Opciones que activan este campo (una por línea). Vacío = siempre visible al responder."
                    className="w-full px-3.5 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-xs"
                  />
                )}
              </div>

              <label className="flex items-center gap-2.5 pt-2 text-sm text-[#3B2F2A] cursor-pointer">
                <input
                  type="checkbox"
                  checked={questionDraft.obligatoria}
                  onChange={(e) =>
                    setQuestionDraft({
                      ...questionDraft,
                      obligatoria: e.target.checked,
                    })
                  }
                  className="w-4 h-4 accent-[#C4938E]"
                />
                <span>Pregunta obligatoria</span>
              </label>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setQuestionDraft(null)}
                className="px-4 py-2.5 rounded-xl border border-[#E7DDD2] text-sm text-[#6E5D55] hover:bg-[#FBF8F4] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleSaveQuestion}
                className="px-6 py-2.5 rounded-xl bg-[#C4938E] text-white text-sm font-medium hover:bg-[#B27E79] cursor-pointer"
              >
                Guardar pregunta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Save immutable version snapshot */}
      {publishOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3B2F2A]/35 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#E7DDD2] p-6 shadow-[0_24px_60px_rgba(59,47,42,0.16)] animate-fade-up">
            <h2 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-2">
              Guardar nueva versión
            </h2>
            <p className="text-xs text-[#6E5D55] leading-relaxed mb-4">
              Crea una instantánea histórica inmutable con las{' '}
              <strong>{activeSecciones.length} secciones</strong> y{' '}
              <strong>{activePreguntas.length} preguntas</strong> actuales.
            </p>
            <textarea
              rows={3}
              value={versionNote}
              onChange={(e) => setVersionNote(e.target.value)}
              maxLength={500}
              placeholder="Describe brevemente los cambios realizados..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm focus:bg-white focus:border-[#C4938E] focus:outline-none mb-5"
            />
            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setPublishOpen(false)}
                disabled={publishing}
                className="px-4 py-2 rounded-xl border border-[#E7DDD2] text-sm text-[#6E5D55] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handlePublishVersion}
                disabled={publishing}
                className="px-5 py-2 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium hover:bg-[#52433C] cursor-pointer disabled:opacity-60"
              >
                {publishing ? 'Guardando...' : 'Publicar versión'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Delete Question Confirmation */}
      <ConfirmModal
        open={Boolean(deleteQuestionTarget)}
        title="¿Estás segura de que deseas eliminar esta pregunta?"
        message="La pregunta se quitará del formulario activo, pero permanecerá conservada en las versiones históricas y no afectará ninguna respuesta registrada anteriormente."
        confirmLabel="Confirmar eliminación"
        cancelLabel="Cancelar"
        destructive
        onCancel={() => setDeleteQuestionTarget(null)}
        onConfirm={handleConfirmDeleteQuestion}
      />

      {/* Custom Delete Empty Section Confirmation */}
      <ConfirmModal
        open={Boolean(deleteSectionTarget)}
        title="¿Eliminar sección vacía?"
        message={`La sección «${deleteSectionTarget?.nombre ?? ''}» no contiene preguntas y será eliminada del formulario activo.`}
        confirmLabel="Confirmar eliminación"
        cancelLabel="Cancelar"
        destructive
        onCancel={() => setDeleteSectionTarget(null)}
        onConfirm={handleConfirmDeleteSection}
      />
    </div>
  );
}
