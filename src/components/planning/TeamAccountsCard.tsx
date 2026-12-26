import { useState } from 'react';
import { Plus } from 'lucide-react';
import { projectsData } from '../../data/projectsData';
import { removeTeamMemberApi, saveTeamMemberApi, sendTeamAccessApi } from '../../data/planningData';
import type { TeamMember } from '../../data/teamResponse';
import { cardClass, primaryButtonClass, secondaryButtonClass } from './childrenStyles';

interface TeamAccountsCardProps {
    members: TeamMember[];
    requesterId: string;
    token: string;
    disabled: boolean;
    /** Recharge l'équipe après un changement et affiche le message de réussite. */
    onDone: (notice: string) => Promise<void>;
}

const inputClass = 'w-full px-3.5 py-3 rounded-xl bg-[#1F0422] border border-[#6F2B75]/50 text-white text-sm placeholder-white/40 focus:outline-none focus:border-[#EC602B]';
const labelClass = 'block text-sm text-[#ECDDFD]/85 mb-1';
const projects = [...projectsData].sort((a, b) => a.name.localeCompare(b.name, 'fr'));
const projectName = (id: number) => projectsData.find((p) => p.id === id)?.name ?? `Projet ${id}`;
const roleLabel = (role: string) => (role === 'bureau' ? 'Bureau' : role === 'chef_projet' ? 'Chef de projet' : 'Tuteur');
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function AccountForm({ member, requesterId, token, onClose, onDone }: { member: TeamMember | null; requesterId: string; token: string; onClose: () => void; onDone: TeamAccountsCardProps['onDone'] }) {
    const initialProject = member?.projectIds[0] ?? null;
    const [name, setName] = useState(member?.name ?? '');
    const [email, setEmail] = useState(member?.email ?? '');
    const [projectId, setProjectId] = useState<number | null>(initialProject);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const run = async (action: () => Promise<{ success: boolean; message: string; data?: Record<string, unknown> }>, notice: (data?: Record<string, unknown>) => string) => {
        setBusy(true);
        setError(null);
        const result = await action();
        if (!result.success) {
            setError(result.message || "L'enregistrement a échoué. Réessayez.");
            setBusy(false);
            return;
        }
        await onDone(notice(result.data));
        onClose();
    };

    const save = () => run(
        () => saveTeamMemberApi(requesterId, {
            userId: member?.id,
            name,
            email,
            // Projet non touché : on ne l'envoie pas, un membre peut en avoir plusieurs.
            ...(member && projectId === initialProject ? {} : { projectId }),
        }, token),
        (data) => {
            if (member) return `${name.trim()} : modifications enregistrées.`;
            return data?.mailSent === true
                ? `Compte créé. Les accès sont partis à ${email.trim()} (identifiant : ${String(data.login)}).`
                : `Compte créé (identifiant : ${String(data?.login)}), mais l'e-mail n'est pas parti. Ouvrez le compte pour renvoyer les accès.`;
        }
    );

    const sendAccess = () => {
        if (!member || !window.confirm(`Envoyer un nouveau mot de passe à ${member.email} ? L'ancien ne marchera plus.`)) return;
        void run(() => sendTeamAccessApi(requesterId, member.id, token), () => `Nouveaux accès envoyés à ${member.name}.`);
    };

    const remove = () => {
        if (!member || !window.confirm(`Supprimer le compte de ${member.name} ? Cette personne ne pourra plus se connecter et disparaîtra du récapitulatif des heures.`)) return;
        void run(() => removeTeamMemberApi(requesterId, member.id, token), () => `Le compte de ${member.name} est supprimé.`);
    };

    return (
        <form className="py-4 space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }}>
            <div className="grid gap-4 sm:grid-cols-3">
                <label><span className={labelClass}>Prénom et nom</span>
                    <input required minLength={2} maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
                </label>
                <label><span className={labelClass}>Adresse e-mail</span>
                    <input type="email" required={!member} value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
                </label>
                <label><span className={labelClass}>Projet</span>
                    <select value={projectId ?? ''} onChange={(e) => setProjectId(e.target.value ? Number(e.target.value) : null)} className={inputClass}>
                        <option value="">Aucun</option>
                        {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select>
                </label>
            </div>
            {member?.login && <p className="text-sm text-[#ECDDFD]/70">Identifiant de connexion : <span className="text-white">{member.login}</span></p>}
            {error && <p role="alert" className="text-sm text-[#FF7E2E]">{error}</p>}
            <div className="flex flex-wrap gap-2.5">
                <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? 'Enregistrement...' : member ? 'Enregistrer' : 'Créer et envoyer les accès'}</button>
                <button type="button" disabled={busy} onClick={onClose} className={secondaryButtonClass}>Annuler</button>
                {member?.email && <button type="button" disabled={busy} onClick={sendAccess} className={secondaryButtonClass}>Renvoyer les accès</button>}
                {member && member.role !== 'bureau' && (
                    <button type="button" disabled={busy} onClick={remove} className="px-3 py-2.5 text-xs text-rose-300 hover:text-rose-200 underline underline-offset-2 cursor-pointer disabled:opacity-60">Supprimer le compte</button>
                )}
            </div>
        </form>
    );
}

/** Réservé au Bureau : créer, modifier et supprimer les comptes. */
export function TeamAccountsCard({ members, requesterId, token, disabled, onDone }: TeamAccountsCardProps) {
    /** Compte ouvert, « new » pour une création. */
    const [open, setOpen] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const wanted = normalize(query.trim());
    const visible = members
        .filter((m) => !wanted || normalize(m.name).includes(wanted))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    const form = (member: TeamMember | null) => (
        <AccountForm member={member} requesterId={requesterId} token={token} onClose={() => setOpen(null)} onDone={onDone} />
    );

    return (
        <section className={cardClass} aria-label="Comptes">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un membre" aria-label="Chercher un membre" className={`${inputClass} sm:max-w-xs`} />
                <button type="button" disabled={disabled} onClick={() => setOpen('new')} className={`${primaryButtonClass} flex items-center gap-1.5`}>
                    <Plus size={14} aria-hidden="true" /> Nouveau membre
                </button>
            </div>
            {open === 'new' && form(null)}
            <ul className="mt-4 divide-y divide-[#6F2B75]/30">
                {visible.map((member) => (
                    <li key={member.id}>
                        <button
                            type="button"
                            disabled={disabled}
                            aria-expanded={open === member.id}
                            onClick={() => setOpen(open === member.id ? null : member.id)}
                            className="w-full min-h-[3rem] py-2 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-white/5"
                        >
                            <span className="text-sm text-white min-w-0 break-words">{member.name}</span>
                            <span className="text-xs text-[#ECDDFD]/70 text-right">
                                {[roleLabel(member.role), ...member.projectIds.map(projectName)].join(' · ')}
                            </span>
                        </button>
                        {open === member.id && form(member)}
                    </li>
                ))}
                {visible.length === 0 && <li className="py-4 text-sm text-[#ECDDFD]/60">Aucun membre ne correspond.</li>}
            </ul>
        </section>
    );
}
