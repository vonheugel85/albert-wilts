// Liest und schreibt Datendateien der Website (Wochenangebote, Bewertungen) ueber die GitHub-Contents-API.
//
// Ein Commit auf main loest ueber den bestehenden Webhook den Deploy der Website aus
// (site/docs/deploy.md). Das Backend pusht also nicht selbst, es committet per API.
// Token: fein granularer Zugriffsschluessel, nur dieses Repo, Recht "Contents: Read and write".
//
// GITHUB_TROCKEN=1 schreibt nicht nach GitHub, sondern in <DATA_DIR>/trocken/, zum Testen.
import { mkdirSync, writeFileSync, readFileSync, readdirSync, existsSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import { PFAD } from './wochen-datei.mjs';

const REPO = process.env.GITHUB_REPO ?? 'vonheugel85/albert-wilts';
const BRANCH = process.env.GITHUB_BRANCH ?? 'main';
const API = `https://api.github.com/repos/${REPO}/contents/`;

function kopf() {
  if (!process.env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN fehlt');
  return {
    Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'albert-wilts-backend',
  };
}

/** @returns {Promise<{inhalt: string, sha: string}>} */
export const holeWochenDatei = () => holeDatei(PFAD);
/** Schreibt die Datei; sha schuetzt vor Ueberschreiben einer zwischenzeitlichen Aenderung. */
export const schreibeWochenDateiNachGitHub = (inhalt, sha, nachricht) => schreibeDatei(PFAD, inhalt, sha, nachricht);

const stamm = (pfad) => basename(pfad, extname(pfad));

export async function holeDatei(pfadImRepo) {
  if (process.env.GITHUB_TROCKEN === '1') {
    // zuletzt "geschriebene" Trockendatei, sonst der Stand im lokalen Repo
    const dir = join(process.env.DATA_DIR ?? './data', 'trocken');
    const letzte = existsSync(dir) ? readdirSync(dir).filter((f) => f.startsWith(`${stamm(pfadImRepo)}-`)).sort().at(-1) : null;
    const pfad = letzte ? join(dir, letzte) : new URL('../../' + pfadImRepo, import.meta.url);
    return { inhalt: readFileSync(pfad, 'utf8'), sha: 'trocken' };
  }
  const r =await fetch(`${API}${pfadImRepo}?ref=${encodeURIComponent(BRANCH)}`, { headers: kopf() });
  if (!r.ok) throw new Error(`GitHub lesen: ${r.status} ${await r.text()}`);
  const j = await r.json();
  return { inhalt: Buffer.from(j.content, 'base64').toString('utf8'), sha: j.sha };
}

export async function schreibeDatei(pfadImRepo, inhalt, sha, nachricht) {
  if (process.env.GITHUB_TROCKEN === '1') {
    const dir = join(process.env.DATA_DIR ?? './data', 'trocken');
    mkdirSync(dir, { recursive: true });
    const datei = join(dir, `${stamm(pfadImRepo)}-${Date.now()}${extname(pfadImRepo)}`);
    writeFileSync(datei, inhalt);
    return { commit: `trocken:${datei}` };
  }
  const r = await fetch(`${API}${pfadImRepo}`, {
    method: 'PUT',
    headers: { ...kopf(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ message: nachricht, content: Buffer.from(inhalt, 'utf8').toString('base64'), sha, branch: BRANCH }),
  });
  if (r.status === 409) throw new Error('Die Datei wurde zwischenzeitlich geändert. Neu laden und erneut freigeben.');
  if (!r.ok) throw new Error(`GitHub schreiben: ${r.status} ${await r.text()}`);
  const j = await r.json();
  return { commit: j.commit.sha };
}
