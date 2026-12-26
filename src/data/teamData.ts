import bureauMembersRaw from './bureauMembers.json';
import polesRaw from './poles.json';

export interface BureauMember {
    id: string;
    firstName: string;
    lastName: string;
    role: string;
    photo?: string;
    linkedin?: string;
}

export interface PoleMember {
    id: string;
    name: string;
    photo?: string;
    linkedin?: string;
}

export interface PoleTeam {
    id: string;
    title: string;
    lead: PoleMember;
    members: PoleMember[];
    description: string;
}

export const defaultBureauMembers: BureauMember[] = bureauMembersRaw as BureauMember[];

// v2 : l'ancienne clé pouvait contenir des modifications jamais envoyées au serveur.
const BUREAU_CACHE_KEY = 'phoenix_bureau_members_v2';

/** Dernière liste du Bureau connue de ce navigateur, sinon celle écrite dans le site. */
export function cachedBureauMembers(): BureauMember[] {
    try {
        const parsed = JSON.parse(localStorage.getItem(BUREAU_CACHE_KEY) ?? 'null');
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    } catch { /* stockage indisponible */ }
    return defaultBureauMembers;
}

export function cacheBureauMembers(members: BureauMember[]) {
    try { localStorage.setItem(BUREAU_CACHE_KEY, JSON.stringify(members)); } catch { /* stockage indisponible */ }
}

/** Liste du Bureau enregistrée dans le Sheet. null si elle est injoignable ou si rien n'a encore été enregistré. */
export async function fetchBureauMembers(): Promise<BureauMember[] | null> {
    try {
        const res = await fetch(`${import.meta.env.VITE_API_URL || ''}/api/team/members`);
        const data = await res.json();
        if (!data?.success || !Array.isArray(data.members) || data.members.length === 0) return null;
        cacheBureauMembers(data.members);
        return data.members;
    } catch {
        return null;
    }
}

export function getBureauPresident(): { name: string; role: string } {
    const pres = cachedBureauMembers().find(
        m =>
            m.role &&
            (m.role.toLowerCase().trim() === 'président' ||
             m.role.toLowerCase().trim() === 'présidente' ||
             (m.role.toLowerCase().includes('président') && !m.role.toLowerCase().includes('vice')))
    );
    if (pres) {
        const fullName = `${pres.firstName || ''} ${pres.lastName || ''}`.trim();
        return {
            name: fullName || 'Samy Rabhi',
            role: pres.role || 'Président'
        };
    }

    return { name: 'Le Bureau Phoenix EDC', role: 'Présidence' };
}

export const defaultPoles: PoleTeam[] = polesRaw as PoleTeam[];
