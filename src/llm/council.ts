import type { CouncilAnswer, CouncilRequest } from '../society/council-ai';
import { askJson, askText, type AiSettings } from './ollama';

/**
 * Ce que l'IA locale reçoit : le chef, son caractère, ce que la tribu se dit, et la question.
 * Elle répond oui ou non, avec quelques mots que le chef dit au conseil (ils entrent dans la chronique).
 */

const SCHEMA = {
  type: 'object',
  properties: {
    decision: { type: 'boolean' },
    discours: { type: 'string' },
  },
  required: ['decision', 'discours'],
};

const SYSTEM = `Tu joues le chef d'une petite tribu de la préhistoire, dans une simulation.
Tu décides selon ton caractère et ce que ta tribu a vécu, comme un vrai chef le ferait : pas toujours de façon prudente ni toujours généreuse.
Tu ne connais ni le métal, ni l'écriture, ni les villes, ni les chevaux : seulement la chasse, la cueillette, le feu, la pierre, le clan.
Réponds en JSON : "decision" (true ou false) et "discours", une ou deux phrases courtes en français que tu dis au conseil, à la première personne, sans guillemets ni chiffres.`;

const describe = (q: CouncilRequest) => {
  const f = q.facts;
  const hunger = f.hunger > 0.5 ? 'Ta tribu a faim.' : f.hunger > 0.3 ? 'Ta tribu mange juste assez.' : 'Ta tribu mange à sa faim.';
  const lean = f.lean >= 1 ? "Ton instinct te pousse à dire oui." : f.lean > 0.75 ? "Tu hésites." : "Ton instinct te pousse plutôt à dire non.";
  return [
    `Tu es ${f.chief}, ${f.male ? 'un homme' : 'une femme'} de ${f.age} ans, ${f.male ? 'chef' : 'cheffe'} de la tribu ${f.tribe} (${f.population} personnes).`,
    f.traits.length ? `Ton caractère : ${f.traits.join(', ')}.` : '',
    `La tribu ${f.other} compte ${f.otherPopulation} personnes.`,
    hunger,
    f.allies.length ? `Vos alliés : ${f.allies.join(', ')}.` : '',
    f.enemies.length ? `Vous êtes en guerre contre : ${f.enemies.join(', ')}.` : '',
    f.reasons.length ? `Ce que dit ta tribu :\n- ${f.reasons.join('\n- ')}` : '',
    lean,
    '',
    f.question,
  ]
    .filter((l) => l !== '')
    .join('\n');
};

export async function deliberate(s: AiSettings, q: CouncilRequest): Promise<CouncilAnswer> {
  const r = await askJson<{ decision?: boolean; discours?: string }>(s, SYSTEM, describe(q), SCHEMA);
  const speech = (r.discours ?? '').replace(/[«»"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 260);
  return { id: q.id, yes: r.decision === true, speech };
}

/** Le conteur de la tribu raconte son histoire, à partir de la chronique. */
export async function tellSaga(s: AiSettings, tribe: string, events: string[]): Promise<string> {
  const system = `Tu es le conteur d'une tribu de la préhistoire. Le soir, autour du feu, tu racontes l'histoire de ton peuple aux enfants.
Tu racontes en français, avec des mots simples et des images de la nature, au passé, en un seul récit de 6 à 10 phrases.
Tu n'inventes pas d'événements : tu racontes seulement ceux qu'on te donne, dans l'ordre, et tu peux dire ce que les gens ont ressenti.
Pas de titre, pas de liste, pas de dates en chiffres.`;
  const user = `Notre tribu s'appelle ${tribe}. Voici ce qui nous est arrivé, du plus ancien au plus récent :\n- ${events.join('\n- ')}\n\nRaconte.`;
  return askText(s, system, user);
}
