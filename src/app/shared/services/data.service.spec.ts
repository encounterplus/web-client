import { TestBed } from '@angular/core/testing';

import { DataService, deepMerge, RequestError, socketRequest } from './data.service';
import { Subject } from 'rxjs';
import { WSEvent, WSEventName } from '../models/wsevent';
import { Game } from '../models/game';
import { minimalCombatant, minimalGame } from '../models/testing/fixtures';

describe('DataService', () => {
  let service: DataService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(DataService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('socket requests', () => {
    let events$: Subject<WSEvent>;
    let sent: WSEvent[];

    beforeEach(() => {
      events$ = new Subject<WSEvent>();
      sent = [];
      // the socket itself, so nothing connects
      service.events$ = events$;
      service.send = (event: WSEvent) => { sent.push(event); };
    });

    /** Answers the last request sent. */
    function answer(name: WSEventName, data: any) {
      events$.next({ name, data, responseId: sent[sent.length - 1].requestId });
    }

    it('sends a fresh request id each time and takes only the answer carrying it', async () => {
      const first = service.request(WSEventName.createMeasurement, { id: 'm1' });
      const second = service.request(WSEventName.createMeasurement, { id: 'm2' });
      expect(sent.length).toBe(2);
      expect(sent[0].requestId).toBeTruthy();
      expect(sent[0].requestId).not.toBe(sent[1].requestId);

      // a broadcast without a responseId, and the second answer, come first
      events$.next({ name: WSEventName.measurementsUpdated, data: [] });
      answer(WSEventName.measurementUpdated, { id: 'm2' });
      events$.next({ name: WSEventName.measurementUpdated, data: { id: 'm1' }, responseId: sent[0].requestId });

      expect((await first).data).toEqual({ id: 'm1' });
      expect((await second).data).toEqual({ id: 'm2' });
    });

    it('rejects when no answer comes in time', async () => {
      await expectAsync(socketRequest(service, WSEventName.deleteMeasurement, { id: 'm1' }, 10)).toBeRejected();
    });

    it('answers a change with the object the app answered with', async () => {
      const change = service.change(WSEventName.updateAreaEffect, { id: 'e1', x: 10 });
      expect(sent[0].name).toBe(WSEventName.updateAreaEffect);
      expect(sent[0].data).toEqual({ id: 'e1', x: 10 });
      answer(WSEventName.areaEffectUpdated, { id: 'e1', x: 10 });
      expect(await change).toEqual({ id: 'e1', x: 10 });
    });

    it("throws a refused change with the app's message and code", async () => {
      const change = service.change(WSEventName.deleteAreaEffect, { id: 'e1' });
      answer(WSEventName.requestFailed, { code: 'notAllowed', message: 'The area effect is locked.' });
      const error = await change.then(() => null, (error) => error);
      expect(error instanceof RequestError).toBeTrue();
      expect(error.message).toBe('The area effect is locked.');
      expect(error.code).toBe('notAllowed');
    });
  });

  describe('pageUrl', () => {
    beforeEach(() => {
      // the server the client is connected to, never a fixed address
      service.protocol = "http:";
      service.remoteHost = "192.168.1.42:8080";
    });

    it('builds the address from the connected server and the path', () => {
      expect(service.pageUrl("/monster/goblin")).toBe("http://192.168.1.42:8080/monster/goblin");
      expect(service.pageUrl("monster/goblin")).toBe("http://192.168.1.42:8080/monster/goblin");
    });

    it('passes the access token in the fragment to a page on another origin', () => {
      service.accessToken = "ept_alice";
      expect(service.pageUrl("/monster/goblin")).toBe("http://192.168.1.42:8080/monster/goblin#accessToken=ept_alice");
      expect(service.pageUrl("/sheet#tab=2")).toBe("http://192.168.1.42:8080/sheet#tab=2&accessToken=ept_alice");
    });

    it('leaves the token out for a page on its own origin, which finds it stored', () => {
      service.accessToken = "ept_alice";
      service.remoteHost = window.location.host;
      expect(service.pageUrl("/monster/goblin")).toBe(`http://${window.location.host}/monster/goblin`);
    });

    it('takes an absolute address as it is', () => {
      service.accessToken = "ept_alice";
      expect(service.pageUrl("https://example.com/sheet")).toBe("https://example.com/sheet");
    });
  });
});

describe('deepMerge', () => {

  it('returns the target untouched when there is no patch', () => {
    const target = minimalGame({ round: 2 });
    expect(deepMerge(target, null as unknown as Partial<Game>)).toBe(target);
    expect(deepMerge(target, undefined as unknown as Partial<Game>)).toBe(target);
  });

  it('merges the fields the patch carries and leaves the rest alone', () => {
    const merged = deepMerge(minimalGame({ round: 1, turn: 3 }), { round: 2 });
    expect(merged.round).toBe(2);
    expect(merged.turn).toBe(3);
    expect(merged.started).toBe(false);
  });

  it('does not mutate the target', () => {
    const target = minimalGame({ round: 1 });
    deepMerge(target, { round: 2 });
    expect(target.round).toBe(1);
  });

  it('replaces an array wholesale rather than merging it', () => {
    const merged = deepMerge(
      minimalGame({ combatants: [minimalCombatant({ id: "a" }), minimalCombatant({ id: "b" })] }),
      { combatants: [minimalCombatant({ id: "c" })] });
    expect(merged.combatants.map(combatant => combatant.id)).toEqual(["c"]);
  });

  it('merges nested objects one level down', () => {
    const merged = deepMerge(
      { outer: { kept: 1, replaced: 1 } },
      { outer: { replaced: 2 } } as Partial<{ outer: { kept: number, replaced: number } }>);
    expect(merged.outer).toEqual({ kept: 1, replaced: 2 });
  });

  it('builds a nested object the target does not have yet', () => {
    const merged = deepMerge<{ outer?: { value: number } }>({}, { outer: { value: 1 } });
    expect(merged.outer).toEqual({ value: 1 });
  });

  // the server clears an optional field by sending it as null, so null has to win over the
  // target's value rather than being skipped as "nothing to merge"
  it('lets an explicit null in the patch clear the field', () => {
    const merged = deepMerge(minimalGame({ combatantId: "a" }), { combatantId: null as unknown as string });
    expect(merged.combatantId).toBeNull();
  });

  it('replaces the whole value when the patch is not an object', () => {
    expect(deepMerge<any>({ a: 1 }, 5 as any)).toBe(5);
    expect(deepMerge<any>({ a: 1 }, [1, 2] as any)).toEqual([1, 2]);
  });
});
