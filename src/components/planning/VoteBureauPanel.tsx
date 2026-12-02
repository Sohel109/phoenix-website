import { useState } from 'react';
import { Award, CalendarDays, Camera, EyeOff, FileText } from 'lucide-react';
import { publishWinnerApi, setVoteCandidateApi, setVoteDatesApi } from '../../data/planningData';
import type { VoteData, VoteDates } from '../../data/planningData';
import { NomineeProfileEditor } from './NomineeProfileEditor';

interface VoteBureauPanelProps {
    data: VoteData;
    requesterId: string;
    token: string;
    onChanged: () => void | Promise<void>;
    /** Vrai quand la page est déjà en train d'envoyer ou de recharger : évite deux actions simultanées. */
    disabled?: boolean;
}

function formatMonthLabel(monthKey: string): string {
    const [y, m] = monthKey.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' });
}

function formatDayLabel(key: string): string {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Dernier jour du mois suivant : un vote peut se prolonger jusque-là au plus. */
function lastDayOfNextMonth(monthKey: string): string {
    const [y, m] = monthKey.split('-').map(Number);
    const end = new Date(y, m + 1, 0);
    return `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
}

interface VoteDatesRowProps {
    dates: VoteDates;
    isCurrent: boolean;
    isOpen: boolean;
    busy: boolean;
    onSave: (opensOn: string, closesOn: string) => void;
    onReset: () => void;
}

function VoteDatesRow({ dates, isCurrent, isOpen, busy, onSave, onReset }: VoteDatesRowProps) {
    const [opensOn, setOpensOn] = useState(dates.opensOn);
    const [closesOn, setClosesOn] = useState(dates.closesOn);
    const changed = opensOn !== dates.opensOn || closesOn !== dates.closesOn;
    const valid = Boolean(opensOn && closesOn && opensOn <= closesOn);
    const status = isCurrent ? (isOpen ? 'en cours' : 'terminé') : 'à venir';
    const inputClass = 'px-3 py-2 rounded-xl bg-[#1F0422]/70 text-white border border-[#6F2B75]/40 text-sm [color-scheme:dark] disabled:opacity-60';
    const idBase = `vote-dates-${dates.monthKey}`;

    return (
        <li className="py-3 first:pt-0 last:pb-0">
            <p className="text-sm text-white font-bold mb-1">
                Vote de {formatMonthLabel(dates.monthKey)} <span className="font-normal text-[#ECDDFD]/70">({status})</span>
            </p>
            <p className="text-xs text-[#ECDDFD]/70 mb-3">
                Du {formatDayLabel(dates.opensOn)} au {formatDayLabel(dates.closesOn)} inclus
                {dates.custom ? ', dates choisies par le Bureau.' : ' : les 7 derniers jours du mois, par défaut.'}
            </p>
            <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                <label className="flex flex-col gap-1 text-xs text-[#ECDDFD]/80" htmlFor={`${idBase}-open`}>
                    Ouverture
                    <input
                        id={`${idBase}-open`}
                        type="date"
                        value={opensOn}
                        min={`${dates.monthKey}-01`}
                        max={closesOn || undefined}
                        disabled={busy}
                        onChange={(e) => setOpensOn(e.target.value)}
                        className={inputClass}
                    />
                </label>
                <label className="flex flex-col gap-1 text-xs text-[#ECDDFD]/80" htmlFor={`${idBase}-close`}>
                    Fermeture (incluse)
                    <input
                        id={`${idBase}-close`}
                        type="date"
                        value={closesOn}
                        min={opensOn || undefined}
                        max={lastDayOfNextMonth(dates.monthKey)}
                        disabled={busy}
                        onChange={(e) => setClosesOn(e.target.value)}
                        className={inputClass}
                    />
                </label>
                <button
                    type="button"
                    disabled={busy || !changed || !valid}
                    onClick={() => onSave(opensOn, closesOn)}
                    className={`${buttonClass} btn-phoenix-gradient text-white border-transparent`}
                >
                    Enregistrer
                </button>
                {dates.custom && (
                    <button
                        type="button"
                        disabled={busy}
                        onClick={onReset}
                        className={`${buttonClass} bg-[#1F0422]/70 text-[#ECDDFD]/80 hover:bg-[#6F2B75]/40 hover:text-white border-[#6F2B75]/40`}
                    >
                        Dates par défaut
                    </button>
                )}
            </div>
        </li>
    );
}

