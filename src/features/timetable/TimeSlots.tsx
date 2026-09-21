import { Plus, Trash2 } from 'lucide-react';
import type { TimeSlot } from '../../types';
import {
  PERIODS,
  clockTime,
  customSlot,
  periodSlot,
  slotSegments,
} from '../../lib/timetable/config';
export function TimeSlots({
  slots,
  onChange,
}: {
  slots: TimeSlot[];
  onChange: (slots: TimeSlot[]) => void;
}) {
  function patch(i: number, value: TimeSlot) {
    onChange(slots.map((s, j) => (i === j ? value : s)));
  }
  return (
    <fieldset className="time-slots">
      <legend>授课 / 日程时段</legend>
      <p className="hint">大节不勾选小节即表示整节。可添加相邻大节，同课程连续授课会自动合并。</p>
      {slots.map((s, i) => {
        const p = PERIODS.find((p) => p.number === s.period_number);
        const segments = slotSegments(s);
        return (
          <div className="time-slot-editor" key={i}>
            <div className="slot-top">
              <strong>时间段 {i + 1}</strong>
              <select
                aria-label={`时间段 ${i + 1} 录入方式`}
                value={s.time_mode}
                onChange={(e) =>
                  patch(i, e.target.value === 'period' ? periodSlot() : customSlot())
                }
              >
                <option value="period">大节 / 小节</option>
                <option value="custom">自定义时间</option>
              </select>
              <button
                type="button"
                className="icon-button danger-hover"
                aria-label={`移除时间段 ${i + 1}`}
                disabled={slots.length === 1}
                onClick={() => onChange(slots.filter((_, j) => i !== j))}
              >
                <Trash2 size={15} />
              </button>
            </div>
            {s.time_mode === 'period' ? (
              <>
                <label>
                  第几大节
                  <select
                    aria-label={`时间段 ${i + 1} 大节`}
                    value={s.period_number ?? 1}
                    onChange={(e) => patch(i, periodSlot(Number(e.target.value)))}
                  >
                    {PERIODS.map((p) => (
                      <option value={p.number} key={p.number}>
                        第{p.number}大节 · {p.subperiods[0][0]}–{p.subperiods.at(-1)![1]}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="subperiod-options">
                  {p?.subperiods.map(([start, end], j) => (
                    <label key={j}>
                      <input
                        type="checkbox"
                        aria-label={`时间段 ${i + 1} 小节 ${j + 1}`}
                        checked={s.selected_subperiods.includes(j + 1)}
                        onChange={(e) =>
                          patch(i, {
                            ...s,
                            selected_subperiods: e.target.checked
                              ? [...s.selected_subperiods, j + 1]
                              : s.selected_subperiods.filter((n) => n !== j + 1),
                          })
                        }
                      />
                      <span>
                        小节 {j + 1}
                        <small>
                          {start}–{end}
                        </small>
                      </span>
                    </label>
                  ))}
                </div>
                <span className="slot-selection">
                  {s.selected_subperiods.length ? '已选小节' : '未勾选：默认全部小节'} ·{' '}
                  {segments.map((s) => `${clockTime(s.start)}–${clockTime(s.end)}`).join(' / ')}
                </span>
              </>
            ) : (
              <div className="form-grid">
                <label>
                  开始时间
                  <input
                    aria-label={`时间段 ${i + 1} 开始时间`}
                    type="time"
                    required
                    value={s.start_time ?? ''}
                    onChange={(e) => patch(i, { ...s, start_time: e.target.value })}
                  />
                </label>
                <label>
                  结束时间
                  <input
                    aria-label={`时间段 ${i + 1} 结束时间`}
                    type="time"
                    required
                    value={s.end_time ?? ''}
                    onChange={(e) => patch(i, { ...s, end_time: e.target.value })}
                  />
                </label>
              </div>
            )}
          </div>
        );
      })}
      <button
        type="button"
        className="text-button"
        disabled={slots.length >= 30}
        onClick={() => onChange([...slots, periodSlot()])}
      >
        <Plus size={15} /> 添加时间段
      </button>
    </fieldset>
  );
}
