import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Download,
  Eye,
  FileSpreadsheet,
  Printer,
  Trash2,
} from 'lucide-react';
import {
  exportEntrevistasToCsv,
  exportEntrevistasToExcel,
  formatRespuestaTexto,
} from '../../lib/exportUtils';
import { formatFirestoreDate } from '../../lib/firebase';
import { deleteEntrevista } from '../../lib/firestoreService';
import type { Entrevista } from '../../types/sileva';
import { ConfirmModal } from '../ConfirmModal';

interface ResponsesPanelProps {
  entrevistas: Entrevista[];
  loading: boolean;
  onRefresh: () => void;
}

export function ResponsesPanel({
  entrevistas,
  loading,
  onRefresh,
}: ResponsesPanelProps) {
  const [estadoFiltro, setEstadoFiltro] = useState<'todas' | 'completada' | 'en_progreso'>('todas');
  const [fechaDesde, setFechaDesde] = useState('');
  const [fechaHasta, setFechaHasta] = useState('');
  const [selected, setSelected] = useState<Entrevista | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Entrevista | null>(null);
  const [deleting, setDeleting] = useState(false);

  const filtradas = useMemo(() => {
    return entrevistas.filter((e) => {
      if (estadoFiltro !== 'todas' && e.estado !== estadoFiltro) return false;
      const d = e.fechaRealizacion ? new Date(e.fechaRealizacion) : null;
      if (fechaDesde && d && d < new Date(`${fechaDesde}T00:00:00`)) return false;
      if (fechaHasta && d && d > new Date(`${fechaHasta}T23:59:59`)) return false;
      return true;
    });
  }, [entrevistas, estadoFiltro, fechaDesde, fechaHasta]);

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteEntrevista(deleteTarget.id);
      if (selected?.id === deleteTarget.id) setSelected(null);
      setDeleteTarget(null);
      onRefresh();
    } finally {
      setDeleting(false);
    }
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-10 text-center text-sm text-[#6E5D55]">
        Cargando entrevistas registradas...
      </div>
    );
  }

  // Detail view preserving exact historical questions snapshot
  if (selected) {
    const secs = [...selected.seccionesSnapshot].sort((a, b) => a.orden - b.orden);
    let qCounter = 1;

    return (
      <div className="space-y-5 animate-fade-up">
        <div className="flex flex-wrap items-center justify-between gap-3 no-print">
          <button
            type="button"
            onClick={() => setSelected(null)}
            className="inline-flex items-center gap-1.5 text-sm text-[#6E5D55] hover:text-[#3B2F2A] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Volver al listado
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => exportEntrevistasToExcel([selected], `SILEVA_STORE_${selected.id}.xlsx`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] bg-white text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] cursor-pointer"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-[#9B7B4E]" />
              Excel
            </button>
            <button
              type="button"
              onClick={() => exportEntrevistasToCsv([selected], `SILEVA_STORE_${selected.id}.csv`)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] bg-white text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#9B7B4E]" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#3B2F2A] text-white text-xs font-medium hover:bg-[#52433C] cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Imprimir
            </button>
          </div>
        </div>

        <article className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden print-container shadow-[0_8px_28px_rgba(59,47,42,0.04)]">
          <div className="px-6 sm:px-8 py-6 bg-[#F6F0E9]/75 border-b border-[#EFE6DC]">
            <p className="text-xs tracking-[0.16em] text-[#9B7B4E] font-medium mb-1">
              SILEVA STORE · Registro de entrevista
            </p>
            <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A] mb-2">
              {selected.nombreEntrevistada || 'Entrevista sin nombre registrado'}
            </h2>
            <p className="text-xs text-[#6E5D55] tabular-nums">
              {formatFirestoreDate(selected.fechaRealizacion)} ·{' '}
              {selected.estado === 'completada' ? 'Completada' : 'En progreso'} ({selected.progresoPorcentaje}%) ·{' '}
              Versión histórica v{selected.numeroVersion} · ID:{' '}
              <span className="font-mono">{selected.id}</span>
            </p>
          </div>

          <div className="divide-y divide-[#EFE6DC]">
            {secs.map((sec, sIdx) => {
              const pregs = [...selected.preguntasSnapshot]
                .filter((p) => p.seccionId === sec.id)
                .sort((a, b) => a.orden - b.orden);
              return (
                <section key={sec.id} className="px-6 sm:px-8 py-6 print-break-avoid">
                  <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-4">
                    Sección {sIdx + 1}. {sec.nombre}
                  </h3>
                  <div className="space-y-4">
                    {pregs.map((p) => {
                      const num = qCounter++;
                      const txt = formatRespuestaTexto(selected.respuestas[p.id]);
                      return (
                        <div key={p.id} className="pb-3 border-b border-[#F5EEE6] last:border-b-0 last:pb-0">
                          <p className="text-xs text-[#6E5D55] mb-1">
                            <span className="font-semibold text-[#9B7B4E] mr-1.5 tabular-nums">
                              {num}.
                            </span>
                            {p.texto}
                          </p>
                          <p className={`text-sm ${txt ? 'text-[#3B2F2A]' : 'text-[#948279] italic'}`}>
                            {txt || 'Sin respuesta'}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Filters & export bar */}
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <label className="block text-[11px] font-medium text-[#6E5D55] mb-1">
              Estado
            </label>
            <div className="flex items-center gap-1 p-1 bg-[#F2EAE1] rounded-xl">
              {(
                [
                  ['todas', 'Todas'],
                  ['completada', 'Completadas'],
                  ['en_progreso', 'Incompletas'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setEstadoFiltro(key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    estadoFiltro === key
                      ? 'bg-white text-[#3B2F2A] shadow-sm'
                      : 'text-[#6E5D55] hover:text-[#3B2F2A]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-[#6E5D55] mb-1">
              Desde
            </label>
            <input
              type="date"
              value={fechaDesde}
              onChange={(e) => setFechaDesde(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-xs text-[#3B2F2A]"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E5D55] mb-1">
              Hasta
            </label>
            <input
              type="date"
              value={fechaHasta}
              onChange={(e) => setFechaHasta(e.target.value)}
              className="px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-xs text-[#3B2F2A]"
            />
          </div>
          {(fechaDesde || fechaHasta) && (
            <button
              type="button"
              onClick={() => {
                setFechaDesde('');
                setFechaHasta('');
              }}
              className="text-xs text-[#9B7B4E] hover:text-[#3B2F2A] pb-2 cursor-pointer"
            >
              Limpiar fechas
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={filtradas.length === 0}
            onClick={() => exportEntrevistasToExcel(filtradas)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4 text-[#9B7B4E]" />
            Exportar Excel
          </button>
          <button
            type="button"
            disabled={filtradas.length === 0}
            onClick={() => exportEntrevistasToCsv(filtradas)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] disabled:opacity-40 cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4 text-[#9B7B4E]" />
            Exportar CSV
          </button>
        </div>
      </div>

      {/* Table / empty state */}
      {filtradas.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-12 text-center">
          <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-1">
            No hay entrevistas para mostrar
          </h3>
          <p className="text-sm text-[#6E5D55]">
            {entrevistas.length === 0
              ? 'Cuando la propietaria guarde o finalice una entrevista, aparecerá aquí con su copia histórica exacta del formulario.'
              : 'Ajusta los filtros de estado o fecha para consultar otros registros.'}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#EFE6DC] bg-[#F6F0E9]/60 text-left text-xs text-[#6E5D55]">
                  <th className="py-3.5 px-5 font-medium">Entrevistada</th>
                  <th className="py-3.5 px-4 font-medium">Fecha</th>
                  <th className="py-3.5 px-4 font-medium">Estado</th>
                  <th className="py-3.5 px-4 font-medium text-right">Avance</th>
                  <th className="py-3.5 px-4 font-medium text-right">Versión</th>
                  <th className="py-3.5 px-5 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0E8DE]">
                {filtradas.map((e) => (
                  <tr key={e.id} className="hover:bg-[#FDFBF9] transition-colors">
                    <td className="py-3.5 px-5">
                      <p className="font-medium text-[#3B2F2A]">
                        {e.nombreEntrevistada || 'Sin nombre registrado'}
                      </p>
                      <p className="text-[11px] font-mono text-[#948279]">{e.id}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-[#6E5D55] tabular-nums whitespace-nowrap">
                      {formatFirestoreDate(e.fechaRealizacion)}
                    </td>
                    <td className="py-3.5 px-4 text-xs whitespace-nowrap">
                      <span
                        className={
                          e.estado === 'completada'
                            ? 'text-[#4F6E56] font-medium'
                            : 'text-[#9B7B4E] font-medium'
                        }
                      >
                        {e.estado === 'completada' ? 'Completada' : 'En progreso'}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-right tabular-nums text-[#3B2F2A]">
                      {e.progresoPorcentaje}%
                    </td>
                    <td className="py-3.5 px-4 text-xs text-right tabular-nums text-[#6E5D55]">
                      v{e.numeroVersion}
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setSelected(e)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#E2D6C8] text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] mr-2 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Ver
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(e)}
                        title="Eliminar entrevista"
                        className="inline-flex items-center p-1.5 rounded-lg text-[#A65B56] hover:bg-[#FBEFED] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="¿Eliminar este registro de entrevista?"
        message="Esta acción eliminará permanentemente las respuestas guardadas para esta entrevista."
        confirmLabel="Confirmar eliminación"
        destructive
        loading={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
