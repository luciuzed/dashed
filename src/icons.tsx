import {
  Sun, Moon, Move, Settings, X, Check, Plus,
  Pencil, Trash2, ChevronDown, ChevronLeft, ChevronRight, CalendarDays, ListChecks,
  Search, Activity, Timer, RotateCcw, FileText,
} from 'lucide-preact';

const icons = {
  sun: Sun,
  moon: Moon,
  move: Move,
  settings: Settings,
  close: X,
  check: Check,
  plus: Plus,
  edit: Pencil,
  trash: Trash2,
  chevron: ChevronDown,
  left: ChevronLeft,
  right: ChevronRight,
  calendar: CalendarDays,
  list: ListChecks,
  search: Search,
  timer: Timer,
  reset: RotateCcw,
  file: FileText,
  pulse: Activity,
};

export function Icon({ name, size = 17 }: { name: keyof typeof icons; size?: number }) {
  const Glyph = icons[name];
  return <Glyph aria-hidden="true" size={size} strokeWidth={1.75} />;
}
