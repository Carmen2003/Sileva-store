import { useEffect, useState } from 'react';
import { Cloud, CloudOff, Plus, Trash2, UserCheck } from 'lucide-react';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  firebaseProjectInfo,
  testConnection,
  type ConnectionCheckResult,
} from '../../lib/firebase';
import {
  addAuthorizedAdmin,
  listAdmins,
  removeAuthorizedAdmin,
} from '../../lib/firestoreService';
import type { AdminUser } from '../../types/sileva';
import { ConfirmModal } from '../ConfirmModal';

export function AdminSettingsPanel() {
  const [conn, setConn] = useState<ConnectionCheckResult | null>(null);
  const [admins, setAdmins] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);

  const [newUid, setNewUid] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newNombre, setNewNombre] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);
  const [removeTarget, setRemoveTarget] = useState<AdminUser | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const [c, list] = await Promise.all([testConnection(), listAdmins()]);
      setConn(c);
      setAdmins(list);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleAddAdmin = async () => {
    setFeedback(null);
    if (!newUid.trim() || !newEmail.trim()) {
      setFeedback('Debes ingresar el UID y el correo de la cuenta autorizada.');
      return;
    }
    try {
      await addAuthorizedAdmin(newUid.trim(), newEmail.trim(), newNombre.trim() || undefined);
      setNewUid('');
      setNewEmail('');
      setNewNombre('');
      setFeedback('Administrador autorizado agregado.');
      await loadAll();
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Error al agregar administrador.');
    }
  };

  const handleRemoveAdmin = async () => {
    if (!removeTarget) return;
    await removeAuthorizedAdmin(removeTarget.uid);
    setRemoveTarget(null);
    await loadAll();
  };

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Firebase real connection info */}
      <section className="bg-white rounded-2xl border border-[#E7DDD2] p-6 shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
        <div className="flex items-start gap-3">
          {conn?.connected ? (
            <Cloud className="w-5 h-5 text-[#5E7C64] mt-0.5 shrink-0" />
          ) : (
            <CloudOff className="w-5 h-5 text-[#A65B56] mt-0.5 shrink-0" />
          )}
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
              Estado de Firebase
            </h2>
            <p className="text-sm text-[#6E5D55] mt-1">
              {loading
                ? 'Comprobando conexión con Cloud Firestore...'
                : conn?.message || 'Sin verificar.'}
            </p>
            <div className="mt-4 pt-4 border-t border-[#F2EAE1] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-[#6E5D55]">
              <div>
                <span className="text-[#948279] block">Proyecto Firebase</span>
                <span className="font-mono text-[#3B2F2A]">
                  {firebaseProjectInfo.projectId}
                </span>
              </div>
              <div>
                <span className="text-[#948279] block">Base de datos Firestore</span>
                <span className="font-mono text-[#3B2F2A] break-all">
                  {firebaseProjectInfo.databaseId}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Authorized Admins */}
      <section className="bg-white rounded-2xl border border-[#E7DDD2] p-6 shadow-[0_6px_20px_rgba(59,47,42,0.03)]">
        <div className="flex items-start gap-3 mb-5">
          <UserCheck className="w-5 h-5 text-[#9B7B4E] mt-0.5 shrink-0" />
          <div>
            <h2 className="font-editorial text-2xl font-semibold text-[#3B2F2A]">
              Administradores autorizados
            </h2>
            <p className="text-xs sm:text-sm text-[#6E5D55] mt-1">
              Administrador principal protegido por reglas de seguridad:{' '}
              <strong className="text-[#3B2F2A] font-medium">
                {BOOTSTRAPPED_ADMIN_EMAIL}
              </strong>
              . Puedes autorizar otras cuentas usando su UID de Firebase.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
          <input
            type="text"
            value={newUid}
            onChange={(e) => setNewUid(e.target.value)}
            placeholder="UID de Firebase"
            className="px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-xs font-mono"
          />
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="Correo verificado"
            className="px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-xs"
          />
          <div className="flex gap-2">
            <input
              type="text"
              value={newNombre}
              onChange={(e) => setNewNombre(e.target.value)}
              placeholder="Nombre (opcional)"
              className="flex-1 px-3.5 py-2.5 rounded-xl bg-[#FBF8F4] border border-[#E2D6C8] text-xs min-w-0"
            />
            <button
              type="button"
              onClick={handleAddAdmin}
              className="inline-flex items-center gap-1 px-4 py-2.5 rounded-xl bg-[#3B2F2A] text-white text-xs font-medium hover:bg-[#52433C] cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Autorizar
            </button>
          </div>
        </div>

        {feedback && <p className="text-xs text-[#6E5D55] mb-4">{feedback}</p>}

        {admins.length === 0 ? (
          <p className="text-xs text-[#948279] italic">
            No hay administradores adicionales registrados.
          </p>
        ) : (
          <div className="divide-y divide-[#F0E8DE] border-t border-[#EFE6DC]">
            {admins.map((a) => (
              <div key={a.uid} className="py-3 flex items-center justify-between gap-4">
                <div>
                  <p className="text-sm font-medium text-[#3B2F2A]">
                    {a.nombre || a.email}
                  </p>
                  <p className="text-xs text-[#948279] font-mono">
                    {a.email} · {a.uid}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setRemoveTarget(a)}
                  className="p-1.5 rounded-lg text-[#A65B56] hover:bg-[#FBEFED] cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      <ConfirmModal
        open={Boolean(removeTarget)}
        title="¿Revocar acceso de administrador?"
        message={`La cuenta ${removeTarget?.email ?? ''} perderá acceso de edición y consulta en el panel de administración.`}
        confirmLabel="Revocar acceso"
        destructive
        onCancel={() => setRemoveTarget(null)}
        onConfirm={handleRemoveAdmin}
      />
    </div>
  );
}
