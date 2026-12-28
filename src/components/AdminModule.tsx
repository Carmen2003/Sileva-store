import { useCallback, useEffect, useState } from 'react';
import { signOut, type User } from 'firebase/auth';
import {
  BarChart3,
  ClipboardList,
  History,
  Inbox,
  LogOut,
  Settings,
  SlidersHorizontal,
} from 'lucide-react';
import { auth } from '../lib/firebase';
import {
  getConfigAbc,
  getConfigFormulario,
  listAbcProductos,
  listEntrevistas,
  listVersiones,
  subscribeAllPreguntasAdmin,
  subscribeAllSeccionesAdmin,
} from '../lib/firestoreService';
import type {
  AbcProducto,
  AdminTab,
  ConfiguracionAbc,
  Entrevista,
  Pregunta,
  Seccion,
  VersionFormulario,
} from '../types/sileva';
import { AbcModule } from './admin/AbcModule';
import { AdminSettingsPanel } from './admin/AdminSettingsPanel';
import { DiagnosticPanel } from './admin/DiagnosticPanel';
import { FormEditor } from './admin/FormEditor';
import { ResponsesPanel } from './admin/ResponsesPanel';
import { VersionHistoryPanel } from './admin/VersionHistoryPanel';

interface AdminModuleProps {
  user: User;
  onBackHome: () => void;
}

const TABS: Array<{ id: AdminTab; label: string; icon: typeof SlidersHorizontal }> = [
  { id: 'formulario', label: 'Formulario', icon: SlidersHorizontal },
  { id: 'respuestas', label: 'Respuestas', icon: Inbox },
  { id: 'diagnostico', label: 'Diagnóstico', icon: ClipboardList },
  { id: 'abc', label: 'Análisis ABC', icon: BarChart3 },
  { id: 'versiones', label: 'Versiones', icon: History },
  { id: 'configuracion', label: 'Firebase y accesos', icon: Settings },
];

