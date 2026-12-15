import {
  Activity, CalendarDays, Check, ChevronDown, ChevronLeft, ChevronRight, FileText, ListChecks, Moon, Move, Music, Pause, Pencil, Play, Plus,
  RotateCcw, Search, Settings, SkipBack, SkipForward, Sun, Timer, Trash2, X,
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
  play: Play,
  pause: Pause,
  previous: SkipBack,
  next: SkipForward,
  music: Music,
  calendar: CalendarDays,
  list: ListChecks,
  search: Search,
  timer: Timer,
  reset: RotateCcw,
  pulse: Activity,
  file: FileText,
};

const filled = new Set<keyof typeof icons>(['play', 'pause', 'previous', 'next']);

export function Icon({ name, size = 17 }: { name: keyof typeof icons; size?: number }) {
  const Glyph = icons[name];
  return <Glyph aria-hidden="true" size={size} strokeWidth={1.75} fill={filled.has(name) ? 'currentColor' : 'none'} />;
}
