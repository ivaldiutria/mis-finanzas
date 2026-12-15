import React from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudOff,
  GitMerge,
  Laptop,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';

export interface CloudSyncConflictInfo {
  cloudTxnCount: number;
  cloudWalletCount: number;
  localTxnCount: number;
  localWalletCount: number;
  cloudUpdatedAtMs?: number;
  localUpdatedAtMs?: number;
}

interface CloudSyncConflictModalProps {
  open: boolean;
  userEmail: string | null;
  info: CloudSyncConflictInfo;
  busy: boolean;
  onUseCloud: () => void;
  onUploadLocal: () => void;
  onMergeBoth: () => void;
  onCancelSignOut: () => void;
}

export const CloudSyncConflictModal: React.FC<CloudSyncConflictModalProps> = ({
  open,
  userEmail,
  info,
  busy,
  onUseCloud,
  onUploadLocal,
  onMergeBoth,
  onCancelSignOut,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
      <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl max-w-lg w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              <Cloud className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Datos encontrados en la Nube y en este navegador
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Cuenta: <strong>{userEmail || 'Usuario'}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={onCancelSignOut}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
          Ya tenías información guardada tanto en tu cuenta en la nube como localmente en este dispositivo. Elige cómo quieres sincronizar antes de activar el guardado automático:
        </p>

        <div className="grid grid-cols-2 gap-3 text-xs">
          <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Cloud className="w-3.5 h-3.5 text-[var(--pink-primary)]" />
              <span>En la Nube</span>
            </div>
            <div className="font-mono-tabular text-[var(--text-secondary)]">
              {info.cloudTxnCount} movimientos · {info.cloudWalletCount} billeteras
            </div>
            {info.cloudUpdatedAtMs && info.cloudUpdatedAtMs > 0 ? (
              <div className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                Último cambio:{' '}
                {new Date(info.cloudUpdatedAtMs).toLocaleString('es-VE', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            ) : null}
          </div>

          <div className="p-3 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-1">
            <div className="flex items-center gap-1.5 font-semibold text-[var(--text-primary)]">
              <Laptop className="w-3.5 h-3.5 text-[var(--text-primary)]" />
              <span>Este dispositivo</span>
            </div>
            <div className="font-mono-tabular text-[var(--text-secondary)]">
              {info.localTxnCount} movimientos · {info.localWalletCount} billeteras
            </div>
            {info.localUpdatedAtMs && info.localUpdatedAtMs > 0 ? (
              <div className="text-[10px] font-mono-tabular text-[var(--text-secondary)]">
                Último cambio:{' '}
                {new Date(info.localUpdatedAtMs).toLocaleString('es-VE', {
                  day: '2-digit',
                  month: '2-digit',
                  year: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </div>
            ) : null}
          </div>
        </div>

        <div className="space-y-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={onUseCloud}
            className="w-full p-3.5 rounded-xl border border-[var(--pink-primary)]/40 bg-[var(--pink-light)]/35 hover:bg-[var(--pink-light)]/60 text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50"
          >
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                Usar datos de la Nube (Recomendado si vienes de otro equipo)
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Descarga lo que está guardado en tu cuenta y reemplaza el estado local.
              </div>
            </div>
            <Cloud className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onMergeBoth}
            className="w-full p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50"
          >
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                Fusionar ambos sin borrar movimientos
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Combina movimientos, billeteras y metas nuevos de ambos lados y actualiza la nube.
              </div>
            </div>
            <GitMerge className="w-4 h-4 text-[var(--income-color)] shrink-0" />
          </button>

          <button
            type="button"
            disabled={busy}
            onClick={onUploadLocal}
            className="w-full p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-left transition-colors flex items-center justify-between gap-3 disabled:opacity-50"
          >
            <div>
              <div className="text-xs font-bold text-[var(--text-primary)]">
                Subir los datos de este dispositivo (Sobrescribir Nube)
              </div>
              <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
                Conserva exactamente lo que ves aquí ahora mismo y lo sube a tu cuenta.
              </div>
            </div>
            <Upload className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
          </button>
        </div>

        <div className="pt-2 border-t border-[var(--border-divider)] flex justify-end">
          <button
            type="button"
            disabled={busy}
            onClick={onCancelSignOut}
            className="px-3.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            Cancelar y seguir solo local
          </button>
        </div>
      </div>
    </div>
  );
};

interface CloudAccountModalProps {
  open: boolean;
  onClose: () => void;
  user: User | null;
  syncStatus: 'idle' | 'syncing' | 'synced' | 'error';
  lastSyncedAt: string | null;
  syncError: string | null;
  authBusy: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  onForceSyncNow: () => void;
}

export const CloudAccountModal: React.FC<CloudAccountModalProps> = ({
  open,
  onClose,
  user,
  syncStatus,
  lastSyncedAt,
  syncError,
  authBusy,
  onSignIn,
  onSignOut,
  onForceSyncNow,
}) => {
  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/55 backdrop-blur-xs">
      <div className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl max-w-md w-full p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center shrink-0">
              {user ? (
                <Cloud className="w-5 h-5" />
              ) : (
                <CloudOff className="w-5 h-5" />
              )}
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Sincronización en la Nube
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                PC y teléfono conectados con tu cuenta Google
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]"
            aria-label="Cerrar"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {!user ? (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5 text-xs text-[var(--text-secondary)]">
              <div className="flex items-center gap-2 text-[var(--text-primary)] font-semibold">
                <Smartphone className="w-4 h-4 text-[var(--pink-primary)] shrink-0" />
                <span>Accede a tus finanzas desde cualquier dispositivo</span>
              </div>
              <p className="leading-relaxed">
                Al iniciar sesión con Google, tus movimientos, billeteras, cuotas y metas guardan la fecha y hora exacta de actualización para usar automáticamente la versión más reciente entre tu PC del trabajo, tu casa y tu teléfono.
              </p>
              <div className="flex items-center gap-1.5 text-[11px] text-[var(--income-color)] font-medium pt-1">
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
                <span>Solo tu cuenta verificada puede leer o escribir tus datos.</span>
              </div>
            </div>

            {syncError && (
              <div className="p-3 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] text-xs text-[var(--expense-color)]">
                {syncError}
              </div>
            )}

            <button
              type="button"
              disabled={authBusy}
              onClick={onSignIn}
              className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors flex items-center justify-center gap-2 disabled:opacity-50"
            >
              <Cloud className="w-4 h-4" />
              <span>
                {authBusy ? 'Conectando...' : 'Iniciar sesión con Google'}
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center gap-3">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'Avatar'}
                  className="w-10 h-10 rounded-full border border-[var(--border-hairline)] shrink-0"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[var(--pink-light)] text-[var(--pink-primary)] flex items-center justify-center font-bold text-sm shrink-0">
                  {(user.displayName || user.email || 'U')[0].toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {user.displayName || 'Cuenta conectada'}
                </div>
                <div className="text-xs text-[var(--text-secondary)] truncate">
                  {user.email}
                </div>
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold bg-[var(--income-bg)] text-[var(--income-color)] shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Activa</span>
              </span>
            </div>

            <div className="px-3.5 py-2.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-between text-xs">
              <span className="text-[var(--text-secondary)]">
                Estado de sincronización:
              </span>
              <span className="font-semibold text-[var(--text-primary)] font-mono-tabular">
                {syncStatus === 'syncing'
                  ? 'Sincronizando...'
                  : syncStatus === 'error'
                    ? 'Error de sincronización'
                    : lastSyncedAt
                      ? `Al día (${lastSyncedAt})`
                      : 'Conectado'}
              </span>
            </div>

            {syncError && (
              <div className="p-3 rounded-xl bg-[var(--expense-bg)] border border-[var(--expense-border)] text-xs text-[var(--expense-color)]">
                {syncError}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={syncStatus === 'syncing' || authBusy}
                onClick={onForceSyncNow}
                className="flex-1 py-2.5 px-3.5 rounded-xl text-xs font-semibold text-white bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] transition-colors inline-flex items-center justify-center gap-1.5 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`}
                />
                <span>Sincronizar ahora</span>
              </button>

              <button
                type="button"
                disabled={authBusy}
                onClick={onSignOut}
                className="py-2.5 px-3.5 rounded-xl text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--expense-color)] bg-[var(--surface-subtle)] hover:bg-[var(--expense-bg)] border border-[var(--border-hairline)] transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Cerrar sesión</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
