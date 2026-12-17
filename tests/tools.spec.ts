/** The agent-facing tools: what a model can list, read and trigger, and what it is refused. */
import { afterEach, describe, expect, it } from 'vitest'
import { apply } from '../src/index.ts'
import {
  SHORTCUT_LIST_TOOL, SHORTCUT_SEND_TOOL, SHORTCUT_SHOW_TOOL,
  deliveredText, findShortcut, formatShortcut, formatShortcutList, missingShortcutText, sendRefusal,
  shortcutToolDefinitions,
} from '../src/tools.ts'
import type { ShortcutEntry, ShortcutTarget } from '../src/types.ts'

/** One stored record, filled enough for the rules under test. */
function entry(overrides: Partial<ShortcutEntry> = {}): ShortcutEntry {
  return {
    id: 'id-1',
    name: '重启服务',
    sessionId: 'session-a',
    target: { kind: 'main' },
    text: '请重启 dev 服务并确认健康检查通过',
    navigate: true,
    anySession: false,
    createdAt: 1_700_000_000_000,
    updatedAt: 1_700_000_100_000,
    ...overrides,
  }
}

/** What the fake plugin body hands the tools. */
interface FakeDeps {
  entries: readonly ShortcutEntry[]
  delivered: Array<{ name: string; signal: AbortSignal | undefined }>
  deliveredAt?: { sessionId: string; target: ShortcutTarget }
  deliverFails?: string
  logs: string[]
}

/** Build the tool deps over a fixed store, recording what a call did. */
function depsOf(fake: FakeDeps): Parameters<typeof shortcutToolDefinitions>[0] {
  return {
    list: async () => fake.entries,
    deliver: async (record, signal) => {
      fake.delivered.push({ name: record.name, signal })
      if (fake.deliverFails !== undefined) throw new Error(fake.deliverFails)
      return fake.deliveredAt ?? { sessionId: record.sessionId, target: record.target }
    },
    log: message => { fake.logs.push(message) },
  }
}

/** A fresh dep recorder. */
function fakeDeps(entries: readonly ShortcutEntry[] = [entry()]): FakeDeps {
  return { entries, delivered: [], logs: [] }
}

/** Call one tool definition's execute, as the registry would. */
async function run(
  definitions: ReturnType<typeof shortcutToolDefinitions>,
  name: string,
  args: unknown,
  exec?: unknown,
): Promise<string> {
  const definition = definitions.find(candidate => candidate['name'] === name)
  if (definition === undefined) throw new Error(`no tool named ${name}`)
  const execute = definition['execute'] as (args: unknown, exec: unknown) => Promise<string>
  return await execute(args, exec)
}

describe('shortcut tools: addressing records', () => {
  it('finds a record by name, case-insensitively and trimmed', () => {
    const entries = [entry({ id: 'a', name: 'Restart Service' }), entry({ id: 'b', name: '部署' })]
    expect(findShortcut(entries, 'restart service')?.id).toBe('a')
    expect(findShortcut(entries, '  部署  ')?.id).toBe('b')
  })

  it('falls back to an exact id', () => {
    const entries = [entry({ id: 'abc-123', name: '部署' })]
    expect(findShortcut(entries, 'abc-123')?.id).toBe('abc-123')
  })

  it('answers nothing for a name that matches no record', () => {
    expect(findShortcut([entry()], 'nope')).toBeUndefined()
    expect(findShortcut([entry()], '   ')).toBeUndefined()
  })
})

describe('shortcut tools: list answer', () => {
  it('says so when the store is empty', () => {
    expect(formatShortcutList([])).toContain('No shortcuts are saved yet')
  })

  it('names each record, where it goes and how long the prompt is', () => {
    const first = entry({ name: '重启服务' })
    const text = formatShortcutList([
      first,
      entry({ id: 'b', name: '部署', anySession: true, text: 'x'.repeat(200) }),
    ])
    expect(text).toContain('2 shortcuts:')
    expect(text).toContain(`1. 重启服务 — the main agent of session session-a; ${String(first.text.length)} characters`)
    // An any-session record says where it really goes, not where it was captured.
    expect(text).toContain('whichever session the user has open (home: session session-a)')
    // Long prompts are cut to a recognisable preview.
    expect(text).toContain('…')
  })

  it('names a subagent target by its child and parent', () => {
    const text = formatShortcutList([
      entry({ target: { kind: 'subagent', childSessionId: 'child-9' } }),
    ])
    expect(text).toContain('subagent child-9 inside session session-a')
  })
})

describe('shortcut tools: show answer', () => {
  it('answers with the whole record, prompt included', () => {
    const text = formatShortcut(entry())
    expect(text).toContain('name: 重启服务')
    expect(text).toContain('id: id-1')
    expect(text).toContain('target: the main agent of session session-a')
    expect(text).toContain('opens the target in the UI: yes')
    expect(text).toContain('text:\n请重启 dev 服务并确认健康检查通过')
  })

  it('marks an any-session record as such', () => {
    expect(formatShortcut(entry({ anySession: true }))).toContain('target: ANY SESSION')
  })
})

describe('shortcut tools: send refusals', () => {
  it('refuses an any-session record: only the reader decides where those go', () => {
    expect(sendRefusal(entry({ anySession: true }), 'session-a')).toContain('ANY-SESSION')
  })

  it('refuses a record that targets the calling session', () => {
    // Delivering it would queue the prompt as the agent's own next message.
    expect(sendRefusal(entry({ sessionId: 'session-a' }), 'session-a')).toContain('targets the session you are running in')
  })

  it('allows a different session, and a subagent target inside the calling session', () => {
    expect(sendRefusal(entry({ sessionId: 'session-b' }), 'session-a')).toBeUndefined()
    expect(sendRefusal(
      entry({ sessionId: 'session-a', target: { kind: 'subagent', childSessionId: 'child-9' } }),
      'session-a',
    )).toBeUndefined()
  })

  it('allows a bound record when the host named no calling session', () => {
    expect(sendRefusal(entry({ sessionId: 'session-a' }), undefined)).toBeUndefined()
  })
})

