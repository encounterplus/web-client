import { diceHandoff, diceLanded } from './dice-handoff';

describe('diceHandoff', () => {
  const roll = { dice: [{ thrown: [{ die: 'd6', face: 3 }] }] };
  const message = (fields: Record<string, unknown>) => ({ type: 'encounterplus:dice', version: 1, id: 'r1', roll, messageId: 'm1', ...fields });

  it('reads the roll a page hands over, and the message it became', () => {
    expect(diceHandoff(message({}))).toEqual({ id: 'r1', roll, messageId: 'm1' });
    expect(diceHandoff(message({ messageId: undefined }))).toEqual({ id: 'r1', roll, messageId: undefined });
    expect(diceHandoff(message({ messageId: null }))?.messageId).toBeUndefined();
    expect(diceHandoff(message({ version: 2 }))?.id).toBe('r1');
  });

  it('takes only its own, well-formed messages', () => {
    for (const data of [null, [], 'encounterplus:dice', message({ type: 'encounterplus:open' }), message({ version: 0 }), message({ id: '' }), message({ id: 7 }),
      message({ id: 'x'.repeat(201) }), message({ roll: null }), message({ roll: { dice: 'd6' } }), message({ messageId: 9 })]) {
      expect(diceHandoff(data), JSON.stringify(data)).toBeNull();
    }
  });

  it('answers with the page\'s id once the dice have landed', () => {
    expect(diceLanded('r1', true, 1)).toEqual({ type: 'encounterplus:diceLanded', version: 1, id: 'r1', animated: true });
  });
});
