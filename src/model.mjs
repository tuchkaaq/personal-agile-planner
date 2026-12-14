export const STATUSES = Object.freeze(['backlog','planned','doing','done']);
export const PRIORITIES = Object.freeze(['low','medium','high']);
export const SPRINTS = Object.freeze(['Без спринта','Спринт 1','Спринт 2','Спринт 3']);

export function validateTask(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Неверный формат задачи');
  if (typeof value.title !== 'string') throw new Error('Название задачи должно быть строкой');
  const title = value.title.trim();
  if (!title || title.length > 120) throw new Error('Название задачи должно содержать от 1 до 120 символов');
  if (value.description != null && typeof value.description !== 'string') throw new Error('Описание должно быть строкой');
  const description = (value.description ?? '').trim();
  if (description.length > 2000) throw new Error('Описание не должно превышать 2000 символов');
  if (!STATUSES.includes(value.status)) throw new Error('Неизвестный статус');
  if (!PRIORITIES.includes(value.priority)) throw new Error('Неизвестный приоритет');
  if (!SPRINTS.includes(value.sprint)) throw new Error('Неизвестная итерация');
  if (value.estimate != null && !['string','number'].includes(typeof value.estimate)) throw new Error('Некорректная оценка');
  const estimate = Number(value.estimate ?? 0);
  if (!Number.isFinite(estimate) || estimate < 0 || estimate > 1000) throw new Error('Оценка должна быть от 0 до 1000 часов');
  if (value.dueDate != null && typeof value.dueDate !== 'string') throw new Error('Некорректный срок');
  const dueDate = value.dueDate ?? '';
  if (dueDate) {
    const parsedDate = new Date(`${dueDate}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate) || !Number.isFinite(parsedDate.getTime()) || parsedDate.toISOString().slice(0,10) !== dueDate) throw new Error('Некорректный срок');
  }
  return { title, description, status: value.status, priority: value.priority, dueDate, estimate, sprint: value.sprint };
}

export function makeTask(value, id, now = new Date().toISOString()) {
  const input = validateTask(value);
  if (typeof id !== 'string' || !id.trim()) throw new Error('Задача должна иметь идентификатор');
  return { id, ...input, createdAt: now, completedAt: input.status === 'done' ? now : null };
}

export function updateTask(previous, patch, now = new Date().toISOString()) {
  const input = validateTask({ ...previous, ...patch });
  const completedAt = input.status === 'done' ? (previous.status === 'done' ? (previous.completedAt ?? now) : now) : null;
  return { ...previous, ...input, completedAt };
}

export function filterTasks(tasks, { sprint='all', priority='all', query='' } = {}) {
  const normalized = String(query).trim().toLocaleLowerCase('ru');
  return tasks.filter(task =>
    (sprint === 'all' || task.sprint === sprint) &&
    (priority === 'all' || task.priority === priority) &&
    (!normalized || `${task.title} ${task.description}`.toLocaleLowerCase('ru').includes(normalized))
  );
}

export function metrics(tasks) {
  const total = tasks.length, done = tasks.filter(task=>task.status==='done').length;
  const doing = tasks.filter(task=>task.status==='doing').length;
  return { total, done, doing, percent: total ? Math.round((done / total) * 100) : 0 };
}

export function importDocument(parsed) {
  if (!parsed || typeof parsed !== 'object' || parsed.version !== 1 || !Array.isArray(parsed.tasks)) throw new Error('Ожидался файл версии 1 с массивом tasks');
  if (parsed.tasks.length > 5000) throw new Error('Слишком много задач');
  const ids = new Set();
  return parsed.tasks.map(item => {
    if (!item || typeof item.id !== 'string' || !item.id.trim() || ids.has(item.id)) throw new Error('Отсутствующий либо повторяющийся ID');
    ids.add(item.id);
    const valid = validateTask(item);
    if (typeof item.createdAt !== 'string' || Number.isNaN(Date.parse(item.createdAt))) throw new Error('Некорректная дата создания');
    if (item.completedAt !== null && item.completedAt !== undefined && (typeof item.completedAt !== 'string' || Number.isNaN(Date.parse(item.completedAt)))) throw new Error('Некорректная дата завершения');
    return { id: item.id, ...valid, createdAt: item.createdAt, completedAt: valid.status === 'done' ? (item.completedAt || item.createdAt) : null };
  });
}
