import { useCallback, useEffect, useRef, useState } from 'react';
import { usePlanning } from '../context/PlanningContext';
import { fetchTeam } from '../data/planningData';
import type { TeamData } from '../data/teamResponse';
import { createLatestGate } from '../data/voteResponse';

type TeamResult = Awaited<ReturnType<typeof fetchTeam>>;

/** Équipe lue dans le Sheet (Bureau et chefs de projet). */
export function useTeam() {
    const { currentUser } = usePlanning();
    const userId = currentUser?.id;
    const token = currentUser?.token ?? '';
    const [data, setData] = useState<TeamData | null>(null);
    const [loading, setLoading] = useState(Boolean(userId));
    const [error, setError] = useState<{ message: string; code?: string } | null>(null);
    // Les réponses d'Apps Script n'arrivent pas forcément dans l'ordre : seule la dernière requête compte.
    const gate = useRef(createLatestGate());

    const apply = useCallback((result: TeamResult) => {
        if (result.ok) setData(result.data);
        setError(result.ok ? null : { message: result.message, code: result.code });
        setLoading(false);
    }, []);

    useEffect(() => {
        if (!userId) return;
        const latest = gate.current;
        const ticket = latest.next();
        void fetchTeam(userId, token).then((result) => {
            if (latest.isLatest(ticket)) apply(result);
        });
        return () => { latest.next(); };
    }, [userId, token, apply]);

    const reload = useCallback(async () => {
        if (!userId) return;
        const ticket = gate.current.next();
        setLoading(true);
        const result = await fetchTeam(userId, token);
        if (gate.current.isLatest(ticket)) apply(result);
    }, [userId, token, apply]);

    return { data, loading, error, reload };
}
