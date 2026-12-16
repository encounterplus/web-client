import { DiceGroup } from 'src/app/shared/models/dice-roll';

/**
 * A roll a page in a floating window hands the client to throw, `encounterplus:dice`: the page
 * rolled through the app (the sheet SDK's `EP.roll`), and the client throws the roll's dice over
 * the whole window, rather than the page within its frame, then answers `encounterplus:diceLanded`.
 *
 * - `id` is the page's own, sent back with the answer.
 * - `roll` is the roll as the app answered it, its `dice` groups carrying the dice to draw.
 * - `messageId` is the message the roll became, held back from the log until the dice land.
 */
export interface DiceHandoff {
  id: string
  roll: { dice: DiceGroup[] }
  messageId?: string
}

/** The roll an `encounterplus:dice` message hands over, else `null`. */
export function diceHandoff(data: unknown): DiceHandoff | null {
  if (!isRecord(data) || data['type'] != 'encounterplus:dice' || typeof data['version'] != 'number' || data['version'] < 1) {
    return null
  }
  const id = data['id']
  const roll = data['roll']
  const messageId = data['messageId']
  if (typeof id != 'string' || id.length == 0 || id.length > 200 || !isRecord(roll) || !Array.isArray(roll['dice'])) {
    return null
  }
  if (messageId !== undefined && messageId !== null && (typeof messageId != 'string' || messageId.length > 200)) {
    return null
  }
  return { id, roll: { dice: roll['dice'] as DiceGroup[] }, messageId: typeof messageId == 'string' && messageId ? messageId : undefined }
}

/** The answer to a handed-over roll, once its dice have landed, or at once when none were thrown. */
export function diceLanded(id: string, animated: boolean, version: number) {
  return { type: 'encounterplus:diceLanded', version, id, animated }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value == 'object' && value !== null && !Array.isArray(value)
}
