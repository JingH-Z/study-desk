import { Pencil, Trash2, Pin, PinOff } from 'lucide-react';
import type { Course, Task } from '../types';
import { taskLabels } from '../types';
import { daysUntil, shortDate } from '../lib/dates';
export function TaskRow({
  task,
  course,
  now,
  busy,
  onComplete,
  onPin,
  onEdit,
  onDelete,
}: {
  task: Task;
  course?: Course;
  now: Date;
  busy: boolean;
  onComplete: (t: Task) => void;
  onPin: (t: Task) => void;
  onEdit?: (t: Task) => void;
  onDelete?: (t: Task) => void;
}) {
  const overdue = !task.completed && !!task.due_date && daysUntil(task.due_date, now) < 0;
  return (
    <div
      className={`task-row ${task.completed ? 'is-completed' : ''} ${task.pinned ? 'is-pinned' : ''}`}
    >
      <input
        type="checkbox"
        checked={task.completed}
        disabled={busy}
        aria-label={`${task.completed ? '恢复' : '完成'}任务 ${task.title}`}
        onChange={() => onComplete(task)}
      />
      <div className="task-body">
        <span className="task-title">{task.title}</span>
        <div className="task-meta">
          {task.pinned && (
            <span className="pinned-label">
              <Pin size={11} />
              置顶
            </span>
          )}
          {course && (
            <span className="course-label">
              <i style={{ background: course.color }} />
              {course.name}
            </span>
          )}
          {!task.course_id && <span className="standalone-label">课程外任务</span>}
          {task.course_id && <span>{taskLabels[task.type]}</span>}
          {task.due_date && (
            <span className={overdue ? 'overdue' : ''}>
              {overdue ? '已逾期 · ' : ''}
              {shortDate(task.due_date)}
            </span>
          )}
        </div>
      </div>
      <button
        className={`icon-button pin-button ${task.pinned ? 'active' : ''}`}
        title={task.pinned ? '取消重点标记' : '标记为重点任务'}
        aria-label={`${task.pinned ? '取消重点标记' : '标记重点'}任务 ${task.title}`}
        aria-pressed={task.pinned}
        disabled={busy}
        onClick={() => onPin(task)}
      >
        {task.pinned ? <PinOff size={15} /> : <Pin size={15} />}
      </button>
      {onEdit && (
        <button
          className="icon-button"
          title="编辑任务"
          aria-label={`编辑任务 ${task.title}`}
          disabled={busy}
          onClick={() => onEdit(task)}
        >
          <Pencil size={15} />
        </button>
      )}
      {onDelete && (
        <button
          className="icon-button danger-hover"
          title="删除任务"
          aria-label={`删除任务 ${task.title}`}
          disabled={busy}
          onClick={() => onDelete(task)}
        >
          <Trash2 size={15} />
        </button>
      )}
    </div>
  );
}
