/**
 * The tools the agent can call on the shortcut store: list them, read one, trigger one.
 *
 * WHY TOOLS AT ALL. The menu is the reader's way in; these are the agent's. An agent that is
 * about to start work in another conversation can save the reader a round trip by triggering
 * the prompt the reader already saved, and an agent that is about to CREATE a shortcut needs to
 * know what is already stored (names are unique, so a repeating name is a refusal the agent
 * would otherwise walk into).
 *
 * THE DEFINITIONS ARE BUILT BY HAND rather than with the harness's `defineTool`. The host half
 * of this plugin imports nothing from the harness at runtime — its harness packages are services
 * it asks for by name — and the registry asks only for a name, a description, a raw argument
 * schema and an output. This way a build whose host has no tool registry at all still loads the
 * plugin: the tools are simply never registered (see `apply`).
 *
 * REFUSALS ARE ANSWERS, NOT ERRORS. "That shortcut targets the session you are running in" is a
 * fact about the store, not a broken call; returning it as text keeps the turn going so the
 * agent can act on it in the same step. Throwing is left for what it means to the registry: the
 * call could not be carried out at all.
 *
 * @module dsh-shortcut/tools
 */

import { nameKey } from './share.ts'
import type { ShortcutEntry, ShortcutTarget } from './types.ts'

/** Tool names. One flat namespace across every plugin, so they carry the store's name. */
export const SHORTCUT_LIST_TOOL = 'shortcut_list'
/** Name of the tool that answers with one record's full content. */
export const SHORTCUT_SHOW_TOOL = 'shortcut_show'
/** Name of the tool that delivers one record to its stored target. */
export const SHORTCUT_SEND_TOOL = 'shortcut_send'

/** How long a text preview in the list may be: enough to recognise the prompt, not to read it. */
const PREVIEW_CHARS = 120

/** What one call needs from the plugin body. */
export interface ShortcutToolDeps {
  /** Every stored record, in store order. */
  list(): Promise<readonly ShortcutEntry[]>
  /**
   * Deliver one record to its STORED address (a bound record's session + target).
   * @param entry - the record to deliver.
   * @param signal - caller cancellation.
   * @returns the address that actually received it.
   */
  deliver(
    entry: ShortcutEntry,
    signal: AbortSignal | undefined,
  ): Promise<{ readonly sessionId: string; readonly target: ShortcutTarget }>
  /** One line per refusal or delivery, for the host log (optional). */
  log?(message: string): void
}

/** The execution identity a tool call hands us, narrowed to the two fields used here. */
interface ToolExecutionLike {
  readonly agent?: { readonly id?: unknown } | undefined
  readonly signal?: unknown
}

/** Read the calling session and the cancellation out of one call's execution. */
function executionOf(exec: unknown): { sessionId: string | undefined; signal: AbortSignal | undefined } {
  const execution = exec as ToolExecutionLike | undefined
  const id = execution?.agent?.id
  const signal = execution?.signal
  return {
    sessionId: typeof id === 'string' && id.length > 0 ? id : undefined,
    signal: signal instanceof AbortSignal ? signal : undefined,
  }
}

/** Read a call's `name` argument. */
function askedNameOf(args: unknown): string {
  const name = (args as { name?: unknown } | undefined)?.name
  return typeof name === 'string' ? name.trim() : ''
}

/**
 * The record a caller means, by name (unique, case-insensitive) or by exact id.
 * @param entries - every stored record.
 * @param asked - the name or id the call named.
 * @returns the record, or undefined when nothing matches.
 */
export function findShortcut(entries: readonly ShortcutEntry[], asked: string): ShortcutEntry | undefined {
  const key = nameKey(asked)
  if (key.length === 0) return undefined
  const byName = entries.find(entry => nameKey(entry.name) === key)
  if (byName !== undefined) return byName
  return entries.find(entry => entry.id === asked)
}

/** Where a record is stored to go, in words a model can act on. */
export function describeTarget(entry: ShortcutEntry): string {
  if (entry.target.kind === 'main') return `the main agent of session ${entry.sessionId}`
  const child = entry.target.childSessionId ?? '(unknown child)'
  return `subagent ${child} inside session ${entry.sessionId}`
}

