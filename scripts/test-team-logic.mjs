import test from 'node:test';
import assert from 'node:assert/strict';
import { loadScript } from './lib/apps-script-harness.mjs';

const USERS = [
    { id: 'b1', name: 'Bureau Un', role: 'bureau', login: 'b1', password: 'x', email: 'b1@ex.fr' },
    { id: 'c4', name: 'Chef Quatre', role: 'chef_projet', login: 'c4', password: 'x', projects: '4', childProjects: '4' },
    { id: 'c47', name: 'Chef Double', role: 'chef_projet', login: 'c47', password: 'x', projects: '4, 7', childProjects: '4, 7' },
    { id: 't1', name: 'Tuteur Un', role: 'tuteur', login: 't1', password: 'x', projects: '2', email: 't1@ex.fr' },
    { id: 't2', name: 'Tuteur Deux', role: 'tuteur', login: 't2', password: 'x' },
];
const fresh = (opts = {}) => loadScript({ users: USERS, ...opts });
const ROW = { b1: 2, c4: 3, c47: 4, t1: 5, t2: 6 };
const role = (h, id) => h.usersCell(ROW[id], 5);
const chefOf = (h, id) => h.usersCell(ROW[id], 10);
const setChefs = (h, requesterId, projectId, addIds, removeIds) => h.call('teamSetChefs', { requesterId, projectId, addIds, removeIds });
const setBureau = (h, requesterId, addIds, removeIds) => h.call('teamSetBureau', { requesterId, addIds, removeIds });

test('sans jeton valide, ou pour un tuteur : tout est refusé', () => {
    const h = fresh();
    for (const action of h.ctx.TEAM_ACTIONS) {
        assert.equal(h.raw(action, { requesterId: 'b1' }).code, 'unauthenticated', action);
        assert.equal(h.raw(action, { requesterId: 'b1', token: h.ctx.createSessionToken('t1') }).code, 'unauthenticated', action);
        assert.equal(h.call(action, { requesterId: 't1' }).code, 'forbidden', action);
    }
});

test('un chef de projet ne peut utiliser aucune action du Bureau et ne voit ni e-mail ni identifiant', () => {
    const h = fresh();
    for (const action of h.ctx.TEAM_ACTIONS.filter((a) => a !== 'teamGet' && a !== 'teamSetChefs')) {
        assert.equal(h.call(action, { requesterId: 'c4', addIds: ['c4'], userId: 't1', name: 'Xx' }).code, 'forbidden', action);
    }
    const data = h.call('teamGet', { requesterId: 'c4' });
    assert.deepEqual(data.projectIds, [4]);
    assert.ok(data.members.every((m) => !('email' in m) && !('login' in m)));
    assert.equal(h.call('teamGet', { requesterId: 'b1' }).members[3].email, 't1@ex.fr');
});

test('passation : le chef confie son projet et se retire', () => {
    const h = fresh();
    assert.equal(setChefs(h, 'c4', 4, ['t1', 't2'], ['c4']).success, true);
    assert.equal(role(h, 't1'), 'chef_projet');
    assert.equal(chefOf(h, 't1'), '4');
    assert.equal(h.usersCell(ROW.t1, 6), '4');
    assert.equal(role(h, 't2'), 'chef_projet');
    assert.equal(role(h, 'c4'), 'tuteur');
    assert.equal(chefOf(h, 'c4'), '');
    assert.equal(h.usersCell(ROW.c4, 6), '4');
    // L'ancien n'a plus la main, le nouveau l'a (y compris sur la présence des enfants).
    assert.equal(setChefs(h, 'c4', 4, ['c4'], []).code, 'forbidden');
    assert.equal(h.call('addChildren', { requesterId: 't1', projectId: 4, names: ['Lina B'] }).success, true);
});

test('un chef ne touche ni aux projets des autres, ni aux autres chefs', () => {
    const h = fresh();
    assert.equal(setChefs(h, 'c4', 7, ['t1'], []).code, 'forbidden');
    assert.equal(setChefs(h, 'c4', 4, ['t1'], ['c47']).code, 'forbidden');
    assert.equal(role(h, 't1'), 'tuteur');
});

test('un projet garde toujours un chef ; un chef de deux projets garde le second', () => {
    const h = fresh();
    assert.equal(setChefs(h, 'c47', 7, [], ['c47']).code, 'conflict');
    assert.equal(setChefs(h, 'c47', 4, [], ['c47']).success, true);
    assert.equal(role(h, 'c47'), 'chef_projet');
    assert.equal(chefOf(h, 'c47'), '7');
    assert.equal(h.usersCell(ROW.c47, 6), '7');
});

test('chef de plusieurs projets : « 4, 7 » avec une espace, jamais un nombre décimal', () => {
    const h = fresh();
    setChefs(h, 'b1', 7, ['c4'], []);
    assert.equal(chefOf(h, 'c4'), '4, 7');
});

