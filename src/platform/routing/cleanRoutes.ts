import type { ReligionId } from '../types/religion';
import type { IslamicToolTab } from '../../components/IslamicTools/IslamicToolsContainer';

export type AppReligionView = ReligionId | 'home' | 'sacred-audio';

export interface ParsedAppRoute {
  religionView: AppReligionView;
  islamMainView: 'reader' | 'tools' | 'lab';
  islamToolTab: IslamicToolTab;
  openSearch: boolean;
  openLibrary: boolean;
  openCoverage: boolean;
  openStudio: boolean;
  openSpanishPilot: boolean;
  embed: boolean;
}

const TOOL_SLUG_TO_TAB: Record<string, IslamicToolTab> = {
  'prayer-times': 'prayer',
  qibla: 'qibla',
  hijri: 'calendar',
  hadith: 'hadith',
  'six-kalimas': 'kalimas',
  duas: 'duas',
  'asma-ul-husna': 'names',
  zakat: 'zakat',
};

export const TOOL_TAB_TO_SLUG: Record<IslamicToolTab, string> = {
  prayer: 'prayer-times',
  qibla: 'qibla',
  calendar: 'hijri',
  hadith: 'hadith',
  kalimas: 'six-kalimas',
  duas: 'duas',
  names: 'asma-ul-husna',
  zakat: 'zakat',
};

const RELIGIONS: ReligionId[] = [
  'islam',
  'hinduism',
  'christianity',
  'judaism',
  'sikhism',
  'buddhism',
  'jainism',
];

export function getAppBasePath(): string {
  if (
    typeof window !== 'undefined' &&
    window.location.pathname.startsWith('/jafri-islamic-resources')
  ) {
    return '/jafri-islamic-resources';
  }
  const rawBase =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.BASE_URL) || '/';
  return rawBase === '/' ? '' : rawBase.replace(/\/$/, '');
}

export function buildCleanPath(slug: string, preserveQuery = false): string {
  const base = getAppBasePath();
  const cleanSlug = slug.replace(/^\/+/, '');
  const path = cleanSlug ? `${base}/${cleanSlug}` : `${base || ''}/`;
  if (preserveQuery && typeof window !== 'undefined' && window.location.search) {
    const params = new URLSearchParams(window.location.search);
    // Keep embed=1 if active; drop legacy navigation query params when moving to clean path
    const next = new URLSearchParams();
    if (params.get('embed') === '1') next.set('embed', '1');
    const qs = next.toString();
    return qs ? `${path}?${qs}` : path;
  }
  return path;
}

export function pushCleanRoute(slug: string): void {
  if (typeof window === 'undefined' || !window.history?.pushState) return;
  const nextUrl = buildCleanPath(slug, true);
  if (window.location.pathname + window.location.search !== nextUrl) {
    window.history.pushState({ slug }, '', nextUrl);
  }
}

export function getCleanPathSegments(): string[] {
  if (typeof window === 'undefined') return [];
  const base = getAppBasePath();
  let pathname = window.location.pathname || '/';
  if (base && pathname.startsWith(base)) {
    pathname = pathname.slice(base.length);
  }
  return pathname
    .replace(/^\/+|\/+$/g, '')
    .split('/')
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));
}