const cardClass = 'p-6 rounded-2xl bg-[#2D0A32]/90 border border-[#6F2B75]/40 backdrop-blur-md shadow-soft-lg';
const buttonClass =
    'px-5 py-2.5 rounded-full font-school text-xs uppercase tracking-wider transition-all border disabled:opacity-60';

export function VoteBureauPanel({ data, requesterId, token, onChanged, disabled = false }: VoteBureauPanelProps) {
    const [working, setWorking] = useState(false);
    const busy = working || disabled;
    const [error, setError] = useState<string | null>(null);
    const [datesError, setDatesError] = useState<string | null>(null);
    const [choice, setChoice] = useState('');
    const [editingId, setEditingId] = useState<string | null>(null);

    if (!data.bureau) return null;
    const { counts, members, voteDates } = data.bureau;
    const totalVotes = counts.reduce((sum, c) => sum + c.count, 0);
    const selectedCount = members.filter((m) => m.selected).length;
    const selectedWinner = choice || data.winner?.userId || counts[0]?.userId || '';

    const run = async (action: () => Promise<{ success: boolean; message: string }>, showError: (m: string | null) => void = setError) => {
        setWorking(true);
        setError(null);
        setDatesError(null);
        const result = await action();
        if (!result.success) showError(result.message);
        await onChanged();
        setWorking(false);
    };

    return (
        <section className="mt-10 space-y-5" aria-label="Espace Bureau du vote">
            <div className="flex items-center gap-2">
                <EyeOff size={16} className="text-[#EC602B]" />
                <h2 className="text-xs font-school font-bold uppercase tracking-widest text-[#ECDDFD]/70">
                    Réservé au Bureau : les électeurs ne voient pas ces informations
                </h2>
            </div>

            {voteDates && voteDates.length > 0 && (
                <div className={cardClass}>
                    <h3 className="text-white font-bold tracking-wide mb-1 flex items-center gap-2">
                        <CalendarDays size={16} className="text-[#EC602B]" />
                        Dates du vote
                    </h3>
                    <p className="text-[#ECDDFD]/70 text-xs mb-4">
                        Le vote peut se prolonger sur le mois suivant, sans chevaucher le vote d'après. Les votes déjà faits sont gardés.
                    </p>
                    <ul className="divide-y divide-[#6F2B75]/30">
                        {voteDates.map((d) => (
                            <VoteDatesRow
                                // Nouvelle clé quand les dates enregistrées changent : les champs repartent des valeurs du serveur.
                                key={`${d.monthKey}-${d.opensOn}-${d.closesOn}`}
                                dates={d}
                                isCurrent={d.monthKey === data.monthKey}
                                isOpen={data.isOpen}
                                busy={busy}
                                onSave={(opensOn, closesOn) => void run(() => setVoteDatesApi(requesterId, { monthKey: d.monthKey, opensOn, closesOn }, token), setDatesError)}
                                onReset={() => void run(() => setVoteDatesApi(requesterId, { monthKey: d.monthKey, reset: true }, token), setDatesError)}
                            />
                        ))}
                    </ul>
                    {datesError && <p role="alert" className="text-sm text-red-300 mt-3">{datesError}</p>}
                </div>
            )}

            <div className={cardClass}>
                <h3 className="text-white font-bold tracking-wide mb-1">Décompte</h3>
                <p className="text-[#ECDDFD]/70 text-xs mb-4">
                    {totalVotes} vote{totalVotes > 1 ? 's' : ''} pour le vote ({formatMonthLabel(data.monthKey)}).
                </p>
                <ul className="divide-y divide-[#6F2B75]/30">
                    {counts.map((c) => (
                        <li key={c.userId} className="flex items-center justify-between py-2 text-sm">
                            <span className="text-white">{c.name}</span>
                            <span className="font-school text-[#ECDDFD]/80">
                                {c.count} voix
                            </span>
                        </li>
                    ))}
                </ul>
            </div>

            <div className={cardClass}>
                <h3 className="text-white font-bold tracking-wide mb-1">Candidats du vote ({formatMonthLabel(data.bureau.selectionMonthKey)})</h3>
                <p className="text-[#ECDDFD]/70 text-xs mb-1">
                    Cochez les membres proposés au vote. En général 5, mais il n'y a pas de limite. Personne n'est candidat tant que vous n'avez rien coché.
                </p>
                <p className="text-[#ECDDFD]/90 text-xs mb-4 font-bold">
                    {selectedCount} candidat{selectedCount > 1 ? 's' : ''} choisi{selectedCount > 1 ? 's' : ''}
                </p>
                {data.isOpen && selectedCount === 0 && (
                    <p role="alert" className="text-sm text-amber-300 mb-4">
                        Le vote est ouvert mais aucun candidat n'est choisi : les membres ne peuvent pas encore voter.
                    </p>
                )}
                <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1">
                    {members.map((m) => (
                        <li key={m.id} className="flex items-center justify-between gap-3">
                            <label className="flex items-center gap-3 py-1.5 text-sm text-white cursor-pointer min-w-0">
                                <input
                                    type="checkbox"
                                    checked={m.selected}
                                    disabled={busy}
                                    onChange={() => {
                                        // Décocher efface la fiche et met la photo à la corbeille.
                                        if (m.selected && m.profile && !window.confirm(`Retirer ${m.name} des nommés ? Sa fiche et sa photo seront supprimées.`)) return;
                                        void run(() => setVoteCandidateApi(requesterId, m.id, !m.selected, token));
                                    }}
                                    className="accent-[#EC602B] w-4 h-4 shrink-0"
                                />
                                <span className="truncate">{m.name}</span>
                            </label>
                            {m.selected && (
                                <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => setEditingId(m.id)}
                                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-school uppercase tracking-wider border border-[#EC602B]/50 text-[#EC602B] hover:bg-[#EC602B] hover:text-white transition-all disabled:opacity-60"
                                >
                                    {m.profile?.photoId ? <FileText size={12} /> : <Camera size={12} />}
                                    {m.profile ? 'Fiche' : 'Remplir la fiche'}
                                </button>
                            )}
                        </li>
                    ))}
                </ul>
                <p className="text-[#ECDDFD]/60 text-xs mt-3">
                    Chaque nommé a une fiche (photo, accomplissements, stats) visible dans la page Vote et, dès qu'elle a une photo, sur la page publique « Tuteur du mois ».
                </p>
            </div>

            <div className={cardClass}>
                <h3 className="text-white font-bold tracking-wide mb-1">Publication</h3>
                {data.winner ? (
                    <p className="text-sm text-[#ECDDFD]/85 mb-4 flex items-center gap-2">
                        <Award size={16} className="text-[#EC602B]" />
                        Gagnant publié : <span className="font-bold text-white">{data.winner.name}</span>
                    </p>
                ) : (
                    <p className="text-[#ECDDFD]/70 text-xs mb-4">
                        Rien n'est affiché sur le site tant que vous ne publiez pas. Vous pouvez aussi annoncer le gagnant en réunion ou sur les réseaux.
                    </p>
                )}
                <div className="flex flex-col sm:flex-row gap-3">
                    <label className="sr-only" htmlFor="vote-winner-select">Choisir le gagnant</label>
                    <select
                        id="vote-winner-select"
                        value={selectedWinner}
                        onChange={(e) => setChoice(e.target.value)}
                        disabled={busy}
                        className="flex-1 px-4 py-2.5 rounded-full bg-[#1F0422]/70 text-white border border-[#6F2B75]/40 text-sm"
                    >
                        {counts.map((c) => (
                            <option key={c.userId} value={c.userId}>
                                {c.name} ({c.count} voix)
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        disabled={busy || !selectedWinner}
                        onClick={() => void run(() => publishWinnerApi(requesterId, selectedWinner, token))}
                        className={`${buttonClass} btn-phoenix-gradient text-white border-transparent`}
                    >
                        Publier le gagnant
                    </button>
                    {data.winner && (
                        <button
                            type="button"
                            disabled={busy}
                            onClick={() => void run(() => publishWinnerApi(requesterId, null, token))}
                            className={`${buttonClass} bg-[#1F0422]/70 text-[#ECDDFD]/80 hover:bg-[#6F2B75]/40 hover:text-white border-[#6F2B75]/40`}
                        >
                            Dépublier
                        </button>
                    )}
                </div>
                {error && <p role="alert" className="text-sm text-red-300 mt-3">{error}</p>}
            </div>
            {editingId && (() => {
                const member = members.find((m) => m.id === editingId);
                return member ? (
                    <NomineeProfileEditor member={member} requesterId={requesterId} token={token} onClose={() => setEditingId(null)} onChanged={onChanged} />
                ) : null;
            })()}
        </section>
    );
}