test('un membre du Bureau nommé chef reste au Bureau', () => {
    const h = fresh();
    setChefs(h, 'b1', 4, ['b1'], []);
    assert.equal(role(h, 'b1'), 'bureau');
    assert.equal(chefOf(h, 'b1'), '4');
});

test('demandes invalides', () => {
    const h = fresh();
    assert.equal(setChefs(h, 'b1', 99, ['t1'], []).code, 'invalid');
    assert.equal(setChefs(h, 'b1', 4, ['inconnu'], []).code, 'invalid');
    assert.equal(setChefs(h, 'b1', 4, ['t1'], ['t1']).code, 'invalid');
    assert.equal(setChefs(h, 'b1', 4, [], []).code, 'invalid');
});

test('noms publics : ceux du Sheet seulement pour les projets passés par la page', () => {
    const h = fresh();
    assert.deepEqual(h.get('listUsers').projectChefs, {});
    setChefs(h, 'c4', 4, ['t1'], ['c4']);
    assert.deepEqual(h.get('listUsers').projectChefs, { 4: ['Chef Double', 'Tuteur Un'] });
});

test('nouveau Bureau : les anciens rendent leurs droits, jamais zéro membre', () => {
    const h = fresh();
    assert.equal(setBureau(h, 'b1', [], ['b1']).code, 'conflict');
    assert.equal(setBureau(h, 'b1', ['t1', 'c4'], ['b1']).success, true);
    assert.equal(role(h, 't1'), 'bureau');
    assert.equal(role(h, 'b1'), 'tuteur');
    assert.equal(setBureau(h, 'b1', ['b1'], []).code, 'forbidden');
    assert.equal(setBureau(h, 't1', [], ['c4']).success, true);
    assert.equal(role(h, 'c4'), 'chef_projet');
});

test('nouveau membre : identifiant unique, accès envoyés, connexion possible, mot de passe jamais en clair', () => {
    const h = loadScript({ users: [...USERS, { id: 'z', name: 'Homonyme', login: 'zoe.leger' }] });
    const out = h.call('teamSaveMember', { requesterId: 'b1', name: 'Zoé Léger', email: 'zoe@ex.fr', projectId: 3 });
    assert.equal(out.success, true);
    assert.equal(out.login, 'zoe.leger2');
    assert.equal(out.mailSent, true);
    assert.equal(h.mailbox[0].to, 'zoe@ex.fr');
    const password = h.mailbox[0].body.match(/Mot de passe : (\S+)/)[1];
    assert.match(h.usersCell(8, 4), /^h1\$/);
    const login = h.login('zoe.leger2', password);
    assert.equal(login.user.role, 'tuteur');
    assert.deepEqual(login.user.projectIds, [3]);
});

test('le nouveau compte se place sous le dernier membre malgré des cases à cocher plus bas', () => {
    const h = fresh();
    for (let r = 7; r <= 10; r++) h.setUsersCell(r, 8, false);
    h.call('teamSaveMember', { requesterId: 'b1', name: 'Nina', email: 'nina@ex.fr' });
    assert.equal(h.usersCell(7, 2), 'Nina');
});

test('e-mail obligatoire, valide et unique à la création', () => {
    const h = fresh();
    const create = (email) => h.call('teamSaveMember', { requesterId: 'b1', name: 'Nina', email }).code;
    assert.equal(create(''), 'invalid');
    assert.equal(create('=HYPERLINK@x.fr'), 'invalid');
    assert.equal(create('T1@ex.fr'), 'conflict');
});

test('modifier un membre ne touche ni à son rôle ni à ses projets non envoyés', () => {
    const h = fresh();
    assert.equal(h.call('teamSaveMember', { requesterId: 'b1', userId: 'c47', name: '=Nouveau Nom', email: 'c47@ex.fr' }).success, true);
    assert.equal(h.usersCell(ROW.c47, 2), 'Nouveau Nom');
    assert.equal(h.usersCell(ROW.c47, 6), '4, 7');
    assert.equal(role(h, 'c47'), 'chef_projet');
    h.call('teamSaveMember', { requesterId: 'b1', userId: 't1', name: 'Tuteur Un', email: 't1@ex.fr', projectId: 5 });
    assert.equal(h.usersCell(ROW.t1, 6), '5');
});

test('envoi impossible : l\'ancien mot de passe reste valable', () => {
    const h = fresh({ mailBroken: true });
    assert.equal(h.call('teamSendAccess', { requesterId: 'b1', userId: 't1' }).code, 'error');
    assert.equal(h.login('t1', 'x').success, true);
    assert.equal(h.call('teamSaveMember', { requesterId: 'b1', name: 'Nina', email: 'n@ex.fr' }).mailSent, false);
});

test('suppression : pas soi-même, pas le Bureau, pas le seul chef d\'un projet', () => {
    const h = fresh();
    const remove = (userId) => h.call('teamRemoveMember', { requesterId: 'b1', userId });
    assert.equal(remove('b1').code, 'forbidden');
    assert.equal(remove('c47').code, 'conflict');
    assert.equal(remove('t1').success, true);
    assert.equal(h.usersCell(ROW.t1, 1), 't2');
    setBureau(h, 'b1', ['t2'], []);
    assert.equal(remove('t2').code, 'conflict');
});