/** Where a record actually went, in the same words. */
function describeAddress(address: { readonly sessionId: string; readonly target: ShortcutTarget }): string {
  if (address.target.kind === 'main') return `the main agent of session ${address.sessionId}`
  const child = address.target.childSessionId ?? '(unknown child)'
  return `subagent ${child} inside session ${address.sessionId}`
}

/** One prompt, flattened to a single recognisable line. */
function previewOf(text: string): string {
  const flat = text.replace(/\s+/gu, ' ').trim()
  return flat.length > PREVIEW_CHARS ? `${flat.slice(0, PREVIEW_CHARS - 1)}…` : flat
}

/**
 * The list answer: one numbered block per record, with what decides whether to use it.
 * @param entries - every stored record.
 * @returns the model-facing text.
 */
export function formatShortcutList(entries: readonly ShortcutEntry[]): string {
  if (entries.length === 0) {
    return 'No shortcuts are saved yet. The user adds one from a message bubble ("Add to shortcut") '
      + 'or from Settings → Shortcuts.'
  }
  const header = `${String(entries.length)} shortcut${entries.length === 1 ? '' : 's'}:`
  const lines = entries.map((entry, index) => {
    const reach = entry.anySession
      ? `whichever session the user has open (home: session ${entry.sessionId})`
      : describeTarget(entry)
    return `${String(index + 1)}. ${entry.name} — ${reach}; ${String(entry.text.length)} characters\n`
      + `   ${previewOf(entry.text)}`
  })
  return `${header}\n${lines.join('\n')}`
}

/**
 * The show answer: the whole record, including the prompt the agent may want to read or quote.
 * @param entry - the record to describe.
 * @returns the model-facing text.
 */
export function formatShortcut(entry: ShortcutEntry): string {
  const reach = entry.anySession
    ? `ANY SESSION (delivered to whichever conversation the user has open; saved home: session ${entry.sessionId})`
    : describeTarget(entry)
  return [
    `name: ${entry.name}`,
    `id: ${entry.id}`,
    `target: ${reach}`,
    `opens the target in the UI: ${entry.navigate ? 'yes' : 'no'}`,
    `characters: ${String(entry.text.length)}`,
    `created: ${new Date(entry.createdAt).toISOString()}`,
    `updated: ${new Date(entry.updatedAt).toISOString()}`,
    'text:',
    entry.text,
  ].join('\n')
}

/**
 * The sentence a name that matched nothing is answered with.
 * @param asked - what the call named.
 * @returns the model-facing text.
 */
export function missingShortcutText(asked: string): string {
  return `refused: no shortcut is named or identified by ${JSON.stringify(asked)}. `
    + `Names are unique and compared case-insensitively; call ${SHORTCUT_LIST_TOOL} to see them.`
}

/**
 * Why a record may not be triggered from a tool call, when it may not.
 *
 * Two cases, both about a target the tool cannot honestly choose:
 * - an ANY-SESSION record is addressed by the conversation the READER has open, which a call
 *   made by an agent has no equivalent of;
 * - a record bound to the CALLING session would deliver the prompt into the turn that is
 *   running right now, i.e. queue it as the agent's own next message — a loop, not a delivery.
 * @param entry - the record the call named.
 * @param callingSessionId - the session the call runs in, when the host named one.
 * @returns the refusal sentence, or undefined when the delivery may proceed.
 */
export function sendRefusal(entry: ShortcutEntry, callingSessionId: string | undefined): string | undefined {
  if (entry.anySession) {
    return `refused: ${JSON.stringify(entry.name)} is an ANY-SESSION shortcut — its target is whatever `
      + 'conversation the user has open, which a tool call cannot decide. Trigger it from the shortcut '
      + 'menu, or use a record bound to a session.'
  }
  if (entry.target.kind === 'main' && callingSessionId !== undefined && entry.sessionId === callingSessionId) {
    return `refused: ${JSON.stringify(entry.name)} targets the session you are running in, so delivering it `
      + 'would queue that prompt as your own next message. If the user wants it acted on here, do the work '
      + 'directly; this tool is for sending a saved prompt to ANOTHER session.'
  }
  return undefined
}

