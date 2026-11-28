import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesPath = path.resolve(process.cwd(), 'firestore.rules');
const draftPath = path.resolve(process.cwd(), 'DRAFT_firestore.rules');
const blueprintPath = path.resolve(process.cwd(), 'firebase-blueprint.json');

function readRules(): string {
  return fs.existsSync(rulesPath)
    ? fs.readFileSync(rulesPath, 'utf8')
    : fs.readFileSync(draftPath, 'utf8');
}

test('Firestore rules include global default-deny safety net and rules_version 2', () => {
  const rules = readRules();
  assert.match(rules, /rules_version\s*=\s*'2'/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);
});

test('Every collection in firebase-blueprint.json has an explicit match block', () => {
  const rules = readRules();
  const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8')) as {
    firestore: Record<string, unknown>;
  };
  for (const colPath of Object.keys(blueprint.firestore)) {
    const collectionName = colPath.split('/')[1];
    assert.ok(
      rules.includes(`match /${collectionName}/`),
      `Missing match block for collection /${collectionName}`
    );
  }
});

test('Dirty Dozen security invariants are enforced structurally in rules', () => {
  const rules = readRules();
  // 1 & 10. Strict keys + size guards
  assert.match(rules, /data\.keys\(\)\.hasAll/);
  assert.match(rules, /data\.keys\(\)\.hasOnly/);
  // 2 & 3. PII isolation on users (no list, owner/admin get only)
  assert.match(rules, /match \/users\/\{userId\}[\s\S]*?allow list:\s*if false;/);
  // 4. Secure list queries check existing().userId == request.auth.uid (no blanket isSignedIn() list)
  assert.doesNotMatch(rules, /allow list:\s*if isSignedIn\(\);/);
  // 5. Path variable ID poisoning guard
  assert.match(rules, /function isValidId\(id\)/);
  // 6. Email verification check on verified writes & admin check
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  // 7. Terminal state locking on bookings & payments
  assert.match(rules, /existing\(\)\.bookingStatus in \['upcoming', 'active'\]/);
  assert.match(rules, /existing\(\)\.status != 'refunded'/);
  // 8 & 9. Immutable createdAt/userId and server timestamp enforcement
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  // 11. Bounded string list check
  assert.match(rules, /function isBoundedStringList/);
  // 12. Users cannot self-verify identity or phone on profile creation/update
  assert.match(rules, /incoming\(\)\.identityStatus == 'unverified'/);
});
