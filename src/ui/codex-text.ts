/** One entry per term, the same wording everywhere. [[Term]] links to another entry. */
import { ADAPTS, SHAPES } from "../rules/cards";

export interface Entry { group: string; text: string[]; scene?: string }
const E = (group: string, ...text: string[]): Entry => ({ group, text });
export const CODEX: Record<string, Entry> = {
  Spirit: E("The game", "You are a spirit. You never own a people; you guide one for a few turns, shape its future, and move on.", "You earn [[VP]] from [[Idols]] that stand on the land of peoples who [[Worship]] you."),
  VP: E("The game", "Victory points. The first spirit to reach the goal ends the game, or begins [[Dusk]] if both eras are played. The highest score wins, and a tie is shared.", "The sky tells you how close the leader is: the later the light, the nearer the end."),
  Turn: E("The game", "1. Unattached spirits choose a people and place an [[Idols|idol]].", "2. Every people plays one [[Agenda]]: Trade, then Steal, then Expand, then Change.", "3. [[War]].", "4. Scoring. Then spirits without [[Influence]] leave."),
  Dawn: E("The game", "The first era. Spirits place idols and fight for Worship. Wars are settled the turn they break out."),
  Dusk: { ...E("The game", "The second era. Every spirit is sent out, and the goal rises to the highest score plus twice the first goal.", "No new idols. Each idol pays half to whoever placed it and half to whoever the land worships. Affluence pays half as much.", "[[Guidance]] follows four fixed steps, and [[War|wars]] are fought the turn after they break out."), scene: "battle" },
  Affinity: E("The game", "Every spirit has a bond with one land and one people. It settles ties when several spirits want to guide the same people. Land counts before people."),

  Guidance: E("Spirits", "A spirit without a people picks one that nobody guides. You cannot pick one that already worships you, or one you tied for last turn.", "In [[Dawn]] you choose its agenda each turn until your [[Influence]] is gone.", "In [[Dusk]] guidance takes four turns: Restrain (name one agenda they will not play while you stay, not even as spoils; others follow in a secret order), Shape (a lasting card for the people), Adapt (a lasting card for you) and Eject."),
  Contested: { ...E("Spirits", "When several spirits reach for the same people, the only one with affinity for its land wins it. Otherwise the only one with affinity for its people. Otherwise nobody does, and those who tied may not try again next turn."), scene: "contested" },
  Influence: E("Spirits", "How long you stay, and how many cards you see: 1 plus your influence. It starts at 3 and falls by 1 each turn.", "The lights circling a spirit show it."),
  Ejection: E("Spirits", "When your influence is gone you leave. As you go, you swap one card in the people's pool for any other. The last Expand in the world cannot be taken away."),
  Swell: E("Spirits", "If there is nobody you can guide, you gain 10 VP instead."),
  Worship: { ...E("Spirits", "Each people worships one spirit, and that spirit scores from the idols on its land.", "Only the guiding spirit can win Worship: at once if the people worship nobody, otherwise by having at least as many idols on their land as the one they worship.", "It is checked when guidance begins, when the land changes, and just before you leave."), scene: "worship" },
  Idols: E("Spirits", "Placed in the void, one each time you are without a people. An idol wakes when land rises beneath it.", "Battle: 5 VP per war won.", "Affluence: 2 VP per gold gained.", "Sprawl: 5 VP per land gained."),

  Agenda: E("Peoples", "What a people does in a turn. Each has a pool of four cards. A guide draws some and picks one; without a guide the draw is random.", "All of one kind happen at the same moment."),
  Trade: { ...E("Peoples", "Gain 1 gold, 1 more for every other people trading, and 1 for every people expanding.", "Regard rises by 1 with each other trader.", "Each Trade modifier adds 1 gold and 1 Regard per trader."), scene: "trade" },
  Steal: { ...E("Peoples", "Every neighbour loses 1 gold to you, and Regard falls by 1.", "If Regard is −2 or lower afterwards, war breaks out.", "Each Steal modifier takes 1 more gold and 1 more Regard."), scene: "war" },
  Expand: { ...E("Peoples", "Pay gold equal to your [[Power]] to raise land beside your own. If you cannot pay, or another people chose the same place, you gain 1 gold instead.", "Each Expand modifier lowers the price by 1 and adds 1 gold when it fails."), scene: "expand" },
  Change: E("Peoples", "Gain one permanent modifier for Trade, Steal or Expand. Choosing the card commits you; only then do you see the modifiers on offer."),
  Power: E("Peoples", "The number of lands a people holds. It sets the price of Expand and adds to the dice in war."),
  Regard: E("Peoples", "How two peoples feel about each other. Garlanded bridges mean good Regard, broken bridges and smoke mean bad. At −2 or lower, stealing starts a war."),
  "Lost land": E("Peoples", "A people without land loses its gold and returns somewhere in the void, chosen by its guide if it has one."),

  War: { ...E("War", "In [[Dawn]], if exactly one side has a guide, that spirit names the winner. Otherwise each side rolls a die and adds its [[Power]]. A tie has no winner.", "In [[Dusk]], armies gather on one stretch of border and fight a turn later. Each spirit guiding a side adds one die to either side.", "The winner takes [[Spoils]]."), scene: "war" },
  Spoils: E("War", "The winner of a war at once draws and plays one more agenda. Expand as spoils takes land from the loser, at the usual price."),
  "Shape cards": E("Cards", ...Object.entries(SHAPES).map(([n, c]) => `${n}: ${c[1]}`)),
  "Adapt cards": E("Cards", ...Object.entries(ADAPTS).map(([n, c]) => `${n}: ${c[1]}`)),
  Controls: E("Help", "Drag to move, scroll or pinch to zoom, right-drag or two fingers to turn.", "Arrow keys step through the places on offer. Enter confirms.", "Space skips to the end of a turn. I shows only spirits and Worship. H shows the whole world. Escape closes things."),
};
