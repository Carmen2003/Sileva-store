import { useState } from 'react';
import {
  ArrowRight,
  Lock,
  Shirt,
  Sparkles,
  Store,
  Warehouse,
} from 'lucide-react';
import type { AppView } from '../types/sileva';

interface WelcomeScreenProps {
  onNavigate: (view: AppView) => void;
  totalPreguntas: number;
  totalSecciones: number;
}

const HERO_IMG = '/src/assets/images/boutique_hero_interior_1798490542823.jpg';
const RACKS_IMG = '/src/assets/images/boutique_display_racks_1798490545472.jpg';
const FITTING_IMG = '/src/assets/images/boutique_fitting_space_1798490544567.jpg';
const STORAGE_IMG = '/src/assets/images/boutique_storage_organized_1798490544102.jpg';

function BoutiqueImage({
  src,
  alt,
  className,
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#F6ECEA] via-[#F2EAE1] to-[#EFE6D6] text-[#9B7B4E] ${className ?? ''}`}
      >
        <Shirt className="w-8 h-8 mb-2 opacity-60" />
        <span className="font-editorial text-lg tracking-wider text-[#6E5D55]">
          SILEVA STORE
        </span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function WelcomeScreen({
  onNavigate,
  totalPreguntas,
  totalSecciones,
}: WelcomeScreenProps) {
  return (
    <main className="min-h-[calc(100vh-4rem)] flex flex-col">
      {/* Hero Split */}
      <section className="max-w-7xl w-full mx-auto px-5 sm:px-8 pt-10 pb-14 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Editorial copy */}
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs sm:text-sm tracking-[0.18em] text-[#9B7B4E] font-medium mb-4">
              Diagnóstico operativo · Ingeniería industrial aplicada
            </p>
            <h1 className="font-editorial text-5xl sm:text-6xl font-semibold text-[#3B2F2A] tracking-[0.04em] leading-[1.05] text-balance mb-4">
              SILEVA STORE
            </h1>
            <h2 className="font-editorial text-2xl sm:text-[1.75rem] italic font-normal text-[#8E6F6B] leading-snug mb-6 text-balance">
              Sistema de diagnóstico y análisis de distribución en planta.
            </h2>
            <p className="text-[15px] sm:text-base text-[#6E5D55] leading-[1.7] max-w-[58ch] mb-9">
              Bienvenida a SILEVA STORE. Esta herramienta permite conocer el
              funcionamiento de nuestro establecimiento, identificar
              oportunidades de mejora y recopilar información para optimizar la
              distribución de los espacios, la organización de los productos y
              los procesos internos.
            </p>

            {/* Primary & Secondary CTAs */}
            <div className="flex flex-col sm:flex-row gap-3.5 sm:items-center">
              <button
                type="button"
                onClick={() => onNavigate('interview')}
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-[#C4938E] text-white text-sm font-medium tracking-wide hover:bg-[#B27E79] transition-colors shadow-[0_8px_24px_rgba(196,147,142,0.28)] cursor-pointer whitespace-nowrap"
              >
                <span>Realizar entrevista</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('admin')}
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-white border border-[#E2D6C8] text-[#3B2F2A] text-sm font-medium tracking-wide hover:bg-[#F2EAE1] transition-colors cursor-pointer whitespace-nowrap"
              >
                <Lock className="w-4 h-4 text-[#9B7B4E]" />
                <span>Administrar formulario</span>
              </button>
            </div>

            {/* Quiet unboxed metadata line */}
            <div className="mt-8 pt-6 border-t border-[#E7DDD2] flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#948279]">
              <span className="tabular-nums">{totalSecciones || 6} secciones estructuradas</span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{totalPreguntas || 35} preguntas configurables</span>
              <span aria-hidden="true">·</span>
              <span>Metodología ABC y diagrama de Pareto</span>
            </div>
          </div>

          {/* Focal hero photography */}
          <div className="lg:col-span-6">
            <div className="h-full min-h-[300px] sm:min-h-[380px] rounded-2xl overflow-hidden shadow-[0_18px_50px_rgba(59,47,42,0.10)] border border-[#E7DDD2]">
              <BoutiqueImage
                src={HERO_IMG}
                alt="Interior minimalista de SILEVA STORE en tonos rosa palo, beige, crema y dorado suave"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Three Boutique Focus Pillars */}
      <section className="max-w-7xl w-full mx-auto px-5 sm:px-8 pb-16">
        <div className="pt-10 border-t border-[#E7DDD2] grid grid-cols-1 md:grid-cols-3 gap-7">
          <article className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden shadow-[0_8px_28px_rgba(59,47,42,0.04)] flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[#F2EAE1]">
              <BoutiqueImage
                src={RACKS_IMG}
                alt="Exhibidores dorados con blusas y blazers en crema, beige y rosa palo"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <div className="flex items-center gap-2 text-[#9B7B4E] text-xs font-medium mb-2">
                <Store className="w-3.5 h-3.5" />
                <span>01. Exhibición y recorrido</span>
              </div>
              <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-2">
                Distribución física
              </h3>
              <p className="text-sm text-[#6E5D55] leading-relaxed">
                Evalúa la amplitud de los pasillos, la ubicación de caja y
                probadores, y los puntos donde se concentra el flujo de
                clientas.
              </p>
            </div>
          </article>

          <article className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden shadow-[0_8px_28px_rgba(59,47,42,0.04)] flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[#F2EAE1]">
              <BoutiqueImage
                src={STORAGE_IMG}
                alt="Bodega de boutique organizada con cajas de lino crema y prendas dobladas"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <div className="flex items-center gap-2 text-[#9B7B4E] text-xs font-medium mb-2">
                <Warehouse className="w-3.5 h-3.5" />
                <span>02. Bodega y operaciones</span>
              </div>
              <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-2">
                Flujo de mercancía
              </h3>
              <p className="text-sm text-[#6E5D55] leading-relaxed">
                Identifica tiempos desde la recepción hasta la exhibición,
                métodos actuales de clasificación y demoras en la búsqueda de
                tallas.
              </p>
            </div>
          </article>

          <article className="bg-white rounded-2xl border border-[#E7DDD2] overflow-hidden shadow-[0_8px_28px_rgba(59,47,42,0.04)] flex flex-col">
            <div className="aspect-[4/3] overflow-hidden bg-[#F2EAE1]">
              <BoutiqueImage
                src={FITTING_IMG}
                alt="Rincón de probadores de boutique con espejo dorado y otomana rosa palo"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="p-6 flex-1 flex flex-col">
              <div className="flex items-center gap-2 text-[#9B7B4E] text-xs font-medium mb-2">
                <Sparkles className="w-3.5 h-3.5" />
                <span>03. Datos cuantitativos</span>
              </div>
              <h3 className="font-editorial text-2xl font-semibold text-[#3B2F2A] mb-2">
                Metodología ABC
              </h3>
              <p className="text-sm text-[#6E5D55] leading-relaxed">
                Combina las percepciones de la entrevista con registros reales
                de ventas y valor económico para elaborar el diagrama de Pareto.
              </p>
            </div>
          </article>
        </div>
      </section>

      <footer className="mt-auto border-t border-[#E7DDD2] bg-[#F6F0E9]/60">
        <div className="max-w-7xl mx-auto px-5 sm:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#948279]">
          <span>SILEVA STORE · Diagnóstico de distribución en planta</span>
          <span>Sincronizado con Cloud Firestore y Firebase Authentication</span>
        </div>
      </footer>
    </main>
  );
}
