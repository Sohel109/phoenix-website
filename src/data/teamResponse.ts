// Lecture prudente de la réponse « teamGet » du script : une réponse inattendue donne null, jamais un écran cassé.

export interface TeamMember {
    id: string;
    name: string;
    role: string;
    /** Projets affichés sur le compte (colonne F). */
    projectIds: number[];
    /** Projets dont le membre est chef (colonne J). */
    chefProjectIds: number[];
    /** Identifiant et e-mail : renvoyés au Bureau seulement. */
    login?: string;
    email?: string;
    /** Vrai si ce membre n'a jamais reçu ses accès et que le demandeur peut les lui envoyer. */
    canSendFirstAccess: boolean;
}

export interface TeamData {
    isBureau: boolean;
    /** Projets dont le demandeur peut changer les chefs. */
    projectIds: number[];
    members: TeamMember[];
    /** Membre qui a le grade « Architecte du site », ou null. */
    guardianId: string | null;
}

const numbers = (value: unknown): number[] => (Array.isArray(value) ? value.filter((v): v is number => typeof v === 'number') : []);
const optionalText = (value: unknown): string | undefined => (typeof value === 'string' ? value : undefined);

export function parseTeam(raw: unknown): TeamData | null {
    const d = raw as Record<string, unknown> | null | undefined;
    if (!d || typeof d.isBureau !== 'boolean' || !Array.isArray(d.members) || !Array.isArray(d.projectIds)) return null;
    const members: TeamMember[] = [];
    for (const m of d.members as Record<string, unknown>[]) {
        if (!m || typeof m.id !== 'string' || typeof m.name !== 'string') continue;
        members.push({
            id: m.id,
            name: m.name,
            role: typeof m.role === 'string' ? m.role : 'tuteur',
            projectIds: numbers(m.projectIds),
            chefProjectIds: numbers(m.chefProjectIds),
            login: optionalText(m.login),
            email: optionalText(m.email),
            canSendFirstAccess: m.canSendFirstAccess === true,
        });
    }
    return { isBureau: d.isBureau, projectIds: numbers(d.projectIds), members, guardianId: optionalText(d.guardianId) ?? null };
}

export function isChefOf(member: TeamMember, projectId: number): boolean {
    return (member.role === 'chef_projet' || member.role === 'bureau') && member.chefProjectIds.includes(projectId);
}

/** Noms des chefs par projet renvoyés avec la liste des membres ; vide avec un script pas encore redéployé. */
export function parseProjectChefs(raw: unknown): Record<number, string[]> {
    const out: Record<number, string[]> = {};
    if (!raw || typeof raw !== 'object') return out;
    for (const [id, names] of Object.entries(raw)) {
        if (Array.isArray(names)) out[Number(id)] = names.filter((n): n is string => typeof n === 'string' && n !== '');
    }
    return out;
}
