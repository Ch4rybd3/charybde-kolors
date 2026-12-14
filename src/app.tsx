import { useEffect } from 'preact/hooks';
import { Pipette, Library, FolderKanban, Printer, Menu, Palette } from 'lucide-preact';
import { nav, useRoute } from './router';
import { useStore, useToast } from './lib/store';
import { PickerScreen } from './screens/Picker';
import { MatchScreen } from './screens/Match';
import { LibraryScreen, PaintDetailScreen, SetDetailScreen } from './screens/Library';
import { AtelierScreen } from './screens/Atelier';
import { ProjectsScreen, ProjectDetailScreen } from './screens/Projects';
import { PrintScreen } from './screens/Print';
import { MoreScreen, ShoppingScreen, RecipesScreen, RecipeDetailScreen, HarmonyScreen, SettingsScreen, BackupScreen, AboutScreen } from './screens/More';

const TABS = [
  ['pick', Pipette, 'Pipette', ['pick', 'match']],
  ['atelier', Palette, 'Atelier', ['atelier']],
  ['lib', Library, 'Biblio', ['lib']],
  ['proj', FolderKanban, 'Projets', ['proj']],
  ['print', Printer, '3D', ['print']],
  ['more', Menu, 'Plus', ['more']],
] as const;

function Screen({ parts }: { parts: string[] }) {
  const [a, b] = parts;
  switch (a) {
    case 'match': return <MatchScreen />;
    case 'lib': return b === 'p' ? <PaintDetailScreen /> : b === 'set' ? <SetDetailScreen /> : <LibraryScreen />;
    case 'atelier': return <AtelierScreen />;
    case 'proj': return b ? <ProjectDetailScreen /> : <ProjectsScreen />;
    case 'print': return <PrintScreen />;
    case 'more':
      switch (b) {
        case 'shop': return <ShoppingScreen />;
        case 'recipes': return <RecipesScreen />;
        case 'recipe': return <RecipeDetailScreen />;
        case 'harmony': return <HarmonyScreen />;
        case 'settings': return <SettingsScreen />;
        case 'backup': return <BackupScreen />;
        case 'about': return <AboutScreen />;
        default: return <MoreScreen />;
      }
    default: return <PickerScreen />;
  }
}

export function App() {
  const { parts } = useRoute();
  const theme = useStore((s) => s.settings.theme);
  const msg = useToast();
  useEffect(() => { document.documentElement.dataset.theme = theme; }, [theme]);
  const root = parts[0] || 'pick';
  return (
    <div class="shell">
      <Screen key={parts.join('/')} parts={parts.length ? parts : ['pick']} />
      <nav class="bottomnav">
        {TABS.map(([to, I, label, roots]) => (
          <button key={to} class={(roots as readonly string[]).includes(root) ? 'active' : ''} onClick={() => nav(to)} aria-label={label}>
            <I size={22} strokeWidth={1.75} /><span>{label}</span>
          </button>
        ))}
      </nav>
      {msg ? <div class="toast" role="status">{msg}</div> : null}
    </div>
  );
}
