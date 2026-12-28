import { useMemo } from 'react';
import { FileSpreadsheet, ClipboardList } from 'lucide-react';
import {
  exportEntrevistasToExcel,
  formatRespuestaTexto,
} from '../../lib/exportUtils';
import type { Entrevista } from '../../types/sileva';

interface DiagnosticPanelProps {
  entrevistas: Entrevista[];
  loading: boolean;
}

interface DimensionCard {
  id: string;
  titulo: string;
  subtitulo: string;
  items: Array<{ etiqueta: string; respuestas: string[] }>;
}

const DIAGNOSTIC_MAPPINGS: Array<{
  id: string;
  titulo: string;
  subtitulo: string;
  preguntasIds: string[];
}> = [
  {
    id: 'circulacion',
    titulo: 'Problemas de circulación y recorrido',
    subtitulo: 'Pasillos estrechos y facilidad de tránsito entre caja, probadores y exhibidores.',
    preguntasIds: ['preg_09', 'preg_11', 'preg_15'],
  },
  {
    id: 'congestion',
    titulo: 'Zonas congestionadas y obstáculos',
    subtitulo: 'Áreas de mayor incomodidad y elementos que saturan el espacio físico.',
    preguntasIds: ['preg_10', 'preg_14'],
  },
  {
    id: 'espacio',
    titulo: 'Aprovechamiento del espacio',
    subtitulo: 'Área estimada, calificación general de organización y suficiencia del local.',
    preguntasIds: ['preg_04', 'preg_07', 'preg_08'],
  },
  {
    id: 'almacenamiento',
    titulo: 'Almacenamiento y bodega',
    subtitulo: 'Cercanía al área de ventas, demoras y método actual de clasificación.',
    preguntasIds: ['preg_12', 'preg_13', 'preg_20'],
  },
  {
    id: 'flujo_tiempos',
    titulo: 'Recepción, exhibición y tiempos de búsqueda',
    subtitulo: 'Demoras de ingreso de mercancía, cuello de botella y frecuencia de búsqueda.',
    preguntasIds: ['preg_16', 'preg_18', 'preg_19', 'preg_21'],
  },
  {
    id: 'rotacion_abc',
    titulo: 'Categorías de mayor y menor movimiento',
    subtitulo: 'Percepciones cualitativas previas al contraste cuantitativo de metodología ABC.',
    preguntasIds: ['preg_22', 'preg_23', 'preg_24', 'preg_25', 'preg_26', 'preg_27', 'preg_28'],
  },
  {
    id: 'mejoras',
    titulo: 'Problemas principales y oportunidades de mejora',
    subtitulo: 'Prioridades de cambio identificadas por la propietaria.',
    preguntasIds: ['preg_29', 'preg_30', 'preg_31', 'preg_32', 'preg_33'],
  },
];

export function DiagnosticPanel({ entrevistas, loading }: DiagnosticPanelProps) {
  const completadas = useMemo(
    () => entrevistas.filter((e) => e.estado === 'completada'),
    [entrevistas]
  );

  const cards = useMemo<DimensionCard[]>(() => {
    if (completadas.length === 0) return [];
    return DIAGNOSTIC_MAPPINGS.map((dim) => {
      const items = dim.preguntasIds
        .map((pid) => {
          let label = '';
          const valores: string[] = [];
          for (const e of completadas) {
            const p = e.preguntasSnapshot.find((x) => x.id === pid);
            if (p && !label) label = p.texto;
            const txt = formatRespuestaTexto(e.respuestas[pid]);
            if (txt) {
              valores.push(
                e.nombreEntrevistada ? `${e.nombreEntrevistada}: ${txt}` : txt
              );
            }
          }
          if (!label) return null;
          return { etiqueta: label, respuestas: valores };
        })
        .filter((x): x is { etiqueta: string; respuestas: string[] } => x !== null);

      return {
        id: dim.id,
        titulo: dim.titulo,
        subtitulo: dim.subtitulo,
        items,
      };
    });
  }, [completadas]);

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-10 text-center text-sm text-[#6E5D55]">
        Consolidando datos reales de diagnóstico...
      </div>
    );
  }

  // Strictly NO invented conclusions or metrics when no completed interviews exist
  if (completadas.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-12 text-center animate-fade-up">
        <ClipboardList className="w-9 h-9 text-[#9B7B4E] mx-auto mb-3" />
        <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A] mb-2">
          Aún no hay entrevistas completadas
        </h2>
        <p className="text-sm text-[#6E5D55] leading-relaxed max-w-lg mx-auto">
          Este panel organiza exclusivamente la información real recopilada en
          entrevistas finalizadas. No genera conclusiones ni indicadores a
          partir de datos inexistentes.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A]">
            Síntesis para diagnóstico en planta
          </h2>
          <p className="text-xs sm:text-sm text-[#6E5D55] mt-1 tabular-nums">
            Consolidado real de {completadas.length}{' '}
            {completadas.length === 1 ? 'entrevista completada' : 'entrevistas completadas'}.
            Exporta el archivo Excel para elaborar planos y propuestas de distribución.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            exportEntrevistasToExcel(completadas, 'SILEVA_STORE_Diagnostico_Planta.xlsx')
          }
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-xs sm:text-sm font-medium hover:bg-[#52433C] cursor-pointer whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="w-4 h-4" />
          Exportar base del estudio
        </button>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {cards.map((card) => (
          <section
            key={card.id}
            className="bg-white rounded-2xl border border-[#E7DDD2] p-6 shadow-[0_6px_20px_rgba(59,47,42,0.03)]"
          >
            <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
              {card.titulo}
            </h3>
            <p className="text-xs text-[#948279] mt-0.5 mb-5">{card.subtitulo}</p>

            {card.items.length === 0 ? (
              <p className="text-xs text-[#948279] italic">
                Las preguntas asociadas fueron modificadas o no existen en las entrevistas completadas.
              </p>
            ) : (
              <div className="space-y-4">
                {card.items.map((item, idx) => (
                  <div
                    key={`${card.id}-${idx}`}
                    className="pb-4 border-b border-[#F2EAE1] last:border-b-0 last:pb-0"
                  >
                    <p className="text-xs font-medium text-[#6E5D55] mb-1.5">
                      {item.etiqueta}
                    </p>
                    {item.respuestas.length === 0 ? (
                      <p className="text-xs text-[#948279] italic">Sin respuesta registrada</p>
                    ) : (
                      <ul className="space-y-1">
                        {item.respuestas.map((r, rIdx) => (
                          <li key={rIdx} className="text-sm text-[#3B2F2A] leading-relaxed">
                            {r}
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        ))}
      </div>
    </div>
  );
}
