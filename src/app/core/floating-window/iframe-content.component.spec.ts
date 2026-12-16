import type { Mock, MockInstance } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SafePipe } from 'safe-pipe';
import { FloatingWindowRef } from './floating-window-ref';
import { IframeContentComponent } from './iframe-content.component';
import { ReferenceLinks } from './reference-links';

const APP_ORIGIN = 'http://app.test';

describe('IframeContentComponent', () => {
  let fixture: ComponentFixture<IframeContentComponent>;
  let component: IframeContentComponent;
  let ref: FloatingWindowRef;
  let links: { appOrigin: () => string | null; open: Mock };
  /** What the frame's address reads as: an empty page, which is skipped, unless a test loads a page. */
  let address: string | null;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [IframeContentComponent],
      imports: [SafePipe],
      providers: [FloatingWindowRef, { provide: ReferenceLinks, useFactory: () => links }],
    }).compileComponents();

    links = { appOrigin: () => APP_ORIGIN, open: vi.fn() };

    address = 'about:blank';
    ref = TestBed.inject(FloatingWindowRef);
    fixture = TestBed.createComponent(IframeContentComponent);
    component = fixture.componentInstance;
    // the frame's own loads read as an empty page, so only the ones a test makes count
    vi.spyOn(component as any, 'frameAddress').mockImplementation(() => address);
    fixture.componentRef.setInput('url', 'about:blank#sheet');
    fixture.detectChanges();
  });

  /** A page the frame loaded: on another origin, where its address can't be read. */
  function load() {
    address = null;
    component.onLoad();
    address = 'about:blank';
  }

  it('tells its window when the page it opened with has loaded', () => {
    component.onLoad();
    expect(ref.contentLoaded()).toBe(false);
    load();
    expect(ref.contentLoaded()).toBe(true);
  });

  it('offers nothing for the page it opened with', () => {
    load();
    expect(ref.back()).toBeNull();
  });

  it('offers to go back once the page went elsewhere', () => {
    load();
    load();
    expect(ref.back()).toEqual(expect.any(Function));
  });

  it('skips the empty page a frame loads before its address', () => {
    component.onLoad();
    load();
    expect(ref.back()).toBeNull();
  });

  it('goes back to the address it opened with, and offers nothing once there', () => {
    load();
    load();
    const frame: HTMLIFrameElement = fixture.nativeElement.querySelector('iframe');
    frame.src = 'about:blank#elsewhere';

    ref.back()!();
    expect(frame.src).toBe('about:blank#sheet');
    expect(ref.back()).toBeNull();

    load();
    expect(ref.back()).toBeNull();
  });

  it('works without a window around it', () => {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ declarations: [IframeContentComponent], imports: [SafePipe], providers: [{ provide: ReferenceLinks, useValue: links }] });
    const bare = TestBed.createComponent(IframeContentComponent);
    bare.componentRef.setInput('url', 'about:blank');
    bare.detectChanges();
    expect(() => { bare.componentInstance.onLoad(); bare.componentInstance.onLoad(); }).not.toThrow();
  });
  describe('measuring the page in it', () => {
    /** Lays the frame's page out at a height, as a page on this page's origin, which can be measured. */
    function layOut(height: number) {
      const page = fixture.nativeElement.querySelector('iframe').contentDocument as Document;
      page.body.style.margin = '0';
      page.body.innerHTML = `<div style="height: ${height}px"></div>`;
    }

    const settle = () => new Promise(resolve => setTimeout(resolve, 0));

    /** Waits for the frame to load the address it opened with, which would replace a page laid out before. */
    beforeEach(async () => {
      const frame: HTMLIFrameElement = fixture.nativeElement.querySelector('iframe');
      for (let i = 0; i < 50 && !(frame.contentWindow?.location.href.endsWith('#sheet') && frame.contentDocument?.readyState == 'complete'); i++) {
        await settle();
      }
    });

    it('gives its window the height of the page it opened with, once its fonts loaded', async () => {
      layOut(250);
      load();
      await settle();
      expect(ref.contentHeight()).toBe(250);
    });

    it('measures nothing on the pages links take it to', async () => {
      layOut(250);
      load();
      await settle();
      layOut(400);
      load();
      await settle();
      expect(ref.contentHeight()).toBe(250);
    });
  });

  describe('as the host of the page in it', () => {
    let frameWindow: Window;
    let posted: MockInstance<Window['postMessage']>;

    beforeEach(() => {
      const frame: HTMLIFrameElement = fixture.nativeElement.querySelector('iframe');
      frameWindow = frame.contentWindow!;
      posted = vi.spyOn(frameWindow, 'postMessage').mockImplementation(() => {});
    });

    /** A message on the client's window, from the frame's page on the app's origin unless said otherwise. */
    function receive(data: unknown, { source = frameWindow as Window | null, origin = APP_ORIGIN } = {}) {
      window.dispatchEvent(new MessageEvent('message', { data, source, origin }));
    }

    const open = { type: 'encounterplus:open', version: 1, path: '/item/axe', title: 'Axe' };

    it('tells each page it loads that it is the host, on the app\'s origin only', () => {
      load();
      expect(posted).toHaveBeenCalledExactlyOnceWith({ type: 'encounterplus:host', version: 1, dice: true }, APP_ORIGIN);
      load();
      expect(posted).toHaveBeenCalledTimes(2);
    });

    it('tells nothing to the empty page a frame loads first, or while it knows no app', () => {
      component.onLoad();
      links.appOrigin = () => null;
      load();
      expect(posted).not.toHaveBeenCalled();
    });

    it('tells a page that says it loaded again', () => {
      receive({ type: 'encounterplus:ready', version: 1 });
      expect(posted).toHaveBeenCalledExactlyOnceWith({ type: 'encounterplus:host', version: 1, dice: true }, APP_ORIGIN);
    });

    it('opens the references its page asks for', () => {
      receive(open);
      expect(links.open).toHaveBeenCalledExactlyOnceWith({ path: '/item/axe', title: 'Axe' });
    });

    it('gives its window the height its page says it has, for the page it opened with only', () => {
      receive({ type: 'encounterplus:size', version: 1, height: 312 });
      expect(ref.contentHeight()).toBe(312);

      load();
      load();
      receive({ type: 'encounterplus:size', version: 1, height: 500 });
      expect(ref.contentHeight()).not.toBe(500);
    });

    it('takes nothing from another frame, another origin or anything that isn\'t its page\'s', () => {
      receive({ type: 'encounterplus:size', version: 1, height: 312 }, { source: window });
      receive({ type: 'encounterplus:size', version: 1, height: 312 }, { origin: 'http://elsewhere.test' });
      expect(ref.contentHeight()).toBeNull();
      receive(open, { source: window });
      receive(open, { source: null });
      receive(open, { origin: 'http://elsewhere.test' });
      receive({ type: 'encounterplus:ready', version: 1 }, { origin: 'http://elsewhere.test' });
      receive({ ...open, path: '//elsewhere.test/item/axe' });
      receive('encounterplus:open');
      expect(links.open).not.toHaveBeenCalled();
      expect(posted).not.toHaveBeenCalled();
    });
  });
});
