import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { PublicStaffUser } from '../shared/types.ts';
import { TechBoutiqueStore } from '../backend/src/infrastructure/persistence/techboutique.store.ts';

function publicUser(store: TechBoutiqueStore, id: string): PublicStaffUser {
  const user = store.staffUsers.find((candidate) => candidate.id === id && candidate.active);
  assert.ok(user, `seeded staff ${id} required`);
  const { passwordHash: _passwordHash, ...safe } = user;
  return safe;
}

test('superadmin and a store admin exchange a private, persisted message', () => {
  const store = new TechBoutiqueStore(':memory:');
  const superadmin = publicUser(store, 'usr-superadmin');
  const admin = publicUser(store, 'usr-admin-technova');

  const sent = store.sendStaffMessage(superadmin, {
    recipientId: admin.id,
    body: 'Bonjour, votre abonnement est actif.',
  });
  assert.equal(sent.ok, true);
  if (!sent.ok) return;

  const reply = store.sendStaffMessage(admin, {
    recipientId: superadmin.id,
    body: 'Merci, bien reçu.',
  });
  assert.equal(reply.ok, true);

  const superView = store.getStaffConversation(superadmin, admin.id);
  assert.equal(superView.length, 2);
  assert.equal(superView[0]!.senderId, superadmin.id);
  assert.equal(superView[1]!.senderId, admin.id);

  const adminView = store.getStaffConversation(admin, superadmin.id);
  assert.equal(adminView.length, 2);
  assert.ok(adminView.every((m) => m.readAt === null || m.senderId === admin.id));

  const marked = store.markStaffConversationRead(admin, superadmin.id);
  assert.equal(marked, 1);
});

test('a store admin cannot message an unrelated store admin', () => {
  const store = new TechBoutiqueStore(':memory:');
  const techAdmin = publicUser(store, 'usr-admin-technova');
  const modaAdmin = publicUser(store, 'usr-admin-modastyle');

  const denied = store.sendStaffMessage(techAdmin, {
    recipientId: modaAdmin.id,
    body: 'Message interdit entre boutiques distinctes.',
  });
  assert.equal(denied.ok, false);

  assert.equal(store.getStaffConversation(techAdmin, modaAdmin.id).length, 0);

  const toSuper = store.sendStaffMessage(techAdmin, {
    recipientId: 'usr-superadmin',
    body: 'Bonjour superadmin.',
  });
  assert.equal(toSuper.ok, true);
});

test('send is idempotent on clientMessageId and messages survive a restart', () => {
  const store = new TechBoutiqueStore(':memory:');
  const superadmin = publicUser(store, 'usr-superadmin');
  const admin = publicUser(store, 'usr-admin-technova');
  const clientMessageId = 'client-123';

  const first = store.sendStaffMessage(superadmin, {
    recipientId: admin.id,
    body: 'Message unique',
    clientMessageId,
  });
  const duplicate = store.sendStaffMessage(superadmin, {
    recipientId: admin.id,
    body: 'Message unique',
    clientMessageId,
  });
  assert.equal(first.ok && duplicate.ok, true);
  if (!first.ok || !duplicate.ok) return;
  assert.equal(first.message.id, duplicate.message.id);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-messaging-'));
  try {
    const dbPath = path.join(tmpDir, 'techboutique.sqlite');
    const fileStore = new TechBoutiqueStore(dbPath);
    fileStore.staffMessages = store.staffMessages.map((m) => ({ ...m }));
    fileStore.save();

    const reloaded = new TechBoutiqueStore(dbPath);
    const thread = reloaded.getStaffConversation(superadmin, admin.id);
    assert.equal(thread.length, 1);
    assert.equal(thread[0]!.body, 'Message unique');
    assert.equal(reloaded.staffMessages[0]!.senderId, superadmin.id);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('messages can carry a photo/file/video attachment that persists', () => {
  const store = new TechBoutiqueStore(':memory:');
  const superadmin = publicUser(store, 'usr-superadmin');
  const admin = publicUser(store, 'usr-admin-technova');

  const sent = store.sendStaffMessage(superadmin, {
    recipientId: admin.id,
    body: 'Voici la photo',
    attachment: {
      id: 'att-abc',
      name: 'photo.png',
      type: 'image/png',
      size: 12345,
      url: '/messaging/files/att-abc',
    },
  });
  assert.equal(sent.ok, true);
  if (!sent.ok) return;
  assert.equal(sent.message.attachment?.name, 'photo.png');
  assert.equal(sent.message.attachment?.url, '/messaging/files/att-abc');

  // Attachment-only message (no caption) is allowed.
  const mediaOnly = store.sendStaffMessage(admin, {
    recipientId: superadmin.id,
    body: '',
    attachment: {
      id: 'att-xyz',
      name: 'video.mp4',
      type: 'video/mp4',
      size: 999,
      url: '/messaging/files/att-xyz',
    },
  });
  assert.equal(mediaOnly.ok, true);

  const thread = store.getStaffConversation(superadmin, admin.id);
  assert.equal(thread.length, 2);
  assert.equal(thread[0]!.attachment?.type, 'image/png');
  assert.equal(thread[1]!.attachment?.type, 'video/mp4');
});

test('attachment store saves and resolves a base64 file on disk', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tb-uploads-'));
  const previous = process.env.UPLOAD_DIR;
  process.env.UPLOAD_DIR = tmpDir;
  try {
    const { attachmentStore } = await import(
      '../backend/src/modules/messaging/attachment.store.ts'
    );
    const pngBase64 = Buffer.from('hello-image', 'utf8').toString('base64');
    const result = attachmentStore.save({
      name: 'test.png',
      type: 'image/png',
      dataBase64: `data:image/png;base64,${pngBase64}`,
    });
    assert.equal(result.ok, true);
    if (!result.ok) return;
    assert.equal(result.file.attachment.type, 'image/png');
    assert.equal(result.file.attachment.name, 'test.png');
    assert.match(result.file.attachment.url, /\/messaging\/files\//);

    const resolved = attachmentStore.resolve(result.file.attachment.id);
    assert.ok(resolved);
    assert.equal(fs.readFileSync(resolved!.absolutePath, 'utf8'), 'hello-image');
  } finally {
    if (previous === undefined) delete process.env.UPLOAD_DIR;
    else process.env.UPLOAD_DIR = previous;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});