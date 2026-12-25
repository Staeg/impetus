/** The rules as round 1 was played: Restrain took out one card, and the last Expand could be lost. Undoes those fixes. */
export const edits = [
 [
  "rules/game.ts",
  "export const RULES_VERSION = 2;",
  "export const RULES_VERSION = 1;"
 ],
 [
  "rules/game.ts",
  "  /** The cards a people may draw from: its pool, without the agenda it is restrained from. */\n  private willing(f: FactionState): Agenda[] {\n    const may = f.pool.filter((a) => a !== f.restrained);\n    return may.length ? may : AGENDAS.filter((a) => a !== f.restrained);\n  }\n  private gain(f: FactionState, gold: number)",
  "  private gain(f: FactionState, gold: number)"
 ],
 [
  "rules/game.ts",
  "        f.queue = this.shuffle(this.willing(f)).slice(0, 3);\n        // Too few cards left: the people make up the rest with anything else.\n        while (f.queue.length < 3) f.queue.push(this.pick(AGENDAS.filter((a) => a !== o.agenda)));\n        f.queue = this.shuffle(f.queue);\n",
  "        const rest = [...f.pool];\n        rest.splice(rest.indexOf(o.agenda!), 1);\n        f.queue = this.shuffle(rest).slice(0, 3);\n"
 ],
 [
  "rules/game.ts",
  "agenda: this.pick(this.willing(f)), target: ground",
  "agenda: this.pick(f.pool), target: ground"
 ],
 [
  "rules/game.ts",
  "const hand = [...new Set(this.shuffle(this.willing(f)).slice(0, 1 + s.players[f.guide].influence))];\n      const options",
  "const hand = [...new Set(this.shuffle(f.pool).slice(0, 1 + s.players[f.guide].influence))];\n      const options"
 ],
 [
  "rules/game.ts",
  "  /** Without a single Expand no land would ever rise again, and no idol wake. */\n  private lastExpand() { return this.all.flatMap((f) => f.pool).filter((a) => a === \"expand\").length === 1; }\n  private *ejections(leaving: PlayerState[]): Generator<Decision[], void, void> {\n",
  "  private *ejections(leaving: PlayerState[]): Generator<Decision[], void, void> {\n"
 ],
 [
  "rules/game.ts",
  "options: AGENDAS.filter((a) => f.pool.includes(a) && !(a === \"expand\" && this.lastExpand())).map((agenda) => ({ agenda })) },\n        { id: \"add\"",
  "options: AGENDAS.filter((a) => f.pool.includes(a)).map((agenda) => ({ agenda })) },\n        { id: \"add\""
 ],
 [
  "rules/game.ts",
  "const swap = (out: Agenda, into: Agenda) => {\n        // Two spirits leaving at once may each take out what was not yet the last one.\n        if (out === \"expand\" && this.lastExpand()) into = out;\n        f.pool",
  "const swap = (out: Agenda, into: Agenda) => { f.pool"
 ],
 [
  "rules/game.ts",
  "this.emit({ t: \"swap\", faction: f.id, player: p.id, out, in: into });\n      };",
  "this.emit({ t: \"swap\", faction: f.id, player: p.id, out, in: into }); };"
 ]
];
