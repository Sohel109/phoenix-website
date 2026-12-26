import { useMemo, useState } from 'react';
import { Search, UserMinus, UserPlus, X } from 'lucide-react';
import type { TeamMember } from '../../data/teamResponse';
import { cardClass, primaryButtonClass, secondaryButtonClass } from './childrenStyles';

interface TeamGroupCardProps {
    title: string;
    description?: string;
    /** Personnes en place. */
    current: TeamMember[];
    members: TeamMember[];
    currentUserId: string;
    /** Le bouton qui ouvre la modification, par exemple « Confier le projet ». */
    actionLabel: string;
    emptyLabel: string;
    canRemove: (member: TeamMember) => boolean;
    disabled: boolean;
    /** Renvoie un message d'erreur à afficher, ou null si le changement est enregistré. */
    onSubmit: (addIds: string[], removeIds: string[]) => Promise<string | null>;
}

const MAX_RESULTS = 8;
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Un groupe de responsables (chefs d'un projet, ou Bureau) : on ajoute et on retire, puis on enregistre tout d'un coup. */
export function TeamGroupCard({ title, description, current, members, currentUserId, actionLabel, emptyLabel, canRemove, disabled, onSubmit }: TeamGroupCardProps) {
    const [editing, setEditing] = useState(false);
    const [addIds, setAddIds] = useState<string[]>([]);
    const [removeIds, setRemoveIds] = useState<string[]>([]);
    const [query, setQuery] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const added = members.filter((m) => addIds.includes(m.id));
    const wanted = normalize(query.trim());
    const results = useMemo(() => {
        if (!wanted) return [];
        return members.filter((m) => !addIds.includes(m.id) && !current.some((c) => c.id === m.id) && normalize(m.name).includes(wanted));
    }, [members, current, addIds, wanted]);

    const remaining = current.length - removeIds.length + added.length;
    const changed = addIds.length + removeIds.length > 0;
    const locked = busy || disabled;

    const close = () => {
        setEditing(false);
        setAddIds([]);
        setRemoveIds([]);
        setQuery('');
        setError(null);
    };

    const submit = async () => {
        const names = (list: TeamMember[]) => list.map((m) => m.name).join(', ');
        const leaving = current.filter((m) => removeIds.includes(m.id));
        const lines = [title];
        if (added.length > 0) lines.push(`Ajout : ${names(added)}`);
        if (leaving.length > 0) lines.push(`Retrait : ${names(leaving)}`);
        if (removeIds.includes(currentUserId)) lines.push('Vous perdrez ces droits et devrez vous reconnecter.');
        if (!window.confirm(lines.join('\n'))) return;
        setBusy(true);
        setError(null);
        const problem = await onSubmit(addIds, removeIds);
        setBusy(false);
        if (problem) setError(problem);
        else close();
    };

    return (
        <section className={cardClass} aria-label={title}>
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="text-white font-bold tracking-wide">{title}</h3>
                    {description && <p className="text-sm text-[#ECDDFD]/70 mt-1 max-w-xl">{description}</p>}
                </div>
                {!editing && (
                    <button type="button" disabled={disabled} onClick={() => setEditing(true)} className={secondaryButtonClass}>{actionLabel}</button>
                )}
            </div>

            <ul className="mt-4 space-y-1">
                {current.length === 0 && added.length === 0 && <li className="text-sm text-[#ECDDFD]/60">{emptyLabel}</li>}
                {current.map((member) => {
                    const leaving = removeIds.includes(member.id);
                    return (
                        <li key={member.id} className="flex items-center justify-between gap-3 min-h-[2.75rem]">
                            <span className={`text-sm min-w-0 break-words ${leaving ? 'line-through text-[#ECDDFD]/50' : 'text-white'}`}>
                                {member.name}{member.id === currentUserId ? ' (vous)' : ''}
                            </span>
                            {editing && canRemove(member) && (
                                <button
                                    type="button"
                                    disabled={locked}
                                    onClick={() => setRemoveIds((ids) => (leaving ? ids.filter((id) => id !== member.id) : [...ids, member.id]))}
                                    aria-label={leaving ? `Garder ${member.name}` : `Retirer ${member.name}`}
                                    className="shrink-0 min-h-[2.75rem] px-3 flex items-center gap-1.5 text-xs text-[#ECDDFD]/80 hover:text-white cursor-pointer disabled:opacity-60"
                                >
                                    {leaving ? 'Garder' : <><UserMinus size={14} aria-hidden="true" /> Retirer</>}
                                </button>
                            )}
                        </li>
                    );
                })}
                {added.map((member) => (
                    <li key={member.id} className="flex items-center justify-between gap-3 min-h-[2.75rem]">
                        <span className="text-sm text-emerald-300 min-w-0 break-words">{member.name} <span className="text-xs">(nouveau)</span></span>
                        <button
                            type="button"
                            disabled={locked}
                            onClick={() => setAddIds((ids) => ids.filter((id) => id !== member.id))}
                            aria-label={`Annuler l'ajout de ${member.name}`}
                            className="shrink-0 w-11 h-11 flex items-center justify-center text-[#ECDDFD]/80 hover:text-white cursor-pointer"
                        >
                            <X size={15} aria-hidden="true" />
                        </button>
                    </li>
                ))}
            </ul>

            {editing && (
                <div className="mt-4 pt-4 border-t border-[#6F2B75]/40">
                    <div className="relative">
                        <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#ECDDFD]/50" aria-hidden="true" />
                        <input
                            type="search"
                            value={query}
                            disabled={locked}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Chercher la personne à ajouter"
                            aria-label={`Chercher la personne à ajouter : ${title}`}
                            className="w-full pl-10 pr-3.5 py-3 rounded-xl bg-[#1F0422] border border-[#6F2B75]/50 text-white text-sm placeholder-white/40 focus:outline-none focus:border-[#EC602B]"
                        />
                    </div>
                    {wanted && (
                        <ul className="mt-1">
                            {results.slice(0, MAX_RESULTS).map((member) => (
                                <li key={member.id}>
                                    <button
                                        type="button"
                                        disabled={locked}
                                        onClick={() => { setAddIds((ids) => [...ids, member.id]); setQuery(''); }}
                                        className="w-full min-h-[2.75rem] px-3 flex items-center gap-2 text-left text-sm text-[#ECDDFD] hover:bg-white/5 rounded-lg cursor-pointer"
                                    >
                                        <UserPlus size={14} className="text-[#EC602B] shrink-0" aria-hidden="true" />
                                        {member.name}
                                    </button>
                                </li>
                            ))}
                            {results.length === 0 && <li className="px-3 py-3 text-sm text-[#ECDDFD]/60">Aucun autre compte ne correspond.</li>}
                            {results.length > MAX_RESULTS && <li className="px-3 py-2 text-xs text-[#ECDDFD]/60">{results.length - MAX_RESULTS} autres : précisez le nom.</li>}
                        </ul>
                    )}
                    {changed && remaining < 1 && <p className="mt-3 text-sm text-[#FF7E2E]">Ajoutez au moins une personne avant de retirer la dernière.</p>}
                    {error && <p role="alert" className="mt-3 text-sm text-[#FF7E2E]">{error}</p>}
                    <div className="mt-4 flex flex-wrap gap-2.5">
                        <button type="button" disabled={locked || !changed || remaining < 1} onClick={() => void submit()} className={primaryButtonClass}>
                            {busy ? 'Enregistrement...' : 'Enregistrer'}
                        </button>
                        <button type="button" disabled={busy} onClick={close} className={secondaryButtonClass}>Annuler</button>
                    </div>
                </div>
            )}
        </section>
    );
}
