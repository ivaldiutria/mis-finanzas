import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Edit3,
  GitMerge,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { AppDataSchema, P2PContact, P2POperation } from '../types/finance';
import {
  actualizarContactoP2P,
  crearContactoP2P,
  eliminarContactoP2P,
  normalizarNombreContactoP2P,
  unificarOperacionesEnContactoP2P,
} from '../utils/p2pController';

interface UnlinkedNameSummary {
  displayName: string;
  normalizedKey: string;
  totalOps: number;
  pendingOps: number;
  settledOps: number;
}

interface P2PContactsManagerModalProps {
  isOpen: boolean;
  onClose: () => void;
  appData: AppDataSchema;
  setAppData: React.Dispatch<React.SetStateAction<AppDataSchema>>;
  showToast: (message: string, type?: 'success' | 'error' | 'info') => void;
  setConfirmDialog: React.Dispatch<
    React.SetStateAction<{
      title: string;
      message: string;
      confirmLabel: string;
      danger?: boolean;
      onConfirm: () => void;
    } | null>
  >;
  initialDraftName?: string;
  onSelectContactForNewOp?: (contact: P2PContact) => void;
}

export const P2PContactsManagerModal: React.FC<P2PContactsManagerModalProps> = ({
  isOpen,
  onClose,
  appData,
  setAppData,
  showToast,
  setConfirmDialog,
  initialDraftName = '',
  onSelectContactForNewOp,
}) => {
  const contacts = useMemo(
    () =>
      [...(appData.p2pContacts || [])].sort((a, b) =>
        a.name.localeCompare(b.name, 'es')
      ),
    [appData.p2pContacts]
  );
  const operations: P2POperation[] = appData.p2pOperations || [];

  const [editingId, setEditingId] = useState<string | null>(null);
  const [nameInput, setNameInput] = useState<string>('');
  const [aliasInput, setAliasInput] = useState<string>('');
  const [notesInput, setNotesInput] = useState<string>('');
  const [searchTerm, setSearchTerm] = useState<string>('');

  // Estado de unificación para nombres sueltos del historial
  const [unifyTargetByRawKey, setUnifyTargetByRawKey] = useState<
    Record<string, string>
  >({});

  // Estado de fusión entre dos contactos administrados
  const [mergingContactId, setMergingContactId] = useState<string | null>(null);
  const [mergeTargetContactId, setMergeTargetContactId] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setEditingId(null);
      setNameInput(initialDraftName || '');
      setAliasInput('');
      setNotesInput('');
      setMergingContactId(null);
      setMergeTargetContactId('');
    }
  }, [isOpen, initialDraftName]);

  // Estadísticas por contacto administrado
  const statsByContactId = useMemo(() => {
    const map = new Map<
      string,
      { total: number; pending: number; settled: number }
    >();
    const byNorm = new Map<string, string>();
    for (const c of contacts) {
      map.set(c.id, { total: 0, pending: 0, settled: 0 });
      byNorm.set(normalizarNombreContactoP2P(c.name), c.id);
      if (c.alias) {
        const normAlias = normalizarNombreContactoP2P(c.alias);
        if (normAlias && !byNorm.has(normAlias)) byNorm.set(normAlias, c.id);
      }
    }

    for (const op of operations) {
      const resolvedId =
        (op.contactId && map.has(op.contactId) ? op.contactId : undefined) ||
        byNorm.get(normalizarNombreContactoP2P(op.contactName || ''));
      if (!resolvedId) continue;
      const entry = map.get(resolvedId);
      if (!entry) continue;
      entry.total += 1;
      if (op.status === 'in_transit') entry.pending += 1;
      else entry.settled += 1;
    }
    return map;
  }, [contacts, operations]);

  // Nombres históricos que aún no están vinculados a ningún contacto administrado
  const unlinkedNames = useMemo<UnlinkedNameSummary[]>(() => {
    const managedIdSet = new Set(contacts.map((c) => c.id));
    const managedNormSet = new Set<string>();
    for (const c of contacts) {
      managedNormSet.add(normalizarNombreContactoP2P(c.name));
      if (c.alias) managedNormSet.add(normalizarNombreContactoP2P(c.alias));
    }

    const map = new Map<string, UnlinkedNameSummary>();
    for (const op of operations) {
      if (op.contactId && managedIdSet.has(op.contactId)) continue;
      const raw = (op.contactName || '').trim();
      if (!raw) continue;
      const norm = normalizarNombreContactoP2P(raw);
      if (!norm || managedNormSet.has(norm)) continue;

      const existing = map.get(norm);
      if (existing) {
        existing.totalOps += 1;
        if (op.status === 'in_transit') existing.pendingOps += 1;
        else existing.settledOps += 1;
      } else {
        map.set(norm, {
          displayName: raw,
          normalizedKey: norm,
          totalOps: 1,
          pendingOps: op.status === 'in_transit' ? 1 : 0,
          settledOps: op.status === 'settled' ? 1 : 0,
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalOps - a.totalOps);
  }, [contacts, operations]);

  const filteredContacts = useMemo(() => {
    const q = normalizarNombreContactoP2P(searchTerm);
    if (!q) return contacts;
    return contacts.filter((c) => {
      const n = normalizarNombreContactoP2P(c.name);
      const a = normalizarNombreContactoP2P(c.alias || '');
      const notes = normalizarNombreContactoP2P(c.notes || '');
      return n.includes(q) || a.includes(q) || notes.includes(q);
    });
  }, [contacts, searchTerm]);

  if (!isOpen) return null;

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = nameInput.trim().replace(/\s+/g, ' ');
    if (!cleanName) {
      showToast('Escribe el nombre del contacto.', 'error');
      return;
    }

    const normNew = normalizarNombreContactoP2P(cleanName);
    const duplicate = contacts.find(
      (c) =>
        c.id !== editingId && normalizarNombreContactoP2P(c.name) === normNew
    );
    if (duplicate) {
      showToast(
        `Ya existe un contacto llamado "${duplicate.name}". Puedes editarlo o unificar operaciones con él.`,
        'error'
      );
      return;
    }

    if (editingId) {
      let updatedOps = 0;
      setAppData((prev) => {
        const res = actualizarContactoP2P(prev, editingId, {
          name: cleanName,
          alias: aliasInput,
          notes: notesInput,
        });
        updatedOps = res.updatedOpsCount;
        return res.nextData;
      });
      setEditingId(null);
      setNameInput('');
      setAliasInput('');
      setNotesInput('');
      showToast(
        updatedOps > 0
          ? `Contacto actualizado a "${cleanName}" (${updatedOps} operación(es) sincronizada(s)).`
          : `Contacto "${cleanName}" actualizado correctamente.`,
        'success'
      );
      return;
    }

    let linkedCount = 0;
    setAppData((prev) => {
      const res = crearContactoP2P(
        prev,
        {
          name: cleanName,
          alias: aliasInput,
          notes: notesInput,
        },
        true
      );
      linkedCount = res.linkedCount;
      return res.nextData;
    });

    setNameInput('');
    setAliasInput('');
    setNotesInput('');
    showToast(
      linkedCount > 0
        ? `Contacto "${cleanName}" creado y vinculado a ${linkedCount} operación(es) existente(s).`
        : `Contacto "${cleanName}" agregado al directorio P2P.`,
      'success'
    );
  };

  const handleStartEdit = (contact: P2PContact) => {
    setEditingId(contact.id);
    setNameInput(contact.name);
    setAliasInput(contact.alias || '');
    setNotesInput(contact.notes || '');
    setMergingContactId(null);
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setNameInput('');
    setAliasInput('');
    setNotesInput('');
  };

  const handleQuickSaveUnlinked = (item: UnlinkedNameSummary) => {
    let linkedCount = 0;
    setAppData((prev) => {
      const res = crearContactoP2P(prev, { name: item.displayName }, true);
      linkedCount = res.linkedCount;
      return res.nextData;
    });
    showToast(
      `"${item.displayName}" guardado como contacto (${linkedCount} operación(es) vinculada(s)).`,
      'success'
    );
  };

  const handleUnifyRawName = (item: UnlinkedNameSummary) => {
    const targetId =
      unifyTargetByRawKey[item.normalizedKey] || contacts[0]?.id || '';
    const targetContact = contacts.find((c) => c.id === targetId);
    if (!targetContact) {
      showToast('Selecciona un contacto destino para unificar.', 'error');
      return;
    }

    let mergedCount = 0;
    setAppData((prev) => {
      const res = unificarOperacionesEnContactoP2P(
        prev,
        { rawNames: [item.displayName] },
        targetContact.id
      );
      mergedCount = res.mergedOpsCount;
      return res.nextData;
    });

    showToast(
      `Se unificaron ${mergedCount} operación(es) de "${item.displayName}" dentro de "${targetContact.name}".`,
      'success'
    );
  };

  const handleConfirmMergeContacts = (sourceContact: P2PContact) => {
    const targetContact = contacts.find((c) => c.id === mergeTargetContactId);
    if (!targetContact || targetContact.id === sourceContact.id) {
      showToast('Selecciona otro contacto destino para unificar.', 'error');
      return;
    }

    setConfirmDialog({
      title: 'Unificar contactos P2P',
      message: `Todas las operaciones de "${sourceContact.name}" pasarán a agruparse bajo "${targetContact.name}", y "${sourceContact.name}" se eliminará de la lista. ¿Deseas continuar?`,
      confirmLabel: `Sí, unificar en ${targetContact.name}`,
      onConfirm: () => {
        let mergedCount = 0;
        setAppData((prev) => {
          const res = unificarOperacionesEnContactoP2P(
            prev,
            { sourceContactIds: [sourceContact.id] },
            targetContact.id
          );
          mergedCount = res.mergedOpsCount;
          return res.nextData;
        });
        setMergingContactId(null);
        setMergeTargetContactId('');
        setConfirmDialog(null);
        showToast(
          `Contactos unificados en "${targetContact.name}" (${mergedCount} operación(es) reagrupada(s)).`,
          'success'
        );
      },
    });
  };

  const handleDeleteContact = (contact: P2PContact) => {
    const stats = statsByContactId.get(contact.id) || {
      total: 0,
      pending: 0,
      settled: 0,
    };
    setConfirmDialog({
      title: 'Eliminar contacto del directorio',
      message:
        stats.total > 0
          ? `¿Eliminar a "${contact.name}" de tu lista de contactos P2P? Sus ${stats.total} operación(es) histórica(s) NO se borrarán, solo dejarán de estar vinculadas a este contacto.`
          : `¿Eliminar a "${contact.name}" de tu directorio de contactos P2P?`,
      confirmLabel: 'Sí, eliminar contacto',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => eliminarContactoP2P(prev, contact.id));
        if (editingId === contact.id) {
          handleCancelEdit();
        }
        setConfirmDialog(null);
        showToast(`Contacto "${contact.name}" eliminado del directorio.`, 'info');
      },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-center justify-between px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600/15 text-blue-700 dark:text-blue-400 border border-blue-500/25 flex items-center justify-center shrink-0">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                Contactos P2P Administrables
              </h3>
              <p className="text-xs text-[var(--text-secondary)]">
                Mantén nombres unificados para que las operaciones de una misma persona siempre se agrupen juntas.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
            aria-label="Cerrar ventana de contactos"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Contenido con scroll */}
        <div className="p-5 space-y-5 overflow-y-auto flex-1">
          {/* Formulario Crear / Editar Contacto */}
          <form
            onSubmit={handleSaveContact}
            className={`p-4 rounded-xl border space-y-3 ${
              editingId
                ? 'bg-blue-500/10 border-blue-500/40'
                : 'bg-[var(--surface-subtle)] border-[var(--border-hairline)]'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[var(--text-primary)] flex items-center gap-1.5">
                {editingId ? (
                  <>
                    <Edit3 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Editando contacto</span>
                  </>
                ) : (
                  <>
                    <UserPlus className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Crear nuevo contacto P2P</span>
                  </>
                )}
              </span>
              {editingId && (
                <button
                  type="button"
                  onClick={handleCancelEdit}
                  className="text-[11px] font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Cancelar edición
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Nombre oficial *
                </label>
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  placeholder="Ej: Angely Sequera"
                  maxLength={80}
                  required
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Apodo o nombre corto (opcional)
                </label>
                <input
                  type="text"
                  value={aliasInput}
                  onChange={(e) => setAliasInput(e.target.value)}
                  placeholder="Ej: Angely (vincula también ese nombre)"
                  maxLength={60}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
                />
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end">
              <div className="flex-1">
                <label className="block text-[11px] font-medium text-[var(--text-secondary)] mb-1">
                  Referencia / banco / nota (opcional)
                </label>
                <input
                  type="text"
                  value={notesInput}
                  onChange={(e) => setNotesInput(e.target.value)}
                  placeholder="Ej: Mercantil · Pago Móvil · Efectivo USD"
                  maxLength={160}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
                />
              </div>

              <button
                type="submit"
                className="px-4 py-2 text-xs font-semibold rounded-xl bg-blue-600 hover:bg-blue-500 text-white flex items-center justify-center gap-1.5 shadow-sm shrink-0 transition-all"
              >
                {editingId ? (
                  <>
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Guardar cambios</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4" />
                    <span>Agregar contacto</span>
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Sección de Nombres Históricos Sin Vincular / Unificar Duplicados */}
          {unlinkedNames.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/35 space-y-3">
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-amber-900 dark:text-amber-300 flex items-center gap-1.5">
                  <GitMerge className="w-4 h-4 shrink-0" />
                  <span>
                    Nombres en tu historial sin contacto asignado ({unlinkedNames.length})
                  </span>
                </div>
                <p className="text-[11px] text-amber-900/85 dark:text-amber-200/80">
                  Puedes guardarlos como contacto oficial o unificar un nombre repetido (ej. «Angely») dentro de otro contacto (ej. «Angely Sequera») para juntar sus operaciones.
                </p>
              </div>

              <div className="space-y-2">
                {unlinkedNames.map((item) => {
                  const selectedTarget =
                    unifyTargetByRawKey[item.normalizedKey] ||
                    contacts[0]?.id ||
                    '';
                  return (
                    <div
                      key={item.normalizedKey}
                      className="p-3 rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-[var(--text-primary)] truncate">
                          {item.displayName}
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)] font-mono-tabular">
                          {item.totalOps} operación(es) · {item.pendingOps}{' '}
                          pendiente(s) · {item.settledOps} liquidada(s)
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleQuickSaveUnlinked(item)}
                          className="px-2.5 py-1.5 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-700 dark:text-blue-400 border border-blue-500/30 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Guardar contacto</span>
                        </button>

                        {contacts.length > 0 && (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={selectedTarget}
                              onChange={(e) =>
                                setUnifyTargetByRawKey((prev) => ({
                                  ...prev,
                                  [item.normalizedKey]: e.target.value,
                                }))
                              }
                              className="px-2 py-1.5 text-[11px] rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] max-w-[155px]"
                              aria-label={`Unificar ${item.displayName} con`}
                            >
                              {contacts.map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleUnifyRawName(item)}
                              className="px-2.5 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-[11px] font-semibold flex items-center gap-1 transition-colors"
                            >
                              <GitMerge className="w-3.5 h-3.5" />
                              <span>Unificar</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Lista de Contactos Administrados */}
          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h4 className="text-xs font-bold text-[var(--text-primary)] uppercase tracking-wide flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Tus contactos guardados ({contacts.length})</span>
              </h4>

              {contacts.length > 4 && (
                <div className="relative w-full sm:w-56">
                  <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)]" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    placeholder="Filtrar contactos..."
                    className="w-full pl-8 pr-3 py-1.5 text-xs rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-blue-500"
                  />
                </div>
              )}
            </div>

            {contacts.length === 0 ? (
              <div className="p-6 rounded-xl bg-[var(--surface-subtle)] border border-dashed border-[var(--border-hairline)] text-center space-y-1.5">
                <p className="text-xs font-semibold text-[var(--text-primary)]">
                  Aún no has guardado contactos en tu directorio P2P
                </p>
                <p className="text-[11px] text-[var(--text-secondary)] max-w-md mx-auto">
                  Crea arriba a las personas con las que cambias divisas o realizas préstamos. Luego podrás seleccionarlas directo desde la lista al registrar cada operación.
                </p>
              </div>
            ) : filteredContacts.length === 0 ? (
              <div className="p-4 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-center text-xs text-[var(--text-secondary)]">
                No se encontraron contactos para "{searchTerm}".
              </div>
            ) : (
              <div className="space-y-2">
                {filteredContacts.map((contact) => {
                  const stats = statsByContactId.get(contact.id) || {
                    total: 0,
                    pending: 0,
                    settled: 0,
                  };
                  const isMergingThis = mergingContactId === contact.id;
                  const otherContacts = contacts.filter(
                    (c) => c.id !== contact.id
                  );

                  return (
                    <div
                      key={contact.id}
                      className="p-3.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-blue-600/15 text-blue-700 dark:text-blue-400 border border-blue-500/25 flex items-center justify-center text-xs font-bold shrink-0">
                            {contact.name.slice(0, 2).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-bold text-[var(--text-primary)] truncate">
                                {contact.name}
                              </span>
                              {contact.alias && (
                                <span className="px-1.5 py-0.5 rounded bg-[var(--surface)] border border-[var(--border-hairline)] text-[10px] font-semibold text-[var(--text-secondary)]">
                                  Alias: {contact.alias}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-[var(--text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span className="font-mono-tabular">
                                {stats.total === 0
                                  ? 'Sin operaciones aún'
                                  : `${stats.pending} pendiente(s) · ${stats.settled} liquidada(s)`}
                              </span>
                              {contact.notes && (
                                <span className="truncate text-[var(--text-secondary)]">
                                  · {contact.notes}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 self-end sm:self-auto shrink-0">
                          {onSelectContactForNewOp && (
                            <button
                              type="button"
                              onClick={() => {
                                onSelectContactForNewOp(contact);
                                onClose();
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-600/15 hover:bg-blue-600/25 text-blue-700 dark:text-blue-400 border border-blue-500/25 text-[11px] font-semibold flex items-center gap-1 transition-colors"
                              title="Registrar nueva operación con este contacto"
                            >
                              <Plus className="w-3.5 h-3.5" />
                              <span>Operación</span>
                            </button>
                          )}

                          {otherContacts.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isMergingThis) {
                                  setMergingContactId(null);
                                  setMergeTargetContactId('');
                                } else {
                                  setMergingContactId(contact.id);
                                  setMergeTargetContactId(
                                    otherContacts[0]?.id || ''
                                  );
                                }
                              }}
                              className={`p-1.5 rounded-lg border text-xs transition-colors ${
                                isMergingThis
                                  ? 'bg-amber-600 text-white border-amber-500'
                                  : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-amber-600 dark:hover:text-amber-400'
                              }`}
                              title="Unificar este contacto dentro de otro"
                            >
                              <GitMerge className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleStartEdit(contact)}
                            className="p-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                            title="Editar nombre o apodo"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDeleteContact(contact)}
                            className="p-1.5 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors"
                            title="Eliminar del directorio"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {/* Fila desplegable para unificar este contacto con otro */}
                      {isMergingThis && otherContacts.length > 0 && (
                        <div className="pt-2.5 border-t border-[var(--border-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <span className="text-[11px] text-amber-800 dark:text-amber-300 font-medium">
                            Unificar todas las operaciones de{' '}
                            <strong>{contact.name}</strong> dentro de:
                          </span>
                          <div className="flex items-center gap-1.5">
                            <select
                              value={mergeTargetContactId}
                              onChange={(e) =>
                                setMergeTargetContactId(e.target.value)
                              }
                              className="px-2.5 py-1.5 text-xs rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                            >
                              {otherContacts.map((target) => (
                                <option key={target.id} value={target.id}>
                                  {target.name}
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              onClick={() => handleConfirmMergeContacts(contact)}
                              className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white text-xs font-semibold transition-colors"
                            >
                              Confirmar
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Pie */}
        <div className="px-5 py-3 bg-[var(--surface-subtle)] border-t border-[var(--border-hairline)] flex items-center justify-end shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-xl bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] transition-colors"
          >
            Listo
          </button>
        </div>
      </div>
    </div>
  );
};
