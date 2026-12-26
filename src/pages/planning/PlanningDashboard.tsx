import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calendar, CalendarCheck, User, CheckSquare, FileText, Sparkles, Bell, Globe, ArrowRight, Award, ClipboardCheck, Cookie, Newspaper, UserCog } from 'lucide-react';
import { PlanningLayout } from './PlanningLayout';
import { usePlanning } from '../../context/PlanningContext';
import { GUARDIAN_LABEL } from '../../data/roleLabel';
import { usePlanningNotifications } from '../../hooks/usePlanningNotifications';
import { useNewsAccess } from '../../hooks/useNewsAccess';
import { useVoteData } from '../../hooks/useVoteData';
import { projectsData } from '../../data/projectsData';

interface DashCard {
    icon: React.ReactNode;
    label: string;
    description: string;
    to: string;
    gradient: string;
    badge?: number;
    section: 'activite' | 'gestion';
    chefOnly?: boolean;
    bureauOnly?: boolean;
    newsOnly?: boolean;
}

const cards: DashCard[] = [
    {
        icon: <Calendar size={26} />,
        label: 'Mes disponibilités',
        description: 'Choisissez vos créneaux, semaine par semaine',
        to: '/planning/disponibilites',
        gradient: 'from-[#EC602B] to-[#F1885C]',
        section: 'activite',
    },
    {
        icon: <CalendarCheck size={26} />,
        label: 'Horaire',
        description: 'Le planning de la semaine',
        to: '/planning/horaire',
        gradient: 'from-[#6F2B75] to-[#EC602B]',
        section: 'activite',
    },
    {
        icon: <Sparkles size={26} />,
        label: 'Mes événements',
        description: 'Votre présence à SimONU, JEDC, Olympiades...',
        to: '/planning/mes-evenements',
        gradient: 'from-[#83338A] to-[#EC602B]',
        section: 'activite',
    },
    {
        icon: <Cookie size={26} />,
        label: 'Goûters',
        description: 'Inscrivez-vous et indiquez ce que vous apportez',
        to: '/planning/gouters',
        gradient: 'from-[#EC602B] to-[#F29C38]',
        section: 'activite',
    },
    {
        icon: <Award size={26} />,
        label: 'Tuteur du mois',
        description: 'Votez pour le tuteur du mois',
        to: '/planning/vote',
        gradient: 'from-[#83338A] to-[#EC602B]',
        section: 'activite',
    },
    {
        icon: <Newspaper size={26} />,
        label: 'Actualités',
        description: "Publiez les nouvelles de l'association",
        to: '/planning/actualites',
        gradient: 'from-[#EC602B] to-[#A043A8]',
        section: 'activite',
        newsOnly: true,
    },
    {
        icon: <Bell size={26} />,
        label: 'Notifications',
        description: 'Validations et présences à suivre',
        to: '/planning/notifications',
        gradient: 'from-[#EC602B] to-[#F29C38]',
        section: 'activite',
    },
    {
        icon: <User size={26} />,
        label: 'Mon compte',
        description: 'Vos heures, absences et attestation',
        to: '/planning/compte',
        gradient: 'from-[#6F2B75] to-[#A043A8]',
        section: 'activite',
    },
    {
        icon: <CheckSquare size={26} />,
        label: 'Valider les présences',
        description: 'Confirmez les présences, placez des membres',
        to: '/planning/validation',
        gradient: 'from-[#2E7D32] to-[#4CAF50]',
        section: 'gestion',
        chefOnly: true,
    },
    {
        icon: <ClipboardCheck size={26} />,
        label: 'Présence enfants',
        description: "Faites l'appel des enfants de votre projet",
        to: '/planning/presences-enfants',
        gradient: 'from-[#6F2B75] to-[#EC602B]',
        section: 'gestion',
    },
    {
        icon: <FileText size={26} />,
        label: 'Récapitulatif des heures',
        description: 'Bilan, ajout et export des heures',
        to: '/planning/recap',
        gradient: 'from-[#1976D2] to-[#42A5F5]',
        section: 'gestion',
        chefOnly: true,
    },
    {
        icon: <UserCog size={26} />,
        label: 'Équipe',
        description: 'Confiez un projet, gérez le Bureau et les comptes',
        to: '/planning/equipe',
        gradient: 'from-[#83338A] to-[#EC602B]',
        section: 'gestion',
        chefOnly: true,
    },
    {
        icon: <CheckSquare size={26} />,
        label: 'Valider les événements',
        description: 'Présences SimONU, JEDC, Olympiades...',
        to: '/planning/events',
        gradient: 'from-[#6F2B75] to-[#3B82F6]',
        section: 'gestion',
        bureauOnly: true,
    },
];

