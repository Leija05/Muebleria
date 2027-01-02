import { useTheme } from './useTheme';
import type { Theme } from './ThemeContext';
import { Sun, Moon, Monitor } from 'lucide-react';
import { Dropdown, type DropdownItem } from '@components/ui/Dropdown';
import { Button } from '@components/ui/Button';

interface DropdownTriggerProps {
  isOpen: boolean;
  ref: React.RefObject<HTMLButtonElement>;
  onClick: () => void;
}

const THEME_LABELS: Record<Theme, string> = {
  light: 'Claro',
  dark: 'Oscuro',
  system: 'Sistema',
};

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();

  const items: DropdownItem[] = [
    { label: 'Claro', value: 'light', icon: <Sun className="h-4 w-4" /> },
    { label: 'Oscuro', value: 'dark', icon: <Moon className="h-4 w-4" /> },
    { label: 'Sistema', value: 'system', icon: <Monitor className="h-4 w-4" /> },
  ];

  const CurrentIcon = theme === 'light' ? Sun : theme === 'dark' ? Moon : Monitor;

  return (
    <Dropdown
      trigger={({ isOpen, ref, onClick }: DropdownTriggerProps) => (
        <Button
          ref={ref}
          onClick={onClick}
          type="button"
          variant="ghost"
          size="sm"
          aria-label={`Tema actual: ${THEME_LABELS[theme]}. Click para cambiar.`}
          aria-expanded={isOpen}
          aria-haspopup="listbox"
        >
          <CurrentIcon className="h-4 w-4" aria-hidden="true" />
          <span className="hidden sm:inline text-xs font-medium">{THEME_LABELS[theme]}</span>
        </Button>
      )}
      items={items}
      onSelect={(value) => setTheme(value as Theme)}
      align="right"
    />
  );
}

export function ThemeToggleSimple() {
  const { theme, setTheme } = useTheme();

  const toggleTheme = () => {
    const themes: Theme[] = ['light', 'dark', 'system'];
    const currentIndex = themes.indexOf(theme);
    const nextIndex = (currentIndex + 1) % themes.length;
    setTheme(themes[nextIndex]!);
  };

  const icon = theme === 'light' ? <Sun className="h-4 w-4" /> : theme === 'dark' ? <Moon className="h-4 w-4" /> : <Monitor className="h-4 w-4" />;

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      onClick={toggleTheme}
      aria-label={`Tema actual: ${THEME_LABELS[theme]}. Click para cambiar.`}
      title={`Tema: ${THEME_LABELS[theme]}`}
    >
      {icon}
    </Button>
  );
}
