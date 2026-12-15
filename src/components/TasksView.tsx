import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Circle,
  Clock,
  Edit3,
  ListChecks,
  ListTodo,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Search,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import {
  AppDataSchema,
  TaskCategory,
  TaskItem,
  TaskPriority,
  TaskRecurrence,
  TaskSubtask,
} from '../types/finance';
import { obtenerFechaLocalIso } from '../utils/calculations';
import {
  addDaysToIsoDate,
  formatShortSpanishDate,
  formatTaskDueLabel,
  getNextMondayIso,
  getTaskRecurrenceLabel,
  getTaskUrgency,
  postponeTaskByDays,
  rescheduleTaskToDate,
  sortTasksSmart,
  TASK_CATEGORY_META,
  TASK_PRIORITY_META,
  TASK_RECURRENCE_META,
  toggleCompleteTask,
} from '../utils/tasksHelper';
import {
  dispatchPushNotification,
  getPushEnvironmentStatus,
  loadPushNotificationConfig,
  PushEnvironmentStatus,
  PushNotificationConfig,
  requestPushNotificationPermission,
  savePushNotificationConfig,
  scanPushReminders,
} from '../services/pushNotifications';

type TaskViewTab =
  | 'active'
  | 'overdue'
  | 'today'
  | 'upcoming'
  | 'nodate'
  | 'completed';

interface TasksViewProps {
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
  onOpenPushCenter?: () => void;
  onRegisterTaskAsExpense?: (task: TaskItem) => void;
}

const ALL_CATEGORIES: TaskCategory[] = [
  'hogar',
  'personal',
  'tramites',
  'trabajo',
  'compras',
  'salud',
  'otro',
];

const ALL_PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];

const ALL_RECURRENCES: TaskRecurrence[] = [
  'none',
  'daily',
  'weekly',
  'biweekly',
  'monthly',
  'custom_days',
];

