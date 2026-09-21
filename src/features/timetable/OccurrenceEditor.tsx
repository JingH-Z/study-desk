import { useState, type FormEvent } from 'react';
import { Modal } from '../../components/Modal';
import type { Occurrence, ScheduleEditor, Snapshot } from '../../types';
import { clockTime, customSlot } from '../../lib/timetable/config';
import type { Mutate } from './ScheduleEditor';
export function OccurrenceEditor({
  occurrence: o,
  data,
  busy,
  error,
  onSave,
  onClose,
  onEditEntry,
  onEditCourse,
}: {
  occurrence: Occurrence;
  data: Snapshot;
  busy: boolean;
  error: string;
  onSave: Mutate;
  onClose: () => void;
  onEditEntry: (editor: ScheduleEditor) => void;
  onEditCourse: (id: string) => void;
}) {
  const [start, setStart] = useState(clockTime(o.start)),
    [end, setEnd] = useState(clockTime(o.end)),
    [location, setLocation] = useState(o.location),
    [confirm, setConfirm] = useState(false),
    [localError, setLocalError] = useState('');
  const once = o.origin === 'once';
  const entry = data.entries.find((e) => e.id === o.entry_ids[0]);
  async function save(e: FormEvent) {
    e.preventDefault();
    if (start >= end) {
      setLocalError('结束时间必须晚于开始时间。');
      return;
    }
    const success = once
      ? await onSave('save_entry', {
          entry: { ...entry, location, slots: [customSlot(start, end)] },
        })
      : await onSave('set_exception', {
          entryIds: o.entry_ids,
          day: o.date,
          kind: 'override',
          segments: [{ start_time: start, end_time: end }],
          location,
        });
    if (success) onClose();
  }
  async function remove() {
    const success = once
      ? await onSave('delete_item', { kind: 'entry', id: o.entry_ids[0] })
      : await onSave('set_exception', {
          entryIds: o.entry_ids,
          day: o.date,
          kind: 'cancelled',
          segments: [],
        });
    if (success) onClose();
  }
  return (
    <Modal title={`${o.date} · ${o.title}`} busy={busy} onClose={onClose}>
      <form onSubmit={save}>
        <div className="form-content">
          <p className="hint">
            {once
              ? '这是一条单日安排，仅影响此日期。'
              : '以下操作只影响当天，不会修改整条周期规则。'}
            {o.entry_ids.length > 1 ? '此块合并了多条相邻安排，将整体调整。' : ''}
            同一实例的所有时间片会整体替换。
          </p>
          <p className="occurrence-location">
            {o.location || '未填写地点'}
            {o.notes && ` · ${o.notes}`}
          </p>
          <div className="form-grid">
            <label>
              当天开始时间
              <input
                type="time"
                required
                value={start}
                onChange={(e) => setStart(e.target.value)}
              />
            </label>
            <label>
              当天结束时间
              <input type="time" required value={end} onChange={(e) => setEnd(e.target.value)} />
            </label>
          </div>
          <label>
            仅当天地点
            <input maxLength={200} value={location} onChange={(e) => setLocation(e.target.value)} />
          </label>
          {(localError || error) && (
            <p className="form-error" role="alert">
              {localError || error}
            </p>
          )}
          {confirm ? (
            <div className="confirm-delete">
              <p>
                确认{once ? '删除这条单日安排' : '取消当天整个课程 / 日程实例'}？其他日期保持不变。
              </p>
              <button
                type="button"
                className="button danger"
                disabled={busy}
                onClick={() => void remove()}
              >
                确认删除仅当天
              </button>
              <button type="button" className="text-button" onClick={() => setConfirm(false)}>
                保留
              </button>
            </div>
          ) : (
            <button
              type="button"
              className="text-button delete-day"
              disabled={busy}
              onClick={() => setConfirm(true)}
            >
              删除仅当天
            </button>
          )}
          {once && entry && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                onClose();
                onEditEntry({ value: entry });
              }}
            >
              编辑单日名称、地点或日期
            </button>
          )}
          {o.course_id && (
            <button
              type="button"
              className="text-button"
              onClick={() => onEditCourse(o.course_id!)}
            >
              编辑课程长期安排
            </button>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            关闭
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? '保存中…' : '调整仅当天时间'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
