import { MeasurementType } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { RequestError } from 'src/app/shared/services/data.service';
import { minimalMeasurement } from 'src/app/shared/models/testing/fixtures';
import { measurementDeleteButton } from '../models/hit-testing';
import { MeasureTool } from './measure-tool';
import { playerState, toolHostStub } from './testing/tool-host-stub';

describe('MeasureTool', () => {
  let host: ReturnType<typeof toolHostStub>;
  let tool: MeasureTool;

  beforeEach(() => {
    localStorage.removeItem('encounterplus.measurementType')
    localStorage.removeItem('encounterplus.keepMeasurements')
    localStorage.setItem('userColor', '#12ab34')
    host = toolHostStub()
    tool = new MeasureTool(host)
  })

  describe('placing', () => {

    it('draws a draft while dragging, then sends only what a player may send', async () => {
      ToolOptions.measurementType = MeasurementType.precise
      tool.begin({ x: 10.4, y: 20.6 }, false)
      expect(host.toolLayer.children.length).toBe(1)
      tool.move({ x: 200, y: 20 }, false)

      const ended = tool.end({ x: 300, y: 21 }, false)
      expect(host.sent.length).toBe(1)
      expect(host.sent[0].name).toBe(WSEventName.createMeasurement)
      const data = host.sent[0].data
      expect(Object.keys(data).sort()).toEqual(['color', 'data', 'id', 'type'])
      expect(data.type).toBe(MeasurementType.precise)
      expect(data.color).toBe('#12ab34')
      expect(data.data).toEqual([10, 21, 300, 21])
      // the draft stays until the app answers
      expect(host.toolLayer.children.length).toBe(1)

      host.answer(data)
      await ended
      expect(host.redraws).toEqual(['measurement'])
      expect(host.toolLayer.children.length).toBe(0)
      expect(host.errors).toEqual([])
    })

    it('snaps both ends to the grid when snapping', async () => {
      tool.begin({ x: 48, y: 4 }, true)
      const ended = tool.end({ x: 170, y: 30 }, true)
      expect(host.sent[0].data.data).toEqual([50, 0, 175, 25])
      host.answer()
      await ended
    })

    it('drops a drag whose ends snapped onto the same point', async () => {
      tool.begin({ x: 40, y: 0 }, true)
      await tool.end({ x: 60, y: 0 }, true)
      expect(host.sent).toEqual([])
      expect(host.toolLayer.children.length).toBe(0)
    })

    it("draws in the signed-in player's colour", () => {
      host.state.playerColor = '#ff8800'
      tool.begin({ x: 0, y: 0 }, false)
      tool.end({ x: 200, y: 0 }, false)
      expect(host.sent[0].data.color).toBe('#ff8800')
    })

    it('counts on the grid unless the user chose precise', () => {
      tool.begin({ x: 0, y: 0 }, false)
      tool.end({ x: 200, y: 0 }, false)
      expect(host.sent[0].data.type).toBe(MeasurementType.grid)
    })

    it('drops a tap without asking the app', async () => {
      tool.begin({ x: 100, y: 100 }, false)
      await tool.end({ x: 105, y: 100 }, false)
      expect(host.sent).toEqual([])
      expect(host.toolLayer.children.length).toBe(0)
    })

    it("shows the app's refusal and drops the draft", async () => {
      tool.begin({ x: 0, y: 0 }, false)
      const ended = tool.end({ x: 200, y: 0 }, false)
      host.refuse(new RequestError('The map is not interactive.', 'notAllowed'))
      await ended
      expect(host.errors.length).toBe(1)
      expect(host.errors[0]).toContain('The map is not interactive.')
      expect(host.redraws).toEqual([])
      expect(host.toolLayer.children.length).toBe(0)
    })

    it('starts nothing new while the last measurement waits for its answer', async () => {
      tool.begin({ x: 0, y: 0 }, false)
      const ended = tool.end({ x: 200, y: 0 }, false)
      tool.begin({ x: 50, y: 50 }, false)
      tool.cancel()
      expect(host.toolLayer.children.length).toBe(1)
      expect(tool.isDrawing).toBeFalse()

      host.answer()
      await ended
      expect(host.toolLayer.children.length).toBe(0)
    })

    it('draws a temporary measurement while dragging and drops it on release, when not keeping', async () => {
      ToolOptions.keepsMeasurements = false
      tool.begin({ x: 0, y: 0 }, false)
      tool.move({ x: 200, y: 0 }, false)
      expect(host.toolLayer.children.length).toBe(1)
      expect(tool.isDrawing).toBeTrue()

      await tool.end({ x: 300, y: 0 }, false)
      expect(host.sent).toEqual([])
      expect(host.redraws).toEqual([])
      expect(host.toolLayer.children.length).toBe(0)
      expect(host.errors).toEqual([])
      // nothing waits for an answer: the next drag starts at once
      tool.begin({ x: 0, y: 50 }, false)
      expect(tool.isDrawing).toBeTrue()
    })

    it('cancels a draft being drawn', () => {
      tool.begin({ x: 0, y: 0 }, false)
      tool.move({ x: 100, y: 0 }, false)
      tool.cancel()
      expect(host.toolLayer.children.length).toBe(0)
      expect(tool.isDrawing).toBeFalse()
    })
  })

  describe('changing', () => {
    const own = () => minimalMeasurement({ id: 'mine', createdBy: 'p1', data: [100, 100, 300, 100] })
    const others = () => minimalMeasurement({ id: 'theirs', createdBy: 'p2', data: [100, 200, 300, 200] })

    beforeEach(() => {
      host = toolHostStub(playerState({ measurements: [own(), others()] }))
      tool = new MeasureTool(host)
    })

    it('draws on from the last point of a measurement the player drew, without selecting it', async () => {
      tool.begin({ x: 300, y: 100 }, false)
      expect(host.shown).toEqual({ selectedId: undefined, editingId: 'mine' })
      tool.move({ x: 300, y: 150 }, false)
      const ended = tool.end({ x: 300, y: 200 }, false)
      expect(host.sent).toEqual([{ name: WSEventName.updateMeasurement, data: { id: 'mine', data: [100, 100, 300, 100, 300, 200] } }])

      host.answer()
      await ended
      expect(host.shown).toEqual({ selectedId: undefined, editingId: undefined })
      expect(tool.selectedId).toBeUndefined()
      expect(host.toolLayer.children.length).toBe(0)
    })

    it('draws on from the first point, adding a point before it', () => {
      tool.begin({ x: 100, y: 100 }, false)
      tool.end({ x: 0, y: 100 }, false)
      expect(host.sent[0].data).toEqual({ id: 'mine', data: [0, 100, 100, 100, 300, 100] })
    })

    it('adds nothing when the new point snaps onto the end', async () => {
      tool.begin({ x: 300, y: 100 }, true)
      await tool.end({ x: 312, y: 104 }, true)
      expect(host.sent).toEqual([])
    })

    it('grows a selected measurement too, rather than moving its end', () => {
      tool.selectObject('mine')
      tool.begin({ x: 300, y: 100 }, false)
      tool.end({ x: 400, y: 100 }, false)
      expect(host.sent[0].data).toEqual({ id: 'mine', data: [100, 100, 300, 100, 400, 100] })
    })

    it('draws a new measurement over its own line, selecting nothing', () => {
      tool.begin({ x: 200, y: 100 }, false)
      tool.end({ x: 200, y: 160 }, false)
      expect(host.sent[0].name).toBe(WSEventName.createMeasurement)
      expect(tool.selectedId).toBeUndefined()
    })

    it('selects nothing with a tap', async () => {
      tool.begin({ x: 200, y: 100 }, false)
      await tool.end({ x: 202, y: 100 }, false)
      expect(host.sent).toEqual([])
      expect(tool.selectedId).toBeUndefined()
    })

    it("draws a new measurement over someone else's", () => {
      tool.begin({ x: 200, y: 200 }, false)
      tool.end({ x: 250, y: 260 }, false)
      expect(host.sent[0].name).toBe(WSEventName.createMeasurement)
    })

    it('draws a new temporary measurement from the end of a kept one, leaving the kept one as it was', async () => {
      ToolOptions.keepsMeasurements = false
      tool.begin({ x: 300, y: 100 }, false)
      expect(host.shown).toEqual({ selectedId: undefined, editingId: undefined })
      await tool.end({ x: 300, y: 200 }, false)
      expect(host.sent).toEqual([])
      expect(host.state.map!.measurements.find(measurement => measurement.id == 'mine')!.data).toEqual([100, 100, 300, 100])
    })

    it('still changes a selected kept measurement with the move tool, when not keeping', () => {
      ToolOptions.keepsMeasurements = false
      tool.selectObject('mine')
      expect(tool.beginOnSelected({ x: 300, y: 100 })).toBeTrue()
      tool.end({ x: 300, y: 200 }, false)
      expect(host.sent[0].name).toBe(WSEventName.updateMeasurement)
    })

    it('stays the tool after a measurement', async () => {
      tool.begin({ x: 0, y: 300 }, false)
      const ended = tool.end({ x: 200, y: 300 }, false)
      host.answer()
      await ended
      expect(host.requestedTools).toEqual([])
    })

    describe('with the move tool', () => {

      it('finds the topmost measurement the player may change, for a tap to select', () => {
        expect(tool.objectAt({ x: 200, y: 100 })?.id).toBe('mine')
        expect(tool.objectAt({ x: 200, y: 200 })).toBeNull()
        tool.selectObject('mine')
        expect(tool.selectedId).toBe('mine')
        expect(host.shown).toEqual({ selectedId: 'mine', editingId: undefined })
      })

      it('takes a press only on the selected measurement, so anything else pans', () => {
        expect(tool.beginOnSelected({ x: 200, y: 100 })).toBeFalse()
        tool.selectObject('mine')
        expect(tool.beginOnSelected({ x: 200, y: 160 })).toBeFalse()
        expect(tool.isDrawing).toBeFalse()
      })

      it('drags the selected measurement, placing nothing new', () => {
        tool.selectObject('mine')
        expect(tool.beginOnSelected({ x: 300, y: 100 })).toBeTrue()
        tool.end({ x: 300, y: 150 }, false)
        expect(host.sent).toEqual([{ name: WSEventName.updateMeasurement, data: { id: 'mine', data: [100, 100, 300, 150] } }])
      })

      it('moves only the point dragged between the ends', () => {
        host.state.map!.measurements[0] = minimalMeasurement({ id: 'mine', createdBy: 'p1', data: [100, 100, 300, 100, 300, 300] })
        tool.selectObject('mine')
        expect(tool.beginOnSelected({ x: 300, y: 100 })).toBeTrue()
        tool.end({ x: 250, y: 150 }, false)
        expect(host.sent[0].data).toEqual({ id: 'mine', data: [100, 100, 250, 150, 300, 300] })
      })

      it('draws a new measurement from a point between the ends, inside the measure tool', () => {
        host.state.map!.measurements[0] = minimalMeasurement({ id: 'mine', createdBy: 'p1', data: [100, 100, 300, 100, 300, 300] })
        tool.begin({ x: 300, y: 100 }, false)
        tool.end({ x: 400, y: 100 }, false)
        expect(host.sent[0].name).toBe(WSEventName.createMeasurement)
      })

      it('moves the whole selected measurement by its line', () => {
        tool.selectObject('mine')
        tool.beginOnSelected({ x: 200, y: 100 })
        tool.end({ x: 220, y: 150 }, false)
        expect(host.sent[0].data).toEqual({ id: 'mine', data: [120, 150, 320, 150] })
      })

      it('deletes the selected measurement by its delete button', () => {
        tool.selectObject('mine')
        expect(tool.beginOnSelected(measurementDeleteButton(own(), host.zoom))).toBeTrue()
        expect(host.sent[0].name).toBe(WSEventName.deleteMeasurement)
      })

      it("never selects someone else's measurement", () => {
        tool.selectObject('theirs')
        expect(tool.selectedId).toBeUndefined()
        expect(tool.beginOnSelected({ x: 200, y: 200 })).toBeFalse()
      })
    })

    it('deselects', () => {
      tool.selectObject('mine')
      tool.deselect()
      expect(tool.selectedId).toBeUndefined()
      expect(host.shown).toEqual({ selectedId: undefined, editingId: undefined })
    })

    it('puts the measurement back when the app refuses the change', async () => {
      tool.selectObject('mine')
      tool.beginOnSelected({ x: 200, y: 100 })
      const ended = tool.end({ x: 200, y: 150 }, false)
      host.refuse(new RequestError('Nope.', 'notAllowed'))
      await ended
      expect(host.errors[0]).toContain("wasn't changed")
      expect(host.state.map?.measurements[0].data).toEqual([100, 100, 300, 100])
      expect(host.shown.editingId).toBeUndefined()
    })

    it('deletes the selected measurement', async () => {
      tool.selectObject('mine')
      const deleted = tool.deleteSelected()
      expect(host.sent).toEqual([{ name: WSEventName.deleteMeasurement, data: { id: 'mine' } }])
      host.answer()
      await deleted
      expect(host.state.map?.measurements.map(measurement => measurement.id)).toEqual(['theirs'])
      expect(tool.selectedId).toBeUndefined()
      expect(host.redraws).toEqual(['measurement'])
    })
  })
})
