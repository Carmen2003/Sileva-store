import * as XLSX from 'xlsx';
import type {
  AbcProducto,
  AbcProductoCalculado,
  ClaseAbc,
  CriterioAbc,
  Entrevista,
  RespuestaDetalle,
} from '../types/sileva';
import { formatFirestoreDate } from './firebase';

export function formatRespuestaTexto(resp: RespuestaDetalle | undefined): string {
  if (!resp) return '';
  if (resp.noConoce) return 'No conoce el dato exacto';
  let main = '';
  if (Array.isArray(resp.valor)) {
    main = resp.valor.join('; ');
  } else if (typeof resp.valor === 'boolean') {
    main = resp.valor ? 'Sí' : 'No';
  } else if (resp.valor !== null && resp.valor !== undefined) {
    main = String(resp.valor);
  }
  if (resp.adicional && resp.adicional.trim().length > 0) {
    return main ? `${main} (${resp.adicional.trim()})` : resp.adicional.trim();
  }
  return main;
}

export function exportEntrevistasToExcel(entrevistas: Entrevista[], filename = 'SILEVA_STORE_Entrevistas.xlsx') {
  const wb = XLSX.utils.book_new();

  // Sheet 1: Resumen general
  const summaryRows = entrevistas.map((e) => ({
    ID: e.id,
    Fecha: formatFirestoreDate(e.fechaRealizacion),
    Estado: e.estado === 'completada' ? 'Completada' : 'En progreso',
    'Propietaria / Encargada': e.nombreEntrevistada || 'Sin registrar',
    'Versión formulario': `v${e.numeroVersion}`,
    'Progreso (%)': e.progresoPorcentaje,
    'Total preguntas versión': e.preguntasSnapshot.length,
  }));
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, 'Resumen');

  // Sheet 2: Respuestas detalladas (preserves exact historical wording)
  const detailRows: Record<string, string | number>[] = [];
  for (const e of entrevistas) {
    const secMap = new Map(e.seccionesSnapshot.map((s) => [s.id, s.nombre]));
    for (const preg of [...e.preguntasSnapshot].sort((a, b) => a.orden - b.orden)) {
      const resp = e.respuestas[preg.id];
      detailRows.push({
        'ID Entrevista': e.id,
        Fecha: formatFirestoreDate(e.fechaRealizacion),
        Estado: e.estado === 'completada' ? 'Completada' : 'En progreso',
        'Propietaria / Encargada': e.nombreEntrevistada || 'Sin registrar',
        'Versión formulario': `v${e.numeroVersion}`,
        Sección: secMap.get(preg.seccionId) || preg.seccionId,
        Orden: preg.orden,
        Pregunta: preg.texto,
        Respuesta: formatRespuestaTexto(resp) || 'Sin respuesta',
      });
    }
  }
  const wsDetail = XLSX.utils.json_to_sheet(detailRows);
  XLSX.utils.book_append_sheet(wb, wsDetail, 'Detalle de respuestas');

  XLSX.writeFile(wb, filename);
}

