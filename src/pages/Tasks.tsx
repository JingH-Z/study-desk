import { useState } from 'react';
import { CheckCheck, ChevronDown, ClipboardList, Plus } from 'lucide-react';
import { TaskRow } from '../components/TaskRow';
import { daysUntil, sortTasks } from '../lib/dates';
import { taskLabels, type Editor, type Snapshot, type Task, type TaskType } from '../types';
import type { DeleteTarget } from './Courses';

type Props = {
  data: Snapshot;
  now: Date;
  busy: boolean;
  onEdit: (editor: Editor) => void;
  onDelete: (target: DeleteTarget) => void;
  onComplete: (task: Task) => void;
  onPin: (task: Task) => void;
};

const lanes: { key: 'standalone' | TaskType; title: string; hint: string }[] = [
  { key: 'standalone', title: '课程外任务', hint: '按截止日期安排的独立事项' },
  { key: 'homework', title: taskLabels.homework, hint: '需要提交或完成的作业' },
  { key: 'review', title: taskLabels.review, hint: '课后巩固与复习计划' },
  { key: 'exam_prep', title: taskLabels.exam_prep, hint: '考前准备与冲刺事项' },
];

export function Tasks({ data, now, busy, onEdit, onDelete, onComplete, onPin }: Props) {
  const [showOverdue, setShowOverdue] = useState(false);
  const [showCompleted, setShowCompleted] = useState(false);
  const active = sortTasks(data.tasks.filter((task) => !task.completed));
  const overdue = active.filter((task) => task.due_date && daysUntil(task.due_date, now) < 0);
  const completed = sortTasks(data.tasks.filter((task) => task.completed));
  const course = (id: string | null) => data.courses.find((item) => item.id === id);
  const row = (task: Task) => (
    <TaskRow
      key={task.id}
      task={task}
      course={course(task.course_id)}
      now={now}
      busy={busy}
      onComplete={onComplete}
      onPin={onPin}
      onEdit={(value) => onEdit({ kind: 'task', courseId: value.course_id ?? undefined, value })}
      onDelete={(value) => onDelete({ kind: 'task', id: value.id, name: value.title })}
    />
  );
  return (
    <>
      <header className="page-heading">
        <div>
          <div className="eyebrow">EVERYTHING IN ORDER</div>
          <h1>
            任务清单 <span className="heading-count">{active.length}</span>
          </h1>
          <p>不受 7 天限制，所有待办都按截止日期从近到远排列。</p>
        </div>
        <button className="button primary" onClick={() => onEdit({ kind: 'task' })}>
          <Plus size={17} /> 新增课程外任务
        </button>
      </header>

      {overdue.length > 0 && (
        <section className="panel overdue-panel">
          <button
            className="overdue-toggle"
            aria-expanded={showOverdue}
            onClick={() => setShowOverdue((value) => !value)}
          >
            <span>
              <strong>逾期任务</strong>
              <small>{overdue.length} 项尚未完成，点击直接查看具体任务</small>
            </span>
            <ChevronDown size={18} className={showOverdue ? 'rotated' : ''} />
          </button>
          {showOverdue && (
            <div className="overdue-task-list task-scroll-list">{overdue.map(row)}</div>
          )}
        </section>
      )}

      <div className="task-board">
        {lanes.map((lane) => {
          const tasks = active.filter((task) =>
            lane.key === 'standalone'
              ? !task.course_id
              : !!task.course_id && task.type === lane.key,
          );
          return (
            <section className="panel task-lane" key={lane.key}>
              <div className="task-lane-heading">
                <div>
                  <h2>
                    {lane.title} <span className="count">{tasks.length}</span>
                  </h2>
                  <p>{lane.hint}</p>
                </div>
                {lane.key === 'standalone' && (
                  <button
                    className="icon-button"
                    aria-label="新增课程外任务"
                    onClick={() => onEdit({ kind: 'task' })}
                  >
                    <Plus size={17} />
                  </button>
                )}
              </div>
              <div className="task-scroll-list">
                {tasks.length ? (
                  tasks.map(row)
                ) : (
                  <div className="inline-empty">
                    <ClipboardList size={22} />
                    暂无{lane.title}
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      {active.some((task) => task.course_id && task.type === 'other') && (
        <section className="panel legacy-all-task-list">
          <div className="task-lane-heading">
            <div>
              <h2>其他旧任务</h2>
              <p>升级前创建的“其他”课程任务会完整保留在这里</p>
            </div>
          </div>
          <div className="task-scroll-list">
            {active.filter((task) => task.course_id && task.type === 'other').map(row)}
          </div>
        </section>
      )}

      {completed.length > 0 && (
        <section className="panel completed-panel">
          <button
            className="completed-toggle completed-list-toggle"
            aria-expanded={showCompleted}
            onClick={() => setShowCompleted((value) => !value)}
          >
            <CheckCheck size={16} />
            {showCompleted ? '收起' : '查看'}已完成任务 ({completed.length})
            <ChevronDown size={15} className={showCompleted ? 'rotated' : ''} />
          </button>
          {showCompleted && (
            <div className="task-scroll-list completed-task-list">{completed.map(row)}</div>
          )}
        </section>
      )}
    </>
  );
}
