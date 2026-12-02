/**
 * Séances exceptionnelles : fusionne les séances régulières (règles fixes par projet) avec les ajouts et annulations
 * faits à une date précise. Module pur : aucun accès au contexte ni au réseau.
 */
import type { DayOfWeek } from './planningData';

export interface SessionChange {
    id: string;
    kind: 'ajout' | 'annulation';
    projectId: number;
    /** yyyy-MM-dd */
    date: string;
    /** HH:MM, vide pour une annulation */
    startTime: string;
    endTime: string;
    /** Ajout : identifiant de la séance ajoutée. Annulation : créneau régulier visé. */
    slotId: string;
}

export interface SessionSlot {
    id: string;
    projectId: number;
    day: DayOfWeek;
    startTime: string;
    endTime: string;
    /** Présent seulement pour une séance ajoutée. */
    date?: string;
}

type IsActive = (slotId: string, weekKey: string) => boolean;

const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;
// Google Apps Script sérialise parfois une cellule horaire convertie par Sheets via Date.toString() :
// « Sat Dec 30 1899 14:00:00 GMT+0009 (heure normale d’Europe centrale) ».
const SHEETS_DATE_TIME_RE = /^(?:Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+\d{1,2}\s+\d{4}\s+([01]\d|2[0-3]):([0-5]\d):\d{2}(?:\s|$)/;

function parseSessionTime(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    if (TIME_RE.test(value)) return value;
    const match = SHEETS_DATE_TIME_RE.exec(value);
    return match ? `${match[1]}:${match[2]}` : null;
}

const DAYS: DayOfWeek[] = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];

/** Date UTC du jour `yyyy-MM-dd`, ou null si ce n'est pas une vraie date. */
function parseDate(date: string): Date | null {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
    if (!m) return null;
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
    return d.getUTCFullYear() === Number(m[1]) && d.getUTCMonth() === Number(m[2]) - 1 && d.getUTCDate() === Number(m[3]) ? d : null;
}

export function weekKeyOfDate(date: string): string | null {
    const d = parseDate(date);
    if (!d) return null;
    const day = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - day); // jeudi de la semaine ISO
    const yearStart = Date.UTC(d.getUTCFullYear(), 0, 1);
    const weekNo = Math.ceil(((d.getTime() - yearStart) / 86400000 + 1) / 7);
    return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function dayOfDate(date: string): DayOfWeek | null {
    const d = parseDate(date);
    if (!d) return null;
    const index = (d.getUTCDay() + 6) % 7; // lundi = 0
    return DAYS[index] ?? null; // dimanche : null
}

export function parseSessionChanges(raw: unknown): SessionChange[] {
    if (!Array.isArray(raw)) return [];
    const out: SessionChange[] = [];
    for (const item of raw) {
        if (!item || typeof item !== 'object') continue;
        const r = item as Record<string, unknown>;
        const kind = r.kind;
        const projectId = Number(r.projectId);
        if ((kind !== 'ajout' && kind !== 'annulation') || !Number.isFinite(projectId)) continue;
        if (typeof r.id !== 'string' || typeof r.slotId !== 'string' || !r.slotId || typeof r.date !== 'string') continue;
        if (weekKeyOfDate(r.date) === null) continue;
        let startTime = typeof r.startTime === 'string' ? r.startTime : '';
        let endTime = typeof r.endTime === 'string' ? r.endTime : '';
        if (kind === 'ajout') {
            const parsedStart = parseSessionTime(r.startTime);
            const parsedEnd = parseSessionTime(r.endTime);
            // Un ajout sans horaires lisibles (feuille recréée à la main) fausserait les durées.
            if (!parsedStart || !parsedEnd || parsedEnd <= parsedStart) continue;
            startTime = parsedStart;
            endTime = parsedEnd;
        }
        out.push({
            id: r.id,
            kind,
            projectId,
            date: r.date,
            startTime,
            endTime,
            slotId: r.slotId,
        });
    }
    return out;
}

export function extraSlots(changes: SessionChange[]): SessionSlot[] {
    const slots: SessionSlot[] = [];
    for (const c of changes) {
        if (c.kind !== 'ajout') continue;
        const day = dayOfDate(c.date);
        if (!day) continue;
        slots.push({ id: c.slotId, projectId: c.projectId, day, startTime: c.startTime, endTime: c.endTime, date: c.date });
    }
    return slots;
}

function cancellationFor(changes: SessionChange[], slotId: string, weekKey: string): SessionChange | undefined {
    return changes.find((c) => c.kind === 'annulation' && c.slotId === slotId && weekKeyOfDate(c.date) === weekKey);
}

/** Séances d'une semaine : règles actives moins les annulées, plus les séances ajoutées dans cette semaine. */
export function slotsForWeek<S extends SessionSlot>(regular: S[], changes: SessionChange[], weekKey: string, isActive: IsActive): SessionSlot[] {
    const kept = regular.filter((s) => isActive(s.id, weekKey) && !cancellationFor(changes, s.id, weekKey));
    const added = extraSlots(changes).filter((s) => weekKeyOfDate(s.date ?? '') === weekKey);
    return [...kept, ...added];
}

/** Séances régulières normalement prévues cette semaine mais annulées (pour proposer de les rétablir). */
export function cancelledForWeek<S extends SessionSlot>(regular: S[], changes: SessionChange[], weekKey: string, isActive: IsActive): { slot: S; change: SessionChange }[] {
    const out: { slot: S; change: SessionChange }[] = [];
    for (const slot of regular) {
        if (!isActive(slot.id, weekKey)) continue;
        const change = cancellationFor(changes, slot.id, weekKey);
        if (change) out.push({ slot, change });
    }
    return out;
}

export function findSlot<S extends SessionSlot>(regular: S[], changes: SessionChange[], slotId: string): SessionSlot | undefined {
    return regular.find((s) => s.id === slotId) ?? extraSlots(changes).find((s) => s.id === slotId);
}

/** Année scolaire (1er septembre au 31 août) qui contient le jour donné (yyyy-MM-dd), comme côté serveur. */
export function schoolYearBounds(todayKey: string): { start: string; end: string } {
    const year = Number(todayKey.slice(0, 4));
    const month = Number(todayKey.slice(5, 7));
    const startYear = month >= 9 ? year : year - 1;
    return { start: `${startYear}-09-01`, end: `${startYear + 1}-08-31` };
}
