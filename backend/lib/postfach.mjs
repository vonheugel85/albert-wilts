// Holt Angebotsblaetter aus einem Postfach (IMAP). Derzeit NICHT genutzt: seit 29.11.2026
// schickt Fruity Notes die Blaetter an /eingang (server.mjs). Bleibt als Ausweichweg, falls
// Fruity ausfaellt; aktiv nur, wenn IMAP_HOST, IMAP_USER und IMAP_PASS gesetzt sind.
//
// Gedacht fuer ein Postfach nur fuer diesen Zweck, in das die Angebotsmails weitergeleitet werden. Jede ungelesene
// Mail im Posteingang wird angesehen, Docx-Anhaenge werden an `verarbeiteBlatt` gegeben.
// Danach wird die Mail als gelesen markiert und nach "Verarbeitet" verschoben, damit sie
// beim naechsten Abruf nicht noch einmal kommt. Absender wird nicht gefiltert: wer die
// Adresse kennt, kann einen Entwurf anlegen, aber nichts veroeffentlichen, das geht nur per Freigabe.
import { ImapFlow } from 'imapflow';
import { simpleParser } from 'mailparser';
import { melde } from './melden.mjs';

const ZIELORDNER = 'Verarbeitet';

export function postfachKonfiguriert() {
  return Boolean(process.env.IMAP_HOST && process.env.IMAP_USER && process.env.IMAP_PASS);
}

/**
 * @param {(blaetter: {dateiname: string, buffer: Buffer, betreff: string, von: string}[]) => Promise<void>} verarbeiteBlaetter
 *        bekommt alle Docx-Anhaenge einer Mail auf einmal
 * @returns {Promise<{mails: number, blaetter: number}>}
 */
export async function holePostfach(verarbeiteBlaetter) {
  const client = new ImapFlow({
    host: process.env.IMAP_HOST,
    port: Number(process.env.IMAP_PORT ?? 993),
    secure: true,
    auth: { user: process.env.IMAP_USER, pass: process.env.IMAP_PASS },
    logger: false,
  });
  let mails = 0;
  let blaetter = 0;
  await client.connect();
  try {
    const liste = await client.list();
    if (!liste.some((b) => b.path === ZIELORDNER)) await client.mailboxCreate(ZIELORDNER);
    const lock = await client.getMailboxLock('INBOX');
    try {
      const uids = (await client.search({ seen: false }, { uid: true })) || [];
      for (const uid of uids) {
        const { content } = await client.download(String(uid), undefined, { uid: true });
        const mail = await simpleParser(content);
        mails++;
        const anhaenge = (mail.attachments ?? []).filter((a) => /\.docx$/i.test(a.filename ?? ''));
        if (anhaenge.length) {
          await verarbeiteBlaetter(anhaenge.map((a) => ({ dateiname: a.filename, buffer: a.content, betreff: mail.subject ?? '', von: mail.from?.text ?? '' })));
          blaetter += anhaenge.length;
        } else {
          // z. B. Sonderblatt als PDF oder die Bestaetigungsmail der Gmail-Weiterleitung: melden, nicht still ablegen
          const andere = (mail.attachments ?? []).map((a) => a.filename).filter(Boolean).join(', ') || 'keine';
          await melde(`Backend: Mail ohne Docx-Blatt: ${mail.subject ?? '(ohne Betreff)'}`,
            `Von ${mail.from?.text ?? 'unbekannt'}. Anhänge: ${andere}. Die Mail liegt im Ordner "${ZIELORDNER}".\n\n${(mail.text ?? '').slice(0, 1500)}`);
        }
        await client.messageFlagsAdd(String(uid), ['\\Seen'], { uid: true });
        await client.messageMove(String(uid), ZIELORDNER, { uid: true });
      }
    } finally {
      lock.release();
    }
  } finally {
    await client.logout().catch(() => {});
  }
  return { mails, blaetter };
}