test('page publique du Bureau : enregistrée par le Bureau, contenus dangereux refusés', () => {
    const h = fresh();
    const save = (m) => h.call('teamSavePublicBureau', { requesterId: 'b1', members: [{ id: 'a', firstName: 'Ana', role: 'Présidente', ...m }] });
    assert.equal(save({ photo: '/images/team/a-1.webp', linkedin: 'https://www.linkedin.com/in/ana' }).success, true);
    assert.equal(h.get('getSiteContent', { key: 'bureauMembers' }).value[0].firstName, 'Ana');
    assert.equal(save({ linkedin: 'javascript:alert(1)' }).code, 'invalid');
    assert.equal(save({ photo: 'data:image/png;base64,AAAA' }).code, 'invalid');
    assert.equal(h.call('teamSavePublicBureau', { requesterId: 'b1', members: [] }).code, 'invalid');
});

test('contenu du site : réservé au Bureau, et les clés protégées passent par leur action', () => {
    const h = fresh();
    const pole = { key: 'poles', entryId: 'com', entry: { id: 'com' } };
    assert.equal(h.raw('updateSiteContentEntry', pole).success, false);
    assert.equal(h.call('updateSiteContentEntry', { ...pole, requesterId: 'c4' }).success, false);
    assert.equal(h.call('updateSiteContentEntry', { ...pole, requesterId: 'b1' }).success, true);
    assert.equal(h.call('saveSiteContent', { requesterId: 'b1', key: 'bureauMembers', value: [] }).success, false);
});

test('un chef crée un membre et choisit d\'envoyer ou non ses accès', () => {
    const h = fresh();
    const create = (extra) => h.call('teamSaveMember', { requesterId: 'c4', projectId: 4, ...extra });
    assert.equal(create({ name: 'Nina Roy', email: 'nina@ex.fr', sendAccess: true }).mailSent, true);
    assert.equal(h.mailbox.length, 1);
    const later = create({ name: 'Omar Sy', email: 'omar@ex.fr', sendAccess: false, role: 'bureau' });
    assert.equal(h.mailbox.length, 1);
    const members = h.call('teamGet', { requesterId: 'c4' }).members;
    assert.deepEqual(members.filter((m) => m.canSendFirstAccess).map((m) => m.name), ['Omar Sy']);
    assert.equal(members.find((m) => m.id === later.id).role, 'tuteur');
    // Envoi plus tard, une seule fois : ensuite, seul le Bureau peut réinitialiser.
    const send = (requesterId) => h.call('teamSendAccess', { requesterId, userId: later.id });
    assert.equal(send('c4').success, true);
    assert.equal(h.mailbox[1].to, 'omar@ex.fr');
    assert.equal(send('c4').code, 'forbidden');
    assert.equal(send('b1').success, true);
});

test('un chef ne peut ni modifier un compte, ni envoyer des accès hors de ses projets ou à un responsable', () => {
    const h = fresh();
    assert.equal(h.call('teamSaveMember', { requesterId: 'c4', userId: 't1', name: 'Pirate', email: 'p@ex.fr' }).code, 'forbidden');
    for (const userId of ['t1', 'b1', 'c47', 'inconnu']) assert.equal(h.call('teamSendAccess', { requesterId: 'c4', userId }).code, 'forbidden', userId);
    assert.equal(h.mailbox.length, 0);
});

test('Architecte du site : un seul, transmis par lui-même, avec tous les droits du Bureau', () => {
    const h = fresh();
    setBureau(h, 'b1', ['t1', 't2'], []);
    const name = (requesterId, userId) => h.call('teamSetGuardian', { requesterId, userId });
    assert.equal(h.call('teamGet', { requesterId: 'b1' }).guardianId, null);
    assert.equal(name('c4', 'c4').code, 'forbidden');
    assert.equal(name('b1', 'c4').code, 'invalid');
    assert.equal(name('b1', 'b1').success, true);
    const user = h.login('b1', 'x').user;
    assert.deepEqual([user.role, user.isGuardian], ['bureau', true]);
    assert.equal(h.login('t1', 'x').user.isGuardian, undefined);
    assert.deepEqual(h.get('listUsers').users.filter((u) => u.isGuardian).map((u) => u.id), ['b1']);
    assert.equal(name('t1', 't1').code, 'forbidden');
    assert.equal(h.call('saveSiteContent', { requesterId: 't1', key: 'siteGuardian', value: 't1' }).success, false);
    assert.equal(name('b1', 't1').success, true);
    assert.equal(h.call('teamGet', { requesterId: 'b1' }).guardianId, 't1');
    // S'il quitte le Bureau, il perd le grade et la place se libère.
    setBureau(h, 'b1', [], ['t1']);
    assert.equal(h.login('t1', 'x').user.isGuardian, undefined);
    assert.equal(name('b1', 't2').success, true);
});
