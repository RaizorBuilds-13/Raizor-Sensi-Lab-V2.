import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesText = fs.readFileSync('firestore.rules', 'utf8');

test('firestore.rules enforces global default deny and email verification', () => {
  assert.match(rulesText, /match \/\{document=\*\*\} \{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /request\.auth\.token\.email_verified == true/);
  assert.match(rulesText, /function isValidId\(id\)/);
});

test('firestore.rules covers every collection declared in firebase-blueprint.json', () => {
  const blueprint = JSON.parse(fs.readFileSync('firebase-blueprint.json', 'utf8'));
  const collections = Object.keys(blueprint.firestore).map((p) => p.split('/')[1]);
  for (const col of collections) {
    assert.ok(
      rulesText.includes(`match /${col}/`),
      `Missing match block for collection ${col}`
    );
  }
});

test('firestore.rules prevents self-assigned admin or premium and fake purchase verification', () => {
  assert.match(rulesText, /incoming\(\)\.role == 'user'/);
  assert.match(rulesText, /incoming\(\)\.isPremium == false/);
  assert.match(rulesText, /incoming\(\)\.status == 'pending_verification'/);
  assert.doesNotMatch(rulesText, /allow list:\s*if isSignedIn\(\)/);
});
