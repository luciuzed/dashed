import {
  Sun, Moon, Settings, X, Plus, Trash2, ChevronDown,
  ListChecks,
} from 'lucide-preact';

const icons = {
  sun: Sun,
  moon: Moon,
  settings: Settings,
  close: X,
  plus: Plus,
  trash: Trash2,
  chevron: ChevronDown,
  list: ListChecks,
};

export function Icon({ name, size = 17 }: { name: keyof typeof icons; size?: number }) {
  const Glyph = icons[name];
  return <Glyph aria-hidden="true" size={size} strokeWidth={1.75} />;
}
