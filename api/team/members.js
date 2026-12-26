// Vercel Serverless Function : membres du Bureau affichés sur la page « Association », lus dans le Google Sheet.
// L'enregistrement passe par /api/planning (action « teamSavePublicBureau »), qui vérifie la session et le rôle.
export default async function handler(req, res) {
    const DEFAULT_URL = "https://script.google.com/macros/s/AKfycbyyMsp23ni8GWsIVXrj8xuBpjLLNgqRsxlsyEBWmQt4xAlKDBHzLqXtKW5vAdzMESMeXg/exec";
    const envUrl = process.env.GOOGLE_APPS_SCRIPT_URL;
    const GOOGLE_APPS_SCRIPT_URL = (envUrl && !envUrl.includes('...')) ? envUrl : DEFAULT_URL;

    if (req.method !== 'GET') return res.status(405).json({ success: false, error: 'Method not allowed' });
    try {
        const response = await fetch(`${GOOGLE_APPS_SCRIPT_URL}?action=getSiteContent&key=bureauMembers`);
        const data = await response.json();
        if (!data.success) return res.status(502).json({ success: false, error: 'Bureau indisponible' });
        // Liste vide tant que rien n'a été enregistré : le site garde alors la liste écrite dans le code.
        return res.status(200).json({ success: true, members: Array.isArray(data.value) ? data.value : [] });
    } catch (error) {
        console.error('Erreur serverless bureau:', error);
        return res.status(502).json({ success: false, error: 'Bureau indisponible' });
    }
}
