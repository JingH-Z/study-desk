import { useState, type FormEvent } from 'react';
import { Modal } from '../components/Modal';
import { taskLabels, type Editor, type TaskType } from '../types';
type Props = {
  editor: Exclude<Editor, { kind: 'course' }>;
  busy: boolean;
  serverError: string;
  onClose: () => void;
  onSave: (command: string, args: Record<string, unknown>) => Promise<boolean>;
};
export function EditorModal({ editor, busy, serverError, onClose, onSave }: Props) {
  const v = editor.value;
  const [name, setName] = useState(v ? ('title' in v ? v.title : v.name) : '');
  const [type, setType] = useState(
    editor.kind === 'task'
      ? (editor.value?.type ?? editor.taskType ?? (editor.courseId ? 'review' : 'other'))
      : 'review',
  );
  const [due, setDue] = useState(
    editor.kind === 'task' ? (editor.value?.due_date ?? '') : (editor.value?.exam_date ?? ''),
  );
  const [notes, setNotes] = useState(editor.kind === 'exam' ? (editor.value?.notes ?? '') : '');
  const [error, setError] = useState('');
  const [pinned, setPinned] = useState(
    editor.kind === 'task' ? (editor.value?.pinned ?? false) : false,
  );
  const standalone = editor.kind === 'task' && !editor.courseId;
  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    if (!name.trim()) {
      setError('请填写名称');
      return;
    }
    if (standalone && !due) {
      setError('课程外任务必须填写截止日期');
      return;
    }
    const payload =
      editor.kind === 'task'
        ? {
            id: v?.id ?? null,
            course_id: editor.courseId ?? null,
            title: name.trim(),
            type,
            due_date: due || null,
            completed_at: null,
            pinned,
          }
        : {
            id: v?.id ?? null,
            course_id: editor.courseId,
            name: name.trim(),
            exam_date: due,
            notes,
          };
    const ok = await onSave(`save_${editor.kind}`, { [editor.kind]: payload });
    if (ok) onClose();
    else setError('保存未完成，请查看上方错误提示并重试。');
  }
  const noun = editor.kind === 'task' ? '任务' : '考试';
  return (
    <Modal title={`${v ? '编辑' : '添加'}${noun}`} busy={busy} onClose={onClose}>
      <form onSubmit={submit}>
        <div className="form-content">
          <label>
            {noun}名称 <span className="required">*</span>
            <input
              autoFocus
              required
              maxLength={200}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={editor.kind === 'task' ? '下一步，做一点什么？' : '例如：期中考试'}
            />
          </label>
          <div className="form-grid">
            {editor.kind === 'task' && (
              <label>
                任务类型
                {standalone ? (
                  <span className="read-only-field">课程外任务</span>
                ) : (
                  <select value={type} onChange={(e) => setType(e.target.value as TaskType)}>
                    {(['homework', 'review', 'exam_prep'] as TaskType[]).map((key) => (
                      <option value={key} key={key}>
                        {taskLabels[key]}
                      </option>
                    ))}
                    {editor.value?.type === 'other' && (
                      <option value="other">其他（旧任务）</option>
                    )}
                  </select>
                )}
              </label>
            )}
            <label>
              {editor.kind === 'task'
                ? standalone
                  ? '截止日期 *'
                  : '截止日期（可选）'
                : '考试日期 *'}
              <input
                type="date"
                min="1900-01-01"
                max="9999-12-31"
                required={editor.kind === 'exam' || standalone}
                value={due}
                onChange={(e) => setDue(e.target.value)}
              />
            </label>
          </div>
          {editor.kind === 'task' && (
            <label className="pin-task-option">
              <input
                type="checkbox"
                aria-label="置顶任务"
                checked={pinned}
                onChange={(e) => setPinned(e.target.checked)}
              />
              <span>
                重点任务<small>适合长期规划：保留醒目标记，但仍按截止日期排序。</small>
              </span>
            </label>
          )}
          {editor.kind === 'exam' && (
            <label>
              备注 <span className="optional">可选</span>
              <textarea
                rows={3}
                maxLength={4000}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="考试地点、范围或需要带的物品"
              />
            </label>
          )}
          {(error || serverError) && (
            <p className="form-error" role="alert">
              {serverError || error}
            </p>
          )}
        </div>
        <div className="modal-footer">
          <button type="button" className="button secondary" disabled={busy} onClick={onClose}>
            取消
          </button>
          <button className="button primary" disabled={busy}>
            {busy ? '保存中…' : `保存${noun}`}
          </button>
        </div>
      </form>
    </Modal>
  );
}
