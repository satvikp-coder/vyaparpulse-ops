import express, { type Request, type Response, Router } from 'express';
import { importCsvOrXml } from '../../src/services/dataService';
import type { RawOpsDataset } from '../../src/types/ops';
import { syncTallyPrime } from '../connectors/tallyConnector';
import type { OpsDatabase } from '../db';
import { isSheetRow, rowsToCsv } from '../utils/sheets';

const MAX_IMPORT_CHARS = 5_000_000;
const MAX_SHEET_ROWS = 5_000;

export function createOpsRouter(db: OpsDatabase): Router {
  const router = Router();

  router.get('/workspace', (_req, res) => {
    res.json({ dataset: db.getDataset(), followUps: db.listFollowUps() });
  });

  router.post('/dataset/reset', (_req, res) => {
    res.json({ dataset: db.resetDataset(), followUps: db.listFollowUps() });
  });

  router.post('/imports', (req, res) => {
    const content = req.body?.content;
    const fileName = req.body?.fileName;
    if (typeof content !== 'string' || typeof fileName !== 'string') {
      res.status(400).json({
        success: false,
        errors: ['content and fileName are required.'],
        warnings: [],
      });
      return;
    }
    if (content.length > MAX_IMPORT_CHARS) {
      res.status(413).json({
        success: false,
        errors: ['Import files must be smaller than 5 MB.'],
        warnings: [],
      });
      return;
    }

    const result = importCsvOrXml(content, fileName, db.getDataset());
    if (result.success && result.dataset) db.saveDataset(result.dataset);
    res.status(result.success ? 200 : 422).json(result);
  });

  router.post(
    '/sync/sheets',
    express.text({ type: ['text/csv', 'application/csv'], limit: '5mb' }),
    (req, res) => {
      if (!isWebhookAuthorized(req)) {
        res.status(401).json({ error: 'A valid Sheets webhook token is required.' });
        return;
      }

      const sourceName = getSourceName(req.body);
      let csv: string;
      let fileName = `${sourceName.replace(/[^a-z0-9._-]/gi, '_')}.csv`;

      if (typeof req.body === 'string') {
        csv = req.body;
      } else if (typeof req.body?.csv === 'string') {
        csv = req.body.csv;
        fileName =
          typeof req.body.fileName === 'string' ? req.body.fileName : fileName;
      } else {
        const rows = req.body?.rows ?? req.body?.data;
        if (
          !Array.isArray(rows) ||
          rows.length === 0 ||
          rows.length > MAX_SHEET_ROWS ||
          !rows.every(isSheetRow)
        ) {
          res.status(400).json({
            error: `Send a CSV body or JSON with 1–${MAX_SHEET_ROWS} object rows in "rows".`,
          });
          return;
        }
        csv = rowsToCsv(rows);
      }

      if (csv.length > MAX_IMPORT_CHARS) {
        res.status(413).json({ error: 'Sheet payloads must be smaller than 5 MB.' });
        return;
      }

      const result = importCsvOrXml(csv, fileName, db.getDataset());
      if (result.success && result.dataset) db.saveDataset(result.dataset);
      res.status(result.success ? 200 : 422).json(result);
    }
  );

  router.post('/sync/tally', async (_req, res) => {
    try {
      const result = await syncTallyPrime(db.getDataset());
      db.saveDataset(result.dataset);
      res.json(result);
    } catch (error) {
      res.status(502).json({
        error:
          error instanceof Error
            ? `TallyPrime sync failed: ${error.message}`
            : 'TallyPrime sync failed.',
      });
    }
  });

  router.get('/follow-ups', (_req, res) => {
    res.json({ followUps: db.listFollowUps() });
  });

  router.post('/receivables/:receivableId/follow-ups', (req, res) => {
    const channel = req.body?.channel;
    if (channel !== 'whatsapp' && channel !== 'email') {
      res.status(400).json({ error: 'channel must be whatsapp or email.' });
      return;
    }

    const dataset: RawOpsDataset = db.getDataset();
    const receivable = dataset.receivables.find(
      (record) => record.id === req.params.receivableId
    );
    if (!receivable) {
      res.status(404).json({ error: 'Receivable not found in the active dataset.' });
      return;
    }

    const followUp = db.addFollowUp({
      receivableId: receivable.id,
      partyName: receivable.partyName,
      invoiceNo: receivable.invoiceNo,
      channel,
      note: optionalString(req.body?.note, 1_000),
      subject: optionalString(req.body?.subject, 500),
      message: optionalString(req.body?.message, 20_000),
    });
    res.status(201).json({ followUp });
  });

  router.get('/parties/:partyName/notes', (req, res) => {
    res.json({ notes: db.listPartyNotes(req.params.partyName) });
  });

  router.post('/parties/:partyName/notes', (req, res) => {
    const partyName = req.params.partyName.trim();
    const note = req.body?.note;
    if (!partyName || typeof note !== 'string' || !note.trim()) {
      res.status(400).json({ error: 'A party name and non-empty note are required.' });
      return;
    }
    if (note.length > 5_000) {
      res.status(413).json({ error: 'Party notes must be 5,000 characters or fewer.' });
      return;
    }
    res.status(201).json({ note: db.addPartyNote(partyName, note) });
  });

  return router;
}

function getSourceName(body: unknown): string {
  if (body && typeof body === 'object' && 'sourceName' in body) {
    const value = (body as { sourceName?: unknown }).sourceName;
    if (typeof value === 'string' && value.trim()) return value.trim().slice(0, 200);
  }
  return 'Google Sheets / Zoho Webhook';
}

function optionalString(value: unknown, maxLength: number): string | undefined {
  if (typeof value !== 'string') return undefined;
  return value.slice(0, maxLength);
}

function isWebhookAuthorized(req: Request): boolean {
  const configuredToken = process.env.SYNC_WEBHOOK_TOKEN?.trim();
  if (!configuredToken) return true;
  const bearer = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  return bearer === configuredToken || req.get('x-sync-token') === configuredToken;
}

export function sendRouteError(res: Response, error: unknown): void {
  res.status(500).json({
    error: error instanceof Error ? error.message : 'Unexpected server error.',
  });
}