describe('shortcut tools: definitions', () => {
  it('registers three tools with the argument shape the model reads', () => {
    const definitions = shortcutToolDefinitions(depsOf(fakeDeps()))
    expect(definitions.map(definition => definition['name']))
      .toEqual([SHORTCUT_LIST_TOOL, SHORTCUT_SHOW_TOOL, SHORTCUT_SEND_TOOL])
    const show = definitions.find(definition => definition['name'] === SHORTCUT_SHOW_TOOL)
    expect(show?.['parameters']).toMatchObject({
      type: 'object',
      additionalProperties: false,
      required: ['name'],
    })
    expect(show?.['output']).toMatchObject({ schema: { type: 'string' } })
    // Every tool answers with one block of prose.
    const render = (show?.['output'] as { render: (args: unknown, value: unknown) => unknown[] }).render
    expect(render({}, 'hello')).toEqual([{ type: 'text', text: 'hello' }])
  })

  it('lists what the store holds', async () => {
    const fake = fakeDeps([entry({ name: '部署' })])
    const text = await run(shortcutToolDefinitions(depsOf(fake)), SHORTCUT_LIST_TOOL, {})
    expect(text).toContain('1 shortcut:')
    expect(text).toContain('部署')
  })

  it('shows one record by name, and refuses a name nothing matches', async () => {
    const definitions = shortcutToolDefinitions(depsOf(fakeDeps()))
    expect(await run(definitions, SHORTCUT_SHOW_TOOL, { name: '重启服务' }))
      .toContain('text:\n请重启 dev 服务并确认健康检查通过')
    expect(await run(definitions, SHORTCUT_SHOW_TOOL, { name: 'nope' }))
      .toContain(SHORTCUT_LIST_TOOL)
  })

  it('triggers a record bound to another session and reports where it went', async () => {
    const fake = fakeDeps([entry({ sessionId: 'session-b' })])
    const text = await run(
      shortcutToolDefinitions(depsOf(fake)),
      SHORTCUT_SEND_TOOL,
      { name: '重启服务' },
      { agent: { id: 'session-a' }, signal: new AbortController().signal },
    )
    expect(fake.delivered).toHaveLength(1)
    expect(fake.delivered[0]?.name).toBe('重启服务')
    expect(text).toContain('sent "重启服务" to the main agent of session session-b')
  })

  it('refuses to trigger a record that would land in the calling turn', async () => {
    const fake = fakeDeps([entry({ sessionId: 'session-a' })])
    const text = await run(
      shortcutToolDefinitions(depsOf(fake)),
      SHORTCUT_SEND_TOOL,
      { name: '重启服务' },
      { agent: { id: 'session-a' } },
    )
    expect(text).toContain('refused:')
    expect(fake.delivered).toEqual([])
  })

  it('answers a host refusal as text, not as a thrown call', async () => {
    const fake = fakeDeps([entry({ sessionId: 'session-b' })])
    fake.deliverFails = 'no such session'
    const text = await run(shortcutToolDefinitions(depsOf(fake)), SHORTCUT_SEND_TOOL, { name: '重启服务' }, {})
    expect(text).toContain('refused: the host refused the delivery — no such session')
  })

  it('answers a name that matches nothing without touching the store', async () => {
    const fake = fakeDeps()
    const text = await run(shortcutToolDefinitions(depsOf(fake)), SHORTCUT_SEND_TOOL, { name: 'gone' }, {})
    expect(text).toContain(missingShortcutText('gone'))
    expect(fake.delivered).toEqual([])
  })

  it('describes a delivery in the words the model reads back', () => {
    expect(deliveredText(entry(), { sessionId: 'session-b', target: { kind: 'main' } }))
      .toContain('the main agent of session session-b')
    expect(deliveredText(
      entry({ target: { kind: 'subagent', childSessionId: 'child-9' } }),
      { sessionId: 'session-a', target: { kind: 'subagent', childSessionId: 'child-9' } },
    )).toContain('subagent child-9 inside session session-a')
  })
})

describe('shortcut tools: registration', () => {
  const disposers: Array<() => void> = []

  afterEach(() => {
    for (const dispose of disposers.splice(0)) dispose()
  })

  /** Mount the plugin over a fake context and report what reached the tool registry. */
  function mount(withTools: boolean): { registered: Record<string, unknown>[]; disposed: number } {
    const registered: Record<string, unknown>[] = []
    let disposed = 0
    const ctx = {
      effect(callback: () => void | (() => void)): void {
        const dispose = callback()
        if (typeof dispose === 'function') disposers.push(dispose)
      },
      get(name: string): unknown {
        if (name === 'connection') return { register: () => async () => {} }
        if (name === 'tools' && withTools) {
          return {
            register: (definition: unknown) => {
              registered.push(definition as Record<string, unknown>)
              return () => { disposed += 1 }
            },
          }
        }
        return undefined
      },
      logger: { info() {}, warn() {}, error() {} },
    }
    apply(ctx as never)
    return { registered, disposed }
  }

  it('registers the three tools when the host has a registry', () => {
    const { registered } = mount(true)
    expect(registered.map(definition => definition['name']))
      .toEqual([SHORTCUT_LIST_TOOL, SHORTCUT_SHOW_TOOL, SHORTCUT_SEND_TOOL])
  })

  it('loads the plugin without a tool registry', () => {
    // The tools are one of several optional seams: their absence must not cost the UI.
    expect(() => mount(false)).not.toThrow()
  })
})
