// Charge google-apps-script.js dans un contexte Node avec un faux Google Sheet en mémoire.
// Sert aux tests du vote (scripts/test-vote-logic.mjs) et aux démonstrations locales.
import vm from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const SCRIPT_PATH = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'google-apps-script.js');
const MONTH_KEY_SHEETS = ['Votes', 'VoteExclusions', 'TuteurDuMois'];

// Minuit à Paris d'une clé `YYYY-MM` (1er du mois) ou `YYYY-MM-DD`, comme la convertit Google Sheets.
function parisMidnight(key) {
    const [y, m, d = 1] = key.split('-').map(Number);
    const day = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    for (const offset of ['+01:00', '+02:00']) {
        const date = new Date(`${day}T00:00:00${offset}`);
        if (formatParis(date, 'yyyy-MM-dd') === day) return date;
    }
    throw new Error(`Date non convertible : ${key}`);
}

function formatParis(date, fmt) {
    const parts = Object.fromEntries(
        new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
            .formatToParts(date)
            .map((p) => [p.type, p.value])
    );
    if (fmt === 'yyyy-MM') return `${parts.year}-${parts.month}`;
    if (fmt === 'yyyy-MM-dd') return `${parts.year}-${parts.month}-${parts.day}`;
    if (fmt === 'HH:mm') return `${parts.hour}:${parts.minute}`;
    if (fmt === 'dd/MM/yyyy à HH:mm') return `${parts.day}/${parts.month}/${parts.year} à ${parts.hour}:${parts.minute}`;
    throw new Error(`Format non géré par le harness : ${fmt}`);
}

class FakeSheet {
    constructor(name, owner) {
        this.name = name;
        this.owner = owner;
        this.rows = [];
        this.formats = [];
    }
    getName() { return this.name; }
    appendRow(row) { this.rows.push([...row]); }
    getLastRow() { return this.rows.length; }
    deleteRow(r) { this.rows.splice(r - 1, 1); }
    getRange(r, c) {
        const sheet = this;
        if (typeof r === 'string') return { setNumberFormat(format) { sheet.formats.push([r, format]); } };
        return {
            getValue() { return sheet.rows[r - 1]?.[c - 1] ?? ''; },
            setValue(v) {
                while (sheet.rows.length < r) sheet.rows.push([]);
                sheet.rows[r - 1][c - 1] = v;
            },
            setNumberFormat() {},
        };
    }
    getDataRange() {
        const { dateifyMonthKeys, numericIds } = this.owner.options;
        const values = this.rows.map((row, i) =>
            row.map((cell, col) => {
                if (i === 0 || typeof cell !== 'string') return cell;
                if (dateifyMonthKeys && col === 0 && MONTH_KEY_SHEETS.includes(this.name) && /^\d{4}-\d{2}$/.test(cell)) {
                    return parisMidnight(cell);
                }
                if (numericIds && /^\d+$/.test(cell)) return Number(cell);
                return cell;
            })
        );
        return { getValues: () => values };
    }
}

class FakeSpreadsheet {
    constructor(options) {
        this.options = options;
        this.users = new FakeSheet('Utilisateurs', this);
        this.users.appendRow(['id', 'name', 'login', 'password', 'role', 'projects']);
        for (const u of options.users) this.users.appendRow([u.id, u.name, u.login ?? '', u.password ?? '', u.role ?? '', u.projects ?? '', u.email ?? '', '', '', u.childProjects ?? '']);
        this.sheets = new Map();
    }
    getId() { return 'sheet-id-1'; }
    getSheets() { return [this.users, ...this.sheets.values()]; }
    getActiveSheet() { return this.users; }
    getSheetByName(name) { return this.sheets.get(name) ?? null; }
    insertSheet(name) {
        const sheet = new FakeSheet(name, this);
        this.sheets.set(name, sheet);
        return sheet;
    }
}

/**
 * @param {{ users: {id: string, name: string, role?: string, login?: string, password?: string}[], now?: string, dateifyMonthKeys?: boolean, numericIds?: boolean, propertiesBroken?: boolean }} options
 */
