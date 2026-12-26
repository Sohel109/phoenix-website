import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { RefreshCw, UserCog } from 'lucide-react';
import { PlanningLayout } from './PlanningLayout';
import { PlanningPageHeader } from '../../components/planning/PlanningPageHeader';
import { TeamGroupCard } from '../../components/planning/TeamGroupCard';
import { TeamAccountsCard, TeamNewMemberCard } from '../../components/planning/TeamAccountsCard';
import { primaryButtonClass, secondaryButtonClass } from '../../components/planning/childrenStyles';
import { usePlanning } from '../../context/PlanningContext';
import { useTeam } from '../../hooks/useTeam';
import { setBureauApi, setProjectChefsApi } from '../../data/planningData';
import { isChefOf } from '../../data/teamResponse';
import { projectsData } from '../../data/projectsData';

const sectionTitle = 'text-xl font-display text-white tracking-wide mb-4';

export function PlanningEquipe() {
    const { currentUser, logout, refreshUsers, setEditModeActive } = usePlanning();
    const navigate = useNavigate();
    const { data, loading, error, reload } = useTeam();
    const [notice, setNotice] = useState<string | null>(null);

    if (!currentUser) return null;
    if (currentUser.role !== 'bureau' && currentUser.role !== 'chef_projet') return <Navigate to="/planning" replace />;

    const token = currentUser.token ?? '';
    const needsLogin = error?.code === 'unauthenticated';
    const reconnect = () => {
        logout();
        navigate('/planning/login');
    };

    const done = async (message: string) => {
        setNotice(message);
        await Promise.all([reload(), refreshUsers()]);
    };

    /** Enregistre un changement de responsables. Si on a changé ses propres droits, il faut se reconnecter. */
    const change = async (request: Promise<{ success: boolean; message: string }>, touched: string[], message: string): Promise<string | null> => {
        const result = await request;
        if (!result.success) return result.message || "L'enregistrement a échoué. Réessayez.";
        if (touched.includes(currentUser.id)) {
            void refreshUsers();
            reconnect();
            return null;
        }
        await done(message);
        return null;
    };

    const members = data?.members ?? [];
    const projects = projectsData.filter((p) => data?.projectIds.includes(p.id)).sort((a, b) => a.name.localeCompare(b.name, 'fr'));

    return (
        <PlanningLayout title="Équipe">
            <PlanningPageHeader
                icon={<UserCog size={16} />}
                section="Gestion"
                title="Équipe"
                description={currentUser.role === 'bureau'
                    ? 'Changez les chefs de projet, le Bureau et les comptes. Le Google Sheet se met à jour tout seul.'
                    : "Ajoutez des membres et confiez votre projet à de nouveaux chefs."}
            />

            {loading && !data && <p className="text-[#ECDDFD]/70 text-sm">Chargement...</p>}

            {error && (
                <div role="alert" className="mb-6 p-5 rounded-2xl bg-[#2D0A32]/90 border border-[#EC602B]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <p className="text-sm text-[#ECDDFD]/85">{error.message}</p>
                    {needsLogin
                        ? <button type="button" onClick={reconnect} className={primaryButtonClass}>Se reconnecter</button>
                        : (
                            <button type="button" onClick={() => void reload()} disabled={loading} className={`${secondaryButtonClass} flex items-center justify-center gap-2`}>
                                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Réessayer
                            </button>
                        )}
                </div>
            )}

            {notice && <p role="status" className="mb-6 text-sm text-emerald-300">{notice}</p>}

            {data && (
                <div className="space-y-10">
                    <section>
                        <h2 className={sectionTitle}>Chefs de projet</h2>
                        {projects.length === 0 && <p className="text-sm text-[#ECDDFD]/70">Aucun projet n'est rattaché à votre compte. Contactez le Bureau.</p>}
                        <div className="grid gap-5 lg:grid-cols-2 items-start">
                            {projects.map((project) => (
                                <TeamGroupCard
                                    key={project.id}
                                    title={project.name}
                                    current={members.filter((m) => isChefOf(m, project.id))}
                                    members={members}
                                    currentUserId={currentUser.id}
                                    actionLabel="Confier le projet"
                                    emptyLabel="Aucun chef de projet enregistré."
                                    canRemove={(m) => data.isBureau || m.id === currentUser.id}
                                    disabled={loading}
                                    onSubmit={(add, remove) => change(
                                        setProjectChefsApi(currentUser.id, project.id, add, remove, token),
                                        [...add, ...remove],
                                        `${project.name} : chefs de projet enregistrés. Ils verront leur nouvel accès à leur prochaine connexion.`
                                    )}
                                />
                            ))}
                        </div>
                    </section>

                    {!data.isBureau && (
                        <section>
                            <h2 className={sectionTitle}>Nouveau membre</h2>
                            <TeamNewMemberCard members={members} defaultProjectId={projects[0]?.id ?? null} requesterId={currentUser.id} token={token} disabled={loading} onDone={done} />
                        </section>
                    )}

                    {data.isBureau && (
                        <>
                            <section>
                                <h2 className={sectionTitle}>Bureau</h2>
                                <TeamGroupCard
                                    title="Accès Bureau"
                                    description="Ces personnes gèrent tout l'espace membre. Pour une passation, ajoutez le nouveau Bureau puis retirez l'ancien."
                                    current={members.filter((m) => m.role === 'bureau' && m.id !== data.guardianId)}
                                    members={members.filter((m) => m.id !== data.guardianId)}
                                    currentUserId={currentUser.id}
                                    actionLabel="Changer le Bureau"
                                    emptyLabel="Aucun membre du Bureau."
                                    canRemove={() => true}
                                    disabled={loading}
                                    onSubmit={(add, remove) => change(
                                        setBureauApi(currentUser.id, add, remove, token),
                                        [...add, ...remove],
                                        'Bureau enregistré. Pensez aussi à mettre à jour la page publique.'
                                    )}
                                />
                                <p className="mt-4 text-sm text-[#ECDDFD]/70">
                                    Les noms, rôles et photos vus par les visiteurs se changent sur la page publique.{' '}
                                    <button
                                        type="button"
                                        onClick={() => { setEditModeActive(true); navigate('/association'); }}
                                        className="text-white underline underline-offset-4 cursor-pointer"
                                    >
                                        Modifier la page du Bureau
                                    </button>
                                </p>
                            </section>

                            <section>
                                <h2 className={sectionTitle}>Comptes</h2>
                                <TeamAccountsCard members={members} guardianId={data.guardianId} requesterId={currentUser.id} token={token} disabled={loading} onDone={done} />
                            </section>
                        </>
                    )}
                </div>
            )}
        </PlanningLayout>
    );
}
