import {STATUSES, PRIORITIES, SPRINTS, makeTask, updateTask, filterTasks, metrics, importDocument} from './model.mjs';

const STORE='takt-agile-planner-v1';
const labels={backlog:'Бэклог',planned:'Запланировано',doing:'В работе',done:'Готово'};
const priorityLabels={high:'Высокий',medium:'Средний',low:'Низкий'};
const q=id=>document.getElementById(id);
const form=q('taskForm'), dialog=q('taskDialog');
let editing=null;
let storageReadFailed=false;
let tasks=loadTasks();

function seedTasks(){
 const examples=[
  ['Составить личный бэклог','Записать учебные и бытовые задачи','done','high','Спринт 1',2],
  ['Определить цели итерации','Сформулировать результат на две недели','done','medium','Спринт 1',1],
  ['Подготовить обзор источников','Выделить проверенные материалы по теме','doing','high','Спринт 1',3],
  ['Спланировать учебную неделю','Распределить задачи по дням','planned','medium','Спринт 1',2],
  ['Разобрать входящие заметки','Очистить список идей и черновиков','backlog','low','Без спринта',1],
  ['Провести ретроспективу','Оценить препятствия и уточнить приоритеты','planned','high','Спринт 1',1],
  ['Составить список покупок','Перенести дела на следующую итерацию','backlog','low','Спринт 2',1],
 ];
 return examples.map((row,i)=>makeTask({title:row[0],description:row[1],status:row[2],priority:row[3],sprint:row[4],dueDate:'',estimate:row[5]},`demo-${i+1}`,new Date(Date.UTC(2026,11,1,10,i)).toISOString()));
}
function loadTasks(){
 try { const raw=localStorage.getItem(STORE); if (raw!==null) return importDocument(JSON.parse(raw)); } catch(error){storageReadFailed=true;console.warn('Ошибка чтения хранилища',error);}
 return seedTasks();
}
function persist(next){
 if(storageReadFailed && !confirm('Сохранённые данные не удалось прочитать. Заменить их текущим набором задач?')) throw new Error('Сохранение отменено');
 localStorage.setItem(STORE,JSON.stringify({version:1,tasks:next}));
 storageReadFailed=false;tasks=next;
}
function changeTasks(next){try{persist(next);return true;}catch(error){alert('Не удалось сохранить данные: '+error.message);return false;}}
function todayLocal(){const d=new Date();return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
let toastTimer;
function toast(msg){const el=q('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2800);}
function el(tag,cls,txt){let e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e;}
function makeCard(task){
 const card=el('article','task');card.draggable=true;card.tabIndex=0;card.setAttribute('aria-label',`${task.title}. Открыть редактор`);card.dataset.id=task.id;
 const pill=el('span',`priority ${task.priority}`,priorityLabels[task.priority]);card.append(pill);
 card.append(el('h3','',task.title)); if(task.description) card.append(el('p','',task.description));
 const tags=el('div','task-tags');tags.append(el('span','task-tag',task.sprint));if(task.estimate)tags.append(el('span','task-tag',`${task.estimate} ч`));
 const footer=el('div','task-footer');footer.append(tags);
 const date=el('span','due',task.dueDate?new Date(`${task.dueDate}T00:00:00`).toLocaleDateString('ru-RU',{day:'2-digit',month:'short'}):'Без срока');
 if(task.dueDate&&task.status!=='done'&&task.dueDate<todayLocal())date.classList.add('overdue');footer.append(date);card.append(footer);
 card.addEventListener('click',()=>openEditor(task.id));card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();openEditor(task.id);}});
 card.addEventListener('dragstart',e=>{e.dataTransfer.setData('text/plain',task.id);card.classList.add('dragging');});card.addEventListener('dragend',()=>card.classList.remove('dragging'));
 return card;
}
function render(){
 const opts={sprint:q('sprintFilter').value,priority:q('priorityFilter').value,query:q('searchInput').value};
 const shown=filterTasks(tasks,opts);
 for(const status of STATUSES){const container=q('col-'+status);container.replaceChildren();let matches=shown.filter(t=>t.status===status);q('count-'+status).textContent=String(matches.length);if(!matches.length)container.append(el('div','empty','Здесь пока нет задач'));else matches.forEach(t=>container.append(makeCard(t)));}
 const stats=metrics(tasks.filter(t=>opts.sprint==='all'||t.sprint===opts.sprint));
 q('totalMetric').textContent=stats.total;q('doneMetric').textContent=stats.done;q('doingMetric').textContent=stats.doing;q('progressMetric').textContent=stats.percent;q('progressBar').style.width=`${stats.percent}%`;
}
function openEditor(id=null){editing=id;form.reset();q('formError').textContent='';q('deleteTaskBtn').hidden=!id;
 q('dialogTitle').textContent=id?'Редактировать задачу':'Новая задача';
 if(id){const task=tasks.find(t=>t.id===id);if(!task)return;for(const field of ['title','description','status','priority','dueDate','estimate','sprint'])form.elements[field].value=String(task[field]);}
 dialog.showModal();q('taskTitle').focus();
}
q('newTaskBtn').addEventListener('click',()=>openEditor());
q('closeDialog').addEventListener('click',()=>dialog.close());q('cancelTaskBtn').addEventListener('click',()=>dialog.close());
form.addEventListener('submit',e=>{
 e.preventDefault();const obj={};for(const field of ['title','description','status','priority','dueDate','estimate','sprint'])obj[field]=form.elements[field].value;
 try { let next; if(editing){next=tasks.map(t=>t.id===editing?updateTask(t,obj):t);}else{let id=globalThis.crypto?.randomUUID?.()??`t-${Date.now()}-${Math.random()}`;next=[makeTask(obj,id),...tasks];}persist(next);render();dialog.close();toast(editing?'Задача обновлена':'Задача добавлена'); }
 catch(error){q('formError').textContent=error.message;}
});
q('deleteTaskBtn').addEventListener('click',()=>{if(!editing)return;if(!confirm('Удалить эту задачу?'))return;if(!changeTasks(tasks.filter(t=>t.id!==editing)))return;render();dialog.close();toast('Задача удалена');});
for(const id of ['sprintFilter','priorityFilter','searchInput'])q(id).addEventListener(id==='searchInput'?'input':'change',render);
for(const column of document.querySelectorAll('.column')){
 column.addEventListener('dragover',e=>{e.preventDefault();column.classList.add('dropzone');});column.addEventListener('dragleave',e=>{if(!column.contains(e.relatedTarget))column.classList.remove('dropzone');});
 column.addEventListener('drop',e=>{e.preventDefault();column.classList.remove('dropzone');let id=e.dataTransfer.getData('text/plain');let dest=column.dataset.column;if(!STATUSES.includes(dest))return;if(!tasks.some(t=>t.id===id))return;if(!changeTasks(tasks.map(t=>t.id===id?updateTask(t,{status:dest}):t)))return;render();toast('Статус изменён');});
}
q('exportBtn').addEventListener('click',()=>{const blob=new Blob([JSON.stringify({version:1,tasks},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='takt-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);toast('Резервная копия сохранена');});
q('importBtn').addEventListener('click',()=>q('importFile').click());
q('importFile').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const next=importDocument(JSON.parse(await file.text()));if(!confirm(`Заменить текущие задачи данными из файла (${next.length} записей)?`))return;persist(next);render();toast('Импорт выполнен');}catch(error){alert('Импорт не выполнен: '+error.message);}finally{e.target.value='';}});
if(!storageReadFailed){try{persist(tasks);}catch(error){console.warn('Хранилище недоступно',error);}}else{alert('Сохранённые данные не удалось прочитать. Показан демонстрационный набор; исходное хранилище не изменено.');}
render();
