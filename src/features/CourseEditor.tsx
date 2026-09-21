import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from '../components/Modal';
import { TimeSlots } from './timetable/TimeSlots';
import type { Mutate } from './timetable/ScheduleEditor';
import type { Course, ScheduleEntry, Snapshot } from '../types';
import { weekdays } from '../types';
import { dateKey } from '../lib/dates';
import { addDays } from '../lib/timetable/occurrences';
import { periodSlot, slotSegments } from '../lib/timetable/config';

const colors = ['#6976cf', '#359480', '#c38347', '#b46896', '#568db5', '#9380af'];
type Rule = Omit<ScheduleEntry, 'id'> & { id: string | null; key: string };
export function CourseEditor({
  course,
  data,
  busy,
  error,
  onClose,
  onSave,
  onCreated,
}: {
  course?: Course;
  data: Snapshot;
  busy: boolean;
  error: string;
  onClose: () => void;
  onSave: Mutate;
  onCreated: (day: string) => void;
}) {
  const existing = data.entries.filter(
    (e) => e.course_id === course?.id && e.recurrence === 'weekly' && !e.archived,
  );
  const [name, setName] = useState(course?.name ?? '');
  const [location, setLocation] = useState(course?.location ?? '');
  const [color, setColor] = useState(course?.color ?? colors[0]);
  const [start, setStart] = useState(existing[0]?.start_date ?? dateKey(new Date()));
  const [end, setEnd] = useState(existing[0]?.end_date ?? addDays(start, 120));
  const [rangeChanged, setRangeChanged] = useState(false);
  const mixedRanges = existing.some(
    (e) => e.start_date !== existing[0].start_date || e.end_date !== existing[0].end_date,
  );
  const newRule = (): Rule => ({
    id: null,
    key: crypto.randomUUID(),
    course_id: course?.id ?? null,
    title: '',
    location: '',
    notes: '',
    color,
    recurrence: 'weekly',
    weekday: 1,
    start_date: start,
    end_date: end,
    specific_date: null,
    created_at: '',
    slots: [periodSlot()],
  });
  const [rules, setRules] = useState<Rule[]>(() =>
    existing.length ? existing.map((e) => ({ ...e, key: e.id })) : [newRule()],
  );
  const [localError, setLocalError] = useState('');
  function patch(key: string, value: Partial<Rule>) {
    setRules((all) => all.map((r) => (r.key === key ? { ...r, ...value } : r)));
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (
      !name.trim() ||
      !start ||
      !end ||
      start > end ||
      !rules.length ||
      rules.some((r) => !r.slots.length || r.slots.some((s) => !slotSegments(s).length))
    ) {
      setLocalError('请填写课程名称、有效日期范围，以及至少一条有效的每周安排。');
      return;
    }
    const ok = await onSave('save_course_plan', {
      course: { id: course?.id ?? null, name: name.trim(), location: location.trim(), color },
      rules: rules.map(({ key: _key, ...r }) => ({
        ...r,
        color,
        start_date: mixedRanges && !rangeChanged && r.id ? r.start_date : start,
        end_date: mixedRanges && !rangeChanged && r.id ? r.end_date : end,
      })),
    });
    if (ok) {
      onClose();
      if (!course) onCreated(start);
    }
  }
  return (
    <Modal title={course ? '编辑课程长期安排' : '添加课程'} busy={busy} onClose={onClose}>
      <form onSubmit={submit} className="course-plan-form">
        <div className="form-content">
          <h3>基础信息</h3>
          <label>
            课程名称 <span className="required">*</span>
            <input
              autoFocus
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="例如：大学物理"
            />
          </label>
          <label>
            上课地点
            <input
              maxLength={200}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="例如：六教6A414"
            />
          </label>
          <fieldset>
            <legend>课程颜色</legend>
            <div className="color-options">
              {colors.map((c) => (
                <button
                  type="button"
                  key={c}
                  aria-label={`颜色 ${c}`}
                  aria-pressed={color === c}
                  className={color === c ? 'selected' : ''}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                />
              ))}
              <input
                type="color"
                aria-label="自定义课程颜色"
                value={color}
                onChange={(e) => setColor(e.target.value)}
              />
            </div>
          </fieldset>
          <h3>有效日期</h3>
          <div className="form-grid">
            <label>
              开始日期
              <input
                type="date"
                required
                min="1900-01-01"
                max="9999-12-31"
                value={start}
                onChange={(e) => {
                  setStart(e.target.value);
                  setRangeChanged(true);
                }}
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
                onChange={(e) => {
                  setEnd(e.target.value);
                  setRangeChanged(true);
                }}
              />
            </label>
          </div>
          {mixedRanges && !rangeChanged && (
            <p className="hint">
              已有安排使用不同日期范围，目前分别保留；修改上方日期后将统一使用新范围。
            </p>
          )}
          <h3>每周安排</h3>
          <p className="hint">
            这里修改长期规则。已有单日取消、时间和地点调整会保留；移除规则也会保留已单独调整的日期。
          </p>
          {rules.map((r, i) => (
            <fieldset className="weekly-rule" key={r.key} aria-label={`每周安排 ${i + 1}`}>
              <legend>安排 #{i + 1}</legend>
              <div className="weekly-rule-heading">
                <label>
                  星期
                  <select
                    aria-label="星期"
                    value={r.weekday!}
                    onChange={(e) => patch(r.key, { weekday: Number(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5, 6, 0].map((d) => (
                      <option value={d} key={d}>
                        {weekdays[d]}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  type="button"
                  className="icon-button danger-hover"
                  aria-label={`移除每周安排 ${i + 1}`}
                  disabled={rules.length === 1}
                  onClick={() => setRules(rules.filter((x) => x.key !== r.key))}
                >
                  <Trash2 size={16} />
                </button>
              </div>
              {mixedRanges && !rangeChanged && r.id && (
                <p className="hint">
                  {r.start_date} ～ {r.end_date}
                </p>
              )}
              <TimeSlots slots={r.slots} onChange={(slots) => patch(r.key, { slots })} />
              {r.location && (
                <label>
                  此安排地点（留空沿用课程地点）
                  <input
                    maxLength={200}
                    value={r.location}
                    onChange={(e) => patch(r.key, { location: e.target.value })}
                  />
                </label>
              )}
            </fieldset>
          ))}
          <button
            type="button"
            className="text-button"
            disabled={rules.length >= 60}
            onClick={() => setRules([...rules, newRule()])}
          >
            <Plus size={16} /> 添加另一条每周安排
          </button>
          {(localError || error) && (
            <p className="form-error" role="alert">
              {localError || error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            取消
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? '保存中…' : '保存课程'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
