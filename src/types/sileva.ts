import type { Timestamp } from 'firebase/firestore';

export type EstadoEntidad = 'activa' | 'archivada';

export type TipoPregunta =
  | 'corta'
  | 'larga'
  | 'unica'
  | 'multiple'
  | 'desplegable'
  | 'escala'
  | 'numero'
  | 'fecha'
  | 'si_no';

export const TIPO_PREGUNTA_LABELS: Record<TipoPregunta, string> = {
  corta: 'Respuesta corta',
  larga: 'Respuesta larga',
  unica: 'Selección única',
  multiple: 'Selección múltiple',
  desplegable: 'Lista desplegable',
  escala: 'Escala del 1 al 5',
  numero: 'Número',
  fecha: 'Fecha',
  si_no: 'Sí o No',
};

export interface Seccion {
  id: string;
  nombre: string;
  descripcion?: string;
  orden: number;
  estado: EstadoEntidad;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface Pregunta {
  id: string;
  texto: string;
  descripcion?: string;
  tipo: TipoPregunta;
  opciones: string[];
  seccionId: string;
  orden: number;
  estado: EstadoEntidad;
  obligatoria: boolean;
  maxSeleccion?: number;
  permitirNoConoce?: boolean;
  etiquetaNoConoce?: string;
  textoAdicionalEtiqueta?: string;
  textoAdicionalOpciones?: string[];
  escalaMinLabel?: string;
  escalaMaxLabel?: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface PreguntaSnapshot {
  id: string;
  texto: string;
  descripcion?: string;
  tipo: TipoPregunta;
  opciones: string[];
  seccionId: string;
  orden: number;
  estado: EstadoEntidad;
  obligatoria: boolean;
  maxSeleccion?: number;
  permitirNoConoce?: boolean;
  etiquetaNoConoce?: string;
  textoAdicionalEtiqueta?: string;
  textoAdicionalOpciones?: string[];
  escalaMinLabel?: string;
  escalaMaxLabel?: string;
}

export interface SeccionSnapshot {
  id: string;
  nombre: string;
  descripcion?: string;
  orden: number;
  estado: EstadoEntidad;
}

export type ValorRespuesta = string | number | string[] | boolean | null;

export interface RespuestaDetalle {
  valor: ValorRespuesta;
  noConoce?: boolean;
  adicional?: string;
}

export type EstadoEntrevista = 'en_progreso' | 'completada';

export interface Entrevista {
  id: string;
  accessToken: string;
  fechaRealizacion: string;
  fechaFinalizacion?: string;
  estado: EstadoEntrevista;
  versionFormularioId: string;
  numeroVersion: number;
  nombreEntrevistada?: string;
  progresoPorcentaje: number;
  seccionActualIndex: number;
  respuestas: Record<string, RespuestaDetalle>;
  preguntasSnapshot: PreguntaSnapshot[];
  seccionesSnapshot: SeccionSnapshot[];
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export interface VersionFormulario {
  id: string;
  numeroVersion: number;
  descripcionCambios: string;
  totalPreguntas: number;
  totalSecciones: number;
  preguntasIncluidas: PreguntaSnapshot[];
  seccionesIncluidas: SeccionSnapshot[];
  autorUid: string;
  autorEmail?: string;
  createdAt?: Timestamp | string;
}

export interface ConfiguracionFormulario {
  id: 'formulario';
  versionActual?: string;
  numeroVersion?: number;
  totalPreguntas?: number;
  totalSecciones?: number;
  seeded?: boolean;
  updatedAt?: Timestamp | string;
}

export type CriterioAbc = 'valor_ventas' | 'unidades' | 'margen';

export interface ConfiguracionAbc {
  id: 'abc';
  limiteA: number;
  limiteB: number;
  moneda: string;
  criterioPrincipal: CriterioAbc;
  updatedAt?: Timestamp | string;
}

export interface AbcProducto {
  id: string;
  codigo: string;
  nombre: string;
  categoria: string;
  cantidadVendida: number;
  precioUnitario: number;
  costoUnitario?: number;
  periodo: string;
  createdBy: string;
  createdAt?: Timestamp | string;
  updatedAt?: Timestamp | string;
}

export type ClaseAbc = 'A' | 'B' | 'C';

export interface AbcProductoCalculado extends AbcProducto {
  valorVentas: number;
  margenTotal: number | null;
  metricaBase: number;
  participacionPct: number;
  participacionAcumuladaPct: number;
  clasificacion: ClaseAbc;
}

export interface AdminUser {
  uid: string;
  email: string;
  nombre?: string;
  addedBy: string;
  createdAt?: Timestamp | string;
}

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'error';

export type AppView = 'welcome' | 'interview' | 'admin';

export type AdminTab =
  | 'formulario'
  | 'respuestas'
  | 'diagnostico'
  | 'abc'
  | 'versiones'
  | 'configuracion';