export const TasksView: React.FC<TasksViewProps> = ({
  appData,
  setAppData,
  showToast,
  setConfirmDialog,
  onOpenPushCenter,
  onRegisterTaskAsExpense,
}) => {
  const todayIso = obtenerFechaLocalIso();
  const tomorrowIso = useMemo(() => addDaysToIsoDate(todayIso, 1), [todayIso]);
  const tasks = useMemo(() => appData.tasks || [], [appData.tasks]);

  // Filtros y vista
  const [activeTab, setActiveTab] = useState<TaskViewTab>('active');
  const [categoryFilter, setCategoryFilter] = useState<'all' | TaskCategory>(
    'all'
  );
  const [priorityFilter, setPriorityFilter] = useState<'all' | TaskPriority>(
    'all'
  );
  const [searchQuery, setSearchQuery] = useState<string>('');

  // Checklist expandido por tarea + input rápido inline de subtarea
  const [expandedTaskIds, setExpandedTaskIds] = useState<Record<string, boolean>>(
    {}
  );
  const [inlineSubtaskText, setInlineSubtaskText] = useState<
    Record<string, string>
  >({});

  // Barra de captura rápida
  const [quickTitle, setQuickTitle] = useState<string>('');
  const [quickDateMode, setQuickDateMode] = useState<
    'today' | 'tomorrow' | 'nodate' | 'custom'
  >('today');
  const [quickCustomDate, setQuickCustomDate] = useState<string>(todayIso);
  const [quickCategory, setQuickCategory] = useState<TaskCategory>('hogar');
  const [quickPriority, setQuickPriority] = useState<TaskPriority>('medium');

  // Panel desplegable de configuración de notificaciones de tareas
  const [showPushPanel, setShowPushPanel] = useState<boolean>(false);
  const [pushConfig, setPushConfig] = useState<PushNotificationConfig>(() =>
    loadPushNotificationConfig()
  );
  const [pushEnv, setPushEnv] = useState<PushEnvironmentStatus>({
    notificationSupported: true,
    serviceWorkerSupported: true,
    permission: 'default',
    serviceWorkerReady: false,
    periodicSyncSupported: false,
  });
  const [sendingTestPush, setSendingTestPush] = useState<boolean>(false);

  // Modal crear / editar tarea completa
  const [modalOpen, setModalOpen] = useState<boolean>(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState<string>('');
  const [formNotes, setFormNotes] = useState<string>('');
  const [formCategory, setFormCategory] = useState<TaskCategory>('hogar');
  const [formPriority, setFormPriority] = useState<TaskPriority>('medium');
  const [formDueDate, setFormDueDate] = useState<string>(todayIso);
  const [formDueTime, setFormDueTime] = useState<string>('');
  const [formRecurrence, setFormRecurrence] = useState<TaskRecurrence>('none');
  const [formRecurrenceDays, setFormRecurrenceDays] = useState<string>('7');
  const [formNotifyEnabled, setFormNotifyEnabled] = useState<boolean>(true);
  const [formNotifyDaysBefore, setFormNotifyDaysBefore] = useState<number>(0);
  const [formSubtasks, setFormSubtasks] = useState<TaskSubtask[]>([]);
  const [newSubtaskDraft, setNewSubtaskDraft] = useState<string>('');

  useEffect(() => {
    getPushEnvironmentStatus().then(setPushEnv);
    const onConfigUpdate = () => {
      setPushConfig(loadPushNotificationConfig());
      getPushEnvironmentStatus().then(setPushEnv);
    };
    window.addEventListener('push-config-updated', onConfigUpdate);
    return () =>
      window.removeEventListener('push-config-updated', onConfigUpdate);
  }, []);

  const taskPushReminders = useMemo(
    () =>
      scanPushReminders(appData, pushConfig, todayIso).filter(
        (r) => r.kind === 'task'
      ),
    [appData, pushConfig, todayIso]
  );

  const isTasksPushActive = pushConfig.enabled && pushConfig.notifyTasks;

  // Contadores por cubeta
  const counts = useMemo(() => {
    let active = 0;
    let overdue = 0;
    let today = 0;
    let upcoming = 0;
    let nodate = 0;
    let completed = 0;

    for (const t of tasks) {
      const urg = getTaskUrgency(t, todayIso);
      if (urg === 'completed') {
        completed += 1;
      } else {
        active += 1;
        if (urg === 'overdue') overdue += 1;
        else if (urg === 'today') today += 1;
        else if (urg === 'upcoming') upcoming += 1;
        else nodate += 1;
      }
    }

    const total = active + completed;
    const completionPct = total > 0 ? Math.round((completed / total) * 100) : 0;

    return {
      active,
      overdue,
      today,
      upcoming,
      nodate,
      completed,
      total,
      completionPct,
    };
  }, [tasks, todayIso]);

  // Lista filtrada y ordenada inteligentemente
  const visibleTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = tasks.filter((t) => {
      const urg = getTaskUrgency(t, todayIso);

      if (activeTab === 'active' && urg === 'completed') return false;
      if (activeTab === 'overdue' && urg !== 'overdue') return false;
      if (activeTab === 'today' && urg !== 'today') return false;
      if (activeTab === 'upcoming' && urg !== 'upcoming') return false;
      if (activeTab === 'nodate' && urg !== 'nodate') return false;
      if (activeTab === 'completed' && urg !== 'completed') return false;

      if (categoryFilter !== 'all' && t.category !== categoryFilter) {
        return false;
      }
      if (priorityFilter !== 'all' && t.priority !== priorityFilter) {
        return false;
      }

      if (q) {
        const matchTitle = t.title.toLowerCase().includes(q);
        const matchNotes = t.notes?.toLowerCase().includes(q) || false;
        const matchCat = TASK_CATEGORY_META[t.category].label
          .toLowerCase()
          .includes(q);
        const matchSub = (t.subtasks || []).some((s) =>
          s.title.toLowerCase().includes(q)
        );
        if (!matchTitle && !matchNotes && !matchCat && !matchSub) return false;
      }

      return true;
    });

    return sortTasksSmart(filtered, todayIso);
  }, [tasks, todayIso, activeTab, categoryFilter, priorityFilter, searchQuery]);

  // =========================================================================
  // NOTIFICACIONES DE TAREAS
  // =========================================================================
  const updateTasksPushConfig = (patch: Partial<PushNotificationConfig>) => {
    const next: PushNotificationConfig = { ...pushConfig, ...patch };
    savePushNotificationConfig(next);
    setPushConfig(next);
    window.dispatchEvent(new Event('push-config-updated'));
  };

  const handleToggleTasksPush = async () => {
    const nextEnabled = !isTasksPushActive;
    updateTasksPushConfig({
      enabled: nextEnabled ? true : pushConfig.enabled,
      notifyTasks: nextEnabled,
    });
    if (nextEnabled && pushEnv.permission !== 'granted') {
      const res = await requestPushNotificationPermission();
      const updatedEnv = await getPushEnvironmentStatus();
      setPushEnv(updatedEnv);
      showToast(res.message, res.permission === 'granted' ? 'success' : 'info');
    } else {
      showToast(
        nextEnabled
          ? 'Recordatorios de tareas activados.'
          : 'Recordatorios de tareas silenciados.',
        'info'
      );
    }
  };

  const handleTestTasksPush = async () => {
    setSendingTestPush(true);
    try {
      if (pushEnv.permission !== 'granted') {
        await requestPushNotificationPermission();
        setPushEnv(await getPushEnvironmentStatus());
      }
      const target = taskPushReminders[0];
      if (target) {
        const res = await dispatchPushNotification({
          title: target.title,
          body: target.body,
          section: 'tasks',
          itemId: target.parentId,
          kind: 'task',
          dueDate: target.dueDate,
          tag: `test-task-${Date.now()}`,
        });
        showToast(
          res.channel === 'service-worker'
            ? `Aviso enviado: "${target.title}"`
            : `${target.title} — ${target.body}`,
          'success'
        );
      } else {
        const res = await dispatchPushNotification({
          title: 'Recordatorio de Tareas del Hogar',
          body: 'Las notificaciones están activas. Recibirás avisos el día programado para cada tarea.',
          section: 'tasks',
          kind: 'task',
          tag: `test-task-${Date.now()}`,
        });
        showToast(
          res.channel === 'service-worker'
            ? 'Notificación de prueba enviada.'
            : `${res.title}: ${res.body}`,
          'success'
        );
      }
    } finally {
      setSendingTestPush(false);
    }
  };

  // =========================================================================
  // CAPTURA RÁPIDA Y CRUD DE TAREAS
  // =========================================================================
  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = quickTitle.trim();
    if (!cleanTitle) return;

    const resolvedDueDate =
      quickDateMode === 'today'
        ? todayIso
        : quickDateMode === 'tomorrow'
          ? tomorrowIso
          : quickDateMode === 'custom'
            ? quickCustomDate || todayIso
            : null;

    const nowIso = new Date().toISOString();
    const newTask: TaskItem = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle.slice(0, 140),
      category: quickCategory,
      priority: quickPriority,
      dueDate: resolvedDueDate,
      completed: false,
      completedAt: null,
      recurrence: 'none',
      recurrenceIntervalDays: null,
      subtasks: [],
      notifyEnabled: Boolean(resolvedDueDate),
      notifyDaysBefore: 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setAppData((prev) => ({
      ...prev,
      tasks: [newTask, ...(prev.tasks || [])],
    }));

    setQuickTitle('');
    if (activeTab === 'completed') {
      setActiveTab('active');
    }
    showToast(
      resolvedDueDate
        ? `Tarea "${newTask.title}" agendada para ${formatTaskDueLabel(resolvedDueDate, undefined, todayIso).toLowerCase()}.`
        : `Tarea "${newTask.title}" agregada a Sin fecha.`,
      'success'
    );
  };

  const openCreateModal = () => {
    setEditingTaskId(null);
    setFormTitle('');
    setFormNotes('');
    setFormCategory(categoryFilter !== 'all' ? categoryFilter : 'hogar');
    setFormPriority(priorityFilter !== 'all' ? priorityFilter : 'medium');
    setFormDueDate(activeTab === 'nodate' ? '' : todayIso);
    setFormDueTime('');
    setFormRecurrence('none');
    setFormRecurrenceDays('7');
    setFormNotifyEnabled(activeTab !== 'nodate');
    setFormNotifyDaysBefore(0);
    setFormSubtasks([]);
    setNewSubtaskDraft('');
    setModalOpen(true);
  };

  const openEditModal = (task: TaskItem) => {
    setEditingTaskId(task.id);
    setFormTitle(task.title);
    setFormNotes(task.notes || '');
    setFormCategory(task.category);
    setFormPriority(task.priority);
    setFormDueDate(task.dueDate || '');
    setFormDueTime(task.dueTime || '');
    setFormRecurrence(task.recurrence);
    setFormRecurrenceDays(
      task.recurrenceIntervalDays ? String(task.recurrenceIntervalDays) : '7'
    );
    setFormNotifyEnabled(task.notifyEnabled);
    setFormNotifyDaysBefore(task.notifyDaysBefore || 0);
    setFormSubtasks(task.subtasks.map((s) => ({ ...s })));
    setNewSubtaskDraft('');
    setModalOpen(true);
  };

  const handleAddDraftSubtask = () => {
    const clean = newSubtaskDraft.trim();
    if (!clean) return;
    setFormSubtasks((prev) => [
      ...prev,
      {
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: clean.slice(0, 120),
        completed: false,
      },
    ]);
    setNewSubtaskDraft('');
  };

  const handleSaveTaskModal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = formTitle.trim();
    if (!cleanTitle) {
      showToast('Escribe el título de la tarea.', 'error');
      return;
    }

    // Si quedó texto escrito en el input de subtarea sin darle "+", agregarlo automáticamente
    const finalSubtasks: TaskSubtask[] = [...formSubtasks];
    if (newSubtaskDraft.trim()) {
      finalSubtasks.push({
        id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        title: newSubtaskDraft.trim().slice(0, 120),
        completed: false,
      });
    }

    const cleanDueDate =
      formDueDate && /^\d{4}-\d{2}-\d{2}$/.test(formDueDate)
        ? formDueDate
        : null;
    const cleanDueTime =
      cleanDueDate &&
      formDueTime &&
      /^([01]\d|2[0-3]):([0-5]\d)$/.test(formDueTime)
        ? formDueTime
        : undefined;
    const parsedInterval =
      formRecurrence === 'custom_days'
        ? Math.max(1, Math.min(365, Math.round(Number(formRecurrenceDays) || 7)))
        : null;
    const nowIso = new Date().toISOString();

    if (editingTaskId) {
      setAppData((prev) => ({
        ...prev,
        tasks: (prev.tasks || []).map((t) =>
          t.id === editingTaskId
            ? {
                ...t,
                title: cleanTitle.slice(0, 140),
                notes: formNotes.trim().slice(0, 500) || undefined,
                category: formCategory,
                priority: formPriority,
                dueDate: cleanDueDate,
                dueTime: cleanDueTime,
                recurrence: cleanDueDate ? formRecurrence : 'none',
                recurrenceIntervalDays: cleanDueDate ? parsedInterval : null,
                subtasks: finalSubtasks,
                notifyEnabled: cleanDueDate ? formNotifyEnabled : false,
                notifyDaysBefore: cleanDueDate ? formNotifyDaysBefore : 0,
                updatedAt: nowIso,
              }
            : t
        ),
      }));
      setModalOpen(false);
      setEditingTaskId(null);
      showToast(`Tarea "${cleanTitle}" actualizada.`, 'success');
      return;
    }

    const newTask: TaskItem = {
      id: `task-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle.slice(0, 140),
      notes: formNotes.trim().slice(0, 500) || undefined,
      category: formCategory,
      priority: formPriority,
      dueDate: cleanDueDate,
      dueTime: cleanDueTime,
      completed: false,
      completedAt: null,
      recurrence: cleanDueDate ? formRecurrence : 'none',
      recurrenceIntervalDays: cleanDueDate ? parsedInterval : null,
      subtasks: finalSubtasks,
      notifyEnabled: cleanDueDate ? formNotifyEnabled : false,
      notifyDaysBefore: cleanDueDate ? formNotifyDaysBefore : 0,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    setAppData((prev) => ({
      ...prev,
      tasks: [newTask, ...(prev.tasks || [])],
    }));

    if (finalSubtasks.length > 0) {
      setExpandedTaskIds((prev) => ({ ...prev, [newTask.id]: true }));
    }
    setModalOpen(false);
    showToast(`Tarea "${newTask.title}" creada correctamente.`, 'success');
  };

  const handleToggleTask = (task: TaskItem) => {
    const result = toggleCompleteTask(task, todayIso);
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) =>
        t.id === task.id ? result.updatedTask : t
      ),
    }));

    if (result.wasRescheduled && result.nextDueDate) {
      showToast(
        `"${task.title}" completada y reprogramada automáticamente para ${formatShortSpanishDate(result.nextDueDate)}.`,
        'success'
      );
    } else if (result.updatedTask.completed) {
      showToast(`"${task.title}" marcada como completada.`, 'success');
    } else {
      showToast(`"${task.title}" reabierta como pendiente.`, 'info');
    }
  };

  const handlePostponeTask = (task: TaskItem, days: number) => {
    const updated = postponeTaskByDays(task, days, todayIso);
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) => (t.id === task.id ? updated : t)),
    }));
    showToast(
      `"${task.title}" movida para ${formatTaskDueLabel(updated.dueDate, updated.dueTime, todayIso).toLowerCase()}.`,
      'info'
    );
  };

  const handleMoveToToday = (task: TaskItem) => {
    const updated = rescheduleTaskToDate(task, todayIso);
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) => (t.id === task.id ? updated : t)),
    }));
    showToast(`"${task.title}" programada para hoy.`, 'info');
  };

  const handleRescheduleAllOverdueToToday = () => {
    let movedCount = 0;
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) => {
        if (getTaskUrgency(t, todayIso) === 'overdue') {
          movedCount += 1;
          return rescheduleTaskToDate(t, todayIso);
        }
        return t;
      }),
    }));
    showToast(
      movedCount === 1
        ? '1 tarea atrasada reprogramada para hoy.'
        : `${movedCount} tareas atrasadas reprogramadas para hoy.`,
      'success'
    );
    if (activeTab === 'overdue') {
      setActiveTab('today');
    }
  };

  const handleToggleSubtask = (taskId: string, subtaskId: string) => {
    const nowIso = new Date().toISOString();
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) => {
        if (t.id !== taskId) return t;
        return {
          ...t,
          subtasks: t.subtasks.map((s) =>
            s.id === subtaskId ? { ...s, completed: !s.completed } : s
          ),
          updatedAt: nowIso,
        };
      }),
    }));
  };

  const handleAddInlineSubtask = (taskId: string) => {
    const raw = (inlineSubtaskText[taskId] || '').trim();
    if (!raw) return;
    const nowIso = new Date().toISOString();
    const newStep: TaskSubtask = {
      id: `sub-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: raw.slice(0, 120),
      completed: false,
    };
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: [...t.subtasks, newStep],
              updatedAt: nowIso,
            }
          : t
      ),
    }));
    setInlineSubtaskText((prev) => ({ ...prev, [taskId]: '' }));
    setExpandedTaskIds((prev) => ({ ...prev, [taskId]: true }));
  };

  const handleRemoveInlineSubtask = (taskId: string, subtaskId: string) => {
    const nowIso = new Date().toISOString();
    setAppData((prev) => ({
      ...prev,
      tasks: (prev.tasks || []).map((t) =>
        t.id === taskId
          ? {
              ...t,
              subtasks: t.subtasks.filter((s) => s.id !== subtaskId),
              updatedAt: nowIso,
            }
          : t
      ),
    }));
  };

  const handleDeleteTask = (task: TaskItem) => {
    setConfirmDialog({
      title: 'Eliminar tarea',
      message: `¿Seguro que deseas eliminar "${task.title}"?`,
      confirmLabel: 'Eliminar',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          tasks: (prev.tasks || []).filter((t) => t.id !== task.id),
        }));
        setConfirmDialog(null);
        showToast(`Tarea "${task.title}" eliminada.`, 'info');
      },
    });
  };

  const handleClearCompleted = () => {
    if (counts.completed === 0) return;
    setConfirmDialog({
      title: 'Limpiar tareas completadas',
      message: `Se eliminarán ${counts.completed} tarea(s) ya completada(s) del historial. Las tareas pendientes o recurrentes no se verán afectadas.`,
      confirmLabel: 'Limpiar historial',
      danger: true,
      onConfirm: () => {
        setAppData((prev) => ({
          ...prev,
          tasks: (prev.tasks || []).filter((t) => !t.completed),
        }));
        setConfirmDialog(null);
        showToast('Historial de tareas completadas limpiado.', 'info');
      },
    });
  };

  const toggleExpandTask = (taskId: string) => {
    setExpandedTaskIds((prev) => ({ ...prev, [taskId]: !prev[taskId] }));
  };

  return (
    <div className="space-y-6">
      {/* Cabecera Principal */}
      <div className="bg-[var(--surface)] px-5 py-5 sm:px-6 rounded-2xl border border-[var(--border-hairline)] flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="text-xs font-medium text-[var(--text-secondary)]">
            Hogar · Organización personal
          </div>
          <h2 className="text-xl font-bold text-[var(--text-primary)] tracking-tight">
            Tareas y Pendientes
          </h2>
          <p className="text-xs text-[var(--text-secondary)] max-w-2xl">
            Anota tus pendientes con fecha, pasos internos y repetición automática para recibir recordatorios justo a tiempo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowPushPanel((prev) => !prev)}
            className="px-3.5 py-2 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            {isTasksPushActive ? (
              <BellRing className="w-4 h-4 text-[var(--pink-primary)]" />
            ) : (
              <BellOff className="w-4 h-4 text-[var(--text-secondary)]" />
            )}
            <span>
              {isTasksPushActive ? 'Avisos activos' : 'Avisos pausados'}
            </span>
          </button>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Nueva tarea</span>
          </button>
        </div>
      </div>

      {/* Panel desplegable de Notificaciones de Tareas */}
      {showPushPanel && (
        <div className="bg-[var(--surface)] p-4 sm:p-5 rounded-2xl border border-[var(--border-hairline)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="text-sm font-semibold text-[var(--text-primary)]">
              Recordatorios Push para tus Tareas
            </div>
            <p className="text-xs text-[var(--text-secondary)]">
              Las tareas con fecha te avisan por defecto el mismo día a la hora elegida (o a la hora específica que pongas en cada tarea).
              {taskPushReminders.length > 0
                ? ` Ahora mismo hay ${taskPushReminders.length} aviso(s) en cola.`
                : ''}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <span>Hora por defecto:</span>
              <input
                type="time"
                value={pushConfig.taskDefaultReminderTime || '09:00'}
                onChange={(e) =>
                  updateTasksPushConfig({
                    taskDefaultReminderTime: e.target.value || '09:00',
                  })
                }
                className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-mono-tabular font-semibold text-[var(--text-primary)]"
              />
            </label>

            <button
              type="button"
              onClick={handleToggleTasksPush}
              className="px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isTasksPushActive ? 'Silenciar avisos' : 'Activar avisos'}
            </button>

            <button
              type="button"
              onClick={handleTestTasksPush}
              disabled={sendingTestPush}
              className="px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{sendingTestPush ? 'Enviando...' : 'Probar aviso'}</span>
            </button>

            {onOpenPushCenter && (
              <button
                type="button"
                onClick={onOpenPushCenter}
                className="text-xs font-semibold text-[var(--pink-primary)] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ver centro de avisos
              </button>
            )}
          </div>
        </div>
      )}

      {/* Resumen de 4 métricas (una sola superficie hairline dividida) */}
      <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-[var(--border-divider)] overflow-hidden">
        <button
          type="button"
          onClick={() => setActiveTab('overdue')}
          className={`p-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer ${
            activeTab === 'overdue' ? 'bg-[var(--surface-subtle)]' : ''
          }`}
        >
          <div className="text-xs text-[var(--text-secondary)]">Atrasadas</div>
          <div
            className={`text-2xl font-bold font-mono-tabular tabular-nums mt-1 ${
              counts.overdue > 0
                ? 'text-[var(--expense-color)]'
                : 'text-[var(--text-primary)]'
            }`}
          >
            {counts.overdue}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            {counts.overdue > 0
              ? 'Requieren reprogramación'
              : 'Sin pendientes vencidos'}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('today')}
          className={`p-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer ${
            activeTab === 'today' ? 'bg-[var(--surface-subtle)]' : ''
          }`}
        >
          <div className="text-xs text-[var(--text-secondary)]">Para hoy</div>
          <div className="text-2xl font-bold font-mono-tabular tabular-nums text-[var(--text-primary)] mt-1">
            {counts.today}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5">
            {formatShortSpanishDate(todayIso)}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('upcoming')}
          className={`p-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer ${
            activeTab === 'upcoming' ? 'bg-[var(--surface-subtle)]' : ''
          }`}
        >
          <div className="text-xs text-[var(--text-secondary)]">Próximas</div>
          <div className="text-2xl font-bold font-mono-tabular tabular-nums text-[var(--text-primary)] mt-1">
            {counts.upcoming}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 font-mono-tabular tabular-nums">
            {counts.nodate} sin fecha asignada
          </div>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('completed')}
          className={`p-4 text-left transition-colors hover:bg-[var(--surface-subtle)] cursor-pointer ${
            activeTab === 'completed' ? 'bg-[var(--surface-subtle)]' : ''
          }`}
        >
          <div className="text-xs text-[var(--text-secondary)]">
            Completadas
          </div>
          <div className="text-2xl font-bold font-mono-tabular tabular-nums text-[var(--income-color)] mt-1">
            {counts.completed}
          </div>
          <div className="text-[11px] text-[var(--text-secondary)] mt-0.5 font-mono-tabular tabular-nums">
            {counts.completionPct}% de avance total
          </div>
        </button>
      </div>

      {/* Barra de Captura Ultrarrápida */}
      <form
        onSubmit={handleQuickAdd}
        className="bg-[var(--surface)] p-4 rounded-2xl border border-[var(--border-hairline)] space-y-3"
      >
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1 min-w-0">
            <Plus className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none" />
            <input
              type="text"
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              placeholder="Anota una tarea rápida y presiona Enter (ej: Comprar bombillos, Renovar cédula)..."
              maxLength={140}
              className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] placeholder:text-[var(--text-secondary)] focus:outline-none focus:border-[var(--pink-primary)]"
            />
          </div>

          <button
            type="submit"
            disabled={!quickTitle.trim()}
            className="px-5 py-2.5 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
          >
            Agregar tarea
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1 border-t border-[var(--border-divider)]">
          {/* Selector rápido de fecha */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11px] text-[var(--text-secondary)] mr-1">
              Fecha:
            </span>
            <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
              {(
                [
                  { id: 'today', label: 'Hoy' },
                  { id: 'tomorrow', label: 'Mañana' },
                  { id: 'nodate', label: 'Sin fecha' },
                  { id: 'custom', label: 'Otra fecha' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setQuickDateMode(opt.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    quickDateMode === opt.id
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {quickDateMode === 'custom' && (
              <input
                type="date"
                value={quickCustomDate}
                onChange={(e) => setQuickCustomDate(e.target.value)}
                className="px-2.5 py-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-mono-tabular text-[var(--text-primary)]"
              />
            )}
          </div>

          {/* Categoría y prioridad rápida */}
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={quickCategory}
              onChange={(e) => setQuickCategory(e.target.value as TaskCategory)}
              aria-label="Categoría rápida"
              className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none"
            >
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {TASK_CATEGORY_META[cat].label}
                </option>
              ))}
            </select>

            <select
              value={quickPriority}
              onChange={(e) => setQuickPriority(e.target.value as TaskPriority)}
              aria-label="Prioridad rápida"
              className="px-2.5 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none"
            >
              {ALL_PRIORITIES.map((prio) => (
                <option key={prio} value={prio}>
                  Prioridad {TASK_PRIORITY_META[prio].label.toLowerCase()}
                </option>
              ))}
            </select>
          </div>
        </div>
      </form>

      {/* Barra de Vistas y Filtros */}
      <div className="bg-[var(--surface)] p-3.5 rounded-2xl border border-[var(--border-hairline)] space-y-3">
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
          {/* Pestañas de vista */}
          <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
            {(
              [
                { id: 'active', label: 'Pendientes', count: counts.active },
                { id: 'overdue', label: 'Atrasadas', count: counts.overdue },
                { id: 'today', label: 'Hoy', count: counts.today },
                { id: 'upcoming', label: 'Próximas', count: counts.upcoming },
                { id: 'nodate', label: 'Sin fecha', count: counts.nodate },
                { id: 'completed', label: 'Completadas', count: counts.completed },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-[var(--pink-primary)] text-white font-semibold'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                <span>{tab.label}</span>
                <span className="ml-1 font-mono-tabular tabular-nums opacity-85">
                  ({tab.count})
                </span>
              </button>
            ))}
          </div>

          {/* Filtros secundarios y búsqueda */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'all' | TaskCategory)
              }
              aria-label="Filtrar por categoría"
              className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none"
            >
              <option value="all">Todas las categorías</option>
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {TASK_CATEGORY_META[cat].label}
                </option>
              ))}
            </select>

            <select
              value={priorityFilter}
              onChange={(e) =>
                setPriorityFilter(e.target.value as 'all' | TaskPriority)
              }
              aria-label="Filtrar por prioridad"
              className="px-2.5 py-1.5 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] focus:outline-none"
            >
              <option value="all">Todas las prioridades</option>
              {ALL_PRIORITIES.map((prio) => (
                <option key={prio} value={prio}>
                  Prioridad {TASK_PRIORITY_META[prio].label.toLowerCase()}
                </option>
              ))}
            </select>

            <div className="relative flex-1 sm:w-52">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Buscar tarea o paso..."
                className="w-full pl-8 pr-3 py-1.5 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
              />
            </div>
          </div>
        </div>

        {/* Barra de acción rápida para atrasadas o limpieza de completadas */}
        {counts.overdue > 0 && activeTab !== 'completed' && (
          <div className="pt-2.5 border-t border-[var(--border-divider)] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <span className="text-xs text-[var(--expense-color)] font-medium">
              Tienes {counts.overdue}{' '}
              {counts.overdue === 1
                ? 'tarea atrasada pendiente'
                : 'tareas atrasadas pendientes'}
              .
            </span>
            <button
              type="button"
              onClick={handleRescheduleAllOverdueToToday}
              className="px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 self-start sm:self-auto transition-colors cursor-pointer"
            >
              Reprogramar todas para hoy
            </button>
          </div>
        )}

        {activeTab === 'completed' && counts.completed > 0 && (
          <div className="pt-2.5 border-t border-[var(--border-divider)] flex items-center justify-between gap-2">
            <span className="text-xs text-[var(--text-secondary)]">
              Historial de tareas finalizadas ({counts.completed}).
            </span>
            <button
              type="button"
              onClick={handleClearCompleted}
              className="px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-xs font-semibold text-[var(--expense-color)] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Limpiar completadas
            </button>
          </div>
        )}
      </div>

      {/* Lista Principal de Tareas */}
      {visibleTasks.length === 0 ? (
        <div className="bg-[var(--surface)] px-6 py-12 rounded-2xl border border-[var(--border-hairline)] text-center space-y-3">
          <div className="w-11 h-11 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] flex items-center justify-center mx-auto">
            <ListTodo className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-[var(--text-primary)]">
              {tasks.length === 0
                ? 'Todavía no tienes tareas anotadas'
                : 'No hay tareas en esta vista'}
            </h3>
            <p className="text-xs text-[var(--text-secondary)] max-w-md mx-auto">
              {tasks.length === 0
                ? 'Usa la barra rápida de arriba para anotar tu primer pendiente en segundos, o crea una tarea con pasos internos y recordatorio.'
                : 'Prueba cambiando de pestaña o quitando los filtros para ver el resto de tus pendientes.'}
            </p>
          </div>
          <div className="pt-1">
            <button
              type="button"
              onClick={openCreateModal}
              className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Crear primera tarea</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="bg-[var(--surface)] rounded-2xl border border-[var(--border-hairline)] divide-y divide-[var(--border-divider)] overflow-hidden">
          {visibleTasks.map((task) => {
            const urgency = getTaskUrgency(task, todayIso);
            const isOverdue = urgency === 'overdue';
            const isToday = urgency === 'today';
            const totalSubtasks = task.subtasks.length;
            const completedSubtasks = task.subtasks.filter(
              (s) => s.completed
            ).length;
            const isExpanded = Boolean(expandedTaskIds[task.id]);
            const recurrenceLabel = getTaskRecurrenceLabel(task);

            const dateToneClass = task.completed
              ? 'text-[var(--text-secondary)]'
              : isOverdue
                ? 'text-[var(--expense-color)] font-semibold'
                : isToday
                  ? 'text-[var(--pink-primary)] font-semibold'
                  : 'text-[var(--text-secondary)]';

            const priorityToneClass =
              task.priority === 'high'
                ? 'text-[var(--expense-color)] font-semibold'
                : task.priority === 'medium'
                  ? 'text-amber-700 dark:text-amber-400 font-medium'
                  : 'text-[var(--text-secondary)]';

            return (
              <div
                key={task.id}
                className="px-4 py-3.5 sm:px-5 hover:bg-[var(--surface-subtle)]/60 transition-colors"
              >
                <div className="flex items-start gap-3">
                  {/* Checkbox principal de completar */}
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task)}
                    aria-label={
                      task.completed
                        ? `Reabrir tarea ${task.title}`
                        : task.recurrence !== 'none'
                          ? `Completar y reprogramar ${task.title}`
                          : `Completar tarea ${task.title}`
                    }
                    title={
                      task.completed
                        ? 'Reabrir tarea'
                        : task.recurrence !== 'none'
                          ? 'Completar y programar siguiente fecha'
                          : 'Marcar como hecha'
                    }
                    className="mt-0.5 p-1 -m-1 rounded-lg text-[var(--text-secondary)] hover:text-[var(--income-color)] transition-colors shrink-0 cursor-pointer"
                  >
                    {task.completed ? (
                      <CheckCircle2 className="w-5 h-5 text-[var(--income-color)]" />
                    ) : (
                      <Circle className="w-5 h-5" />
                    )}
                  </button>

                  {/* Cuerpo central: título + metadatos limpios sin pills */}
                  <div className="flex-1 min-w-0 space-y-1">
                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <div
                          className={`text-sm font-semibold leading-snug break-words ${
                            task.completed
                              ? 'line-through text-[var(--text-secondary)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {task.title}
                        </div>

                        {task.notes && (
                          <p className="text-xs text-[var(--text-secondary)] line-clamp-2">
                            {task.notes}
                          </p>
                        )}
                      </div>

                      {/* Acciones compactas por fila */}
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {!task.completed && (isOverdue || urgency === 'nodate') && (
                          <button
                            type="button"
                            onClick={() => handleMoveToToday(task)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[11px] font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            title="Programar para hoy"
                          >
                            Hoy
                          </button>
                        )}

                        {!task.completed && (
                          <button
                            type="button"
                            onClick={() => handlePostponeTask(task, 1)}
                            className="px-2.5 py-1 rounded-lg bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                            title="Posponer 1 día"
                          >
                            +1 día
                          </button>
                        )}

                        {onRegisterTaskAsExpense && (
                          <button
                            type="button"
                            onClick={() => onRegisterTaskAsExpense(task)}
                            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--pink-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                            title="Registrar gasto asociado a esta tarea"
                            aria-label={`Registrar gasto para ${task.title}`}
                          >
                            <Receipt className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => openEditModal(task)}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                          title="Editar tarea"
                          aria-label={`Editar ${task.title}`}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>

                        {task.completed && (
                          <button
                            type="button"
                            onClick={() => handleToggleTask(task)}
                            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                            title="Volver a pendiente"
                            aria-label={`Reabrir ${task.title}`}
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteTask(task)}
                          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--expense-color)] hover:bg-[var(--surface)] transition-colors cursor-pointer"
                          title="Eliminar tarea"
                          aria-label={`Eliminar ${task.title}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Línea de metadatos limpia con separadores tipográficos */}
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[var(--text-secondary)]">
                      <span
                        className={`inline-flex items-center gap-1 font-mono-tabular tabular-nums ${dateToneClass}`}
                      >
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>
                          {formatTaskDueLabel(
                            task.dueDate,
                            task.dueTime,
                            todayIso
                          )}
                        </span>
                      </span>

                      <span aria-hidden="true">·</span>

                      <span className={priorityToneClass}>
                        Prioridad {TASK_PRIORITY_META[task.priority].label.toLowerCase()}
                      </span>

                      <span aria-hidden="true">·</span>

                      <span>{TASK_CATEGORY_META[task.category].label}</span>

                      {recurrenceLabel && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[var(--text-primary)]">
                            <Repeat className="w-3 h-3 shrink-0 text-[var(--pink-primary)]" />
                            <span>{recurrenceLabel}</span>
                          </span>
                        </>
                      )}

                      {task.dueDate && !task.completed && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1">
                            {task.notifyEnabled ? (
                              <>
                                <Bell className="w-3 h-3 shrink-0 text-[var(--pink-primary)]" />
                                <span>
                                  {task.notifyDaysBefore === 0
                                    ? 'Aviso mismo día'
                                    : `Aviso ${task.notifyDaysBefore}d antes`}
                                </span>
                              </>
                            ) : (
                              <>
                                <BellOff className="w-3 h-3 shrink-0" />
                                <span>Sin aviso</span>
                              </>
                            )}
                          </span>
                        </>
                      )}

                      <span aria-hidden="true">·</span>

                      <button
                        type="button"
                        onClick={() => toggleExpandTask(task.id)}
                        className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] hover:text-[var(--pink-primary)] transition-colors cursor-pointer"
                      >
                        {isExpanded ? (
                          <ChevronDown className="w-3.5 h-3.5" />
                        ) : (
                          <ChevronRight className="w-3.5 h-3.5" />
                        )}
                        <ListChecks className="w-3.5 h-3.5 shrink-0" />
                        <span className="font-mono-tabular tabular-nums">
                          {totalSubtasks > 0
                            ? `${completedSubtasks}/${totalSubtasks} pasos`
                            : 'Checklist'}
                        </span>
                      </button>
                    </div>

                    {/* Checklist interno expandible (sin tarjetas anidadas) */}
                    {isExpanded && (
                      <div className="mt-2.5 pt-2.5 border-t border-[var(--border-divider)] space-y-2 pl-1">
                        {task.subtasks.length > 0 && (
                          <div className="space-y-1.5">
                            {task.subtasks.map((sub) => (
                              <div
                                key={sub.id}
                                className="flex items-center justify-between gap-2 group"
                              >
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleToggleSubtask(task.id, sub.id)
                                  }
                                  className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                                >
                                  <span
                                    className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-colors ${
                                      sub.completed
                                        ? 'bg-[var(--income-color)] border-[var(--income-color)] text-white'
                                        : 'border-[var(--border-input)] bg-[var(--surface)]'
                                    }`}
                                  >
                                    {sub.completed && (
                                      <Check className="w-3 h-3" />
                                    )}
                                  </span>
                                  <span
                                    className={`text-xs truncate ${
                                      sub.completed
                                        ? 'line-through text-[var(--text-secondary)]'
                                        : 'text-[var(--text-primary)]'
                                    }`}
                                  >
                                    {sub.title}
                                  </span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveInlineSubtask(task.id, sub.id)
                                  }
                                  aria-label={`Quitar paso ${sub.title}`}
                                  className="p-1 text-[var(--text-secondary)] hover:text-[var(--expense-color)] opacity-70 hover:opacity-100 transition-opacity cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ))}
                          </div>
                        )}

                        {!task.completed && (
                          <div className="flex items-center gap-2 pt-0.5">
                            <input
                              type="text"
                              value={inlineSubtaskText[task.id] || ''}
                              onChange={(e) =>
                                setInlineSubtaskText((prev) => ({
                                  ...prev,
                                  [task.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddInlineSubtask(task.id);
                                }
                              }}
                              placeholder="Agregar un paso interno y presionar Enter..."
                              maxLength={120}
                              className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                            />
                            <button
                              type="button"
                              onClick={() => handleAddInlineSubtask(task.id)}
                              disabled={!(inlineSubtaskText[task.id] || '').trim()}
                              className="px-2.5 py-1.5 rounded-lg bg-[var(--surface)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] disabled:opacity-40 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
                            >
                              Agregar paso
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Completo para Crear / Editar Tarea */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
          onClick={() => setModalOpen(false)}
        >
          <div
            className="bg-[var(--surface)] border border-[var(--border-hairline)] rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Cabecera modal */}
            <div className="px-5 py-4 bg-[var(--surface-subtle)] border-b border-[var(--border-hairline)] flex items-center justify-between gap-3 shrink-0">
              <div>
                <h3 className="text-base font-bold text-[var(--text-primary)]">
                  {editingTaskId ? 'Editar tarea' : 'Nueva tarea'}
                </h3>
                <p className="text-xs text-[var(--text-secondary)]">
                  Configura fecha, pasos internos, repetición automática y recordatorio.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="Cerrar modal"
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={handleSaveTaskModal}
              className="p-5 space-y-4 overflow-y-auto flex-1"
            >
              {/* Título */}
              <div>
                <label className="block text-xs font-semibold text-[var(--text-primary)] mb-1">
                  ¿Qué necesitas hacer? *
                </label>
                <input
                  type="text"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Ej: Limpiar filtro del aire acondicionado"
                  maxLength={140}
                  required
                  autoFocus
                  className="w-full px-3.5 py-2.5 text-sm rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                />
              </div>

              {/* Notas */}
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                  Notas o detalles (opcional)
                </label>
                <textarea
                  value={formNotes}
                  onChange={(e) => setFormNotes(e.target.value)}
                  placeholder="Dirección, teléfono, materiales necesarios o cualquier detalle útil..."
                  rows={2}
                  maxLength={500}
                  className="w-full px-3.5 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)] resize-none"
                />
              </div>

              {/* Categoría y Prioridad */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Categoría
                  </label>
                  <select
                    value={formCategory}
                    onChange={(e) =>
                      setFormCategory(e.target.value as TaskCategory)
                    }
                    className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  >
                    {ALL_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {TASK_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1">
                    Prioridad
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                    {ALL_PRIORITIES.map((prio) => (
                      <button
                        key={prio}
                        type="button"
                        onClick={() => setFormPriority(prio)}
                        className={`py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                          formPriority === prio
                            ? 'bg-[var(--pink-primary)] text-white'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {TASK_PRIORITY_META[prio].label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Fecha y Hora */}
              <div className="space-y-2 pt-2 border-t border-[var(--border-divider)]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Fecha y hora programada
                  </label>
                  <div className="flex flex-wrap items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setFormDueDate(todayIso);
                        setFormNotifyEnabled(true);
                      }}
                      className="px-2 py-1 rounded-md bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      Hoy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormDueDate(tomorrowIso);
                        setFormNotifyEnabled(true);
                      }}
                      className="px-2 py-1 rounded-md bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      Mañana
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormDueDate(addDaysToIsoDate(todayIso, 3));
                        setFormNotifyEnabled(true);
                      }}
                      className="px-2 py-1 rounded-md bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      +3 días
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormDueDate(getNextMondayIso(todayIso));
                        setFormNotifyEnabled(true);
                      }}
                      className="px-2 py-1 rounded-md bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-primary)] cursor-pointer"
                    >
                      Próx. lunes
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormDueDate('');
                        setFormDueTime('');
                        setFormRecurrence('none');
                        setFormNotifyEnabled(false);
                      }}
                      className="px-2 py-1 rounded-md bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] text-[11px] font-medium text-[var(--text-secondary)] cursor-pointer"
                    >
                      Sin fecha
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Fecha (opcional)
                    </label>
                    <input
                      type="date"
                      value={formDueDate}
                      onChange={(e) => {
                        const val = e.target.value;
                        setFormDueDate(val);
                        if (val && !formDueDate) {
                          setFormNotifyEnabled(true);
                        }
                      }}
                      className="w-full px-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] text-[var(--text-secondary)] mb-1">
                      Hora específica (opcional)
                    </label>
                    <div className="relative">
                      <Clock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] pointer-events-none" />
                      <input
                        type="time"
                        value={formDueTime}
                        disabled={!formDueDate}
                        onChange={(e) => setFormDueTime(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 text-xs font-mono-tabular rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] disabled:opacity-45"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Repetición automática y Notificación (cuando tiene fecha) */}
              {formDueDate && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-[var(--border-divider)]">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      Repetición automática
                    </label>
                    <select
                      value={formRecurrence}
                      onChange={(e) =>
                        setFormRecurrence(e.target.value as TaskRecurrence)
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                    >
                      {ALL_RECURRENCES.map((rec) => (
                        <option key={rec} value={rec}>
                          {TASK_RECURRENCE_META[rec].label}
                        </option>
                      ))}
                    </select>

                    {formRecurrence === 'custom_days' && (
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-[var(--text-secondary)]">
                          Repetir cada
                        </span>
                        <input
                          type="number"
                          min={1}
                          max={365}
                          value={formRecurrenceDays}
                          onChange={(e) => setFormRecurrenceDays(e.target.value)}
                          className="w-20 px-2.5 py-1.5 text-xs font-mono-tabular rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                        />
                        <span className="text-xs text-[var(--text-secondary)]">
                          día(s)
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2">
                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      Recordatorio
                    </label>
                    <label className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer pt-0.5">
                      <input
                        type="checkbox"
                        checked={formNotifyEnabled}
                        onChange={(e) => setFormNotifyEnabled(e.target.checked)}
                        className="rounded accent-[var(--pink-primary)]"
                      />
                      <span>Recibir notificación para esta tarea</span>
                    </label>

                    {formNotifyEnabled && (
                      <select
                        value={formNotifyDaysBefore}
                        onChange={(e) =>
                          setFormNotifyDaysBefore(Number(e.target.value))
                        }
                        className="w-full px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)]"
                      >
                        <option value={0}>Avisar el mismo día</option>
                        <option value={1}>Avisar desde 1 día antes</option>
                        <option value={2}>Avisar desde 2 días antes</option>
                        <option value={3}>Avisar desde 3 días antes</option>
                      </select>
                    )}
                  </div>
                </div>
              )}

              {/* Checklist interno (Subtareas) */}
              <div className="space-y-2.5 pt-2 border-t border-[var(--border-divider)]">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-[var(--text-primary)]">
                    Checklist interno / pasos (opcional)
                  </label>
                  {formSubtasks.length > 0 && (
                    <span className="text-[11px] font-mono-tabular tabular-nums text-[var(--text-secondary)]">
                      {formSubtasks.filter((s) => s.completed).length}/
                      {formSubtasks.length} listos
                    </span>
                  )}
                </div>

                {formSubtasks.length > 0 && (
                  <div className="space-y-1.5">
                    {formSubtasks.map((sub) => (
                      <div
                        key={sub.id}
                        className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)]"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            setFormSubtasks((prev) =>
                              prev.map((item) =>
                                item.id === sub.id
                                  ? { ...item, completed: !item.completed }
                                  : item
                              )
                            )
                          }
                          className="flex items-center gap-2 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span
                            className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                              sub.completed
                                ? 'bg-[var(--income-color)] border-[var(--income-color)] text-white'
                                : 'border-[var(--border-input)] bg-[var(--surface)]'
                            }`}
                          >
                            {sub.completed && <Check className="w-3 h-3" />}
                          </span>
                          <span
                            className={`text-xs truncate ${
                              sub.completed
                                ? 'line-through text-[var(--text-secondary)]'
                                : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {sub.title}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setFormSubtasks((prev) =>
                              prev.filter((item) => item.id !== sub.id)
                            )
                          }
                          aria-label={`Quitar paso ${sub.title}`}
                          className="p-1 text-[var(--text-secondary)] hover:text-[var(--expense-color)] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={newSubtaskDraft}
                    onChange={(e) => setNewSubtaskDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddDraftSubtask();
                      }
                    }}
                    placeholder="Agregar paso (ej: Revisar cauchos, Cargar powerbank)..."
                    maxLength={120}
                    className="flex-1 min-w-0 px-3 py-2 text-xs rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--pink-primary)]"
                  />
                  <button
                    type="button"
                    onClick={handleAddDraftSubtask}
                    disabled={!newSubtaskDraft.trim()}
                    className="px-3.5 py-2 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] border border-[var(--border-hairline)] disabled:opacity-40 text-xs font-semibold text-[var(--text-primary)] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    + Paso
                  </button>
                </div>
              </div>

              {/* Botones finales */}
              <div className="pt-3 border-t border-[var(--border-divider)] flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-xs font-semibold text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[var(--pink-primary)] hover:bg-[var(--pink-dark)] text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>
                    {editingTaskId ? 'Guardar cambios' : 'Guardar tarea'}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
