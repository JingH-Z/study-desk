import { useEffect, useState } from 'react';
import {
  BookOpen,
  LayoutDashboard,
  Monitor,
  Moon,
  Sun,
  X,
  RefreshCw,
  Database,
  AlertTriangle,
  CalendarDays,
  Settings,
  ListTodo,
} from 'lucide-react';
import { useAppearance } from './hooks/useAppearance';
import { AppearanceBackground } from './components/AppearanceBackground';
import { AppearancePage } from './pages/Appearance';
import type { Theme } from './lib/appearance';
import { useStudy } from './hooks/useStudy';
import { useClock } from './hooks/useClock';
import { Dashboard } from './pages/Dashboard';
import { Courses, type DeleteTarget } from './pages/Courses';
import { Timetable } from './pages/Timetable';
import { Tasks } from './pages/Tasks';
import { CourseEditor } from './features/CourseEditor';
import { EditorModal } from './features/Editor';
import { Modal } from './components/Modal';
import type { Editor, Task } from './types';
export default function App() {
  const appearance = useAppearance();
  const study = useStudy(),
    now = useClock();
  const [page, setPage] = useState<'dashboard' | 'courses' | 'tasks' | 'timetable' | 'appearance'>(
    'dashboard',
  );
  const [timetableDate, setTimetableDate] = useState<string>();
  const [editor, setEditor] = useState<Editor | null>(null);
  const [deleting, setDeleting] = useState<DeleteTarget | null>(null);
  const [storage, setStorage] = useState(false);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  const [theme, setTheme] = useState<Theme>(() => {
    try {
      const t = localStorage.getItem('study-desk-theme');
      return t === 'light' || t === 'dark' ? t : 'system';
    } catch {
      return 'system';
    }
  });
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    function update() {
      document.documentElement.dataset.theme =
        theme === 'system' ? (media.matches ? 'dark' : 'light') : theme;
    }
    update();
    media.addEventListener('change', update);
    try {
      localStorage.setItem('study-desk-theme', theme);
    } catch {
      /* Theme preference is optional. */
    }
    return () => media.removeEventListener('change', update);
  }, [theme]);
  const pin = (task: Task) => {
    void study.mutate('set_task_pinned', { id: task.id, pinned: !task.pinned });
  };
  const complete = (task: Task) => {
    void study.mutate('complete_task', { id: task.id, completed: !task.completed });
  };
  return (
    <div className="app-shell">
      <AppearanceBackground settings={appearance.settings} />
      <aside className="sidebar">
        <div className="brand">
          <span className="brand-icon">
            <BookOpen size={22} />
          </span>
          <div>
            <strong>Study Desk</strong>
            <span>留一点时间，给成长。</span>
          </div>
        </div>
        <div className="nav-caption">工作空间</div>
        <nav aria-label="主导航">
          <button
            aria-current={page === 'dashboard' ? 'page' : undefined}
            className={page === 'dashboard' ? 'active' : ''}
            onClick={() => setPage('dashboard')}
          >
            <LayoutDashboard size={18} /> 学习概览
          </button>
          <button
            aria-current={page === 'tasks' ? 'page' : undefined}
            className={page === 'tasks' ? 'active' : ''}
            onClick={() => setPage('tasks')}
          >
            <ListTodo size={18} /> 任务清单
            {study.data && (
              <span className="nav-count">
                {study.data.tasks.filter((task) => !task.completed).length}
              </span>
            )}
          </button>
          <button
            aria-current={page === 'courses' ? 'page' : undefined}
            className={page === 'courses' ? 'active' : ''}
            onClick={() => setPage('courses')}
          >
            <BookOpen size={18} /> 我的课程
            {study.data && <span className="nav-count">{study.data.courses.length}</span>}
          </button>
          <button
            aria-current={page === 'timetable' ? 'page' : undefined}
            className={page === 'timetable' ? 'active' : ''}
            onClick={() => {
              setTimetableDate(undefined);
              setPage('timetable');
            }}
          >
            <CalendarDays size={18} /> 课表
          </button>
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-quote">
            每一点积累，
            <br />
            都有自己的意义。
          </div>
          <button
            className={`settings-button ${page === 'appearance' ? 'active' : ''}`}
            aria-current={page === 'appearance' ? 'page' : undefined}
            onClick={() => setPage('appearance')}
          >
            <Settings size={16} />
            设置 / 外观
          </button>
          <button className="storage-button" onClick={() => setStorage(true)}>
            <Database size={15} /> 数据保存在本机
            <span className="status-dot" />
          </button>
          <div className="theme-switch" role="group" aria-label="主题">
            {(
              [
                { key: 'light', Icon: Sun, label: '浅色' },
                { key: 'dark', Icon: Moon, label: '深色' },
                { key: 'system', Icon: Monitor, label: '跟随系统' },
              ] as const
            ).map(({ key, Icon, label }) => (
              <button
                key={key}
                title={label}
                aria-label={label}
                aria-pressed={theme === key}
                className={theme === key ? 'selected' : ''}
                onClick={() => setTheme(key)}
              >
                <Icon size={16} />
              </button>
            ))}
          </div>
          <span className="version">STUDY DESK / 0.5.0</span>
        </div>
      </aside>
      <main className={page === 'timetable' ? 'timetable-main' : undefined}>
        {study.error && (
          <div className="error-banner" role="alert">
            <AlertTriangle size={18} />
            <span>{study.error}</span>
            <button className="text-button" onClick={() => void study.reload()}>
              <RefreshCw size={14} /> 重新加载
            </button>
            <button className="icon-button" aria-label="关闭错误提示" onClick={study.clearError}>
              <X size={16} />
            </button>
          </div>
        )}
        {study.data?.backup_warning && (
          <div className="error-banner" role="status">
            自动备份未完成：{study.data.backup_warning}。当前数据库仍可使用。
          </div>
        )}
        {page === 'appearance' ? (
          <AppearancePage appearance={appearance} theme={theme} onTheme={setTheme} />
        ) : study.data ? (
          page === 'dashboard' ? (
            <Dashboard
              data={study.data}
              now={now}
              busy={study.busy}
              onComplete={complete}
              onPin={pin}
              onTasks={() => setPage('tasks')}
              onTimetable={() => setPage('timetable')}
            />
          ) : page === 'courses' ? (
            <Courses
              data={study.data}
              now={now}
              busy={study.busy}
              onEdit={setEditor}
              onDelete={setDeleting}
              onComplete={complete}
              onPin={pin}
              onSchedule={(id) => {
                setEditor({ kind: 'course', value: study.data?.courses.find((c) => c.id === id) });
              }}
            />
          ) : page === 'tasks' ? (
            <Tasks
              data={study.data}
              now={now}
              busy={study.busy}
              onEdit={setEditor}
              onDelete={setDeleting}
              onComplete={complete}
              onPin={pin}
            />
          ) : (
            <Timetable
              data={study.data}
              now={now}
              busy={study.busy}
              error={study.error}
              onSave={study.mutate}
              initialDate={timetableDate}
              onEditCourse={(id) => {
                setPage('courses');
                setEditor({ kind: 'course', value: study.data?.courses.find((c) => c.id === id) });
              }}
            />
          )
        ) : (
          <div className="empty-state loading-state">
            <BookOpen size={36} />
            <h1>{study.loading ? '正在打开你的学习桌…' : '学习桌暂时无法打开'}</h1>
            <p>
              {study.loading
                ? '正在读取本地数据库。'
                : '请查看错误提示，修复后重新加载；如果数据库初始化失败，请重新启动应用。'}
            </p>
            {!study.loading && (
              <button className="button secondary" onClick={() => void study.reload()}>
                重新加载
              </button>
            )}
          </div>
        )}
        <footer className="page-footer">
          <span>专注当下，慢慢来。</span>
          <span>Study Desk · 你的本地学习空间</span>
        </footer>
      </main>
      {editor?.kind === 'course' && study.data && (
        <CourseEditor
          course={editor.value}
          data={study.data}
          busy={study.busy}
          error={study.error}
          onClose={() => {
            setEditor(null);
            study.clearError();
          }}
          onSave={study.mutate}
          onCreated={(day) => {
            setTimetableDate(day);
            setPage('timetable');
          }}
        />
      )}
      {editor && editor.kind !== 'course' && (
        <EditorModal
          editor={editor}
          busy={study.busy}
          serverError={study.error}
          onClose={() => {
            setEditor(null);
            study.clearError();
          }}
          onSave={study.mutate}
        />
      )}
      {deleting && (
        <Modal
          title={`删除${deleting.kind === 'course' ? '课程' : deleting.kind === 'task' ? '任务' : '考试'}`}
          busy={study.busy}
          onClose={() => setDeleting(null)}
        >
          <div className="form-content">
            <p>确定删除「{deleting.name}」吗？</p>
            <p className="hint">
              {deleting.kind === 'course' ? '这会同时删除该课程的所有上课时间、任务和考试。' : ''}
              此操作无法撤销。
            </p>
            {study.error && (
              <p className="form-error" role="alert">
                {study.error}
              </p>
            )}
          </div>
          <div className="modal-footer">
            <button
              className="button secondary"
              disabled={study.busy}
              onClick={() => setDeleting(null)}
            >
              取消
            </button>
            <button
              className="button danger"
              disabled={study.busy}
              onClick={async () => {
                if (await study.mutate('delete_item', { kind: deleting.kind, id: deleting.id }))
                  setDeleting(null);
              }}
            >
              {study.busy ? '删除中…' : '确认删除'}
            </button>
          </div>
        </Modal>
      )}
      {storage && (
        <Modal title="本地数据与备份" onClose={() => setStorage(false)}>
          <div className="form-content storage-info">
            <p>课程、任务和考试保存在 SQLite 中，关闭应用或更新程序后会继续保留。</p>
            <h3>数据库</h3>
            <code>{study.data?.database_path ?? '数据库尚未连接'}</code>
            <h3>自动备份</h3>
            <p>
              已有数据库会在启动时每天备份一次，保留最近 7 份。备份位于数据库旁的 backups 文件夹。
            </p>
            <p className="hint">
              如需迁移设备：关闭应用后复制整个数据文件夹。在新设备第一次启动后关闭应用，再替换同名数据文件夹。不要在应用运行时直接替换数据库。
            </p>
          </div>
          <div className="modal-footer">
            <button className="button primary" onClick={() => setStorage(false)}>
              知道了
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
