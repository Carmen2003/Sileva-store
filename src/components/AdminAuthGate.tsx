import { useState } from 'react';
import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { ArrowLeft, Loader2, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { auth, BOOTSTRAPPED_ADMIN_EMAIL, googleProvider } from '../lib/firebase';

interface AdminAuthGateProps {
  user: User | null;
  authReady: boolean;
  isAuthorizedAdmin: boolean;
  checkingRole: boolean;
  onBackHome: () => void;
}

export function AdminAuthGate({
  user,
  authReady,
  isAuthorizedAdmin,
  checkingRole,
  onBackHome,
}: AdminAuthGateProps) {
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    setError(null);
    setSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('popup-closed-by-user')) {
        setError('Cerraste la ventana de inicio de sesión antes de completar el acceso.');
      } else if (msg.includes('popup-blocked')) {
        setError('El navegador bloqueó la ventana emergente. Permite ventanas emergentes e intenta nuevamente.');
      } else {
        setError('No fue posible iniciar sesión con Google. Intenta de nuevo.');
      }
    } finally {
      setSigningIn(false);
    }
  };

  if (!authReady || checkingRole) {
    return (
      <div className="max-w-lg mx-auto px-5 py-24 text-center">
        <Loader2 className="w-7 h-7 animate-spin text-[#C4938E] mx-auto mb-3" />
        <p className="text-sm text-[#6E5D55]">Verificando sesión de administrador...</p>
      </div>
    );
  }

  // Signed in, but NOT authorized admin
  if (user && !isAuthorizedAdmin) {
    return (
      <main className="max-w-lg mx-auto px-5 py-16 animate-fade-up">
        <div className="bg-white rounded-2xl border border-[#E7DDD2] p-8 text-center shadow-[0_12px_36px_rgba(59,47,42,0.06)]">
          <div className="w-12 h-12 rounded-full bg-[#FBEFED] text-[#A65B56] mx-auto flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-editorial text-3xl font-semibold text-[#3B2F2A] mb-2">
            Acceso restringido
          </h1>
          <p className="text-sm text-[#6E5D55] leading-relaxed mb-4">
            Iniciaste sesión como{' '}
            <strong className="text-[#3B2F2A] font-medium">{user.email}</strong>,
            pero esta cuenta no está autorizada para administrar el formulario de{' '}
            <strong className="text-[#3B2F2A] font-medium">SILEVA STORE</strong>.
          </p>
          <p className="text-xs text-[#948279] leading-relaxed mb-6">
            Solo las cuentas autorizadas en Cloud Firestore pueden editar preguntas,
            ver respuestas o acceder al análisis ABC. Tu identificador (UID) para
            autorización es:
          </p>
          <div className="px-3.5 py-2 rounded-xl bg-[#FBF8F4] border border-[#E7DDD2] font-mono text-xs text-[#3B2F2A] mb-6 select-all break-all">
            {user.uid}
          </div>
          <div className="flex flex-col sm:flex-row gap-3 justify-center">
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium hover:bg-[#52433C] transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Cambiar de cuenta
            </button>
            <button
              type="button"
              onClick={onBackHome}
              className="px-5 py-2.5 rounded-xl border border-[#E2D6C8] text-sm font-medium text-[#3B2F2A] hover:bg-[#F2EAE1] transition-colors cursor-pointer"
            >
              Volver al inicio
            </button>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="max-w-md mx-auto px-5 py-16 animate-fade-up">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-1.5 text-sm text-[#6E5D55] hover:text-[#3B2F2A] mb-6 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Volver al inicio
      </button>

      <div className="bg-white rounded-2xl border border-[#E7DDD2] p-8 shadow-[0_14px_40px_rgba(59,47,42,0.06)]">
        <div className="w-12 h-12 rounded-full bg-[#EFE6D6] text-[#9B7B4E] mx-auto flex items-center justify-center mb-5">
          <Lock className="w-5 h-5" />
        </div>
        <h1 className="font-editorial text-3xl font-semibold text-[#3B2F2A] text-center mb-2">
          Administrar formulario
        </h1>
        <p className="text-sm text-[#6E5D55] text-center leading-relaxed mb-7">
          Inicia sesión con una cuenta autorizada mediante{' '}
          <strong className="text-[#3B2F2A] font-medium">
            Firebase Authentication
          </strong>{' '}
          para editar preguntas, revisar respuestas, gestionar versiones y
          cargar datos ABC.
        </p>

        {error && (
          <div className="mb-4 p-3.5 rounded-xl bg-[#FBEFED] border border-[#E5B8B4] text-xs text-[#8E4B46]">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={signingIn}
          onClick={handleGoogleSignIn}
          className="w-full inline-flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl bg-[#3B2F2A] text-white text-sm font-medium hover:bg-[#52433C] transition-colors cursor-pointer disabled:opacity-60"
        >
          {signingIn ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#FFFFFF"
                d="M21.35 11.1h-9.18v2.73h5.51c-.24 1.27-.96 2.34-2.05 3.06v2.54h3.32c1.94-1.79 3.06-4.42 3.06-7.55 0-.65-.06-1.27-.16-1.88z"
              />
              <path
                fill="#EFE6D6"
                d="M12.17 21c2.76 0 5.08-.91 6.77-2.47l-3.32-2.54c-.91.61-2.08.98-3.45.98-2.65 0-4.9-1.79-5.7-4.2H3.04v2.62C4.73 18.74 8.18 21 12.17 21z"
              />
              <path
                fill="#E8CBC7"
                d="M6.47 12.77a5.9 5.9 0 0 1 0-3.54V6.61H3.04a9 9 0 0 0 0 8.78l3.43-2.62z"
              />
              <path
                fill="#C2A273"
                d="M12.17 7.03c1.5 0 2.85.52 3.91 1.53l2.93-2.93C17.25 3.99 14.93 3 12.17 3 8.18 3 4.73 5.26 3.04 8.61l3.43 2.62c.8-2.41 3.05-4.2 5.7-4.2z"
              />
            </svg>
          )}
          <span>{signingIn ? 'Conectando...' : 'Continuar con Google'}</span>
        </button>

        <p className="mt-5 text-[11px] text-[#948279] text-center leading-relaxed">
          La autenticación utiliza exclusivamente proveedores reales de Firebase
          (Google Sign-In). Administrador principal configurado:{' '}
          <span className="text-[#6E5D55]">{BOOTSTRAPPED_ADMIN_EMAIL}</span>.
          Si deseas habilitar correo y contraseña adicionales, puedes activarlo
          en la consola de Firebase Authentication.
        </p>
      </div>
    </main>
  );
}