export function getCleanRouteParam(key: string): string | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search || '');
  const fromQuery = params.get(key);
  if (fromQuery !== null) return fromQuery;

  const segs = getCleanPathSegments();
  if (segs.length < 2) return null;
  const root = segs[0].toLowerCase();
  const s1 = segs[1];
  const s2 = segs[2];
  const s3 = segs[3];

  if (root === 'quran') {
    if (s1.toLowerCase() === 'page' && s2 && /^\d+$/.test(s2)) {
      if (key === 'page') return s2;
      return null;
    }
    if (key === 'surah' && /^\d+$/.test(s1)) return s1;
    if (key === 'ayah' && s2 && /^\d+$/.test(s2)) return s2;
  }
  if (root === 'sacred-audio') {
    const isTrad = RELIGIONS.includes(s1.toLowerCase() as ReligionId) || s1.toLowerCase() === 'all';
    if (key === 'audioTradition') return isTrad ? s1.toLowerCase() : null;
    if (key === 'recordingId') return isTrad ? (s2 || null) : s1;
  }
  if (root === 'hadith') {
    if (key === 'hadithCollection') return s1;
    if (key === 'hadithNumber' && s2) return s2;
  }
  if (root === 'search' && key === 'q') {
    return segs.slice(1).join(' ');
  }
  if (root === 'hinduism') {
    if (key === 'collection') return s1;
    if (s1.toLowerCase() === 'gita') {
      if (key === 'chapter' && s2 && /^\d+$/.test(s2)) return s2;
      if (key === 'shloka' && s3 && /^\d+$/.test(s3)) return s3;
    } else {
      if (key === 'unit' && s2) return s2;
    }
  }
  if (root === 'buddhism') {
    if (key === 'sutta' || key === 'collection') return s1;
    if (key === 'segment' && s2) return s2;
  }
  if (root === 'jainism') {
    if (key === 'text' || key === 'collection') return s1;
    if (key === 'section' && s2) return s2;
  }
  if (root === 'sikhism') {
    if (key === 'ang') {
      if (s1.toLowerCase() === 'ang' && s2 && /^\d+$/.test(s2)) return s2;
      if (/^\d+$/.test(s1)) return s1;
    }
    if (key === 'verse' && s1.toLowerCase() === 'ang' && s3) return s3;
  }
  if (root === 'christianity' || root === 'judaism') {
    if (key === 'book') return s1;
    if (key === 'chapter' && s2 && /^\d+$/.test(s2)) return s2;
    if (key === 'verse' && s3 && /^\d+$/.test(s3)) return s3;
  }
  return null;
}

export function parseAppRoute(): ParsedAppRoute {
  const result: ParsedAppRoute = {
    religionView: 'home',
    islamMainView: 'reader',
    islamToolTab: 'prayer',
    openSearch: false,
    openLibrary: false,
    openCoverage: false,
    openStudio: false,
    openSpanishPilot: false,
    embed: false,
  };

  if (typeof window === 'undefined') return result;

  const params = new URLSearchParams(window.location.search || '');
  result.embed = params.get('embed') === '1';

  // Extract relative segments after BASE_URL
  const segs = getCleanPathSegments();
  const slug = (segs[0] || '').toLowerCase();

  // 1. Clean path route resolution
  if (slug) {
    if (slug === 'sacred-audio') {
      result.religionView = 'sacred-audio';
      return result;
    }
    if (slug === 'quran') {
      result.religionView = 'islam';
      result.islamMainView = 'reader';
      return result;
    }
    if (slug === 'islamic-tools') {
      result.religionView = 'islam';
      result.islamMainView = 'tools';
      return result;
    }
    if (slug === 'lab') {
      result.religionView = 'islam';
      result.islamMainView = 'lab';
      return result;
    }
    if (TOOL_SLUG_TO_TAB[slug]) {
      result.religionView = 'islam';
      result.islamMainView = 'tools';
      result.islamToolTab = TOOL_SLUG_TO_TAB[slug];
      return result;
    }
    if (RELIGIONS.includes(slug as ReligionId)) {
      result.religionView = slug as ReligionId;
      return result;
    }
    if (slug === 'search') {
      result.openSearch = true;
      return result;
    }
    if (slug === 'library') {
      result.openLibrary = true;
      return result;
    }
    if (slug === 'coverage') {
      result.openCoverage = true;
      return result;
    }
    if (slug === 'studio') {
      result.openStudio = true;
      return result;
    }
    if (slug === 'spanish-pilot') {
      result.openSpanishPilot = true;
      return result;
    }
  }

  // 2. Legacy query-parameter resolution (100% backwards compatible)
  const relParam = params.get('religion');
  const viewParam = params.get('view');
  if (relParam === 'sacred-audio' || viewParam === 'sacred-audio') {
    result.religionView = 'sacred-audio';
  } else if (relParam === 'home') {
    result.religionView = 'home';
  } else if (relParam && RELIGIONS.includes(relParam as ReligionId)) {
    result.religionView = relParam as ReligionId;
  } else if (params.get('surah') || params.get('page') || viewParam) {
    result.religionView = 'islam';
  }

  if (viewParam === 'tools' || viewParam === 'lab') {
    result.islamMainView = viewParam;
  }
  if (params.get('pilot')) result.openSpanishPilot = true;
  if (params.get('studio')) result.openStudio = true;

  return result;
}