export function exportEntrevistasToCsv(entrevistas: Entrevista[], filename = 'SILEVA_STORE_Entrevistas.csv') {
  const rows: Record<string, string | number>[] = [];
  for (const e of entrevistas) {
    const secMap = new Map(e.seccionesSnapshot.map((s) => [s.id, s.nombre]));
    for (const preg of [...e.preguntasSnapshot].sort((a, b) => a.orden - b.orden)) {
      rows.push({
        ID_Entrevista: e.id,
        Fecha: formatFirestoreDate(e.fechaRealizacion),
        Estado: e.estado === 'completada' ? 'Completada' : 'En progreso',
        Entrevistada: e.nombreEntrevistada || 'Sin registrar',
        Version: `v${e.numeroVersion}`,
        Seccion: secMap.get(preg.seccionId) || preg.seccionId,
        Orden: preg.orden,
        Pregunta: preg.texto,
        Respuesta: formatRespuestaTexto(e.respuestas[preg.id]) || 'Sin respuesta',
      });
    }
  }
  const ws = XLSX.utils.json_to_sheet(rows);
  const csv = XLSX.utils.sheet_to_csv(ws);
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------------------------------------------------------------------------
// ABC Analysis Calculation (Strict quantitative economic methodology)
// ---------------------------------------------------------------------------
export function calcularAnalisisAbc(
  productos: AbcProducto[],
  limiteA: number,
  limiteB: number,
  criterio: CriterioAbc = 'valor_ventas'
): {
  rows: AbcProductoCalculado[];
  totalValorVentas: number;
  totalUnidades: number;
  totalMargen: number | null;
  tieneCostosCompletos: boolean;
} {
  if (productos.length === 0) {
    return {
      rows: [],
      totalValorVentas: 0,
      totalUnidades: 0,
      totalMargen: null,
      tieneCostosCompletos: false,
    };
  }

  const tieneCostosCompletos = productos.every(
    (p) => typeof p.costoUnitario === 'number' && Number.isFinite(p.costoUnitario)
  );

  const enriched = productos.map((p) => {
    const valorVentas = Number(p.cantidadVendida) * Number(p.precioUnitario);
    const margenTotal =
      typeof p.costoUnitario === 'number' && Number.isFinite(p.costoUnitario)
        ? (Number(p.precioUnitario) - Number(p.costoUnitario)) * Number(p.cantidadVendida)
        : null;
    const metricaBase =
      criterio === 'unidades'
        ? Math.max(0, Number(p.cantidadVendida))
        : criterio === 'margen' && margenTotal !== null
          ? Math.max(0, margenTotal)
          : Math.max(0, valorVentas);
    return { p, valorVentas, margenTotal, metricaBase };
  });

  const sorted = [...enriched].sort((a, b) => b.metricaBase - a.metricaBase);
  const totalBase = sorted.reduce((acc, item) => acc + item.metricaBase, 0);
  const totalValorVentas = sorted.reduce((acc, item) => acc + item.valorVentas, 0);
  const totalUnidades = sorted.reduce((acc, item) => acc + Number(item.p.cantidadVendida), 0);
  const totalMargen = tieneCostosCompletos
    ? sorted.reduce((acc, item) => acc + (item.margenTotal ?? 0), 0)
    : null;

  let acumulado = 0;
  const rows: AbcProductoCalculado[] = sorted.map((item, idx) => {
    const pct = totalBase > 0 ? (item.metricaBase / totalBase) * 100 : 0;
    const acumuladoPrevio = acumulado;
    acumulado += pct;

    let clasificacion: ClaseAbc = 'C';
    if (idx === 0 || acumuladoPrevio < limiteA) {
      clasificacion = 'A';
    } else if (acumuladoPrevio < limiteA + limiteB) {
      clasificacion = 'B';
    } else {
      clasificacion = 'C';
    }

    return {
      ...item.p,
      valorVentas: item.valorVentas,
      margenTotal: item.margenTotal,
      metricaBase: item.metricaBase,
      participacionPct: pct,
      participacionAcumuladaPct: Math.min(100, acumulado),
      clasificacion,
    };
  });

  return {
    rows,
    totalValorVentas,
    totalUnidades,
    totalMargen,
    tieneCostosCompletos,
  };
}

export function downloadAbcTemplate() {
  const headers = [
    [
      'Codigo',
      'Nombre',
      'Categoria',
      'Cantidad vendida',
      'Precio unitario',
      'Costo unitario',
      'Periodo',
    ],
  ];
  const ws = XLSX.utils.aoa_to_sheet(headers);
  const notes = [
    ['Instrucciones para importar ventas en SILEVA STORE'],
    ['1. Complete una fila por cada referencia o SKU vendido.'],
    ['2. Columnas obligatorias: Codigo, Nombre, Categoria, Cantidad vendida, Precio unitario, Periodo.'],
    ['3. Costo unitario es opcional (permite calcular rentabilidad/margen adicional).'],
    ['4. No incluya símbolos de moneda ni texto en columnas numéricas.'],
  ];
  const wsNotes = XLSX.utils.aoa_to_sheet(notes);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Productos');
  XLSX.utils.book_append_sheet(wb, wsNotes, 'Instrucciones');
  XLSX.writeFile(wb, 'SILEVA_STORE_Plantilla_ABC.xlsx');
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]/g, '');
}

