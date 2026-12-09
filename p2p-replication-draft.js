/* Budget for Two — local-first replication protocol draft.
 * No network transport is implemented in this file.
 * The native Android layer must sign and transmit operations before enabling peer sync.
 */
(() => {
  'use strict';
  const KEY = 'budget-for-two-p2p-outbox-v1';
  const parse = (v, fallback) => { try { return v ? JSON.parse(v) : fallback; } catch { return fallback; } };
  const uuid = () => crypto.randomUUID();
  const load = () => parse(localStorage.getItem(KEY), { deviceId: uuid(), lamport: 0, operations: [], received: [] });
  let db = load();

  function persist() { localStorage.setItem(KEY, JSON.stringify(db)); }

  function makeOperation({groupId, actorId, entityType, entityId, action, payload}) {
    if (!groupId || !actorId || !entityType || !entityId || !['create','update','delete'].includes(action)) {
      throw new Error('Opération de synchronisation invalide');
    }
    db.lamport += 1;
    const op = {
      opId: uuid(), groupId, actorId, deviceId: db.deviceId,
      entityType, entityId, action, payload: payload ?? null,
      lamport: db.lamport, createdAt: new Date().toISOString(),
      signature: null
    };
    db.operations.push(op);
    persist();
    return structuredClone(op);
  }

  function missingFrom(peerOpIds) {
    const known = new Set(peerOpIds || []);
    return db.operations.filter(op => !known.has(op.opId));
  }

  function receive(operations) {
    const known = new Set(db.received);
    const accepted = [];
    for (const op of operations || []) {
      if (!op || !op.opId || known.has(op.opId)) continue;
      if (!Number.isInteger(op.lamport) || op.lamport < 1) continue;
      db.lamport = Math.max(db.lamport, op.lamport) + 1;
      db.received.push(op.opId);
      accepted.push(op);
    }
    persist();
    return accepted;
  }

  function acknowledge(peerOpIds) {
    const acknowledged = new Set(peerOpIds || []);
    db.operations = db.operations.filter(op => !acknowledged.has(op.opId));
    persist();
  }

  window.BudgetForTwoReplicationDraft = Object.freeze({
    deviceId: () => db.deviceId,
    makeOperation,
    missingFrom,
    receive,
    acknowledge,
    exportState: () => structuredClone(db)
  });
})();