export function loadScript(options) {
    const state = { now: options.now ?? '2026-10-27', nowMs: Date.now() };
    const properties = new Map();
    const cache = new Map();
    const mailbox = [];
    const alerts = [];
    const ss = new FakeSpreadsheet(options);
    // Faux Drive : dossiers par nom, fichiers hors dossier (jamais touchés par le script). Comme le vrai DriveApp, les listes
    // renvoient aussi les éléments mis à la corbeille (`trashed`) : c'est au script de les ignorer avec isTrashed().
    const drive = { folders: new Map(), staleFolders: [], outsideFiles: [{ name: 'Sauvegarde Phoenix 2020-01-01', trashed: false }] };
    const iterator = (list) => { let i = 0; return { hasNext: () => i < list.length, next: () => list[i++] }; };
    // Fichiers créés par le script (photos des nommés), retrouvables par identifiant.
    drive.files = new Map();
    const fakeFile = (entry) => ({
        getName: () => entry.name,
        getId: () => entry.id,
        isTrashed: () => entry.trashed,
        setTrashed: (value) => { entry.trashed = value; },
        getBlob: () => entry.blob,
    });
    const fakeFolder = (entry) => ({
        getId: () => entry.id,
        isTrashed: () => Boolean(entry.trashed),
        getFiles: () => iterator(entry.files.map(fakeFile)),
        addCopy: (copyName) => { const file = { name: copyName, trashed: false }; entry.files.push(file); return fakeFile(file); },
        createFile: (blob) => {
            const file = { id: `photo${crypto.randomUUID().replace(/-/g, '')}`, name: blob.getName(), trashed: false, blob, folder: entry.name, folderEntry: entry };
            entry.files.push(file);
            drive.files.set(file.id, file);
            return fakeFile(file);
        },
    });
    const triggers = [];
    // Faux UrlFetchApp : `fetchHandler(url)` renvoie { code, json?, text?, bytes? } ; chaque adresse appelée est notée.
    const fetches = [];
    let fetchHandler = () => { throw new Error('Aucun accès réseau dans les tests'); };
    const fakeTrigger = (entry) => ({ getHandlerFunction: () => entry.handler, entry });
    const sandbox = {
        console,
        JSON,
        Logger: { log() {} },
        SpreadsheetApp: { getActiveSpreadsheet: () => ss, getUi: () => ({ alert: (m) => alerts.push(m) }) },
        Session: { getScriptTimeZone: () => 'Europe/Paris' },
        DriveApp: {
            getFoldersByName: (name) => iterator([...(drive.folders.has(name) ? [drive.folders.get(name)] : []), ...drive.staleFolders.filter((f) => f.name === name)].map(fakeFolder)),
            createFolder: (name) => {
                // Un dossier du même nom resté à la corbeille reste listé à côté du nouveau.
                if (drive.folders.has(name)) drive.staleFolders.push(drive.folders.get(name));
                const entry = { name, files: [], trashed: false, id: `folder${crypto.randomUUID().replace(/-/g, '')}` };
                drive.folders.set(name, entry);
                return fakeFolder(entry);
            },
            getFolderById: (id) => {
                const entry = [...drive.folders.values(), ...drive.staleFolders].find((f) => f.id === id);
                if (!entry) throw new Error(`Dossier inconnu : ${id}`);
                return fakeFolder(entry);
            },
            getFileById: (id) => {
                if (drive.files.has(id)) return fakeFile(drive.files.get(id));
                if (id !== ss.getId()) throw new Error(`Fichier inconnu : ${id}`);
                return { makeCopy: (copyName, folder) => folder.addCopy(copyName), isTrashed: () => false, getBlob: () => { throw new Error('Pas une image'); } };
            },
        },
        ScriptApp: {
            WeekDay: { MONDAY: 'MONDAY' },
            getProjectTriggers: () => triggers.map(fakeTrigger),
            deleteTrigger: (trigger) => { triggers.splice(triggers.indexOf(trigger.entry), 1); },
            newTrigger: (handler) => ({
                timeBased() { return this; },
                onWeekDay(day) { this.day = day; return this; },
                everyDays(n) { this.everyDays = n; return this; },
                atHour(hour) { this.hour = hour; return this; },
                create() { triggers.push({ handler, weekDay: this.day, everyDays: this.everyDays, hour: this.hour }); },
            }),
        },
        UrlFetchApp: {
            fetch: (url) => {
                fetches.push(url);
                const r = fetchHandler(url);
                const text = r.text ?? (r.json !== undefined ? JSON.stringify(r.json) : '');
                const bytes = Array.from(Buffer.from(r.bytes ?? [0xff, 0xd8, 0xff, 0xe0])).map((b) => (b > 127 ? b - 256 : b));
                return {
                    getResponseCode: () => r.code ?? 200,
                    getContentText: () => text,
                    getBlob: () => sandbox.Utilities.newBlob(bytes, 'image/jpeg', 'cover.jpg'),
                };
            },
        },
        GmailApp: { sendEmail: (to, subject, body) => { if (options.mailBroken) throw new Error('Quota'); mailbox.push({ to, subject, body }); }, getAliases: () => [] },
        MailApp: { sendEmail: (m) => { if (options.mailBroken) throw new Error('Quota'); mailbox.push({ to: m.to, subject: m.subject, body: m.body }); }, getRemainingDailyQuota: () => 100 },
        // Cache de script : les valeurs expirent selon l'horloge simulée (state.nowMs).
        CacheService: {
            getScriptCache: () => ({
                get: (k) => { const e = cache.get(k); return e && e.expiresAt > state.nowMs ? e.value : null; },
                put: (k, v, seconds = 600) => { cache.set(k, { value: v, expiresAt: state.nowMs + seconds * 1000 }); },
                remove: (k) => { cache.delete(k); },
            }),
        },
        ContentService: {
            MimeType: { JSON: 'json' },
            createTextOutput(text) { return { text, setMimeType() { return this; } }; },
        },
        LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
        Utilities: {
            formatDate: (date, _tz, fmt) => formatParis(date, fmt),
            getUuid: () => crypto.randomUUID(),
            // Comme Apps Script : octets signés.
            base64Decode: (text) => Array.from(Buffer.from(text, 'base64')).map((b) => (b > 127 ? b - 256 : b)),
            base64Encode: (bytes) => Buffer.from(bytes.map((b) => b & 255)).toString('base64'),
            newBlob: (bytes, contentType, name) => {
                let blobName = name;
                return { getBytes: () => bytes, getContentType: () => contentType, getName: () => blobName, setName(n) { blobName = n; return this; } };
            },
            // Comme Apps Script : tableau d'octets signés.
            computeHmacSha256Signature: (value, key) => Array.from(crypto.createHmac('sha256', key).update(value).digest()).map((b) => (b > 127 ? b - 256 : b)),
        },
        PropertiesService: {
            getScriptProperties: () => {
                if (options.propertiesBroken) throw new Error('PropertiesService indisponible');
                return { getProperty: (k) => properties.get(k) ?? null, setProperty: (k, v) => properties.set(k, v) };
            },
        },
    };
    const ctx = vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync(SCRIPT_PATH, 'utf-8'), ctx, { filename: 'google-apps-script.js' });
    // Fixe "aujourd'hui" quand le script expose todayKeyParis().
    if (typeof ctx.todayKeyParis === 'function') ctx.todayKeyParis = () => state.now;
    if (typeof ctx.nowMs === 'function') ctx.nowMs = () => state.nowMs;

    return {
        ctx,
        drive,
        triggers,
        fetches,
        setFetch(fn) { fetchHandler = fn; },
        property(key) { return properties.get(key) ?? null; },
        setProperty(key, value) { properties.set(key, value); },
        setNow(key) { state.now = key; },
        advanceMs(ms) { state.nowMs += ms; },
        mailbox,
        alerts,
        /** Simule le déclencheur « lors d'une modification » après avoir coché la case d'envoi (colonne H) d'une ligne. */
        tickMailCheckbox(row) {
            ss.users.getRange(row, 8).setValue(true);
            const range = {
                getRow: () => row,
                getColumn: () => 8,
                getValue: () => ss.users.getRange(row, 8).getValue(),
                setValue: (v) => ss.users.getRange(row, 8).setValue(v),
            };
            ctx.envoyerMailConnexion({ source: ss, range });
        },
        /** Valeur du cache de script (ex. code de réinitialisation du mot de passe). */
        cacheValue(key) { return sandbox.CacheService.getScriptCache().get(key); },
        /** Formats numériques demandés sur des colonnes entières (ex. ['A:A', '@']) pour un onglet. */
        formats(name) { return ss.getSheetByName(name)?.formats ?? []; },
        usersCell(row, col) { return ss.users.getRange(row, col).getValue(); },
        setUsersCell(row, col, value) { ss.users.getRange(row, col).setValue(value); },
        /** Appel authentifié : ajoute un jeton valide pour l'identité annoncée, sauf si `body.token` est fourni. */
        call(action, body = {}) {
            const identity = body.voterId ?? body.requesterId;
            const withToken = 'token' in body || identity === undefined ? body : { ...body, token: ctx.createSessionToken(String(identity)) };
            return this.raw(action, withToken);
        },
        /** Lecture publique `doGet` (ex. get('getNominees')). */
        get(action, params = {}) {
            const out = ctx.doGet({ parameter: { action, ...params } });
            return JSON.parse(out.text);
        },
        /** Appel tel quel, sans jeton ajouté. */
        raw(action, body = {}) {
            const out = ctx.doPost({ postData: { contents: JSON.stringify({ action, ...body }) } });
            return JSON.parse(out.text);
        },
        login(login, password) {
            return this.raw(undefined, { login, password });
        },
        /** Remplace une cellule d'un onglet créé par le script (simule une conversion faite par Google Sheets). */
        setSheetCell(name, row, col, value) { ss.getSheetByName(name).getRange(row, col).setValue(value); },
        sheet(name) {
            const sheet = ss.getSheetByName(name);
            return sheet ? sheet.rows.map((r) => [...r]) : null;
        },
    };
}
