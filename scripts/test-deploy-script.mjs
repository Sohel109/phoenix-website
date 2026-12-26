import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { deploymentIdFrom, prepareProject } from './deploy-apps-script.mjs';
import uploadImage from '../api/upload-image.js';

const project = (files) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'projet-'));
    for (const [name, text] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), text);
    return dir;
};
const read = (dir, name) => fs.readFileSync(path.join(dir, name), 'utf-8');

test("l'adresse du script est la même dans toutes les fonctions du site", () => {
    const ids = ['login', 'planning', 'upload-image', 'team/poles', 'team/members'].map((f) => deploymentIdFrom(fs.readFileSync(new URL(`../api/${f}.js`, import.meta.url), 'utf-8')));
    assert.equal(new Set(ids).size, 1);
});

test('seul le fichier principal est remplacé, les réglages sont gardés et l\'accès web assuré', () => {
    const dir = project({ 'Code.js': 'function doPost(e) {}', 'autre.js': 'function x() {}', 'appsscript.json': '{"timeZone":"Europe/Paris"}' });
    assert.equal(prepareProject(dir, 'nouveau'), 'Code.js');
    assert.equal(read(dir, 'Code.js'), 'nouveau');
    assert.equal(read(dir, 'autre.js'), 'function x() {}');
    assert.deepEqual(JSON.parse(read(dir, 'appsscript.json')), { timeZone: 'Europe/Paris', webapp: { executeAs: 'USER_DEPLOYING', access: 'ANYONE_ANONYMOUS' } });
});

test('projet inattendu : arrêt sans rien modifier', () => {
    assert.throws(() => prepareProject(project({ 'a.js': 'x', 'appsscript.json': '{}' }), 'n'), /0 trouvé/);
    const dir = project({ 'a.js': 'function doPost(e) {}', 'b.js': 'function doPost(e) {}', 'appsscript.json': '{}' });
    assert.throws(() => prepareProject(dir, 'n'), /2 trouvé/);
    assert.equal(read(dir, 'a.js'), 'function doPost(e) {}');
});

async function upload(body, scriptAnswer) {
    const calls = [];
    const realFetch = globalThis.fetch;
    const realToken = process.env.GITHUB_TOKEN;
    process.env.GITHUB_TOKEN = 'test';
    globalThis.fetch = async (url) => {
        calls.push(String(url));
        return { ok: true, json: async () => scriptAnswer };
    };
    const res = { setHeader() {}, status(code) { this.code = code; return this; }, json(data) { this.data = data; return this; }, end() {} };
    try {
        await uploadImage({ method: 'POST', body }, res);
    } finally {
        globalThis.fetch = realFetch;
        if (realToken === undefined) delete process.env.GITHUB_TOKEN; else process.env.GITHUB_TOKEN = realToken;
    }
    return { code: res.code, github: calls.filter((u) => u.includes('api.github.com')).length };
}

test("envoi d'une photo : réservé au Bureau connecté, images simples seulement", async () => {
    const photo = { dataUrl: 'data:image/jpeg;base64,AAAA', folder: 'team', id: 'a' };
    const session = { requesterId: 'b1', token: 't' };
    assert.deepEqual(await upload(photo, { success: true, isBureau: true }), { code: 403, github: 0 });
    assert.deepEqual(await upload({ ...photo, ...session }, { success: false, code: 'unauthenticated' }), { code: 403, github: 0 });
    assert.deepEqual(await upload({ ...photo, ...session }, { success: true, isBureau: false }), { code: 403, github: 0 });
    assert.deepEqual(await upload({ ...photo, ...session, dataUrl: 'data:image/svg+xml;base64,AAAA' }, { success: true, isBureau: true }), { code: 400, github: 0 });
    assert.deepEqual(await upload({ ...photo, ...session }, { success: true, isBureau: true }), { code: 200, github: 1 });
});
