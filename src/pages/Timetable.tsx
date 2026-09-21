import { useLayoutEffect, useRef, useMemo, useState, type CSSProperties } from 'react';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Pencil,
  Trash2,
  RotateCcw,
  Settings2,
} from 'lucide-react';
import type { Occurrence, ScheduleEditor, ScheduleEntry, Snapshot } from '../types';
import { weekdays } from '../types';
import { dateKey, parseDate } from '../lib/dates';
import {
  addDays,
  occurrences,
  occurrenceTime,
  weekDays,
  weekStart,
} from '../lib/timetable/occurrences';
import {
  SCHOOL_SLICES,
  clockTime,
  customSlot,
  periodSlot,
  slotLabel,
} from '../lib/timetable/config';
import { layoutDay } from '../lib/timetable/layout';
import { ScheduleEditor as EntryModal, type Mutate } from '../features/timetable/ScheduleEditor';
import { OccurrenceEditor } from '../features/timetable/OccurrenceEditor';
import { Modal } from '../components/Modal';
import { buildTimeAxis } from '../lib/timetable/axis';
export function Timetable({
  data,
  now,
  busy,
  error,
  onSave,
  initialDate,
  onEditCourse,
}: {
  data: Snapshot;
  now: Date;
  busy: boolean;
  error: string;
  onSave: Mutate;
  initialDate?: string;
  onEditCourse: (id: string) => void;
}) {
  const [anchor, setAnchor] = useState(() => weekStart(initialDate ?? dateKey(now)));
  const [editor, setEditor] = useState<ScheduleEditor | null>(null);
  const [showExceptions, setShowExceptions] = useState(false);
  const scroll = useRef<HTMLDivElement>(null),
    head = useRef<HTMLDivElement>(null);
  const [available, setAvailable] = useState(600);
  const [selected, setSelected] = useState<Occurrence | null>(null),
    [manage, setManage] = useState(false),
    [deleting, setDeleting] = useState<ScheduleEntry | null>(null);
  const days = weekDays(anchor),
    last = days[6];
  const items = useMemo(() => occurrences(data, anchor, addDays(anchor, 6)), [data, anchor]);
  useLayoutEffect(() => {
    const measure = () => {
      if (scroll.current && head.current)
        setAvailable(scroll.current.clientHeight - head.current.offsetHeight - 1);
    };
    const observer = new ResizeObserver(measure);
    if (scroll.current) observer.observe(scroll.current);
    if (head.current) observer.observe(head.current);
    measure();
    return () => observer.disconnect();
  }, [items]);
  const axis = buildTimeAxis(available, items);
  const height = axis.height,
    min = axis.start,
    max = axis.end;
  const widths = days.map((day) =>
    Math.max(
      98,
      Math.max(1, ...layoutDay(items.filter((o) => o.date === day)).map((o) => o.columns)) * 76,
    ),
  );
  const gridStyle = {
    minWidth: 58 + widths.reduce((a, b) => a + b, 0),
    '--tt-columns': `58px ${widths.map((w) => `minmax(${w}px,1fr)`).join(' ')}`,
  } as CSSProperties;
  const heading = (day: string) =>
    parseDate(day).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' });
  function closeEditor() {
    setEditor(null);
  }
  function at(day: string, number: number | undefined, start: number, end: number) {
    const slice = number ? SCHOOL_SLICES[number - 1] : undefined;
    setEditor({
      date: day,
      slot: slice
        ? periodSlot(slice.period, [slice.subperiod])
        : customSlot(clockTime(start), clockTime(end)),
    });
  }
  const exceptions = data.exceptions.filter((e) => e.date >= anchor && e.date <= last);
  const groups = [...new Set(exceptions.map((e) => `${e.date}|${e.group_id}`))].map((key) =>
    exceptions.filter((e) => `${e.date}|${e.group_id}` === key),
  );
  return (
    <section className="compact-timetable">
      <header className="compact-heading">
        <div>
          <h1>我的课表</h1>
        </div>
        <span className="compact-subtitle">长期安排在「我的课程」编辑</span>
        <div className="timetable-actions">
          <button className="button secondary" onClick={() => setShowExceptions(true)}>
            本周调整{groups.length ? ` · ${groups.length}` : ''}
          </button>
          <button
            className="button secondary"
            onClick={() => setManage(!manage)}
            aria-expanded={manage}
          >
            <Settings2 size={16} /> 管理安排
          </button>
          <button
            className="button primary"
            onClick={() =>
              setEditor({ date: anchor === weekStart(dateKey(now)) ? dateKey(now) : anchor })
            }
          >
            <Plus size={16} /> 加课 / 加安排
          </button>
        </div>
      </header>
      <div className="week-toolbar">
        <div className="week-nav">
          <button
            className="icon-button"
            aria-label="上一周"
            onClick={() => setAnchor(addDays(anchor, -7))}
          >
            <ChevronLeft size={19} />
          </button>
          <h2 data-testid="week-range">
            {parseDate(anchor).getFullYear()} 年 · {heading(anchor)} – {heading(last)}
          </h2>
          <button
            className="icon-button"
            aria-label="下一周"
            onClick={() => setAnchor(addDays(anchor, 7))}
          >
            <ChevronRight size={19} />
          </button>
          <button className="button secondary" onClick={() => setAnchor(weekStart(dateKey(now)))}>
            回到本周
          </button>
        </div>
        <label className="jump-date">
          跳转日期
          <input
            aria-label="跳转日期"
            type="date"
            min="1900-01-01"
            max="9998-12-31"
            value={anchor}
            onChange={(e) => {
              if (e.target.value && e.target.validity.valid) setAnchor(weekStart(e.target.value));
            }}
          />
        </label>
      </div>
      {manage && (
        <Modal title="管理安排" onClose={() => setManage(false)}>
          <section className="rule-manager">
            <div className="panel-heading">
              <h2>周期规则与单日安排</h2>
              <button
                className="text-button"
                onClick={() => {
                  setManage(false);
                  setEditor({ date: anchor });
                }}
              >
                <Plus size={15} /> 新增安排
              </button>
            </div>
            <p className="hint rule-hint">
              课程长期安排在「我的课程」编辑；只调整某天，请点击课表中的课程块。
            </p>
            {data.entries.some((e) => !e.archived) ? (
              data.entries
                .filter((e) => !e.archived)
                .map((e) => (
                  <div className="rule-row" key={e.id}>
                    <div>
                      <strong>
                        {data.courses.find((c) => c.id === e.course_id)?.name ?? e.title}
                      </strong>
                      <p>
                        {e.recurrence === 'weekly'
                          ? `${e.start_date} 至 ${e.end_date} · 每${weekdays[e.weekday!]}`
                          : e.specific_date}{' '}
                        · {e.slots.map(slotLabel).join(' + ')}
                      </p>
                    </div>
                    <button
                      className="icon-button"
                      aria-label={`编辑安排 ${data.courses.find((c) => c.id === e.course_id)?.name ?? e.title}`}
                      onClick={() => {
                        if (e.course_id && e.recurrence === 'weekly') onEditCourse(e.course_id);
                        else {
                          setManage(false);
                          setEditor({ value: e });
                        }
                      }}
                    >
                      <Pencil size={15} />
                    </button>
                    {!(e.course_id && e.recurrence === 'weekly') && (
                      <button
                        className="icon-button danger-hover"
                        aria-label={`删除安排 ${data.courses.find((c) => c.id === e.course_id)?.name ?? e.title}`}
                        onClick={() => {
                          setManage(false);
                          setDeleting(e);
                        }}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                ))
            ) : (
              <div className="inline-empty">暂无安排。添加课程或独立日程，开始规划这一周。</div>
            )}
          </section>
        </Modal>
      )}
      <div className="timetable-hint">
        <CalendarDays size={15} />
        <span>
          {items.length
            ? `本周 ${items.length} 个课程 / 日程块`
            : '本周暂无安排，点击网格空白处开始添加。'}{' '}
          · 点击课程块仅编辑当天
        </span>
        <span className="conflict-legend">重叠安排会并列显示</span>
      </div>
      <div className="timetable-scroll" ref={scroll}>
        <div className="timetable-grid" style={gridStyle}>
          <div className="week-head" ref={head}>
            <div className="time-head">节次</div>
            {days.map((day) => (
              <div key={day} className={`day-heading ${day === dateKey(now) ? 'is-today' : ''}`}>
                <span>{weekdays[parseDate(day).getDay()]}</span>
                <strong>{day.slice(5).replace('-', '/')}</strong>
              </div>
            ))}
          </div>
          <div className="time-body" style={{ height }}>
            <div className="time-axis">
              {axis.bands.map((b) =>
                b.kind === 'lesson' ? (
                  <div
                    className="lesson-label"
                    data-period={b.number}
                    key={b.start}
                    style={{ top: b.top, height: b.height }}
                  >
                    <strong>{b.number}</strong>
                    <span>{clockTime(b.start)}</span>
                    <span>{clockTime(b.end)}</span>
                  </div>
                ) : (
                  b.label && (
                    <span
                      key={b.start}
                      className="axis-break"
                      style={{ top: b.top, height: b.height }}
                    >
                      {b.label}
                    </span>
                  )
                ),
              )}
            </div>
            {days.map((day) => {
              const placed = layoutDay(items.filter((o) => o.date === day));
              return (
                <div
                  className={`day-column ${day === dateKey(now) ? 'is-today' : ''}`}
                  data-date={day}
                  key={day}
                  style={{
                    minWidth: Math.max(98, Math.max(1, ...placed.map((o) => o.columns)) * 76),
                  }}
                >
                  {axis.bands.map((b) => (
                    <button
                      type="button"
                      tabIndex={b.kind === 'lesson' ? 0 : -1}
                      key={b.start}
                      className={`empty-time ${b.kind !== 'lesson' ? 'break-time' : ''}`}
                      data-period={b.number}
                      aria-label={`${day} ${b.number ? `第${b.number}小节 ` : ''}${clockTime(b.start)} 添加安排`}
                      style={{ top: b.top, height: b.height }}
                      onClick={() => at(day, b.number, b.start, b.end)}
                    >
                      {b.label && day === last && <span className="break-label">{b.label}</span>}
                    </button>
                  ))}
                  {placed.map((o) => (
                    <button
                      type="button"
                      key={o.key}
                      className={`timetable-block ${o.conflict ? 'has-conflict' : ''} ${axis.y(o.end) - axis.y(o.start) < 58 ? 'short-block' : ''}`}
                      data-start={clockTime(o.start)}
                      data-end={clockTime(o.end)}
                      data-course-id={o.course_id ?? ''}
                      data-origin={o.origin}
                      data-columns={o.columns}
                      aria-label={`${o.date} ${o.title} ${occurrenceTime(o)} ${o.location}${o.conflict ? ' 时间冲突' : ''}`}
                      title={`${o.title}\n${occurrenceTime(o)}\n${o.location}${o.notes ? `\n${o.notes}` : ''}`}
                      style={
                        {
                          top: axis.y(o.start),
                          height: axis.y(o.end) - axis.y(o.start),
                          left: `calc(${(o.column * 100) / o.columns}% + 2px)`,
                          width: `calc(${100 / o.columns}% - 4px)`,
                          '--block-color': o.color,
                          '--title-lines': Math.max(
                            1,
                            Math.floor(
                              (axis.y(o.end) -
                                axis.y(o.start) -
                                10 -
                                (o.location ? 14 : 0) -
                                (axis.y(o.end) - axis.y(o.start) >= 66 ? 15 : 0)) /
                                16,
                            ),
                          ),
                        } as CSSProperties
                      }
                      onClick={() => setSelected(o)}
                    >
                      <strong>{o.title}</strong>
                      {o.location && <span className="block-location">{o.location}</span>}
                      {axis.y(o.end) - axis.y(o.start) >= 66 && (
                        <span className="block-time">{occurrenceTime(o)}</span>
                      )}
                    </button>
                  ))}
                  {day === dateKey(now) &&
                    now.getHours() * 60 + now.getMinutes() >= min &&
                    now.getHours() * 60 + now.getMinutes() <= max && (
                      <div
                        className="now-line"
                        style={{
                          top: axis.y(now.getHours() * 60 + now.getMinutes()),
                        }}
                      />
                    )}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {showExceptions && (
        <Modal title="本周单日调整" busy={busy} onClose={() => setShowExceptions(false)}>
          <section className="exception-list">
            <div className="panel-heading">
              <h2>本周单日调整</h2>
              <span className="hint">移除调整后按当前长期规则显示</span>
            </div>
            {!groups.length && <p className="form-content hint">本周没有单日调整。</p>}
            {groups.map((group) => {
              const e = group[0],
                entry = data.entries.find((x) => x.id === e.entry_id);
              return (
                <div className="rule-row" key={e.group_id}>
                  <div>
                    <strong>
                      {data.courses.find((c) => c.id === entry?.course_id)?.name ?? entry?.title}
                    </strong>
                    <p>
                      {e.date} · {e.exception_type === 'cancelled' ? '当天已取消' : '当天已调时'}
                    </p>
                  </div>
                  <button
                    className="text-button"
                    disabled={busy}
                    onClick={() =>
                      void onSave('set_exception', {
                        entryIds: group.map((e) => e.entry_id),
                        day: e.date,
                        kind: 'restore',
                        segments: [],
                      })
                    }
                  >
                    <RotateCcw size={13} /> 恢复当天
                  </button>
                </div>
              );
            })}
          </section>
        </Modal>
      )}
      {editor && (
        <EntryModal
          editor={editor}
          data={data}
          busy={busy}
          error={error}
          onSave={onSave}
          onClose={closeEditor}
        />
      )}
      {selected && (
        <OccurrenceEditor
          occurrence={selected}
          data={data}
          busy={busy}
          error={error}
          onSave={onSave}
          onClose={() => setSelected(null)}
          onEditEntry={setEditor}
          onEditCourse={onEditCourse}
        />
      )}
      {deleting && (
        <Modal title="删除整条安排" busy={busy} onClose={() => setDeleting(null)}>
          <div className="form-content">
            <p>将删除此安排及其所有单日调整。课程本身、任务和考试会保留。</p>
            {error && <p className="form-error">{error}</p>}
          </div>
          <div className="modal-footer">
            <button className="button secondary" disabled={busy} onClick={() => setDeleting(null)}>
              取消
            </button>
            <button
              className="button danger"
              disabled={busy}
              onClick={async () => {
                if (await onSave('delete_item', { kind: 'entry', id: deleting.id }))
                  setDeleting(null);
              }}
            >
              确认删除整条安排
            </button>
          </div>
        </Modal>
      )}
    </section>
  );
}
