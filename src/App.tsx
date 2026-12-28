import { useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AdminAuthGate } from './components/AdminAuthGate';
import { AdminModule } from './components/AdminModule';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { InterviewModule } from './components/InterviewModule';
import { WelcomeScreen } from './components/WelcomeScreen';
import { auth, testConnection } from './lib/firebase';
import {
  checkIsAuthorizedAdmin,
  getConfigFormulario,
} from './lib/firestoreService';
import type { AppView } from './types/sileva';

export default function App() {
  const [view, setView] = useState<AppView>('welcome');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAuthorizedAdmin, setIsAuthorizedAdmin] = useState(false);
  const [checkingRole, setCheckingRole] = useState(false);

  const [totalPreguntas, setTotalPreguntas] = useState(35);
  const [totalSecciones, setTotalSecciones] = useState(6);

  // Startup connectivity ping + read active form count metadata
  useEffect(() => {
    testConnection();
    getConfigFormulario()
      .then((cfg) => {
        if (cfg) {
          if (typeof cfg.totalPreguntas === 'number' && cfg.totalPreguntas > 0) {
            setTotalPreguntas(cfg.totalPreguntas);
          }
          if (typeof cfg.totalSecciones === 'number' && cfg.totalSecciones > 0) {
            setTotalSecciones(cfg.totalSecciones);
          }
        }
      })
      .catch(() => {
        // Ignore if not yet initialized
      });
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (currentUser) => {
      setUser(currentUser);
      setAuthReady(true);
      if (!currentUser) {
        setIsAuthorizedAdmin(false);
        setCheckingRole(false);
        return;
      }
      setCheckingRole(true);
      try {
        const ok = await checkIsAuthorizedAdmin(
          currentUser.uid,
          currentUser.email,
          currentUser.emailVerified
        );
        setIsAuthorizedAdmin(ok);
      } catch {
        setIsAuthorizedAdmin(false);
      } finally {
        setCheckingRole(false);
      }
    });
    return unsub;
  }, []);

  const handleNavigate = (next: AppView) => {
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#FBF8F4] text-[#3B2F2A] flex flex-col">
        <Header currentView={view} onNavigate={handleNavigate} />

        {view === 'welcome' && (
          <WelcomeScreen
            onNavigate={handleNavigate}
            totalPreguntas={totalPreguntas}
            totalSecciones={totalSecciones}
          />
        )}

        {view === 'interview' && (
          <InterviewModule
            onBackHome={() => handleNavigate('welcome')}
            onGoAdmin={() => handleNavigate('admin')}
          />
        )}

        {view === 'admin' && (
          user && isAuthorizedAdmin && authReady && !checkingRole ? (
            <AdminModule
              user={user}
              onBackHome={() => handleNavigate('welcome')}
            />
          ) : (
            <AdminAuthGate
              user={user}
              authReady={authReady}
              isAuthorizedAdmin={isAuthorizedAdmin}
              checkingRole={checkingRole}
              onBackHome={() => handleNavigate('welcome')}
            />
          )
        )}
      </div>
    </ErrorBoundary>
  );
}
