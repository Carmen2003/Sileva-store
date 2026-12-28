import { useState } from 'react';
import { Eye, History, RotateCcw, X } from 'lucide-react';
import { formatFirestoreDate } from '../../lib/firebase';
import { restoreFormVersion } from '../../lib/firestoreService';
import {
  TIPO_PREGUNTA_LABELS,
  type Pregunta,
  type Seccion,
  type VersionFormulario,
} from '../../types/sileva';
import { ConfirmModal } from '../ConfirmModal';

interface VersionHistoryPanelProps {
  versiones: VersionFormulario[];
  loading: boolean;
  currentSecciones: Seccion[];
  currentPreguntas: Pregunta[];
  versionActualId?: string;
  onRestored: () => void;
}

export function VersionHistoryPanel({
  versiones,
  loading,
  currentSecciones,
  currentPreguntas,
  versionActualId,
  onRestored,
}: VersionHistoryPanelProps) {
  const [inspecting, setInspecting] = useState<VersionFormulario | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<VersionFormulario | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const handleConfirmRestore = async () => {
    if (!restoreTarget) return;
    setRestoring(true);
    setFeedback(null);
    try {
      const created = await restoreFormVersion(
        restoreTarget,
        currentSecciones,
        currentPreguntas
      );
      setRestoreTarget(null);
      setFeedback(
        `Versión #${restoreTarget.numeroVersion} restaurada correctamente. Se generó la nueva versión #${created.numeroVersion} sin borrar el historial anterior.`
      );
      onRestored();
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : 'Error al restaurar la versión.'
      );
    } finally {
      setRestoring(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-10 text-center text-sm text-[#6E5D55]">
        Cargando historial de versiones...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5 sm:p-6">
        <div className="flex items-start gap-3">
          <History className="w-5 h-5 text-[#9B7B4E] mt-0.5 shrink-0" />
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
              Historial de versiones
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5D55] mt-1 leading-relaxed">
              Cada versión es inmutable. Al restaurar una configuración
              anterior se crea automáticamente una nueva versión, conservando
              intacto todo el historial previo y las entrevistas registradas.
            </p>
          </div>
        </div>
        {feedback && (
          <div className="mt-4 px-4 py-3 rounded-xl bg-[#EFE6D6] border border-[#DCCBB0] text-xs sm:text-sm text-[#3B2F2A]">
            {feedback}
          </div>
        )}
      </div>

      {versiones.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-10 text-center text-sm text-[#6E5D55]">
          Todavía no se han publicado versiones en el historial.
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
          <div className="divide-y divide-[#F0E8DE]">
            {versiones.map((v) => {
              const isCurrent = versionActualId === v.id;
              return (
                <div
                  key={v.id}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#FDFBF9] transition-colors"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mb-1">
                      <span className="font-editorial text-2xl font-semibold text-[#3B2F2A] tabular-nums">
                        Versión #{v.numeroVersion}
                      </span>
                      {isCurrent && (
                        <span className="text-xs font-medium text-[#9B7B4E]">
                          · Activa
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#3B2F2A] leading-snug mb-1.5">
                      {v.descripcionCambios}
                    </p>
                    <p className="text-xs text-[#948279] tabular-nums">
                      {formatFirestoreDate(v.createdAt)} · {v.totalSecciones} secciones ·{' '}
                      {v.totalPreguntas} preguntas
                      {v.autorEmail ? ` · ${v.autorEmail}` : ''}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setInspecting(v)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] cursor-pointer whitespace-nowrap"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Consultar
                    </button>
                    {!isCurrent && (
                      <button
                        type="button"
                        onClick={() => setRestoreTarget(v)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#3B2F2A] text-white text-xs font-medium hover:bg-[#52433C] cursor-pointer whitespace-nowrap"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Restaurar
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Inspect version snapshot modal */}
      {inspecting && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3B2F2A]/35 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-2xl bg-white rounded-2xl border border-[#E7DDD2] p-6 shadow-[0_24px_60px_rgba(59,47,42,0.16)] max-h-[85vh] overflow-y-auto animate-fade-up">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EFE6DC] mb-5">
              <div>
                <h3 className="font-editorial text-3xl font-semibold text-[#3B2F2A]">
                  Versión #{inspecting.numeroVersion}
                </h3>
                <p className="text-xs text-[#6E5D55] mt-1">
                  {formatFirestoreDate(inspecting.createdAt)} · {inspecting.totalSecciones}{' '}
                  secciones · {inspecting.totalPreguntas} preguntas
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspecting(null)}
                className="p-1.5 rounded-lg text-[#948279] hover:bg-[#F2EAE1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-5">
              {inspecting.seccionesIncluidas.map((sec, sIdx) => {
                const pregs = inspecting.preguntasIncluidas
                  .filter((p) => p.seccionId === sec.id)
                  .sort((a, b) => a.orden - b.orden);
                return (
                  <div key={sec.id}>
                    <h4 className="font-editorial text-xl font-semibold text-[#3B2F2A] mb-2">
                      {sIdx + 1}. {sec.nombre}
                    </h4>
                    <ul className="space-y-1.5 pl-4 border-l border-[#EFE6DC]">
                      {pregs.map((p, idx) => (
                        <li key={p.id} className="text-xs text-[#6E5D55]">
                          <span className="text-[#3B2F2A] font-medium">
                            {idx + 1}. {p.texto}
                          </span>{' '}
                          <span className="text-[#948279]">
                            ({TIPO_PREGUNTA_LABELS[p.tipo]})
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(restoreTarget)}
        title={`¿Restaurar versión #${restoreTarget?.numeroVersion ?? ''}?`}
        message="La estructura del formulario volverá a la configuración de esta versión y se registrará como una nueva versión en el historial, sin eliminar ninguna versión ni entrevista anterior."
        confirmLabel="Confirmar restauración"
        cancelLabel="Cancelar"
        loading={restoring}
        onCancel={() => setRestoreTarget(null)}
        onConfirm={handleConfirmRestore}
      />
    </div>
  );
}
