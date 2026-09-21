import { nextClass, sortCourses, occurrences, occurrenceTime } from '../lib/timetable/occurrences';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CheckCheck,
  Clock3,
  GraduationCap,
} from 'lucide-react';
import type { Snapshot, Task } from '../types';
import { classLabel, dateKey, daysUntil, shortDate, upcomingTasks } from '../lib/dates';
import { Calendar } from '../components/Calendar';
import { TaskRow } from '../components/TaskRow';
export function Dashboard({
  data,
  now,
  busy,
  onComplete,
  onPin,
  onCourses,
  onTimetable,
}: {
  data: Snapshot;
  now: Date;
  busy: boolean;
  onComplete: (task: Task) => void;
  onPin: (task: Task) => void;
  onCourses: () => void;
  onTimetable: () => void;
}) {
  const today = dateKey(now),
    active = data.tasks.filter((t) => !t.completed),
    due = upcomingTasks(data.tasks, now);
  const exams = data.exams
    .filter((e) => e.exam_date >= today)
    .sort((a, b) => a.exam_date.localeCompare(b.exam_date));
  const nearest = sortCourses(data.courses, data, now).find((c) => nextClass(c.id, data, now));
  const course = (id: string) => data.courses.find((c) => c.id === id);
  const marked = new Set([
    ...active.flatMap((t) => (t.due_date ? [t.due_date] : [])),
    ...data.exams.map((e) => e.exam_date),
  ]);
  const agenda = occurrences(data, today, today);
  const greeting =
    now.getHours() < 6
      ? '夜深了，记得休息'
      : now.getHours() < 12
        ? '上午好，开始新的一天'
        : now.getHours() < 18
          ? '下午好，按自己的节奏来'
          : '晚上好，给今天留一点进步';
  return (
    <>
      <header className="page-heading">
        <div>
          <div className="eyebrow">YOUR STUDY SPACE</div>
          <h1>学习概览</h1>
          <p>{greeting}。</p>
        </div>
        <span className="local-badge">
          <i /> 本地 · 私密 · 专注
        </span>
      </header>
      <section className="clock-banner">
        <div>
          <div className="clock-label">
            <Clock3 size={16} /> 此时此刻
          </div>
          <div className="clock" aria-label="当前时间">
            {now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })}
            <span>{String(now.getSeconds()).padStart(2, '0')}</span>
          </div>
          <div className="date-line">
            {now.toLocaleDateString('zh-CN', {
              year: 'numeric',
              month: 'long',
              day: 'numeric',
              weekday: 'long',
            })}
          </div>
        </div>
        <div className="clock-message">
          <span>把大目标，拆成小小的日常。</span>
          <p>一门课，一项任务，一点进步。</p>
          <div className="desk-mark" aria-hidden="true">
            <BookOpen size={72} strokeWidth={1} />
          </div>
        </div>
      </section>
      <div className="summary-grid">
        <div className="summary-card">
          <span className="summary-icon">
            <CheckCheck size={20} />
          </span>
          <div>
            <strong>
              {active.length}
              <small> 项</small>
            </strong>
            <p>待完成任务</p>
          </div>
        </div>
        <div className="summary-card">
          <span className="summary-icon amber">
            <GraduationCap size={21} />
          </span>
          <div>
            <strong>
              {exams.filter((e) => daysUntil(e.exam_date, now) <= 30).length}
              <small> 场</small>
            </strong>
            <p>未来 30 天考试</p>
          </div>
        </div>
        <div className="summary-card next-summary">
          <span className="summary-icon green">
            <Clock3 size={20} />
          </span>
          <div>
            <strong>{nearest?.name ?? '自由安排'}</strong>
            <p>
              {nearest
                ? classLabel(nextClass(nearest.id, data, now), now)
                : '添加课程，规划学习节奏'}
            </p>
          </div>
        </div>
      </div>
      <div className="dashboard-columns task-focused-dashboard">
        <div className="dashboard-stack">
          <section className="panel upcoming-task-panel">
            <div className="panel-heading">
              <h2>
                近 7 天任务 <span className="count">{due.length}</span>
              </h2>
              <button className="text-button" onClick={onCourses}>
                管理任务 <ArrowRight size={15} />
              </button>
            </div>
            <p className="task-panel-hint">
              今天起 7 天内到期 · 置顶任务持续显示，不受截止日期限制
            </p>
            {due.length ? (
              due.map((t) => (
                <TaskRow
                  key={t.id}
                  task={t}
                  course={course(t.course_id)}
                  now={now}
                  busy={busy}
                  onComplete={onComplete}
                  onPin={onPin}
                />
              ))
            ) : (
              <div className="empty-state compact">
                <CheckCheck size={30} />
                <h3>这周，留一点从容</h3>
                <p>近 7 天暂无待办。也可以置顶长期任务，提前安排。</p>
                <button className="text-button" onClick={onCourses}>
                  去课程安排下一步 <ArrowRight size={14} />
                </button>
              </div>
            )}
            {active.some((t) => !t.pinned && t.due_date && t.due_date < today) && (
              <button className="overdue-note" onClick={onCourses}>
                另有 {active.filter((t) => !t.pinned && t.due_date && t.due_date < today).length}{' '}
                项逾期任务，前往课程查看 <ArrowRight size={14} />
              </button>
            )}
          </section>
          <section className="panel">
            <div className="panel-heading">
              <h2>
                今日课程与日程 <span className="count">{agenda.length}</span>
              </h2>
              <button className="text-button" onClick={onTimetable}>
                查看课表 <ArrowRight size={15} />
              </button>
            </div>
            {agenda.length ? (
              agenda.map((o) => (
                <button className="agenda-row" key={o.key} onClick={onTimetable}>
                  <span className="agenda-time">{occurrenceTime(o)}</span>
                  <span>
                    <strong>{o.title}</strong>
                    <small>
                      {o.location || '未填写地点'}
                      {o.origin === 'override'
                        ? ' · 当日调时'
                        : o.origin === 'once'
                          ? ' · 单日安排'
                          : ''}
                    </small>
                  </span>
                </button>
              ))
            ) : (
              <div className="inline-empty agenda-empty">今天没有课程或日程，按自己的节奏来。</div>
            )}
          </section>
          <section className="panel">
            <div className="panel-heading">
              <h2>即将到来的考试</h2>
              <GraduationCap size={19} className="muted" />
            </div>
            {exams.length ? (
              <div className="exam-list">
                {exams.map((e) => {
                  const c = course(e.course_id),
                    days = daysUntil(e.exam_date, now);
                  return (
                    <div className="exam-row" key={e.id}>
                      <div className="exam-date">
                        <strong>{Number(e.exam_date.slice(8))}</strong>
                        <span>{Number(e.exam_date.slice(5, 7))} 月</span>
                      </div>
                      <div className="exam-body">
                        <h3>{e.name}</h3>
                        <p>
                          <span className="course-label">
                            <i style={{ background: c?.color }} />
                            {c?.name}
                          </span>{' '}
                          · {shortDate(e.exam_date)}
                        </p>
                      </div>
                      <span className={`countdown ${days <= 7 ? 'soon' : ''}`}>
                        {days === 0 ? '就在今天' : `${days} 天后`}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty-state compact">
                <CalendarDays size={30} />
                <h3>暂时没有考试安排</h3>
                <p>在课程中添加考试，让准备更从容。</p>
              </div>
            )}
          </section>
        </div>
        <div>
          <Calendar now={now} marked={marked} />
          <div className="quiet-note">
            <span>一点小提醒</span>
            <p>
              下课后花几分钟记录复习任务，
              <br />
              让知识慢慢成为自己的。
            </p>
          </div>
        </div>
      </div>
    </>
  );
}
