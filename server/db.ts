import Database from 'better-sqlite3';
import fs from 'node:fs';
import path from 'node:path';
import { createSampleDataset } from '../src/services/dataService';
import type {
  FollowUpChannel,
  FollowUpLog,
  PartyNote,
  RawOpsDataset,
} from '../src/types/ops';

interface FollowUpRow {
  id: number;
  receivable_id: string;
  party_name: string;
  invoice_no: string;
  channel: FollowUpChannel;
  sent_at: string;
  note: string | null;
  subject: string | null;
  message: string | null;
}

interface PartyNoteRow {
  id: number;
  party_name: string;
  note: string;
  created_at: string;
}

export interface NewFollowUp {
  receivableId: string;
  partyName: string;
  invoiceNo: string;
  channel: FollowUpChannel;
  note?: string;
  subject?: string;
  message?: string;
}

function mapFollowUp(row: FollowUpRow): FollowUpLog {
  return {
    id: row.id,
    receivableId: row.receivable_id,
    partyName: row.party_name,
    invoiceNo: row.invoice_no,
    channel: row.channel,
    sentAt: row.sent_at,
    note: row.note ?? undefined,
    subject: row.subject ?? undefined,
    message: row.message ?? undefined,
  };
}

export class OpsDatabase {
  private readonly db: Database.Database;

  constructor(databasePath: string) {
    if (databasePath !== ':memory:') {
      fs.mkdirSync(path.dirname(path.resolve(databasePath)), { recursive: true });
    }

    this.db = new Database(databasePath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS datasets (
        id TEXT PRIMARY KEY,
        payload TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS follow_ups (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        receivable_id TEXT NOT NULL,
        party_name TEXT NOT NULL,
        invoice_no TEXT NOT NULL,
        channel TEXT NOT NULL CHECK(channel IN ('whatsapp', 'email')),
        sent_at TEXT NOT NULL,
        note TEXT,
        subject TEXT,
        message TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_follow_ups_receivable
        ON follow_ups(receivable_id, sent_at DESC);

      CREATE TABLE IF NOT EXISTS party_notes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        party_name TEXT NOT NULL,
        note TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_party_notes_party
        ON party_notes(party_name, created_at DESC);
    `);

    if (!this.loadDataset()) {
      this.saveDataset(createSampleDataset());
    }
  }

  loadDataset(): RawOpsDataset | null {
    const row = this.db
      .prepare('SELECT payload FROM datasets WHERE id = ?')
      .get('active') as { payload: string } | undefined;
    return row ? (JSON.parse(row.payload) as RawOpsDataset) : null;
  }

  getDataset(): RawOpsDataset {
    const dataset = this.loadDataset();
    if (!dataset) throw new Error('Active dataset is not initialized.');
    return dataset;
  }

  saveDataset(dataset: RawOpsDataset): RawOpsDataset {
    this.db
      .prepare(`
        INSERT INTO datasets (id, payload, updated_at)
        VALUES ('active', ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          payload = excluded.payload,
          updated_at = excluded.updated_at
      `)
      .run(JSON.stringify(dataset), new Date().toISOString());
    return dataset;
  }

  resetDataset(): RawOpsDataset {
    return this.saveDataset(createSampleDataset());
  }

  addFollowUp(input: NewFollowUp): FollowUpLog {
    const sentAt = new Date().toISOString();
    const result = this.db
      .prepare(`
        INSERT INTO follow_ups (
          receivable_id, party_name, invoice_no, channel, sent_at,
          note, subject, message
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `)
      .run(
        input.receivableId,
        input.partyName,
        input.invoiceNo,
        input.channel,
        sentAt,
        input.note?.trim() || null,
        input.subject?.trim() || null,
        input.message?.trim() || null
      );

    return {
      id: Number(result.lastInsertRowid),
      receivableId: input.receivableId,
      partyName: input.partyName,
      invoiceNo: input.invoiceNo,
      channel: input.channel,
      sentAt,
      note: input.note?.trim() || undefined,
      subject: input.subject?.trim() || undefined,
      message: input.message?.trim() || undefined,
    };
  }

  listFollowUps(): FollowUpLog[] {
    const rows = this.db
      .prepare('SELECT * FROM follow_ups ORDER BY sent_at DESC, id DESC')
      .all() as FollowUpRow[];
    return rows.map(mapFollowUp);
  }

  addPartyNote(partyName: string, note: string): PartyNote {
    const createdAt = new Date().toISOString();
    const result = this.db
      .prepare(
        'INSERT INTO party_notes (party_name, note, created_at) VALUES (?, ?, ?)'
      )
      .run(partyName, note.trim(), createdAt);
    return {
      id: Number(result.lastInsertRowid),
      partyName,
      note: note.trim(),
      createdAt,
    };
  }

  listPartyNotes(partyName: string): PartyNote[] {
    const rows = this.db
      .prepare(
        'SELECT * FROM party_notes WHERE party_name = ? ORDER BY created_at DESC, id DESC'
      )
      .all(partyName) as PartyNoteRow[];
    return rows.map((row) => ({
      id: row.id,
      partyName: row.party_name,
      note: row.note,
      createdAt: row.created_at,
    }));
  }

  close(): void {
    this.db.close();
  }
}
