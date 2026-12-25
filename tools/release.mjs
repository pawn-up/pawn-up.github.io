// Schreibt version.json (Update-Prüfung) und feather.json (Quelle für Feather) passend zu pawn-up.apk und pawn-up.ipa.
// node tools/release.mjs 1.6 "Neu auf Deutsch" "News in English"
import fs from 'node:fs'; import { createHash } from 'node:crypto';
const [,, version, de, en] = process.argv, base = 'https://pawn-up.github.io/', date = new Date().toISOString().slice(0, 10), sha = f => createHash('sha256').update(fs.readFileSync(f)).digest('hex');
const save = (f, o) => fs.writeFileSync(f, JSON.stringify(o, null, 2) + '\n');
save('version.json', { android: { version, sha256: sha('pawn-up.apk'), de, en }, ios: { version, de, en } });
save('feather.json', {
  name: 'Pawn Up', identifier: 'de.pawnup.source', subtitle: 'Kostenlose Schach-App', iconURL: base + 'img/icon-512.png', website: base, tintColor: '#C8962E',
  apps: [{ name: 'Pawn Up', bundleIdentifier: 'de.pawnup.app', developerName: 'Pawn Up', subtitle: 'Rätsel, Lektionen, Bots und Coach', localizedDescription: 'Kostenlose Schach-App: tägliches Rätsel, Taktik, Lektionen, Bots, Coach und Damen-Rätsel. Ohne Konto und ohne Werbung.', iconURL: base + 'img/icon-512.png', tintColor: '#C8962E', category: 'games',
    version, versionDate: date, versionDescription: de, downloadURL: `${base}pawn-up.ipa?v=${version}`, size: fs.statSync('pawn-up.ipa').size,
    versions: [{ version, buildVersion: '1', date, localizedDescription: de, downloadURL: `${base}pawn-up.ipa?v=${version}`, size: fs.statSync('pawn-up.ipa').size, minOSVersion: '16.0' }], appPermissions: { entitlements: [], privacy: {} } }],
  news: [],
});
