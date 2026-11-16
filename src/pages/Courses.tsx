import { useState } from 'react';
import { BookOpen, ChevronDown, Clock3, GraduationCap, Pencil, Plus, Trash2 } from 'lucide-react';
import type { Course, Editor, Exam, Snapshot, Task, TaskType } from '../types';
import { taskLabels, weekdays } from '../types';
import { nextClass, sortCourses } from '../lib/timetable/occurrences';
import { slotLabel } from '../lib/timetable/config';
import { classLabel, dateKey, daysUntil, shortDate, sortTasks } from '../lib/dates';
import { TaskRow } from '../components/TaskRow';
export type DeleteTarget = { kind: 'course' | 'task' | 'exam'; id: string; name: string };
const taskTypes: TaskType[] = ['homework', 'review', 'exam_prep'];
type Props = {
  data: Snapshot;
  now: Date;
  busy: boolean;
  onEdit: (editor: Editor) => void;
  onDelete: (target: DeleteTarget) => void;
  onComplete: (task: Task) => void;
  onPin: (task: Task) => void;
  onSchedule: (id: string) => void;
};
export function Courses(props: Props) {
  const { data, now, onEdit } = props;
  return (
    <>
      <header className="page-heading">
        <div>
          <div className="eyebrow">ONE STEP AT A TIME</div>
          <h1>
            我的课程 <span className="heading-count">{data.courses.length}</span>
          </h1>
          <p>跟着课表的节奏，让每一次学习都有着落。</p>
        </div>
        <button className="button primary" onClick={() => onEdit({ kind: 'course' })}>
          <Plus size={17} /> 添加课程
        </button>
      </header>
      <div className="list-caption">
        <Clock3 size={15} /> 按下一次真实上课时间排序<span>含单日取消、调时与补课</span>
      </div>
      {data.courses.length ? (
        <div className="course-list">
          {sortCourses(data.courses, data, now).map((course) => (
            <CourseCard key={course.id} course={course} {...props} />
          ))}
        </div>
      ) : (
        <section className="panel empty-state large">
          <span className="empty-icon">
            <BookOpen size={32} />
          </span>
          <h2>你的学习桌，等待第一门课</h2>
          <p>
            添加课程和每周上课时间，
            <br />
            把作业、复习和考试都放在这里。
          </p>
          <button className="button primary" onClick={() => onEdit({ kind: 'course' })}>
            <Plus size={17} /> 添加第一门课程
          </button>
        </section>
      )}
    </>
  );
}
function CourseCard({
  course,
  data,
  now,
  busy,
  onEdit,
  onDelete,
  onComplete,
  onPin,
  onSchedule,
}: Props & { course: Course }) {
  const [open, setOpen] = useState(false),
    [showCompleted, setShowCompleted] = useState(false),
    [showPast, setShowPast] = useState(false);
  const tasks = data.tasks.filter((t) => t.course_id === course.id),
    active = sortTasks(tasks.filter((t) => !t.completed)),
    completed = tasks.filter((t) => t.completed);
  const exams = data.exams
    .filter((e) => e.course_id === course.id)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date));
  const upcoming = exams.filter((e) => e.exam_date >= dateKey(now)),
    past = exams.filter((e) => e.exam_date < dateKey(now));
  function examRow(e: Exam) {
    const days = daysUntil(e.exam_date, now);
    return (
      <div className="course-exam" key={e.id}>
        <GraduationCap size={18} />
        <div className="exam-body">
          <h4>{e.name}</h4>
          <p>
            {e.exam_date}
            {e.notes && ` · ${e.notes}`}
          </p>
        </div>
        <span className={`countdown ${days >= 0 && days <= 7 ? 'soon' : ''}`}>
          {days < 0 ? '已结束' : days === 0 ? '今天' : `${days} 天后`}
        </span>
        <button
          className="icon-button"
          aria-label={`编辑考试 ${e.name}`}
          disabled={busy}
          onClick={() => onEdit({ kind: 'exam', courseId: course.id, value: e })}
        >
          <Pencil size={15} />
        </button>
        <button
          className="icon-button danger-hover"
          aria-label={`删除考试 ${e.name}`}
          disabled={busy}
          onClick={() => onDelete({ kind: 'exam', id: e.id, name: e.name })}
        >
          <Trash2 size={15} />
        </button>
      </div>
    );
  }
  return (
    <article
      className={`course-card ${open ? 'expanded' : ''}`}
      style={{ '--course-color': course.color } as React.CSSProperties}
    >
      <div className="course-header">
        <button
          className="course-toggle"
          aria-expanded={open}
          aria-controls={`course-${course.id}`}
          onClick={() => setOpen(!open)}
        >
          <span className="course-icon">
            <BookOpen size={22} />
          </span>
          <span className="course-info">
            <span className="course-name">
              {course.name}
              {course.location && <span className="location">{course.location}</span>}
            </span>
            <span className="course-next">
              <Clock3 size={13} />
              {classLabel(nextClass(course.id, data, now), now)}
            </span>
            <span className="course-regular">
              常规安排：
              {data.entries
                .filter(
                  (e) => e.course_id === course.id && e.recurrence === 'weekly' && !e.archived,
                )
                .map((e) => `${weekdays[e.weekday!]} ${e.slots.map(slotLabel).join(' + ')}`)
                .join('；') || '尚未设置'}
            </span>
          </span>
          <span className="course-stats">
            {upcoming[0] && (
              <span className="nearest-exam">
                <GraduationCap size={14} />
                {shortDate(upcoming[0].exam_date)} 考试
              </span>
            )}
            <span className="task-count">{active.length} 项待办</span>
          </span>
          <ChevronDown size={18} className={`chevron ${open ? 'rotated' : ''}`} />
        </button>
        <div className="course-actions">
          <button
            className="icon-button"
            aria-label={`编辑课程 ${course.name}`}
            disabled={busy}
            onClick={() => onEdit({ kind: 'course', value: course })}
          >
            <Pencil size={16} />
          </button>
          <button
            className="icon-button danger-hover"
            aria-label={`删除课程 ${course.name}`}
            disabled={busy}
            onClick={() => onDelete({ kind: 'course', id: course.id, name: course.name })}
          >
            <Trash2 size={16} />
          </button>
        </div>
      </div>
      {open && (
        <div className="course-content" id={`course-${course.id}`}>
          <div className="section-heading">
            <h3>上课安排</h3>
            <button className="text-button" onClick={() => onSchedule(course.id)}>
              <Plus size={15} /> 编辑课程长期安排
            </button>
          </div>
          <div className="schedule-chips">
            {data.entries
              .filter((e) => e.course_id === course.id && !e.archived)
              .map((e) => (
                <span key={e.id}>
                  {e.recurrence === 'weekly'
                    ? `${weekdays[e.weekday!]} ${e.start_date} ~ ${e.end_date}`
                    : e.specific_date}{' '}
                  / {e.slots.map(slotLabel).join(' + ')}
                </span>
              ))}
          </div>
          <div className="section-heading">
            <h3>
              课程待办 <span className="count">{active.length}</span>
            </h3>
            <span className="section-hint">作业、复习和考试准备分别管理</span>
          </div>
          <div className="course-task-board">
            {taskTypes.map((taskType) => {
              const typedTasks = active.filter((task) => task.type === taskType);
              return (
                <section className="course-task-lane" key={taskType}>
                  <div className="course-task-lane-heading">
                    <div>
                      <h4>{taskLabels[taskType]}</h4>
                      <span>{typedTasks.length} 项待办</span>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={`添加${taskLabels[taskType]}`}
                      onClick={() => onEdit({ kind: 'task', courseId: course.id, taskType })}
                    >
                      <Plus size={16} />
                    </button>
                  </div>
                  <div className="course-task-lane-list">
                    {typedTasks.length ? (
                      typedTasks.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          now={now}
                          busy={busy}
                          onComplete={onComplete}
                          onPin={onPin}
                          onEdit={(value) => onEdit({ kind: 'task', courseId: course.id, value })}
                          onDelete={(value) =>
                            onDelete({ kind: 'task', id: value.id, name: value.title })
                          }
                        />
                      ))
                    ) : (
                      <div className="inline-empty">暂无{taskLabels[taskType]}</div>
                    )}
                  </div>
                </section>
              );
            })}
          </div>
          {active.some((task) => task.type === 'other') && (
            <div className="legacy-task-list">
              <h4>其他旧任务</h4>
              {active
                .filter((task) => task.type === 'other')
                .map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    now={now}
                    busy={busy}
                    onComplete={onComplete}
                    onPin={onPin}
                    onEdit={(value) => onEdit({ kind: 'task', courseId: course.id, value })}
                    onDelete={(value) =>
                      onDelete({ kind: 'task', id: value.id, name: value.title })
                    }
                  />
                ))}
            </div>
          )}
          {completed.length > 0 && (
            <>
              <button
                className="completed-toggle"
                aria-expanded={showCompleted}
                onClick={() => setShowCompleted(!showCompleted)}
              >
                <ChevronDown size={14} className={showCompleted ? 'rotated' : ''} />
                {showCompleted ? '收起' : '查看'}已完成任务 ({completed.length})
              </button>
              {showCompleted &&
                completed.map((t) => (
                  <TaskRow
                    key={t.id}
                    task={t}
                    now={now}
                    busy={busy}
                    onComplete={onComplete}
                    onPin={onPin}
                    onEdit={(t) => onEdit({ kind: 'task', courseId: course.id, value: t })}
                    onDelete={(t) => onDelete({ kind: 'task', id: t.id, name: t.title })}
                  />
                ))}
            </>
          )}
          <div className="section-heading exam-heading">
            <h3>
              考试安排 <span className="count">{upcoming.length}</span>
            </h3>
            <button
              className="text-button"
              onClick={() => onEdit({ kind: 'exam', courseId: course.id })}
            >
              <Plus size={15} /> 添加考试
            </button>
          </div>
          {upcoming.length ? (
            upcoming.map(examRow)
          ) : (
            <div className="inline-empty">暂无即将到来的考试。</div>
          )}
          {past.length > 0 && (
            <>
              <button
                className="completed-toggle"
                aria-expanded={showPast}
                onClick={() => setShowPast(!showPast)}
              >
                <ChevronDown size={14} />
                {showPast ? '收起' : '查看'}历史考试 ({past.length})
              </button>
              {showPast && past.map(examRow)}
            </>
          )}
        </div>
      )}
    </article>
  );
}
