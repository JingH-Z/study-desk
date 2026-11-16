export interface Course {
  id: string;
  name: string;
  location: string;
  color: string;
  created_at: string;
}
export type TaskType = 'review' | 'homework' | 'exam_prep' | 'other';
export interface Task {
  pinned: boolean;
  id: string;
  course_id: string | null;
  title: string;
  type: TaskType;
  due_date: string | null;
  completed: boolean;
  created_at: string;
  completed_at: string | null;
}
export interface Exam {
  id: string;
  course_id: string;
  name: string;
  exam_date: string;
  notes: string;
}
export interface Snapshot {
  courses: Course[];
  tasks: Task[];
  exams: Exam[];
  entries: ScheduleEntry[];
  exceptions: ScheduleException[];
  database_path: string;
  backup_warning: string | null;
}
export interface TimeSlot {
  time_mode: 'period' | 'custom';
  period_number: number | null;
  selected_subperiods: number[];
  start_time: string | null;
  end_time: string | null;
}
export interface Segment {
  start_time: string;
  end_time: string;
}
export interface ScheduleEntry {
  archived?: boolean;
  id: string;
  course_id: string | null;
  title: string;
  location: string;
  notes: string;
  color: string;
  recurrence: 'weekly' | 'once';
  weekday: number | null;
  start_date: string | null;
  end_date: string | null;
  specific_date: string | null;
  created_at: string;
  slots: TimeSlot[];
}
export interface ScheduleException {
  location?: string | null;
  id: string;
  entry_id: string;
  date: string;
  exception_type: 'cancelled' | 'override';
  group_id: string;
  segments: Segment[];
}
export interface Occurrence {
  key: string;
  date: string;
  course_id: string | null;
  title: string;
  location: string;
  notes: string;
  color: string;
  start: number;
  end: number;
  entry_ids: string[];
  origin: 'weekly' | 'once' | 'override';
  merge_key: string;
}
export type ScheduleEditor = {
  value?: ScheduleEntry;
  courseId?: string;
  date?: string;
  slot?: TimeSlot;
};
export const taskLabels: Record<TaskType, string> = {
  review: '课后复习',
  homework: '作业',
  exam_prep: '考试准备',
  other: '其他',
};
export const weekdays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
export type Editor =
  | { kind: 'course'; value?: Course }
  | { kind: 'task'; courseId?: string; taskType?: TaskType; value?: Task }
  | { kind: 'exam'; courseId: string; value?: Exam };
