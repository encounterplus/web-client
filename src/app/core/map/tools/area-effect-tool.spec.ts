import * as PIXI from 'pixi.js';
import { AreaEffectShape } from 'src/app/shared/models/area-effect';
import { ToolOptions } from 'src/app/shared/models/tool-options';
import { WSEventName } from 'src/app/shared/models/wsevent';
import { RequestError } from 'src/app/shared/services/data.service';
import { SquareGrid } from '../models/square-grid';
import { AreaEffectTool } from './area-effect-tool';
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
    async redrawMeasurements() { },
    async redrawAreaEffects() { host.redraws += 1 },
    showError(message: string) { host.errors.push(message) },
    answer(value: any) { settle?.resolve(value) },
    refuse(error: Error) { settle?.reject(error) },
  }
  return host satisfies MapToolHost
}

describe('AreaEffectTool', () => {
  let host: ReturnType<typeof hostStub>;
  let tool: AreaEffectTool;

  beforeEach(() => {
    localStorage.removeItem('encounterplus.areaEffectShape')
    localStorage.setItem('userColor', '#12ab34')
    host = hostStub()
    tool = new AreaEffectTool(host)
  })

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
    expect(host.redraws).toBe(1)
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
    expect(host.redraws).toBe(0)
    expect(host.toolLayer.children.length).toBe(0)
  })

  it('starts nothing new while the last effect waits for its answer', async () => {
    tool.begin({ x: 0, y: 0 }, true)
    const ended = tool.end({ x: 200, y: 0 }, true)
    tool.begin({ x: 50, y: 50 }, true)
    tool.cancel()
    expect(host.toolLayer.children.length).toBe(1)
    expect(tool.isDrawing).toBeFalse()

    host.answer({})
    await ended
    expect(host.toolLayer.children.length).toBe(0)
  })
})