export function AdminModule({ user, onBackHome }: AdminModuleProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('formulario');

  const [secciones, setSecciones] = useState<Seccion[]>([]);
  const [preguntas, setPreguntas] = useState<Pregunta[]>([]);
  const [numeroVersionActual, setNumeroVersionActual] = useState(1);
  const [versionActualId, setVersionActualId] = useState<string | undefined>(undefined);

  const [entrevistas, setEntrevistas] = useState<Entrevista[]>([]);
  const [loadingEntrevistas, setLoadingEntrevistas] = useState(false);

  const [versiones, setVersiones] = useState<VersionFormulario[]>([]);
  const [loadingVersiones, setLoadingVersiones] = useState(false);

  const [abcProductos, setAbcProductos] = useState<AbcProducto[]>([]);
  const [abcConfig, setAbcConfig] = useState<ConfiguracionAbc>({
    id: 'abc',
    limiteA: 80,
    limiteB: 15,
    moneda: 'COP',
    criterioPrincipal: 'valor_ventas',
  });
  const [loadingAbc, setLoadingAbc] = useState(false);

  const refreshConfigForm = useCallback(async () => {
    const cfg = await getConfigFormulario();
    if (cfg) {
      if (typeof cfg.numeroVersion === 'number') setNumeroVersionActual(cfg.numeroVersion);
      if (cfg.versionActual) setVersionActualId(cfg.versionActual);
    }
  }, []);

  const refreshEntrevistas = useCallback(async () => {
    setLoadingEntrevistas(true);
    try {
      const list = await listEntrevistas();
      setEntrevistas(list);
    } finally {
      setLoadingEntrevistas(false);
    }
  }, []);

  const refreshVersiones = useCallback(async () => {
    setLoadingVersiones(true);
    try {
      const list = await listVersiones();
      setVersiones(list);
      await refreshConfigForm();
    } finally {
      setLoadingVersiones(false);
    }
  }, [refreshConfigForm]);

  const refreshAbc = useCallback(async () => {
    setLoadingAbc(true);
    try {
      const [prods, cfg] = await Promise.all([listAbcProductos(), getConfigAbc()]);
      setAbcProductos(prods);
      setAbcConfig(cfg);
    } finally {
      setLoadingAbc(false);
    }
  }, []);

  // Real-time sync for form sections & questions (reflects edits across devices)
  useEffect(() => {
    const unsubSec = subscribeAllSeccionesAdmin(setSecciones);
    const unsubPreg = subscribeAllPreguntasAdmin(setPreguntas);
    refreshConfigForm();
    return () => {
      unsubSec();
      unsubPreg();
    };
  }, [refreshConfigForm]);

  // Lazy-load tab data on selection (quota-efficient one-time reads)
  useEffect(() => {
    if (activeTab === 'respuestas' || activeTab === 'diagnostico') {
      refreshEntrevistas();
    } else if (activeTab === 'versiones') {
      refreshVersiones();
    } else if (activeTab === 'abc') {
      refreshAbc();
    }
  }, [activeTab, refreshEntrevistas, refreshVersiones, refreshAbc]);

  const handleSignOut = async () => {
    await signOut(auth);
    onBackHome();
  };

  return (
    <div className="max-w-7xl mx-auto px-5 sm:px-8 py-8">
      <div className="flex flex-col lg:flex-row gap-7 items-start">
        {/* Sidebar Navigation (desktop) / Top Scroll Bar (mobile) */}
        <aside className="w-full lg:w-64 shrink-0 no-print">
          <div className="bg-white rounded-2xl border border-[#E7DDD2] p-4 shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
            <div className="px-2 pb-4 mb-3 border-b border-[#EFE6DC]">
              <p className="text-[11px] tracking-[0.14em] text-[#9B7B4E] font-medium">
                Panel de administración
              </p>
              <p className="text-sm font-medium text-[#3B2F2A] truncate mt-1">
                {user.displayName || user.email}
              </p>
              <p className="text-[11px] text-[#948279] truncate">{user.email}</p>
            </div>

            <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
              {TABS.map(({ id, label, icon: Icon }) => {
                const active = activeTab === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setActiveTab(id)}
                    className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'bg-[#F6ECEA] text-[#3B2F2A]'
                        : 'text-[#6E5D55] hover:bg-[#FBF8F4] hover:text-[#3B2F2A]'
                    }`}
                  >
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active ? 'text-[#C4938E]' : 'text-[#948279]'
                      }`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-4 pt-3 border-t border-[#EFE6DC]">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center lg:justify-start gap-2 px-3.5 py-2 rounded-xl text-xs font-medium text-[#6E5D55] hover:text-[#A65B56] hover:bg-[#FBEFED] transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                Cerrar sesión
              </button>
            </div>
          </div>
        </aside>

        {/* Main Workspace Content */}
        <section className="flex-1 min-w-0 w-full">
          {activeTab === 'formulario' && (
            <FormEditor
              secciones={secciones}
              preguntas={preguntas}
              numeroVersionActual={numeroVersionActual}
              onVersionPublished={() => {
                refreshConfigForm();
                refreshVersiones();
              }}
            />
          )}

          {activeTab === 'respuestas' && (
            <ResponsesPanel
              entrevistas={entrevistas}
              loading={loadingEntrevistas}
              onRefresh={refreshEntrevistas}
            />
          )}

          {activeTab === 'diagnostico' && (
            <DiagnosticPanel
              entrevistas={entrevistas}
              loading={loadingEntrevistas}
            />
          )}

          {activeTab === 'abc' && (
            <AbcModule
              productos={abcProductos}
              config={abcConfig}
              loading={loadingAbc}
              onRefresh={refreshAbc}
              onConfigChange={setAbcConfig}
            />
          )}

          {activeTab === 'versiones' && (
            <VersionHistoryPanel
              versiones={versiones}
              loading={loadingVersiones}
              currentSecciones={secciones}
              currentPreguntas={preguntas}
              versionActualId={versionActualId}
              onRestored={() => {
                refreshVersiones();
                refreshConfigForm();
              }}
            />
          )}

          {activeTab === 'configuracion' && <AdminSettingsPanel />}
        </section>
      </div>
    </div>
  );
}