export function PlanningDashboard() {
    const { currentUser } = usePlanning();
    const { unreadCount } = usePlanningNotifications();
    const { data: voteData } = useVoteData();
    const isChef = currentUser?.role === 'chef_projet';
    const isBureau = currentUser?.role === 'bureau';
    const { canPublish: canPublishNews } = useNewsAccess();

    const myProjects = projectsData.filter(p => currentUser?.projectIds.includes(p.id));

    const visibleCards = cards.filter(c => {
        if (c.newsOnly) return canPublishNews;
        if (c.bureauOnly) return isBureau;
        if (c.chefOnly) return isChef || isBureau;
        return true;
    }).map(c => {
        if (c.to === '/planning/notifications') {
            return { ...c, badge: unreadCount };
        }
        // Les tuteurs font l'appel des séances où ils sont inscrits : l'entrée va dans leur activité, pas dans la gestion.
        if (c.to === '/planning/presences-enfants' && !isChef && !isBureau) {
            return { ...c, section: 'activite' as const, description: "Faites l'appel des séances où vous êtes inscrit" };
        }
        if (c.to === '/planning/equipe' && !isBureau) {
            return { ...c, description: 'Ajoutez un membre, confiez votre projet' };
        }
        return c;
    });

    return (
        <PlanningLayout showBack={false}>
            {/* Welcome banner */}
            <div className="mb-8 pt-2">
                <motion.div
                    initial={{ opacity: 0, y: -10 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                >
                    <div className="flex items-center gap-2 mb-1">
                        <span className="font-school text-xs uppercase tracking-widest text-[#ECDDFD]/70 font-semibold">
                            Espace Personnel
                        </span>
                        <span className="text-[#EC602B] text-xs">•</span>
                        <span className="font-script text-lg text-[#ECDDFD]/90">
                            Bienvenue
                        </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-3">
                        <h1 className="text-3xl sm:text-4xl font-display text-white tracking-wide">
                            {currentUser?.name}
                        </h1>
                        <span className="px-3.5 py-1 rounded-full text-xs font-school uppercase tracking-wider bg-[#6F2B75]/40 border border-[#ECDDFD]/30 text-[#ECDDFD]">
                            {currentUser?.isGuardian && isBureau ? GUARDIAN_LABEL : isBureau ? 'Membre du Bureau' : isChef ? 'Chef de Projet' : 'Tuteur Actif'}
                        </span>
                    </div>
                </motion.div>

                {/* My projects pills */}
                {myProjects.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 mt-4">
                        <span className="text-xs text-[#ECDDFD]/60 font-school uppercase tracking-wider mr-1">
                            {myProjects.length > 1 ? 'Projets :' : 'Projet :'}
                        </span>
                        {myProjects.map(p => (
                            <span
                                key={p.id}
                                className="px-3.5 py-1 rounded-full text-xs font-school uppercase tracking-wider bg-[#2D0A32]/90 border border-[#6F2B75]/40 text-[#ECDDFD] shadow-sm"
                            >
                                {p.name}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* Tuteur du mois : visible seulement quand le Bureau a publié le gagnant */}
            {voteData?.winner && (
                <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-8 p-5 rounded-xl bg-gradient-to-r from-[#6F2B75]/30 via-[#EC602B]/20 to-[#2A082D]/60 border border-[#EC602B]/40 flex items-center gap-3.5 backdrop-blur-md shadow-soft"
                >
                    <div className="w-11 h-11 rounded-lg bg-gradient-to-tr from-[#6F2B75] to-[#EC602B] text-white flex items-center justify-center shrink-0 shadow-soft">
                        <Award size={20} />
                    </div>
                    <div>
                        <p className="text-xs font-school uppercase tracking-widest text-[#ECDDFD]/70">Tuteur du mois</p>
                        <p className="text-base font-bold text-white tracking-wide">{voteData.winner.name}</p>
                    </div>
                </motion.div>
            )}

            {/* Notification alert banner if unread */}
            {unreadCount > 0 && (
                <motion.div
                    initial={{ opacity: 0, y: -5 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="mb-8 p-5 rounded-xl bg-gradient-to-r from-[#EC602B]/20 via-[#6F2B75]/25 to-[#2A082D]/60 border border-[#EC602B]/40 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 backdrop-blur-md shadow-soft"
                >
                    <div className="flex items-center gap-3.5">
                        <div className="w-11 h-11 rounded-lg bg-gradient-to-tr from-[#6F2B75] to-[#EC602B] text-white flex items-center justify-center shrink-0 shadow-soft">
                            <Bell size={20} />
                        </div>
                        <div>
                            <p className="text-sm font-bold text-white tracking-wide">
                                Vous avez {unreadCount} notification{unreadCount > 1 ? 's' : ''} en attente
                            </p>
                            <p className="text-xs text-[#ECDDFD]/80 mt-0.5">
                                Vérifiez la validation de vos séances ou déclarez vos présences aux événements
                            </p>
                        </div>
                    </div>
                    <Link
                        to="/planning/notifications"
                        className="btn-phoenix-orange px-5 py-2 rounded-lg text-white text-xs font-school uppercase tracking-wider whitespace-nowrap shadow-soft self-end sm:self-center"
                    >
                        Consulter
                    </Link>
                </motion.div>
            )}

            {/* Deux blocs : ce que je fais, et ce que je gère */}
            {([['activite', 'Mon activité'], ['gestion', 'Gestion']] as const).map(([section, heading]) => {
                const sectionCards = visibleCards.filter(c => c.section === section);
                if (sectionCards.length === 0) return null;
                return (
                    <section key={section} aria-labelledby={`dash-${section}`} className="mb-10">
                        <h2 id={`dash-${section}`} className="mb-4 flex items-center gap-3 text-xs font-school font-bold uppercase tracking-widest text-[#ECDDFD]/70">
                            {heading}
                            <span className="h-px flex-1 bg-[#6F2B75]/40" aria-hidden="true" />
                        </h2>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {sectionCards.map((card, i) => (
                                <motion.div
                                    key={card.to}
                                    initial={{ opacity: 0, y: 15 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ delay: 0.05 + i * 0.04, duration: 0.3 }}
                                >
                                    <Link
                                        to={card.to}
                                        className="flex items-center gap-4 p-5 rounded-2xl bg-[#2D0A32]/90 border border-[#6F2B75]/40 hover:border-[#EC602B]/60 backdrop-blur-md transition-all duration-300 group hover:-translate-y-0.5 shadow-soft-lg h-full focus-visible:ring-2 focus-visible:ring-[#EC602B]"
                                    >
                                        <div className={`w-14 h-14 rounded-full bg-gradient-to-tr ${card.gradient} flex items-center justify-center text-white shadow-soft relative shrink-0 group-hover:scale-105 transition-transform duration-300`}>
                                            {card.icon}
                                            {card.badge !== undefined && card.badge > 0 && (
                                                <span className="absolute -top-1 -right-1 min-w-[22px] h-[22px] px-1.5 rounded-full bg-[#EC602B] text-white text-[11px] font-school font-bold flex items-center justify-center border-2 border-[#2D0A32] shadow-sm">
                                                    {card.badge > 9 ? '9+' : card.badge}
                                                </span>
                                            )}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <h3 className="text-white font-bold text-base sm:text-lg tracking-wide">{card.label}</h3>
                                            <p className="text-[#ECDDFD]/70 text-sm mt-0.5 leading-snug">{card.description}</p>
                                        </div>
                                        <ArrowRight size={18} className="shrink-0 text-[#ECDDFD]/40 group-hover:text-[#EC602B] group-hover:translate-x-0.5 transition-all duration-300" />
                                    </Link>
                                </motion.div>
                            ))}
                        </div>
                    </section>
                );
            })}

            {/* Le bouton « Site public » du haut de page fait la même chose : un simple lien suffit ici */}
            <p className="text-center text-xs text-[#ECDDFD]/60">
                <Link to="/" className="inline-flex items-center gap-1.5 hover:text-white transition-colors">
                    <Globe size={13} className="text-[#EC602B]" />
                    Retourner sur le site public, sans vous déconnecter
                </Link>
            </p>
        </PlanningLayout>
    );
}
