import { TestBed } from '@angular/core/testing';
import { DataService } from 'src/app/shared/services/data.service';
import { FloatingWindowService } from './floating-window.service';
import { ReferenceLinks, contentHeightOf, isReadyMessage, referenceToOpen } from './reference-links';
import { STAT_BLOCK_SIZE, entityWindow, isPageReference, referenceWindow, windowReference, windowUrl } from './windows';

describe('referenceToOpen', () => {
  const message = (fields: Record<string, unknown>) => ({ type: 'encounterplus:open', version: 1, path: '/item/axe', title: 'Axe', ...fields });

  it('reads the path and title a page asks to open', () => {
    expect(referenceToOpen(message({}))).toEqual({ path: '/item/axe', title: 'Axe' });
    expect(referenceToOpen(message({ path: '/monster/goblin/mm?id=g1#actions' }))?.path).toBe('/monster/goblin/mm?id=g1#actions');
  });

  it('reads a later version as this one', () => {
    expect(referenceToOpen(message({ version: 2 }))?.path).toBe('/item/axe');
  });

  it('names a reference by its path when the page gives no title', () => {
    expect(referenceToOpen(message({ title: undefined }))?.title).toBe('/item/axe');
    expect(referenceToOpen(message({ title: '   ' }))?.title).toBe('/item/axe');
    expect(referenceToOpen(message({ title: ' Axe ' }))?.title).toBe('Axe');
    expect(referenceToOpen(message({ title: 'x'.repeat(300) }))?.title.length).toBe(200);
  });

  it('opens only paths on the app\'s server', () => {
    for (const path of ['//elsewhere.test/item/axe', '/\\elsewhere.test', 'http://elsewhere.test/item/axe', 'javascript:alert(1)', 'item/axe', '', '/item/\naxe', '/item\\axe', 42, null]) {
      expect(referenceToOpen(message({ path }))).withContext(String(path)).toBeNull();
    }
  });

  it('takes only its own messages', () => {
    for (const data of [null, 'encounterplus:open', [], { ...message({}), type: 'encounterplus:ready' }, message({ version: 0 }), message({ version: '1' })]) {
      expect(referenceToOpen(data)).withContext(JSON.stringify(data)).toBeNull();
    }
  });

  it('tells a page saying it loaded from anything else', () => {
    expect(isReadyMessage({ type: 'encounterplus:ready', version: 1 })).toBeTrue();
    expect(isReadyMessage({ type: 'encounterplus:open' })).toBeFalse();
    expect(isReadyMessage('encounterplus:ready')).toBeFalse();
    expect(isReadyMessage(null)).toBeFalse();
  });
});

describe('contentHeightOf', () => {
  it('reads the height a page says its content has', () => {
    expect(contentHeightOf({ type: 'encounterplus:size', version: 1, height: 312 })).toBe(312);
    expect(contentHeightOf({ type: 'encounterplus:size', version: 2, height: 312.5 })).toBe(312.5);
  });

  it('takes only a positive height, in its own message', () => {
    for (const height of [0, -1, NaN, Infinity, '312', null, undefined]) {
      expect(contentHeightOf({ type: 'encounterplus:size', version: 1, height })).withContext(String(height)).toBeNull();
    }
    expect(contentHeightOf({ type: 'encounterplus:size', height: 312 })).toBeNull();
    expect(contentHeightOf({ type: 'encounterplus:open', version: 1, height: 312 })).toBeNull();
    expect(contentHeightOf([312])).toBeNull();
  });
});

describe('windows that fit their content', () => {
  it('are entities\' and tables\', never pages\'', () => {
    expect(entityWindow('/monster/goblin', 'Goblin', 'http://app/monster/goblin').fitsContent).toBeTrue();
    expect(referenceWindow('/item/axe', 'Axe', 'http://app/item/axe').fitsContent).toBeTrue();
    expect(referenceWindow('/table/loot', 'Loot', 'http://app/table/loot').fitsContent).toBeTrue();
    expect(referenceWindow('/module/lmop/page/intro', 'Intro', 'http://app/x').fitsContent).toBeFalse();
    expect(referenceWindow('/page/intro', 'Intro', 'http://app/x').fitsContent).toBeFalse();
    expect(isPageReference('/pages/x')).toBeFalse();
  });
});

describe('ReferenceLinks', () => {
  let links: ReferenceLinks;
  let windows: FloatingWindowService;
  let data: { baseURL: string; pageUrl: (path: string) => string };

  beforeEach(() => {
    localStorage.removeItem('encounterplus.windows');
    data = { baseURL: 'http://app.test:8080', pageUrl: (path: string) => `http://app.test:8080${path}#accessToken=t` };
    TestBed.configureTestingModule({ providers: [{ provide: DataService, useFactory: () => data }] });
    links = TestBed.inject(ReferenceLinks);
    windows = TestBed.inject(FloatingWindowService);
  });

  it('knows the app\'s origin from where the client connects', () => {
    expect(links.appOrigin()).toBe('http://app.test:8080');
    data.baseURL = 'undefined//undefined';
    expect(links.appOrigin()).toBeNull();
  });

  it('opens a reference in a stat block\'s window of its own, at the page\'s address', () => {
    links.open({ path: '/item/axe', title: 'Axe' });
    const [opened] = windows.windows();
    expect(windowReference(opened)).toBe('/item/axe');
    expect(windowUrl(opened)).toBe('http://app.test:8080/item/axe#accessToken=t');
    expect(opened.title).toBe('Axe');
    expect(opened.size).toEqual(STAT_BLOCK_SIZE);
  });

  it('brings a reference that is open to the front rather than opening it again', () => {
    links.open({ path: '/item/axe', title: 'Axe' });
    links.open({ path: '/spell/light', title: 'Light' });
    links.open({ path: '/item/axe', title: 'Axe' });
    expect(windows.windows().length).toBe(2);
    expect(windows.front()).toBe('reference:/item/axe');
  });
});
