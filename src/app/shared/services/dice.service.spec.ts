import { TestBed } from '@angular/core/testing';
import { DataService } from './data.service';
import { DiceService, EPDice, GM_DICE_COLOR, diceOfMessage, showsOthers, shownDice } from './dice.service';
import { MessageType } from '../models/message';
import { RunMode } from '../models/app-state';
import { minimalMessage } from '../models/testing/fixtures';

const thrown = [{ die: 'd20', face: 17 }];

describe('diceOfMessage', () => {
  it('reads a roll\'s groups, as an object or as JSON', () => {
    const content = { formula: '1d20', result: 17, dice: [{ formula: '1d20', thrown }] };
    expect(diceOfMessage(minimalMessage({ type: MessageType.roll, content }))).toEqual({ dice: content.dice });
    expect(diceOfMessage(minimalMessage({ type: MessageType.roll, content: JSON.stringify(content) }))).toEqual({ dice: content.dice });
  });

  it('reads a table roll\'s dice', () => {
    const content = JSON.stringify({ thrown, details: [] });
    expect(diceOfMessage(minimalMessage({ type: MessageType.tableRoll, content }))).toEqual({ dice: [{ thrown }] });
  });

  it('throws nothing for chat, broken content, or a roll logged before dice were kept', () => {
    expect(diceOfMessage(minimalMessage({ type: MessageType.chat, content: 'hello' }))).toBeNull();
    expect(diceOfMessage(minimalMessage({ type: MessageType.roll, content: '{' }))).toBeNull();
    expect(diceOfMessage(minimalMessage({ type: MessageType.roll, content: { formula: '1d20', result: 3 } }))).toBeNull();
    expect(diceOfMessage(minimalMessage({ type: MessageType.roll, content: { dice: [{ formula: '1d7' }] } }))).toBeNull();
  });
});

describe('shownDice', () => {
  it('shows a browser its own dice, and a TV the GM\'s too, until set otherwise', () => {
    expect(shownDice(null, RunMode.normal)).toBe('mine');
    expect(shownDice(null, RunMode.tv)).toBe('gm');
    expect(shownDice('everyone', RunMode.normal)).toBe('everyone');
    expect(shownDice('none', RunMode.tv)).toBe('none');
    expect(shownDice('bogus', RunMode.normal)).toBe('mine');
  });

  it('shows the GM\'s rolls, which have no sender, or everyone\'s', () => {
    const gm = minimalMessage({ source: undefined });
    const player = minimalMessage({ source: 'Alice' });
    expect(showsOthers('gm', gm)).toBe(true);
    expect(showsOthers('gm', player)).toBe(false);
    expect(showsOthers('everyone', player)).toBe(true);
    expect(showsOthers('mine', gm)).toBe(false);
    expect(showsOthers('none', gm)).toBe(false);
  });
});

describe('DiceService', () => {
  let service: DiceService;
  let played: Array<{ roll: unknown, look: any }>;
  let land: () => void;

  beforeEach(() => {
    localStorage.removeItem('showDice');
    localStorage.removeItem('diceMaterial');
    played = [];
    land = () => {};
    const renderer: EPDice = {
      version: 1,
      materials: ['solid'],
      clear: vi.fn(),
      play: (roll, look) => {
        played.push({ roll, look });
        return new Promise(resolve => { land = () => resolve({ animated: true }); });
      },
    };
    (window as any).EPDice = renderer;
    TestBed.configureTestingModule({ providers: [{ provide: DataService, useValue: { baseURL: 'http://localhost' } }] });
    service = TestBed.inject(DiceService);
  });

  afterEach(() => {
    delete (window as any).EPDice;
    localStorage.removeItem('showDice');
    localStorage.removeItem('diceMaterial');
  });

  const roll = { dice: [{ thrown }] };
  const settle = () => new Promise(resolve => setTimeout(resolve));

  it('holds its own roll\'s message back until the dice land', async () => {
    const released: string[] = [];
    service.released.subscribe(message => released.push(message.id));

    const throwing = service.throwOwn(roll, 'm1', '#ff0000', RunMode.normal);
    expect(service.takes(minimalMessage({ id: 'm1' }))).toBe(true);
    expect(service.takes(minimalMessage({ id: 'm2' }))).toBe(false);
    await settle();
    expect(played.length).toBe(1);
    expect(played[0].look).toEqual({ material: 'solid', color: '#ff0000', own: true });
    expect(released).toEqual([]);

    land();
    expect(await throwing).toBe(true);
    expect(released).toEqual(['m1']);
  });

  it('hands nothing back when its message reached the log before it was held', async () => {
    const released: string[] = [];
    service.released.subscribe(message => released.push(message.id));
    const throwing = service.throwOwn(roll, 'm1', '#ff0000', RunMode.normal);
    await settle();
    land();
    await throwing;
    // the message never arrived while held: nothing to hand back
    expect(released).toEqual([]);
  });

  it('throws no dice at all when set to none', async () => {
    service.setShown('none');
    expect(await service.throwOwn(roll, 'm1', '#ff0000', RunMode.normal)).toBe(false);
    expect(service.takes(minimalMessage({ id: 'm1' }))).toBe(false);
    expect(played).toEqual([]);
  });

  it('throws others\' rolls as set, the GM\'s solid in their colour', async () => {
    const message = (id: string, source?: string) => minimalMessage({ id, source, type: MessageType.roll, content: { dice: roll.dice }, color: source ? '#00ff00' : undefined });
    service.throwOthers(message('m1', 'Alice'), RunMode.normal);
    await settle();
    expect(played).toEqual([]);

    service.setShown('gm');
    service.material = 'marble';
    service.throwOthers(message('m2', 'Alice'), RunMode.normal);
    service.throwOthers(message('m3'), RunMode.normal);
    await settle();
    expect(played.map(entry => entry.look)).toEqual([{ material: 'solid', color: GM_DICE_COLOR, own: false }]);

    service.setShown('everyone');
    service.throwOthers(message('m4', 'Alice'), RunMode.normal);
    await settle();
    expect(played[1].look).toEqual({ material: 'marble', color: '#00ff00', own: false });
  });

  it('never throws the same roll twice', async () => {
    service.setShown('everyone');
    const message = minimalMessage({ id: 'm1', source: 'Alice', type: MessageType.roll, content: { dice: roll.dice } });
    service.throwOthers(message, RunMode.normal);
    await settle();
    // the sheet that rolled hands the same roll over afterwards
    expect(await service.throwOwn(roll, 'm1', '#ff0000', RunMode.normal)).toBe(false);
    service.throwOthers(message, RunMode.normal);
    await settle();
    expect(played.length).toBe(1);
  });

  it('keeps a known material, else the default', () => {
    expect(service.material).toBe('solid');
    service.material = 'galaxy';
    expect(service.material).toBe('galaxy');
    localStorage.setItem('diceMaterial', 'cheese');
    expect(service.material).toBe('solid');
  });
});
