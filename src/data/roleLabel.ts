/** Nom du grade de la personne qui gère le site : mêmes droits que le Bureau. */
export const GUARDIAN_LABEL = 'Architecte du site';

export function roleLabel(role: string | undefined, isGuardian = false): string {
    if (role === 'bureau') return isGuardian ? GUARDIAN_LABEL : 'Bureau';
    return role === 'chef_projet' ? 'Chef de projet' : 'Tuteur';
}
