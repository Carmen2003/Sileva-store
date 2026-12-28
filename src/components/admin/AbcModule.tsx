import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  Download,
  FileSpreadsheet,
  Info,
  Loader2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  calcularAnalisisAbc,
  downloadAbcTemplate,
  exportAbcResultsToExcel,
  parseAbcSpreadsheet,
} from '../../lib/exportUtils';
import { generateSafeId } from '../../lib/firebase';
import {
  batchImportAbcProductos,
  deleteAbcProducto,
  deleteAllAbcProductos,
  saveAbcProducto,
  saveConfigAbc,
} from '../../lib/firestoreService';
import type {
  AbcProducto,
  ConfiguracionAbc,
  CriterioAbc,
} from '../../types/sileva';
import { ConfirmModal } from '../ConfirmModal';

interface AbcModuleProps {
  productos: AbcProducto[];
  config: ConfiguracionAbc;
  loading: boolean;
  onRefresh: () => void;
  onConfigChange: (next: ConfiguracionAbc) => void;
}

function formatMoney(value: number, moneda: string): string {
  try {
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: moneda || 'COP',
      maximumFractionDigits: 0,
    }).format(value);
  } catch {
    return `${moneda} ${value.toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
  }
}

export function AbcModule({
  productos,
  config,
  loading,
  onRefresh,
  onConfigChange,
}: AbcModuleProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [limiteA, setLimiteA] = useState(config.limiteA);
  const [limiteB, setLimiteB] = useState(config.limiteB);
  const [moneda, setMoneda] = useState(config.moneda || 'COP');
  const [criterio, setCriterio] = useState<CriterioAbc>(config.criterioPrincipal || 'valor_ventas');

  useEffect(() => {
    setLimiteA(config.limiteA);
    setLimiteB(config.limiteB);
    setMoneda(config.moneda || 'COP');
    setCriterio(config.criterioPrincipal || 'valor_ventas');
  }, [config.limiteA, config.limiteB, config.moneda, config.criterioPrincipal]);
  const [savingConfig, setSavingConfig] = useState(false);

  const [importing, setImporting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'error'; text: string } | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [formCodigo, setFormCodigo] = useState('');
  const [formNombre, setFormNombre] = useState('');
  const [formCategoria, setFormCategoria] = useState('Blusas y camisetas');
  const [formCantidad, setFormCantidad] = useState('');
  const [formPrecio, setFormPrecio] = useState('');
  const [formCosto, setFormCosto] = useState('');
  const [formPeriodo, setFormPeriodo] = useState('');
  const [savingItem, setSavingItem] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<AbcProducto | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);

  const limiteC = Math.max(0, 100 - limiteA - limiteB);

  const analysis = useMemo(
    () => calcularAnalisisAbc(productos, limiteA, limiteB, criterio),
    [productos, limiteA, limiteB, criterio]
  );

  const counts = useMemo(() => {
    const a = analysis.rows.filter((r) => r.clasificacion === 'A');
    const b = analysis.rows.filter((r) => r.clasificacion === 'B');
    const c = analysis.rows.filter((r) => r.clasificacion === 'C');
    return {
      A: a.length,
      B: b.length,
      C: c.length,
      valA: a.reduce((s, x) => s + x.valorVentas, 0),
      valB: b.reduce((s, x) => s + x.valorVentas, 0),
      valC: c.reduce((s, x) => s + x.valorVentas, 0),
    };
  }, [analysis.rows]);

  const chartData = useMemo(
    () =>
      analysis.rows.slice(0, 25).map((r) => ({
        codigo: r.codigo.length > 10 ? `${r.codigo.slice(0, 9)}…` : r.codigo,
        nombre: r.nombre,
        valor: Number(r.metricaBase.toFixed(2)),
        acumulado: Number(r.participacionAcumuladaPct.toFixed(2)),
        clase: r.clasificacion,
      })),
    [analysis.rows]
  );

  const handleSaveConfig = async () => {
    const cleanA = Math.max(1, Math.min(98, Math.round(limiteA)));
    const cleanB = Math.max(1, Math.min(99 - cleanA, Math.round(limiteB)));
    setSavingConfig(true);
    setFeedback(null);
    try {
      await saveConfigAbc(cleanA, cleanB, moneda, criterio);
      setLimiteA(cleanA);
      setLimiteB(cleanB);
      onConfigChange({
        id: 'abc',
        limiteA: cleanA,
        limiteB: cleanB,
        moneda,
        criterioPrincipal: criterio,
      });
      setFeedback({ type: 'ok', text: 'Rangos y criterios ABC guardados en Cloud Firestore.' });
    } catch {
      setFeedback({ type: 'error', text: 'No fue posible guardar la configuración ABC.' });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setFeedback(null);
    try {
      const { items, warnings } = await parseAbcSpreadsheet(file);
      const count = await batchImportAbcProductos(items);
      setFeedback({
        type: 'ok',
        text: `Se importaron ${count} referencias correctamente.${
          warnings.length > 0 ? ` (${warnings.length} filas omitidas por datos incompletos).` : ''
        }`,
      });
      onRefresh();
    } catch (err) {
      setFeedback({
        type: 'error',
        text: err instanceof Error ? err.message : 'Error al procesar el archivo.',
      });
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAddManual = async () => {
    if (!formCodigo.trim() || !formNombre.trim() || !formCantidad || !formPrecio) {
      setFeedback({ type: 'error', text: 'Completa código, nombre, cantidad vendida y precio unitario.' });
      return;
    }
    setSavingItem(true);
    setFeedback(null);
    try {
      const costoNum = formCosto.trim() !== '' ? Number(formCosto) : undefined;
      await saveAbcProducto(
        {
          id: generateSafeId('abc'),
          codigo: formCodigo.trim(),
          nombre: formNombre.trim(),
          categoria: formCategoria.trim() || 'Sin categoría',
          cantidadVendida: Math.max(0, Number(formCantidad)),
          precioUnitario: Math.max(0, Number(formPrecio)),
          costoUnitario: costoNum !== undefined && Number.isFinite(costoNum) && costoNum >= 0 ? costoNum : undefined,
          periodo: formPeriodo.trim() || 'Periodo actual',
        },
        true
      );
      setModalOpen(false);
      setFormCodigo('');
      setFormNombre('');
      setFormCantidad('');
      setFormPrecio('');
      setFormCosto('');
      setFormPeriodo('');
      setFeedback({ type: 'ok', text: 'Referencia agregada y recalculada.' });
      onRefresh();
    } catch {
      setFeedback({ type: 'error', text: 'Error al guardar la referencia.' });
    } finally {
      setSavingItem(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteAbcProducto(deleteTarget.id);
    setDeleteTarget(null);
    onRefresh();
  };

  const handleConfirmClearAll = async () => {
    await deleteAllAbcProductos(productos.map((p) => p.id));
    setConfirmClearAll(false);
    onRefresh();
  };

  if (loading) {
    return (
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-10 text-center text-sm text-[#6E5D55]">
        Cargando registros de ventas ABC...
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Methodology explainer + actions */}
      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5 sm:p-6 shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4 mb-5">
          <div>
            <h2 className="font-editorial text-3xl font-semibold text-[#3B2F2A]">
              Metodología ABC y diagrama de Pareto
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5D55] mt-1 leading-relaxed max-w-2xl">
              <strong>Criterio económico principal:</strong> Valor de ventas =
              Cantidad vendida × Precio unitario. Participación = Valor de
              ventas / Total × 100. No debe confundirse un alto volumen de
              unidades con una mayor participación económica.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => downloadAbcTemplate()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-[#9B7B4E]" />
              Plantilla Excel
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#D4C3B2] bg-[#FBF8F4] text-xs font-medium text-[#3B2F2A] hover:bg-[#EFE6D6] cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              {importing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5 text-[#9B7B4E]" />}
              Importar Excel / CSV
            </button>
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C4938E] text-white text-xs font-medium hover:bg-[#B27E79] cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              Agregar referencia
            </button>
          </div>
        </div>

        {/* Configurable ABC thresholds & criterion */}
        <div className="pt-5 border-t border-[#EFE6DC] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
          <div>
            <label className="block text-[11px] font-medium text-[#6E5D55] mb-1">
              Límite A (% acumulado)
            </label>
            <input
              type="number"
              min={1}
              max={98}
              value={limiteA}
              onChange={(e) => setLimiteA(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E5D55] mb-1">
              Rango B (+% acumulado)
            </label>
            <input
              type="number"
              min={1}
              max={98}
              value={limiteB}
              onChange={(e) => setLimiteB(Number(e.target.value))}
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E5D55] mb-1">
              Rango C resultante
            </label>
            <div className="px-3 py-2 rounded-xl bg-[#F2EAE1]/60 border border-[#EFE6DC] text-sm text-[#6E5D55] tabular-nums">
              {limiteC}% restante
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-[#6E5D55] mb-1">
              Criterio de análisis
            </label>
            <select
              value={criterio}
              onChange={(e) => setCriterio(e.target.value as CriterioAbc)}
              className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
            >
              <option value="valor_ventas">Valor de ventas (principal)</option>
              <option value="unidades">Unidades vendidas (complementario)</option>
              <option value="margen" disabled={!analysis.tieneCostosCompletos}>
                Margen / Rentabilidad {!analysis.tieneCostosCompletos ? '(requiere costos)' : ''}
              </option>
            </select>
          </div>
          <div className="flex gap-2">
            <select
              value={moneda}
              onChange={(e) => setMoneda(e.target.value)}
              aria-label="Moneda"
              className="w-24 px-2.5 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
            >
              <option value="COP">COP</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="MXN">MXN</option>
            </select>
            <button
              type="button"
              onClick={handleSaveConfig}
              disabled={savingConfig}
              className="flex-1 px-3 py-2 rounded-xl bg-[#3B2F2A] text-white text-xs font-medium hover:bg-[#52433C] cursor-pointer disabled:opacity-50 whitespace-nowrap"
            >
              {savingConfig ? '...' : 'Guardar'}
            </button>
          </div>
        </div>

        {feedback && (
          <div
            className={`mt-4 px-4 py-3 rounded-xl text-xs sm:text-sm flex items-center gap-2 ${
              feedback.type === 'ok'
                ? 'bg-[#EFF5F0] border border-[#CBE0CF] text-[#416047]'
                : 'bg-[#FBEFED] border border-[#E5B8B4] text-[#8E4B46]'
            }`}
          >
            {feedback.type === 'error' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <Info className="w-4 h-4 shrink-0" />
            )}
            <span>{feedback.text}</span>
          </div>
        )}
      </div>

      {/* Empty state if no SKUs uploaded */}
      {productos.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-12 text-center">
          <FileSpreadsheet className="w-9 h-9 text-[#9B7B4E] mx-auto mb-3" />
          <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-2">
            Sin datos cuantitativos cargados
          </h3>
          <p className="text-sm text-[#6E5D55] max-w-lg mx-auto leading-relaxed mb-6">
            Descarga la plantilla Excel con las columnas requeridas (código,
            nombre, categoría, cantidad vendida, precio unitario, costo unitario
            opcional y periodo), complétala con las ventas reales de SILEVA
            STORE e impórtala aquí para generar la clasificación ABC y el
            gráfico de Pareto.
          </p>
          <button
            type="button"
            onClick={() => downloadAbcTemplate()}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium hover:bg-[#52433C] cursor-pointer"
          >
            <Download className="w-4 h-4" />
            Descargar plantilla Excel
          </button>
        </div>
      ) : (
        <>
          {/* Summary metrics */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5">
              <p className="text-xs text-[#948279] mb-1">Valor total de ventas</p>
              <p className="font-editorial text-2xl sm:text-3xl font-semibold text-[#3B2F2A] tabular-nums">
                {formatMoney(analysis.totalValorVentas, moneda)}
              </p>
              <p className="text-xs text-[#6E5D55] mt-1 tabular-nums">
                {analysis.totalUnidades.toLocaleString('es-CO')} unidades
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5">
              <p className="text-xs text-[#948279] mb-1">Categoría A (0 – {limiteA}%)</p>
              <p className="font-editorial text-2xl sm:text-3xl font-semibold text-[#A66A65] tabular-nums">
                {counts.A} ref.
              </p>
              <p className="text-xs text-[#6E5D55] mt-1 tabular-nums">
                {formatMoney(counts.valA, moneda)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5">
              <p className="text-xs text-[#948279] mb-1">
                Categoría B ({limiteA} – {limiteA + limiteB}%)
              </p>
              <p className="font-editorial text-2xl sm:text-3xl font-semibold text-[#9B7B4E] tabular-nums">
                {counts.B} ref.
              </p>
              <p className="text-xs text-[#6E5D55] mt-1 tabular-nums">
                {formatMoney(counts.valB, moneda)}
              </p>
            </div>
            <div className="bg-white rounded-2xl border border-[#E7DDD2] p-5">
              <p className="text-xs text-[#948279] mb-1">
                Categoría C ({limiteA + limiteB} – 100%)
              </p>
              <p className="font-editorial text-2xl sm:text-3xl font-semibold text-[#6E5D55] tabular-nums">
                {counts.C} ref.
              </p>
              <p className="text-xs text-[#6E5D55] mt-1 tabular-nums">
                {formatMoney(counts.valC, moneda)}
              </p>
            </div>
          </div>

          {/* Pareto Chart */}
          <section className="bg-white rounded-2xl border border-[#E7DDD2] p-5 sm:p-6 shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
                  Gráfico de Pareto
                </h3>
                <p className="text-xs text-[#948279]">
                  {criterio === 'valor_ventas'
                    ? 'Valor económico de ventas y participación acumulada'
                    : criterio === 'unidades'
                      ? 'Unidades vendidas y participación acumulada (complementario)'
                      : 'Margen total y participación acumulada'}
                  {analysis.rows.length > 25 ? ' · Mostrando las 25 referencias principales' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => exportAbcResultsToExcel(analysis.rows, moneda)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C8] text-xs font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#9B7B4E]" />
                Exportar resultados ABC
              </button>
            </div>

            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 10, right: 20, left: 10, bottom: 20 }}>
                  <CartesianGrid stroke="#EFE6DC" strokeDasharray="3 3" vertical={false} />
                  <XAxis
                    dataKey="codigo"
                    tick={{ fontSize: 11, fill: '#6E5D55' }}
                    angle={-25}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis
                    yAxisId="left"
                    tick={{ fontSize: 11, fill: '#6E5D55' }}
                    width={64}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tickFormatter={(v) => `${v}%`}
                    tick={{ fontSize: 11, fill: '#9B7B4E' }}
                    width={46}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FFFFFF',
                      border: '1px solid #E7DDD2',
                      borderRadius: '12px',
                      fontSize: '12px',
                      color: '#3B2F2A',
                    }}
                    formatter={(value: unknown, name: unknown) => {
                      const num = Number(value);
                      if (name === 'acumulado') return [`${num.toFixed(1)}%`, 'Acumulado'];
                      if (criterio === 'unidades') return [num.toLocaleString('es-CO'), 'Unidades'];
                      return [formatMoney(num, moneda), criterio === 'margen' ? 'Margen' : 'Ventas'];
                    }}
                  />
                  <ReferenceLine yAxisId="right" y={limiteA} stroke="#C4938E" strokeDasharray="4 4" />
                  <ReferenceLine yAxisId="right" y={limiteA + limiteB} stroke="#C2A273" strokeDasharray="4 4" />
                  <Bar yAxisId="left" dataKey="valor" fill="#E0C3BE" radius={[6, 6, 0, 0]} maxBarSize={42} />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="acumulado"
                    stroke="#3B2F2A"
                    strokeWidth={2}
                    dot={{ r: 3, fill: '#3B2F2A' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Quantitative Table */}
          <section className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
            <div className="px-5 py-4 border-b border-[#EFE6DC] flex items-center justify-between gap-4">
              <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
                Tabla de productos ({analysis.rows.length})
              </h3>
              <button
                type="button"
                onClick={() => setConfirmClearAll(true)}
                className="text-xs text-[#A65B56] hover:underline cursor-pointer"
              >
                Vaciar registros ABC
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b border-[#EFE6DC] bg-[#F6F0E9]/60 text-left text-xs text-[#6E5D55]">
                    <th className="py-3 px-4 font-medium">Código</th>
                    <th className="py-3 px-4 font-medium">Producto</th>
                    <th className="py-3 px-4 font-medium">Categoría</th>
                    <th className="py-3 px-4 font-medium text-right">Unid.</th>
                    <th className="py-3 px-4 font-medium text-right">Valor de ventas</th>
                    <th className="py-3 px-4 font-medium text-right">% Part.</th>
                    <th className="py-3 px-4 font-medium text-right">% Acum.</th>
                    <th className="py-3 px-4 font-medium text-center">Clase</th>
                    <th className="py-3 px-4 font-medium text-right">Quitar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0E8DE]">
                  {analysis.rows.map((r) => (
                    <tr key={r.id} className="hover:bg-[#FDFBF9]">
                      <td className="py-3 px-4 font-mono text-xs text-[#6E5D55]">
                        {r.codigo}
                      </td>
                      <td className="py-3 px-4 font-medium text-[#3B2F2A]">
                        {r.nombre}
                      </td>
                      <td className="py-3 px-4 text-xs text-[#6E5D55]">
                        {r.categoria}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3B2F2A]">
                        {r.cantidadVendida.toLocaleString('es-CO')}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3B2F2A]">
                        {formatMoney(r.valorVentas, moneda)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#6E5D55]">
                        {r.participacionPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#3B2F2A]">
                        {r.participacionAcumuladaPct.toFixed(1)}%
                      </td>
                      <td className="py-3 px-4 text-center font-semibold tabular-nums">
                        <span
                          className={
                            r.clasificacion === 'A'
                              ? 'text-[#A66A65]'
                              : r.clasificacion === 'B'
                                ? 'text-[#9B7B4E]'
                                : 'text-[#6E5D55]'
                          }
                        >
                          {r.clasificacion}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(r)}
                          className="p-1.5 rounded-lg text-[#A65B56] hover:bg-[#FBEFED] cursor-pointer"
                          title="Eliminar referencia"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {/* Add single reference modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#3B2F2A]/35 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg bg-white rounded-2xl border border-[#E7DDD2] p-6 shadow-[0_24px_60px_rgba(59,47,42,0.16)] animate-fade-up">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
                Agregar referencia ABC
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-[#948279] hover:bg-[#F2EAE1] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1">Código *</label>
                <input
                  type="text"
                  value={formCodigo}
                  onChange={(e) => setFormCodigo(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1">Periodo *</label>
                <input
                  type="text"
                  value={formPeriodo}
                  onChange={(e) => setFormPeriodo(e.target.value)}
                  placeholder="Ej. Noviembre 2026"
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6E5D55] mb-1">Nombre del producto *</label>
                <input
                  type="text"
                  value={formNombre}
                  onChange={(e) => setFormNombre(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6E5D55] mb-1">Categoría</label>
                <input
                  type="text"
                  value={formCategoria}
                  onChange={(e) => setFormCategoria(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1">Cantidad vendida *</label>
                <input
                  type="number"
                  min={0}
                  value={formCantidad}
                  onChange={(e) => setFormCantidad(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#6E5D55] mb-1">Precio unitario *</label>
                <input
                  type="number"
                  min={0}
                  value={formPrecio}
                  onChange={(e) => setFormPrecio(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm tabular-nums"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-[#6E5D55] mb-1">
                  Costo unitario (opcional, para rentabilidad)
                </label>
                <input
                  type="number"
                  min={0}
                  value={formCosto}
                  onChange={(e) => setFormCosto(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-sm tabular-nums"
                />
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-3">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-[#E7DDD2] text-sm text-[#6E5D55] cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingItem}
                onClick={handleAddManual}
                className="px-5 py-2 rounded-xl bg-[#C4938E] text-white text-sm font-medium hover:bg-[#B27E79] cursor-pointer disabled:opacity-50"
              >
                {savingItem ? 'Guardando...' : 'Guardar referencia'}
              </button>
            </div>
          </div>
        </div>
      )}

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="¿Eliminar esta referencia?"
        message={`Se quitará «${deleteTarget?.nombre ?? ''}» y se recalcularán las clasificaciones A, B y C.`}
        confirmLabel="Eliminar"
        destructive
        onCancel={() => setDeleteTarget(null)}
        onConfirm={handleConfirmDelete}
      />

      <ConfirmModal
        open={confirmClearAll}
        title="¿Vaciar todos los registros ABC?"
        message="Se eliminarán todas las referencias cuantitativas cargadas en Cloud Firestore."
        confirmLabel="Vaciar registros"
        destructive
        onCancel={() => setConfirmClearAll(false)}
        onConfirm={handleConfirmClearAll}
      />
    </div>
  );
}
