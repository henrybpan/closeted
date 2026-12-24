import { createFetchPublic } from '../server/fetchPublic.js';
import { createImportHandler } from '../server/importHandler.js';
import catalog from '../server/catalog.json' with { type: 'json' };

/** Vercel serves this file at /api/import. */
export default createImportHandler({ fetchPublic: createFetchPublic(), catalog });
