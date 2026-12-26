// Met en ligne google-apps-script.js dans Apps Script, sur le déploiement existant (l'adresse ne change pas).
// Lancé par .github/workflows/apps-script.yml. Guide de réglage : docs/guide-script-automatique.md
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Identifiant du déploiement utilisé par le site, lu dans api/login.js pour n'avoir qu'une seule source. */
export function deploymentIdFrom(source) {
    const match = /script\.google\.com\/macros\/s\/([\w-]+)\/exec/.exec(source);
    if (!match) throw new Error('Adresse du script introuvable dans api/login.js.');
    return match[1];
}

/** Remplace, dans le projet téléchargé, le fichier qui contient doPost, et garantit l'accès web public. */
export function prepareProject(dir, scriptSource) {
    const mains = fs.readdirSync(dir, { recursive: true })
        .map(String)
        .filter((name) => /\.(js|gs)$/.test(name) && /^function doPost\s*\(/m.test(fs.readFileSync(path.join(dir, name), 'utf-8')));
    if (mains.length !== 1) {
        throw new Error(`Un seul fichier contenant doPost est attendu dans Apps Script, ${mains.length} trouvé(s) : rien n'a été modifié.`);
    }
    fs.writeFileSync(path.join(dir, mains[0]), scriptSource);
    // Sans cette partie, un déploiement par l'API perd son application web : le site ne joindrait plus le script.
    const manifestPath = path.join(dir, 'appsscript.json');
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf-8'));
    manifest.webapp = { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' };
    fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
    return mains[0];
}

/** Vrai si l'adresse publique répond et connaît les actions du script (demande sans jeton : elle doit être refusée). */
async function answers(url, attempts = 5) {
    for (let i = 0; i < attempts; i++) {
        if (i > 0) await new Promise((resolve) => setTimeout(resolve, 5000));
        try {
            const response = await fetch(url, { method: 'POST', body: JSON.stringify({ action: 'teamGet' }), headers: { 'Content-Type': 'text/plain;charset=utf-8' } });
            if ((await response.json()).code === 'unauthenticated') return true;
        } catch { /* pas encore prêt : on réessaie */ }
    }
    return false;
}

async function main() {
    const scriptId = (process.env.APPS_SCRIPT_ID ?? '').trim();
    const deploymentId = deploymentIdFrom(fs.readFileSync(path.join(ROOT, 'api', 'login.js'), 'utf-8'));
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'apps-script-'));
    const clasp = (...args) => execFileSync('clasp', args, { cwd: dir, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'inherit'] });

    clasp('clone-script', scriptId);
    const live = JSON.parse(clasp('list-deployments', '--json')).find((d) => d.deploymentId === deploymentId);
    if (!live) throw new Error("Le déploiement utilisé par le site n'appartient pas à ce script : vérifiez le secret APPS_SCRIPT_ID. Rien n'a été modifié.");

    const file = prepareProject(dir, fs.readFileSync(path.join(ROOT, 'google-apps-script.js'), 'utf-8'));
    clasp('push', '--force');
    clasp('update-deployment', deploymentId, '--description', `Mise à jour automatique ${(process.env.GITHUB_SHA ?? '').slice(0, 7)}`.trim());

    if (!(await answers(`https://script.google.com/macros/s/${deploymentId}/exec`))) {
        if (!live.versionNumber) throw new Error('Le script ne répond pas après la mise en ligne, et aucune version précédente à remettre.');
        clasp('update-deployment', deploymentId, '--versionNumber', String(live.versionNumber), '--description', 'Retour automatique à la version précédente');
        throw new Error(`Le nouveau script ne répond pas : la version ${live.versionNumber} a été remise en ligne. Une autorisation Google manque peut-être (fonction autoriserTout).`);
    }
    console.log(`Script en ligne (fichier ${file}).`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
    main().catch((error) => {
        console.error(error.message);
        process.exit(1);
    });
}
