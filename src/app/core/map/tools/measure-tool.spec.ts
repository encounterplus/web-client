import * as PIXI from 'pixi.js';
import { MeasurementType } from 'src/app/shared/models/measurement';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { RequestError } from 'src/app/shared/services/data.service';
import { SquareGrid } from '../models/square-grid';
import { MeasureTool } from './measure-tool';
import { MapToolHost } from './map-tool';

/** A host whose answers the test decides: `answer` settles the pending change. */
function hostStub() {
  let settle: { resolve: (value: any) => void, reject: (error: any) => void } | undefined
  const host = {
    toolLayer: new PIXI.Container(),
    grid: Object.assign(new SquareGrid(), { size: 50, scale: 5, units: 'ft' }),
    sent: [] as { name: WSEventName, data: any }[],
    errors: [] as string[],
    redraws: 0,
    change(name: WSEventName, data: any) {
      host.sent.push({ name, data })
      return new Promise((resolve, reject) => { settle = { resolve, reject } })
    },
    async redrawMeasurements() { host.redraws += 1 },
    async redrawAreaEffects() { },
    showError(message: string) { host.errors.push(message) },
    answer(value: any) { settle?.resolve(value) },
    refuse(error: Error) { settle?.reject(error) },
  }
  return host satisfies MapToolHost
}

describe('MeasureTool', () => {
  let host: ReturnType<typeof hostStub>;
  let tool: MeasureTool;

  beforeEach(() => {
    localStorage.removeItem('encounterplus.measurementType')
    localStorage.setItem('userColor', '#12ab34')
    host = hostStub()
    tool = new MeasureTool(host)
  })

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
    expect(host.redraws).toBe(1)
    expect(host.toolLayer.children.length).toBe(0)
    expect(host.errors).toEqual([])
  })

  it('snaps both ends to the grid when snapping', async () => {
    tool.begin({ x: 48, y: 4 }, true)
    const ended = tool.end({ x: 170, y: 30 }, true)
    expect(host.sent[0].data.data).toEqual([50, 0, 175, 25])
    host.answer({})
    await ended
  })

  it('drops a drag whose ends snapped onto the same point', async () => {
    tool.begin({ x: 40, y: 0 }, true)
    await tool.end({ x: 60, y: 0 }, true)
    expect(host.sent).toEqual([])
    expect(host.toolLayer.children.length).toBe(0)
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
    expect(host.redraws).toBe(0)
    expect(host.toolLayer.children.length).toBe(0)
  })

  it('starts nothing new while the last measurement waits for its answer', async () => {
    tool.begin({ x: 0, y: 0 }, false)
    const ended = tool.end({ x: 200, y: 0 }, false)
    tool.begin({ x: 50, y: 50 }, false)
    tool.cancel()
    expect(host.toolLayer.children.length).toBe(1)
    expect(tool.isDrawing).toBeFalse()

    host.answer({})
    await ended
    expect(host.toolLayer.children.length).toBe(0)
  })

  it('cancels a draft being drawn', () => {
    tool.begin({ x: 0, y: 0 }, false)
    tool.move({ x: 100, y: 0 }, false)
    tool.cancel()
    expect(host.toolLayer.children.length).toBe(0)
    expect(tool.isDrawing).toBeFalse()
  })
})
