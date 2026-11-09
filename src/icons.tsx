import {
  Sun, Moon, Settings, X,
} from 'lucide-preact';

const icons = {
  sun: Sun,
  moon: Moon,
  settings: Settings,
  close: X,
};

export function Icon({ name, size = 17 }: { name: keyof typeof icons; size?: number }) {
  const Glyph = icons[name];
  return <Glyph aria-hidden="true" size={size} strokeWidth={1.75} />;
}
