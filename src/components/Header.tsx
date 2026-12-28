import type { AppView } from '../types/sileva';

interface HeaderProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
}

export function Header({ currentView, onNavigate }: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-[#FBF8F4]/92 backdrop-blur-md border-b border-[#E7DDD2] no-print">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line brand wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('welcome')}
          className="font-editorial text-xl sm:text-2xl font-semibold tracking-[0.14em] text-[#3B2F2A] whitespace-nowrap shrink-0 cursor-pointer hover:text-[#9B7B4E] transition-colors"
        >
          SILEVA STORE
        </button>

        {/* Zone 2: Concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#6E5D55]">
          <button
            type="button"
            onClick={() => onNavigate('welcome')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
              currentView === 'welcome'
                ? 'text-[#3B2F2A] border-b border-[#C4938E]'
                : 'hover:text-[#3B2F2A]'
            }`}
          >
            Inicio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('interview')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
              currentView === 'interview'
                ? 'text-[#3B2F2A] border-b border-[#C4938E]'
                : 'hover:text-[#3B2F2A]'
            }`}
          >
            Entrevista
          </button>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer pb-0.5 ${
              currentView === 'admin'
                ? 'text-[#3B2F2A] border-b border-[#C4938E]'
                : 'hover:text-[#3B2F2A]'
            }`}
          >
            Administración
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <div className="flex items-center shrink-0">
          {currentView === 'interview' ? (
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-4 py-2 rounded-xl border border-[#D8CBB9] text-xs sm:text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Administrar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onNavigate('interview')}
              className="px-4 sm:px-5 py-2 rounded-xl bg-[#3B2F2A] text-white text-xs sm:text-sm font-medium hover:bg-[#52433C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Realizar entrevista
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