function parseNumeric(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : NaN;
  const cleaned = String(value ?? '')
    .replace(/[^\d.,-]/g, '')
    .trim();
  if (!cleaned) return NaN;
  // Support both 1,234.56 and 1.234,56
  if (cleaned.includes(',') && cleaned.includes('.')) {
    if (cleaned.lastIndexOf(',') > cleaned.lastIndexOf('.')) {
      return Number(cleaned.replace(/\./g, '').replace(',', '.'));
    }
    return Number(cleaned.replace(/,/g, ''));
  }
  if (cleaned.includes(',')) {
    const parts = cleaned.split(',');
    if (parts[1]?.length === 3) return Number(cleaned.replace(/,/g, ''));
    return Number(cleaned.replace(',', '.'));
  }
  return Number(cleaned);
}

export async function parseAbcSpreadsheet(file: File): Promise<{
  items: Array<Omit<AbcProducto, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>>;
  warnings: string[];
}> {
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  if (!firstSheet) {
    throw new Error('El archivo no contiene hojas válidas.');
  }
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error('La hoja está vacía. Agregue filas de productos antes de importar.');
  }

  const items: Array<Omit<AbcProducto, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'>> = [];
  const warnings: string[] = [];

  rawRows.forEach((row, index) => {
    const normalized: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(row)) {
      normalized[normalizeHeader(k)] = v;
    }

    const codigo = String(
      normalized.codigo ?? normalized.referencia ?? normalized.sku ?? normalized.cod ?? ''
    ).trim();
    const nombre = String(
      normalized.nombre ?? normalized.producto ?? normalized.nombreproducto ?? normalized.descripcion ?? ''
    ).trim();
    const categoria = String(normalized.categoria ?? normalized.linea ?? 'Sin categoría').trim();
    const cantidad = parseNumeric(
      normalized.cantidadvendida ?? normalized.cantidad ?? normalized.unidades ?? normalized.unidadesvendidas
    );
    const precio = parseNumeric(
      normalized.preciounitario ?? normalized.precio ?? normalized.valorunitario
    );
    const costoRaw = normalized.costounitario ?? normalized.costo;
    const costo = costoRaw !== '' && costoRaw !== undefined ? parseNumeric(costoRaw) : undefined;
    const periodo = String(normalized.periodo ?? normalized.periodoanalizado ?? normalized.mes ?? 'Sin especificar').trim();

    if (!codigo || !nombre) {
      warnings.push(`Fila ${index + 2}: falta código o nombre.`);
      return;
    }
    if (!Number.isFinite(cantidad) || cantidad < 0 || !Number.isFinite(precio) || precio < 0) {
      warnings.push(`Fila ${index + 2} (${codigo}): cantidad o precio inválido.`);
      return;
    }

    const item: Omit<AbcProducto, 'id' | 'createdBy' | 'createdAt' | 'updatedAt'> = {
      codigo: codigo.slice(0, 80),
      nombre: nombre.slice(0, 200),
      categoria: (categoria || 'Sin categoría').slice(0, 120),
      cantidadVendida: cantidad,
      precioUnitario: precio,
      periodo: (periodo || 'Sin especificar').slice(0, 80),
    };
    if (costo !== undefined && Number.isFinite(costo) && costo >= 0) {
      item.costoUnitario = costo;
    }
    items.push(item);
  });

  if (items.length === 0) {
    throw new Error('No se encontraron registros válidos. Verifique las columnas con la plantilla.');
  }
  return { items, warnings };
}

export function exportAbcResultsToExcel(
  rows: AbcProductoCalculado[],
  moneda: string,
  filename = 'SILEVA_STORE_Analisis_ABC.xlsx'
) {
  const data = rows.map((r, idx) => ({
    Ranking: idx + 1,
    Código: r.codigo,
    Producto: r.nombre,
    Categoría: r.categoria,
    Periodo: r.periodo,
    'Cantidad vendida': r.cantidadVendida,
    [`Precio unitario (${moneda})`]: r.precioUnitario,
    [`Valor de ventas (${moneda})`]: Number(r.valorVentas.toFixed(2)),
    [`Costo unitario (${moneda})`]: r.costoUnitario ?? '',
    [`Margen total (${moneda})`]: r.margenTotal !== null ? Number(r.margenTotal.toFixed(2)) : '',
    'Participación (%)': Number(r.participacionPct.toFixed(2)),
    'Participación acumulada (%)': Number(r.participacionAcumuladaPct.toFixed(2)),
    'Clasificación ABC': r.clasificacion,
  }));
  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Clasificación ABC');
  XLSX.writeFile(wb, filename);
}
