import { useState } from 'react';
import { Plus } from 'lucide-react';
import { projectsData } from '../../data/projectsData';
import { GUARDIAN_LABEL, roleLabel } from '../../data/roleLabel';
import { removeTeamMemberApi, saveTeamMemberApi, sendTeamAccessApi, setGuardianApi } from '../../data/planningData';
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
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function AccountForm({ member, canNameGuardian = false, defaultProjectId = null, requesterId, token, onClose, onDone }: { member: TeamMember | null; canNameGuardian?: boolean; defaultProjectId?: number | null; requesterId: string; token: string; onClose: () => void; onDone: TeamAccountsCardProps['onDone'] }) {
    const initialProject = member ? (member.projectIds[0] ?? null) : defaultProjectId;
    const [name, setName] = useState(member?.name ?? '');
    const [email, setEmail] = useState(member?.email ?? '');
    const [projectId, setProjectId] = useState<number | null>(initialProject);
    const [withAccess, setWithAccess] = useState(true);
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
            ...(member ? {} : { sendAccess: withAccess }),
        }, token),
        (data) => {
            if (member) return `${name.trim()} : modifications enregistrées.`;
            if (!withAccess) return `Compte de ${name.trim()} créé. Ses accès ne sont pas encore envoyés.`;
            return data?.mailSent === true
                ? `Compte créé. Les accès sont partis à ${email.trim()} (identifiant : ${String(data.login)}).`
                : `Compte créé (identifiant : ${String(data?.login)}), mais l'e-mail n'est pas parti. Réessayez plus tard avec « Envoyer les accès ».`;
        }
    );

    const sendAccess = () => {
        if (!member || !window.confirm(member.canSendFirstAccess ? `Envoyer ses accès à ${member.email} ?` : `Envoyer un nouveau mot de passe à ${member.email} ? L'ancien ne marchera plus.`)) return;
        void run(() => sendTeamAccessApi(requesterId, member.id, token), () => `Accès envoyés à ${member.name}.`);
    };

    const nameGuardian = () => {
        if (!member || !window.confirm(`Donner le grade « ${GUARDIAN_LABEL} » à ${member.name} ? Une seule personne peut l'avoir, et elle seule pourra ensuite le transmettre.`)) return;
        void run(() => setGuardianApi(requesterId, member.id, token), () => `${member.name} est ${GUARDIAN_LABEL}. Le grade s'affichera à sa prochaine connexion.`);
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
            {!member && (
                <label className="flex items-center gap-3 min-h-[2.75rem] text-sm text-white cursor-pointer">
                    <input type="checkbox" checked={withAccess} onChange={(e) => setWithAccess(e.target.checked)} className="w-5 h-5 accent-[#EC602B] shrink-0" />
                    Lui envoyer ses accès par e-mail
                </label>
            )}
            {member?.login && <p className="text-sm text-[#ECDDFD]/70">Identifiant de connexion : <span className="text-white">{member.login}</span></p>}
            {error && <p role="alert" className="text-sm text-[#FF7E2E]">{error}</p>}
            <div className="flex flex-wrap gap-2.5">
                <button type="submit" disabled={busy} className={primaryButtonClass}>{busy ? 'Enregistrement...' : member ? 'Enregistrer' : 'Créer le compte'}</button>
                <button type="button" disabled={busy} onClick={onClose} className={secondaryButtonClass}>Annuler</button>
                {member?.email && <button type="button" disabled={busy} onClick={sendAccess} className={secondaryButtonClass}>{member.canSendFirstAccess ? 'Envoyer les accès' : 'Renvoyer les accès'}</button>}
                {canNameGuardian && <button type="button" disabled={busy} onClick={nameGuardian} className={secondaryButtonClass}>Nommer {GUARDIAN_LABEL}</button>}
                {member && member.role !== 'bureau' && (
                    <button type="button" disabled={busy} onClick={remove} className="px-3 py-2.5 text-xs text-rose-300 hover:text-rose-200 underline underline-offset-2 cursor-pointer disabled:opacity-60">Supprimer le compte</button>
                )}
            </div>
        </form>
    );
}

interface TeamNewMemberCardProps extends TeamAccountsCardProps {
    /** Projet proposé d'office : le premier du chef. */
    defaultProjectId: number | null;
}

/** Pour un chef de projet : ajouter un membre, et envoyer leurs accès aux tuteurs de ses projets qui ne les ont pas eus. */
export function TeamNewMemberCard({ members, defaultProjectId, requesterId, token, disabled, onDone }: TeamNewMemberCardProps) {
    const [open, setOpen] = useState(false);
    const [sending, setSending] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const waiting = members.filter((m) => m.canSendFirstAccess);

    const send = async (member: TeamMember) => {
        if (!window.confirm(`Envoyer ses accès à ${member.name} ?`)) return;
        setSending(member.id);
        setError(null);
        const result = await sendTeamAccessApi(requesterId, member.id, token);
        if (result.success) await onDone(`Accès envoyés à ${member.name}.`);
        else setError(result.message || "L'envoi a échoué. Réessayez.");
        setSending(null);
    };

    return (
        <section className={cardClass} aria-label="Nouveau membre">
            {open
                ? <AccountForm member={null} defaultProjectId={defaultProjectId} requesterId={requesterId} token={token} onClose={() => setOpen(false)} onDone={onDone} />
                : (
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-sm text-[#ECDDFD]/70">Créez le compte d'une personne qui rejoint l'association.</p>
                        <button type="button" disabled={disabled} onClick={() => setOpen(true)} className={`${primaryButtonClass} flex items-center gap-1.5`}>
                            <Plus size={14} aria-hidden="true" /> Nouveau membre
                        </button>
                    </div>
                )}
            {waiting.length > 0 && (
                <div className="mt-5 pt-4 border-t border-[#6F2B75]/40">
                    <h3 className="text-white font-bold tracking-wide">Accès pas encore envoyés</h3>
                    <ul className="mt-2 space-y-1">
                        {waiting.map((member) => (
                            <li key={member.id} className="flex items-center justify-between gap-3 min-h-[2.75rem]">
                                <span className="text-sm text-white min-w-0 break-words">{member.name}</span>
                                <button type="button" disabled={disabled || sending !== null} onClick={() => void send(member)} aria-label={`Envoyer les accès à ${member.name}`} className={`${secondaryButtonClass} shrink-0`}>
                                    {sending === member.id ? 'Envoi...' : 'Envoyer les accès'}
                                </button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {error && <p role="alert" className="mt-3 text-sm text-[#FF7E2E]">{error}</p>}
        </section>
    );
}

/** Réservé au Bureau : créer, modifier et supprimer les comptes. */
export function TeamAccountsCard({ members, guardianId, requesterId, token, disabled, onDone }: TeamAccountsCardProps & { guardianId: string | null }) {
    /** Compte ouvert, « new » pour une création. */
    const [open, setOpen] = useState<string | null>(null);
    const [query, setQuery] = useState('');
    const wanted = normalize(query.trim());
    const visible = members
        .filter((m) => !wanted || normalize(m.name).includes(wanted))
        .sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base' }));
    const form = (member: TeamMember | null) => (
        <AccountForm
            member={member}
            canNameGuardian={member?.role === 'bureau' && member.id !== guardianId && (guardianId === null || guardianId === requesterId)}
            requesterId={requesterId} token={token} onClose={() => setOpen(null)} onDone={onDone} />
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
                                {[roleLabel(member.role, member.id === guardianId), ...member.projectIds.map(projectName)].join(' · ')}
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
