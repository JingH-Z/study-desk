import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { dateKey } from '../lib/dates';
export function Calendar({ now, marked }: { now: Date; marked: Set<string> }) {
  const [offset, setOffset] = useState(0);
  const first = new Date(now.getFullYear(), now.getMonth() + offset, 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));
  const days = Array.from({ length: 42 }, (_, i) => {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    return d;
  });
  return (
    <section className="panel calendar">
      <div className="panel-heading">
        <h2>
          {first.getFullYear()} 年 {first.getMonth() + 1} 月
        </h2>
        <div className="flex items-center gap-1">
          <button className="icon-button" aria-label="上个月" onClick={() => setOffset(offset - 1)}>
            <ChevronLeft size={17} />
          </button>
          <button className="calendar-today" onClick={() => setOffset(0)}>
            今天
          </button>
          <button className="icon-button" aria-label="下个月" onClick={() => setOffset(offset + 1)}>
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      <div className="calendar-grid">
        {['一', '二', '三', '四', '五', '六', '日'].map((d) => (
          <span className="weekday" key={d}>
            {d}
          </span>
        ))}
        {days.map((d) => {
          const key = dateKey(d);
          return (
            <div
              key={key}
              aria-current={key === dateKey(now) ? 'date' : undefined}
              className={`calendar-day ${d.getMonth() !== first.getMonth() ? 'outside' : ''} ${key === dateKey(now) ? 'today' : ''}`}
            >
              <span>{d.getDate()}</span>
              {marked.has(key) && <i aria-label="有任务或考试" />}
            </div>
          );
        })}
      </div>
      <div className="calendar-legend">
        <i /> 任务或考试日期
      </div>
    </section>
  );
}
