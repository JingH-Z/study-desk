import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import { TimeSlots } from './TimeSlots';
import type { ScheduleEditor as Editor, Snapshot } from '../../types';
import { weekdays } from '../../types';
import { dateKey, parseDate } from '../../lib/dates';
import { addDays } from '../../lib/timetable/occurrences';
import { periodSlot, slotSegments } from '../../lib/timetable/config';
export type Mutate = (command: string, args: Record<string, unknown>) => Promise<boolean>;
export function ScheduleEditor({
  editor,
  data,
  busy,
  error,
  onSave,
  onClose,
}: {
  editor: Editor;
  data: Snapshot;
  busy: boolean;
  error: string;
  onSave: Mutate;
  onClose: () => void;
}) {
  const v = editor.value,
    day = editor.date ?? dateKey(new Date());
  const [kind, setKind] = useState(
    v
      ? v.course_id
        ? 'course'
        : 'event'
      : editor.courseId || data.courses.length
        ? 'course'
        : 'event',
  );
  const [course, setCourse] = useState(
    v?.course_id ?? editor.courseId ?? data.courses[0]?.id ?? '',
  );
  const [title, setTitle] = useState(v?.title ?? '');
  const [location, setLocation] = useState(v?.location ?? '');
  const [notes, setNotes] = useState(v?.notes ?? '');
  const [color, setColor] = useState(v?.color ?? '#359480');
  const [recurrence, setRecurrence] = useState<'weekly' | 'once'>(v?.recurrence ?? 'once');
  const [specific, setSpecific] = useState(v?.specific_date ?? day),
    [start, setStart] = useState(v?.start_date ?? day),
    [end, setEnd] = useState(v?.end_date ?? addDays(day, 120));
  const [weekday, setWeekday] = useState(v?.weekday ?? parseDate(day).getDay());
  const [slots, setSlots] = useState(v?.slots ?? [editor.slot ?? periodSlot()]);
  const [localError, setLocalError] = useState('');
  async function submit(e: FormEvent) {
    e.preventDefault();
    setLocalError('');
    if (kind === 'course' && !course) {
      setLocalError('请先在「我的课程」添加课程，或选择新日程。');
      return;
    }
    if (slots.some((s) => slotSegments(s).length === 0)) {
      setLocalError('请检查时间段，结束时间应晚于开始时间。');
      return;
    }
    if (recurrence === 'weekly' && start > end) {
      setLocalError('结束日期不能早于开始日期。');
      return;
    }
    const entry = {
      id: v?.id ?? null,
      course_id: kind === 'course' ? course : null,
      title: kind === 'event' ? title : '',
      location,
      notes,
      color,
      recurrence,
      weekday: recurrence === 'weekly' ? weekday : null,
      start_date: recurrence === 'weekly' ? start : null,
      end_date: recurrence === 'weekly' ? end : null,
      specific_date: recurrence === 'once' ? specific : null,
      slots,
    };
    if (await onSave('save_entry', { entry })) onClose();
  }
  return (
    <Modal
      title={
        v ? (v.recurrence === 'weekly' ? '编辑整条周期规则' : '编辑单日安排') : '加课 / 加安排'
      }
      busy={busy}
      onClose={onClose}
    >
      <form onSubmit={submit}>
        <div className="form-content">
          <div className="segmented">
            <button
              type="button"
              aria-pressed={kind === 'course'}
              onClick={() => setKind('course')}
            >
              已有课程
            </button>
            <button type="button" aria-pressed={kind === 'event'} onClick={() => setKind('event')}>
              新日程
            </button>
          </div>
          {kind === 'course' ? (
            <label>
              选择课程
              <select required value={course} onChange={(e) => setCourse(e.target.value)}>
                <option value="" disabled>
                  请先添加课程
                </option>
                {data.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.location ? ` · ${c.location}` : ''}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <label>
              日程名称
              <input
                autoFocus
                required
                maxLength={200}
                placeholder="例如：小组讨论"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </label>
          )}
          {v?.recurrence === 'weekly' && !v.course_id ? (
            <label>
              重复方式
              <select
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value as typeof recurrence)}
              >
                <option value="once">仅指定日期</option>
                <option value="weekly">每周重复（日期范围）</option>
              </select>
            </label>
          ) : (
            <p className="hint">仅添加指定日期的补课或日程。长期课表请在「我的课程」编辑。</p>
          )}
          {recurrence === 'once' ? (
            <label>
              安排日期
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                required
                value={specific}
                onChange={(e) => setSpecific(e.target.value)}
              />
            </label>
          ) : (
            <>
              <div className="form-grid">
                <label>
                  开始日期
                  <input
                    type="date"
                    required
                    min="1900-01-01"
                    max="9999-12-31"
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label>
                  结束日期
                  <input
                    type="date"
                    required
                    min="1900-01-01"
                    max="9999-12-31"
                    value={end}
                    onChange={(e) => setEnd(e.target.value)}
                  />
                </label>
              </div>
              <label>
                每周星期
                <select value={weekday} onChange={(e) => setWeekday(Number(e.target.value))}>
                  {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                    <option key={d} value={d}>
                      {weekdays[d]}
                    </option>
                  ))}
                </select>
              </label>
            </>
          )}
          <TimeSlots slots={slots} onChange={setSlots} />
          <label>
            {kind === 'course' ? '本次地点（留空沿用课程地点）' : '日程地点（可选）'}
            <input
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder={
                kind === 'course'
                  ? (data.courses.find((c) => c.id === course)?.location ?? '上课地点')
                  : '例如：图书馆'
              }
            />
          </label>
          <label>
            备注（可选）
            <textarea
              rows={2}
              maxLength={4000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </label>
          {kind === 'event' && (
            <label>
              日程颜色
              <input type="color" value={color} onChange={(e) => setColor(e.target.value)} />
            </label>
          )}
          {(localError || error) && (
            <p className="form-error" role="alert">
              {localError || error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button className="button secondary" type="button" disabled={busy} onClick={onClose}>
            取消
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? '保存中…' : '保存安排'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
