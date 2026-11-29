import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { RequestError } from 'src/app/shared/services/data.service';
import { minimalAreaEffect } from 'src/app/shared/models/testing/fixtures';
import { AreaEffectTool } from './area-effect-tool';
import { Tool } from '../../toolbar/toolbar.component';
import { playerState, toolHostStub } from './testing/tool-host-stub';

describe('AreaEffectTool', () => {
  let host: ReturnType<typeof toolHostStub>;
  let tool: AreaEffectTool;

  beforeEach(() => {
    localStorage.removeItem('encounterplus.areaEffectShape')
    localStorage.setItem('userColor', '#12ab34')
    host = toolHostStub()
    tool = new AreaEffectTool(host)
  })

  describe('placing', () => {

    it('places a sphere from a snapped origin, sending only what a player may send', async () => {
      tool.begin({ x: 37, y: 12 }, true)
      expect(host.toolLayer.children.length).toBe(1)
      tool.move({ x: 150, y: 0 }, true)

      const ended = tool.end({ x: 245, y: 4 }, true)
      expect(host.sent.length).toBe(1)
      expect(host.sent[0].name).toBe(WSEventName.createAreaEffect)
      const data = host.sent[0].data
      expect(Object.keys(data).sort()).toEqual(['angle', 'color', 'id', 'length', 'radius', 'shape', 'x', 'y'])
      expect(data.shape).toBe(AreaEffectShape.sphere)
      expect(data.color).toBe('#12ab34')
      expect([data.x, data.y]).toEqual([25, 0])
      expect(data.radius).toBe(200)
      expect(data.length).toBe(200)
      // the draft stays until the app answers
      expect(host.toolLayer.children.length).toBe(1)

      host.answer(data)
      await ended
      expect(host.redraws).toEqual(['areaEffect'])
      expect(host.toolLayer.children.length).toBe(0)
      expect(host.errors).toEqual([])
    })

    it('places the shape last chosen, a line with its width', () => {
      ToolOptions.areaEffectShape = AreaEffectShape.line
      tool.begin({ x: 0, y: 0 }, true)
      tool.end({ x: 300, y: 0 }, true)
      expect(host.sent[0].data.shape).toBe(AreaEffectShape.line)
      expect(host.sent[0].data.width).toBe(50)
    })

    it("places in the signed-in player's colour", () => {
      host.state.playerColor = '#ff8800'
      tool.begin({ x: 0, y: 0 }, true)
      tool.end({ x: 200, y: 0 }, true)
      expect(host.sent[0].data.color).toBe('#ff8800')
    })

    it('places freely without snapping', () => {
      tool.begin({ x: 37, y: 12 }, false)
      tool.end({ x: 157, y: 12 }, false)
      expect([host.sent[0].data.x, host.sent[0].data.y]).toEqual([37, 12])
      expect(host.sent[0].data.radius).toBe(120)
    })

    it('drops a tap without asking, though the origin snapped away from it', async () => {
      tool.begin({ x: 37, y: 12 }, true)
      await tool.end({ x: 39, y: 12 }, true)
      expect(host.sent).toEqual([])
      expect(host.toolLayer.children.length).toBe(0)
    })

    it("shows the app's refusal and drops the draft", async () => {
      tool.begin({ x: 0, y: 0 }, true)
      const ended = tool.end({ x: 200, y: 0 }, true)
      host.refuse(new RequestError('The map is not interactive.', 'notAllowed'))
      await ended
      expect(host.errors.length).toBe(1)
      expect(host.errors[0]).toContain('The map is not interactive.')
      expect(host.redraws).toEqual([])
      expect(host.toolLayer.children.length).toBe(0)
      // still the tool, to try again
      expect(host.requestedTools).toEqual([])
    })

    it('hands over to the move tool once an effect is placed, as the app does', async () => {
      tool.begin({ x: 0, y: 0 }, true)
      const ended = tool.end({ x: 200, y: 0 }, true)
      expect(host.requestedTools).toEqual([])
      host.answer()
      await ended
      expect(host.requestedTools).toEqual([Tool.move])
      expect(tool.selectedId).toBeUndefined()
    })

    it('starts nothing new while the last effect waits for its answer', async () => {
      tool.begin({ x: 0, y: 0 }, true)
      const ended = tool.end({ x: 200, y: 0 }, true)
      tool.begin({ x: 50, y: 50 }, true)
      tool.cancel()
      expect(host.toolLayer.children.length).toBe(1)
      expect(tool.isDrawing).toBeFalse()

      host.answer()
      await ended
      expect(host.toolLayer.children.length).toBe(0)
    })
  })

  describe('changing', () => {
    const own = () => minimalAreaEffect({ id: 'mine', createdBy: 'p1', shape: AreaEffectShape.sphere, x: 100, y: 100, radius: 50, length: 50, angle: 0 })
    const locked = () => minimalAreaEffect({ id: 'locked', createdBy: 'p1', locked: true, x: 400, y: 100, radius: 50, length: 50, angle: 0 })

    beforeEach(() => {
      host = toolHostStub(playerState({ areaEffects: [own(), locked()] }))
      tool = new AreaEffectTool(host)
    })

    it('places a new effect over one the player placed, so effects can overlap', () => {
      tool.begin({ x: 90, y: 115 }, false)
      tool.end({ x: 190, y: 115 }, false)
      expect(host.sent[0].name).toBe(WSEventName.createAreaEffect)
      expect(tool.selectedId).toBeUndefined()
    })

    it('resizes the selected effect by its far end with the move tool, sending only what changed', async () => {
      tool.selectObject('mine')
      expect(tool.beginOnSelected({ x: 150, y: 100 })).toBeTrue()
      expect(host.shown).toEqual({ selectedId: 'mine', editingId: 'mine' })
      const ended = tool.end({ x: 200, y: 100 }, false)
      expect(host.sent).toEqual([{ name: WSEventName.updateAreaEffect, data: { id: 'mine', length: 100, radius: 100 } }])
      host.answer()
      await ended
      expect(host.shown).toEqual({ selectedId: 'mine', editingId: undefined })
      // a change keeps the move tool
      expect(host.requestedTools).toEqual([])
    })

    it('moves the selected effect by its body', () => {
      tool.selectObject('mine')
      tool.beginOnSelected({ x: 90, y: 115 })
      tool.end({ x: 190, y: 115 }, false)
      expect(host.sent[0].data).toEqual({ id: 'mine', x: 200 })
    })

    it('moves its point of origin to the snapped press', () => {
      tool.selectObject('mine')
      tool.beginOnSelected({ x: 100, y: 100 })
      tool.end({ x: 102, y: 196 }, true)
      expect(host.sent[0].data).toEqual({ id: 'mine', y: 200 })
    })

    it('never selects a locked effect', () => {
      tool.selectObject('locked')
      expect(tool.selectedId).toBeUndefined()
      expect(tool.objectAt({ x: 420, y: 100 })).toBeNull()
    })

    it('deletes the selected effect', async () => {
      tool.selectObject('mine')
      const deleted = tool.deleteSelected()
      expect(host.sent).toEqual([{ name: WSEventName.deleteAreaEffect, data: { id: 'mine' } }])
      host.answer()
      await deleted
      expect(host.state.map?.areaEffects.map(effect => effect.id)).toEqual(['locked'])
    })

    it('keeps the effect when the app refuses to delete it', async () => {
      tool.selectObject('mine')
      const deleted = tool.deleteSelected()
      host.refuse(new RequestError('The area effect is locked.', 'notAllowed'))
      await deleted
      expect(host.errors[0]).toContain('The area effect is locked.')
      expect(host.state.map?.areaEffects.length).toBe(2)
      expect(tool.selectedId).toBe('mine')
    })
  })
})
