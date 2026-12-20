import { useEffect, type ReactNode } from 'react';
import { useApp } from './app/state';
import { IconHanger, IconLooks, IconMirror, IconPeople, IconToday } from './components/Icons';
import { navigate, useRoute, type Route } from './lib/router';
import { AddItems } from './screens/AddItems';
import { Closet } from './screens/Closet';
import { Dress } from './screens/Dress';
import { ItemEditor } from './screens/ItemEditor';
import { Lookbook } from './screens/Lookbook';
import { ModelGuide } from './screens/ModelGuide';
import { Onboarding } from './screens/Onboarding';
import { OutfitDetail } from './screens/OutfitDetail';
import { Outfits } from './screens/Outfits';
import { People } from './screens/People';
import { PersonDetail } from './screens/PersonDetail';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';

const TABS: { path: string; label: string; icon: ReactNode; match: (r: Route) => boolean }[] = [
  { path: '/', label: 'Today', icon: <IconToday />, match: (r) => r.path === '/' },
  { path: '/closet', label: 'Closet', icon: <IconHanger />, match: (r) => ['closet', 'item', 'add'].includes(r.segments[0] ?? '') },
  { path: '/dress', label: 'Dress', icon: <IconMirror />, match: (r) => r.segments[0] === 'dress' },
  { path: '/outfits', label: 'Outfits', icon: <IconLooks />, match: (r) => ['outfits', 'outfit', 'lookbook'].includes(r.segments[0] ?? '') },
  { path: '/people', label: 'People', icon: <IconPeople />, match: (r) => ['people', 'person', 'settings', 'guide'].includes(r.segments[0] ?? '') }
];

function screenFor(route: Route): ReactNode {
  const [a, b] = route.segments;
  switch (a) {
    case undefined:
      return <Today />;
    case 'closet':
      return <Closet />;
    case 'add':
      return <AddItems />;
    case 'item':
      return b ? <ItemEditor key={b} id={b} /> : <Closet />;
    case 'dress':
      return <Dress key={route.query.get('outfit') ?? 'new'} />;
    case 'outfits':
      return <Outfits />;
    case 'outfit':
      return b ? <OutfitDetail key={b} id={b} /> : <Outfits />;
    case 'lookbook':
      return <Lookbook />;
    case 'people':
      return <People />;
    case 'person':
      return b ? <PersonDetail key={b} id={b} /> : <People />;
    case 'settings':
      return <Settings />;
    case 'guide':
      return <ModelGuide />;
    default:
      return <Today />;
  }
}

export function App() {
  const route = useRoute();
  const { people } = useApp();

  // Unknown routes fall back to Today without leaving a broken history entry.
  useEffect(() => {
    const known = ['closet', 'add', 'item', 'dress', 'outfits', 'outfit', 'lookbook', 'people', 'person', 'settings', 'guide'];
    if (route.segments[0] && !known.includes(route.segments[0])) navigate('/', { replace: true });
  }, [route]);

  if (people === undefined) return <div className="min-h-[100dvh]" aria-busy="true" />;
  if (people.length === 0) return <Onboarding />;

  return (
    <div className="app-shell">
      <main>{screenFor(route)}</main>
      {route.segments[0] !== 'lookbook' && (
        <nav className="tabbar" aria-label="Main">
          <span className="tabbar-brand display mb-4 hidden text-center text-[15px] leading-tight">
            Personal
            <br />
            Closet
          </span>
          {TABS.map((t) => (
            <button key={t.path} type="button" className="tab" aria-current={t.match(route) ? 'page' : undefined} onClick={() => navigate(t.path)}>
              {t.icon}
              <span className="tab-label">{t.label}</span>
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
