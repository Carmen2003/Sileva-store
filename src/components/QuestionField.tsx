import { Check } from 'lucide-react';
import type { PreguntaSnapshot, RespuestaDetalle } from '../types/sileva';

interface QuestionFieldProps {
  pregunta: PreguntaSnapshot;
  numero: number;
  respuesta?: RespuestaDetalle;
  onChange: (next: RespuestaDetalle) => void;
  error?: string;
}

export function QuestionField({
  pregunta,
  numero,
  respuesta,
  onChange,
  error,
}: QuestionFieldProps) {
  const val = respuesta?.valor ?? null;
  const noConoce = Boolean(respuesta?.noConoce);
  const adicional = respuesta?.adicional ?? '';

  const showAdditionalInput = (() => {
    if (!pregunta.textoAdicionalEtiqueta) return false;
    const triggers = pregunta.textoAdicionalOpciones;
    if (!triggers || triggers.length === 0) {
      // Show always if any main answer is selected or entered
      if (Array.isArray(val)) return val.length > 0;
      return val !== null && val !== undefined && String(val).length > 0;
    }
    if (Array.isArray(val)) {
      return val.some((item) => triggers.includes(item));
    }
    if (typeof val === 'string') {
      return triggers.includes(val);
    }
    if (typeof val === 'boolean') {
      return triggers.includes(val ? 'Sí' : 'No');
    }
    return false;
  })();

  const handleMultipleToggle = (opcion: string) => {
    const current = Array.isArray(val) ? val : [];
    const exists = current.includes(opcion);
    if (exists) {
      onChange({
        valor: current.filter((item) => item !== opcion),
        adicional,
      });
    } else {
      if (pregunta.maxSeleccion && current.length >= pregunta.maxSeleccion) {
        return;
      }
      onChange({
        valor: [...current, opcion],
        adicional,
      });
    }
  };

  return (
    <div
      id={`pregunta-card-${pregunta.id}`}
      className={`bg-white rounded-2xl border p-5 sm:p-7 transition-colors shadow-[0_6px_22px_rgba(59,47,42,0.03)] ${
        error ? 'border-[#A65B56]/70' : 'border-[#E7DDD2]'
      }`}
    >
      <div className="flex items-start justify-between gap-4 mb-2">
        <label className="text-[15px] sm:text-base font-medium text-[#3B2F2A] leading-relaxed">
          <span className="text-[#9B7B4E] font-semibold mr-2 tabular-nums">
            {numero}.
          </span>
          {pregunta.texto}
          {pregunta.obligatoria && (
            <span className="text-[#A65B56] ml-1" aria-label="obligatoria">
              *
            </span>
          )}
        </label>
        <span className="text-[11px] text-[#948279] whitespace-nowrap shrink-0 pt-1">
          {pregunta.obligatoria ? 'Obligatoria' : 'Opcional'}
        </span>
      </div>

      {pregunta.descripcion && (
        <p className="text-xs sm:text-[13px] text-[#6E5D55] leading-relaxed mb-4 pl-6">
          {pregunta.descripcion}
        </p>
      )}

      <div className="mt-4 pl-0 sm:pl-6">
        {/* Respuesta corta */}
        {pregunta.tipo === 'corta' && (
          <input
            type="text"
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => onChange({ valor: e.target.value, adicional })}
            placeholder="Escriba su respuesta..."
            maxLength={500}
            className="w-full px-4 py-3 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm text-[#3B2F2A] placeholder:text-[#948279] focus:bg-white focus:border-[#C4938E] focus:outline-none transition-colors"
          />
        )}

        {/* Respuesta larga */}
        {pregunta.tipo === 'larga' && (
          <textarea
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => onChange({ valor: e.target.value, adicional })}
            placeholder="Desarrolle su respuesta con el mayor detalle posible..."
            rows={4}
            maxLength={3500}
            className="w-full px-4 py-3 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm text-[#3B2F2A] placeholder:text-[#948279] focus:bg-white focus:border-[#C4938E] focus:outline-none transition-colors resize-y"
          />
        )}

        {/* Numérica */}
        {pregunta.tipo === 'numero' && (
          <div className="space-y-3">
            <input
              type="number"
              inputMode="decimal"
              min={0}
              disabled={noConoce}
              value={noConoce || val === null || val === undefined ? '' : String(val)}
              onChange={(e) => {
                const raw = e.target.value;
                onChange({
                  valor: raw === '' ? null : Number(raw),
                  noConoce: false,
                  adicional,
                });
              }}
              placeholder="Ingrese un número..."
              className="w-full sm:max-w-xs px-4 py-3 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm text-[#3B2F2A] tabular-nums placeholder:text-[#948279] focus:bg-white focus:border-[#C4938E] focus:outline-none transition-colors disabled:opacity-50"
            />
            {pregunta.permitirNoConoce && (
              <label className="flex items-center gap-2.5 text-sm text-[#6E5D55] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={noConoce}
                  onChange={(e) =>
                    onChange({
                      valor: e.target.checked ? null : val,
                      noConoce: e.target.checked,
                      adicional,
                    })
                  }
                  className="w-4 h-4 rounded accent-[#C4938E]"
                />
                <span>{pregunta.etiquetaNoConoce || 'No conozco el dato exacto'}</span>
              </label>
            )}
          </div>
        )}

        {/* Fecha */}
        {pregunta.tipo === 'fecha' && (
          <input
            type="date"
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => onChange({ valor: e.target.value, adicional })}
            className="w-full sm:max-w-xs px-4 py-3 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm text-[#3B2F2A] focus:bg-white focus:border-[#C4938E] focus:outline-none transition-colors"
          />
        )}

        {/* Desplegable */}
        {pregunta.tipo === 'desplegable' && (
          <select
            value={typeof val === 'string' ? val : ''}
            onChange={(e) => onChange({ valor: e.target.value, adicional })}
            className="w-full sm:max-w-md px-4 py-3 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm text-[#3B2F2A] focus:bg-white focus:border-[#C4938E] focus:outline-none transition-colors"
          >
            <option value="">Seleccione una opción...</option>
            {pregunta.opciones.map((op) => (
              <option key={op} value={op}>
                {op}
              </option>
            ))}
          </select>
        )}

        {/* Selección única */}
        {pregunta.tipo === 'unica' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {pregunta.opciones.map((op) => {
              const selected = val === op;
              return (
                <button
                  key={op}
                  type="button"
                  onClick={() => onChange({ valor: op, adicional })}
                  className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left text-sm transition-all cursor-pointer ${
                    selected
                      ? 'bg-[#F6ECEA] border-[#C4938E] text-[#3B2F2A] font-medium'
                      : 'bg-[#FBF8F4] border-[#E7DDD2] text-[#6E5D55] hover:border-[#D4C3B2] hover:bg-white'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full border shrink-0 flex items-center justify-center ${
                      selected ? 'border-[#C4938E] bg-[#C4938E]' : 'border-[#C9B9A8] bg-white'
                    }`}
                  >
                    {selected && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                  </span>
                  <span className="leading-snug">{op}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Sí o No */}
        {pregunta.tipo === 'si_no' && (
          <div className="flex flex-wrap gap-3">
            {(pregunta.opciones.length >= 2 ? pregunta.opciones.slice(0, 2) : ['Sí', 'No']).map(
              (op) => {
                const selected = val === op;
                return (
                  <button
                    key={op}
                    type="button"
                    onClick={() => onChange({ valor: op, adicional })}
                    className={`min-w-[120px] px-5 py-3 rounded-xl border text-sm font-medium transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#F6ECEA] border-[#C4938E] text-[#3B2F2A]'
                        : 'bg-[#FBF8F4] border-[#E7DDD2] text-[#6E5D55] hover:bg-white hover:border-[#D4C3B2]'
                    }`}
                  >
                    {op}
                  </button>
                );
              }
            )}
          </div>
        )}

        {/* Selección múltiple */}
        {pregunta.tipo === 'multiple' && (
          <div className="space-y-2.5">
            {pregunta.maxSeleccion && (
              <p className="text-xs text-[#9B7B4E] tabular-nums">
                Seleccionadas: {Array.isArray(val) ? val.length : 0} de máximo {pregunta.maxSeleccion}
              </p>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {pregunta.opciones.map((op) => {
                const selectedList = Array.isArray(val) ? val : [];
                const selected = selectedList.includes(op);
                const disabled =
                  !selected &&
                  Boolean(pregunta.maxSeleccion && selectedList.length >= pregunta.maxSeleccion);
                return (
                  <button
                    key={op}
                    type="button"
                    disabled={disabled}
                    onClick={() => handleMultipleToggle(op)}
                    className={`flex items-center gap-3 px-4 py-3 rounded-xl border text-left text-sm transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                      selected
                        ? 'bg-[#F6ECEA] border-[#C4938E] text-[#3B2F2A] font-medium'
                        : 'bg-[#FBF8F4] border-[#E7DDD2] text-[#6E5D55] hover:border-[#D4C3B2] hover:bg-white'
                    }`}
                  >
                    <span
                      className={`w-4 h-4 rounded-[5px] border shrink-0 flex items-center justify-center ${
                        selected
                          ? 'border-[#C4938E] bg-[#C4938E] text-white'
                          : 'border-[#C9B9A8] bg-white'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                    </span>
                    <span className="leading-snug">{op}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Escala 1 al 5 */}
        {pregunta.tipo === 'escala' && (
          <div className="space-y-2.5 max-w-md">
            <div className="grid grid-cols-5 gap-2 sm:gap-3">
              {[1, 2, 3, 4, 5].map((n) => {
                const selected = Number(val) === n;
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChange({ valor: n, adicional })}
                    className={`h-12 sm:h-14 rounded-xl border text-base font-semibold tabular-nums transition-all cursor-pointer ${
                      selected
                        ? 'bg-[#C4938E] border-[#C4938E] text-white shadow-[0_6px_16px_rgba(196,147,142,0.3)]'
                        : 'bg-[#FBF8F4] border-[#E7DDD2] text-[#3B2F2A] hover:bg-[#F6ECEA] hover:border-[#C4938E]'
                    }`}
                  >
                    {n}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between text-xs text-[#6E5D55]">
              <span>1 = {pregunta.escalaMinLabel || 'Muy bajo'}</span>
              <span>5 = {pregunta.escalaMaxLabel || 'Muy alto'}</span>
            </div>
          </div>
        )}

        {/* Campo de explicación adicional (condicional o permanente) */}
        {showAdditionalInput && (
          <div className="mt-4 pt-4 border-t border-[#F0E8DE]">
            <label className="block text-xs font-medium text-[#6E5D55] mb-2">
              {pregunta.textoAdicionalEtiqueta}
            </label>
            <textarea
              rows={2}
              value={adicional}
              onChange={(e) =>
                onChange({
                  valor: val,
                  noConoce,
                  adicional: e.target.value,
                })
              }
              placeholder="Escriba su explicación aquí..."
              maxLength={1500}
              className="w-full px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm text-[#3B2F2A] placeholder:text-[#948279] focus:bg-white focus:border-[#C4938E] focus:outline-none transition-colors resize-y"
            />
          </div>
        )}

        {error && (
          <p className="mt-3 text-xs font-medium text-[#A65B56]">{error}</p>
        )}
      </div>
    </div>
  );
}