/**
 * The sentence a delivery is answered with.
 * @param entry - the record delivered.
 * @param address - where it went.
 * @returns the model-facing text.
 */
export function deliveredText(
  entry: ShortcutEntry,
  address: { readonly sessionId: string; readonly target: ShortcutTarget },
): string {
  return `sent ${JSON.stringify(entry.name)} to ${describeAddress(address)}. It arrives as a waking card `
    + 'in that conversation, and its agent starts working on the prompt there.'
}

/** The argument schema shared by the two tools that address one record. */
const NAME_ARGUMENT = {
  type: 'object',
  additionalProperties: false,
  required: ['name'],
  properties: {
    name: {
      type: 'string',
      description: 'The shortcut\'s name, exactly as shortcut_list shows it. Names are unique and '
        + 'compared case-insensitively, so no id is needed.',
    },
  },
} as const

/** The output every one of these tools answers with: one block of prose. */
function textOutput(): { schema: { type: 'string' }; render: (args: unknown, value: unknown) => { type: string; text: string }[] } {
  return {
    schema: { type: 'string' },
    render: (_args: unknown, value: unknown) => [{ type: 'text', text: String(value) }],
  }
}

/**
 * Build the three tool definitions.
 * @param deps - what fulfils one call.
 * @returns the definitions, in a stable order.
 */
export function shortcutToolDefinitions(deps: ShortcutToolDeps): readonly Record<string, unknown>[] {
  const list = {
    name: SHORTCUT_LIST_TOOL,
    description: 'List the user\'s saved shortcuts: short prompts the user stored to re-send to a '
      + 'conversation later. Each entry shows its name (unique), where it delivers to, its length and '
      + 'the start of the prompt. Call this before shortcut_show or shortcut_send, and before telling the '
      + 'user that a name is free.',
    parameters: { type: 'object', additionalProperties: false, properties: {} },
    output: textOutput(),
    async execute(): Promise<string> {
      return formatShortcutList(await deps.list())
    },
  }

  const show = {
    name: SHORTCUT_SHOW_TOOL,
    description: 'Show one saved shortcut in full: its target, its flags and the complete prompt text. '
      + 'Use it when you need the exact prompt (to quote it, or to check whether it is the one you mean) '
      + 'rather than just its name.',
    parameters: NAME_ARGUMENT,
    output: textOutput(),
    async execute(args: unknown): Promise<string> {
      const asked = askedNameOf(args)
      const entry = findShortcut(await deps.list(), asked)
      if (entry === undefined) return missingShortcutText(asked)
      return formatShortcut(entry)
    },
  }

  const send = {
    name: SHORTCUT_SEND_TOOL,
    description: 'Trigger a saved shortcut: deliver its prompt to the conversation it targets, the same '
      + 'way the user\'s shortcut menu does. The target\'s agent starts working on the prompt and the user '
      + 'sees it as a waking card — use this to start work in another conversation without retyping a prompt '
      + 'the user already saved. It cannot deliver to the session you are running in, and it cannot carry an '
      + 'any-session shortcut (only the user\'s open conversation decides where those go).',
    parameters: NAME_ARGUMENT,
    output: textOutput(),
    async execute(args: unknown, exec: unknown): Promise<string> {
      const asked = askedNameOf(args)
      const entry = findShortcut(await deps.list(), asked)
      if (entry === undefined) return missingShortcutText(asked)
      const { sessionId, signal } = executionOf(exec)
      const refusal = sendRefusal(entry, sessionId)
      if (refusal !== undefined) {
        deps.log?.(`send refused: ${JSON.stringify(entry.name)}`)
        return refusal
      }
      try {
        const address = await deps.deliver(entry, signal)
        deps.log?.(`sent ${JSON.stringify(entry.name)} to ${address.sessionId} (${address.target.kind})`)
        return deliveredText(entry, address)
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : String(error)
        deps.log?.(`send failed: ${message}`)
        return `refused: the host refused the delivery — ${message}`
      }
    },
  }

  return [list, show, send]
}
