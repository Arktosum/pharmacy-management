import path from 'path'
import fs from 'fs'

import express from 'express'
import { nanoid } from 'nanoid'

const DATA_PATH = path.resolve('./databases/mapper.json')

interface Medicine { id: string; name: string; kingdom?: string }
interface Illness { id: string; name: string }
interface Link { medicineId: string; diseaseId: string }
interface DB { medicines: Medicine[]; illnesses: Illness[]; links: Link[] }

let cachedDB: DB | null = null
let lastMtime: number = 0

function readDB(): DB {
    if (!fs.existsSync(DATA_PATH)) {
        const initial: DB = { medicines: [], illnesses: [], links: [] }
        fs.writeFileSync(DATA_PATH, JSON.stringify(initial, null, 2))
        cachedDB = initial
        try { lastMtime = fs.statSync(DATA_PATH).mtimeMs } catch { lastMtime = Date.now() }
        return initial
    }
    try {
        const stat = fs.statSync(DATA_PATH)
        if (!cachedDB || stat.mtimeMs > lastMtime) {
            cachedDB = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')) as DB
            lastMtime = stat.mtimeMs
        }
    } catch {
        if (!cachedDB) {
            cachedDB = JSON.parse(fs.readFileSync(DATA_PATH, 'utf8')) as DB
        }
    }
    return cachedDB!
}

function writeDB(db: DB) {
    cachedDB = db
    fs.writeFileSync(DATA_PATH, JSON.stringify(db, null, 2))
    try { lastMtime = fs.statSync(DATA_PATH).mtimeMs } catch { lastMtime = Date.now() }
}

// Helpers
const byName = (s: string) => (x: { name: string }) => x.name.toLowerCase() === s.toLowerCase()

const router = express.Router();

// Routes
router.get('/medicines', (req, res) => {
    res.json(readDB().medicines)
})

router.post('/medicines', (req, res) => {
    const { name, kingdom } = req.body as { name?: string; kingdom?: string }
    if (!name || !name.trim()) return res.status(400).json({ error: 'name required' })
    const db = readDB()
    if (db.medicines.find(byName(name))) return res.status(409).json({ error: 'duplicate medicine' })
    const m: Medicine = { id: nanoid(), name: name.trim() }
    if (kingdom && kingdom.trim()) m.kingdom = kingdom.trim()
    db.medicines.push(m)
    writeDB(db)
    res.status(201).json(m)
})

router.get('/illnesses', (req, res) => {
    res.json(readDB().illnesses)
})

router.post('/illnesses', (req, res) => {
    const { name } = req.body as { name?: string }
    if (!name || !name.trim()) return res.status(400).json({ error: 'name required' })
    const db = readDB()
    if (db.illnesses.find(byName(name))) return res.status(409).json({ error: 'duplicate illness' })
    const i: Illness = { id: nanoid(), name: name.trim() }
    db.illnesses.push(i)
    writeDB(db)
    res.status(201).json(i)
})

router.post('/links', (req, res) => {
    const { medicineId, diseaseId } = req.body as { medicineId?: string; diseaseId?: string }
    if (!medicineId || !diseaseId) return res.status(400).json({ error: 'medicineId & diseaseId required' })
    const db = readDB()
    const m = db.medicines.find(x => x.id === medicineId)
    const i = db.illnesses.find(x => x.id === diseaseId)
    if (!m || !i) return res.status(404).json({ error: 'medicine or illness not found' })
    const exists = db.links.some(l => l.medicineId === medicineId && l.diseaseId === diseaseId)
    if (!exists) db.links.push({ medicineId, diseaseId })
    writeDB(db)
    res.json({ ok: true })
})

router.get('/search', (req, res) => {
    const type = String(req.query.type || 'medicine') as 'medicine' | 'illness'
    const q = String(req.query.q || '').toLowerCase()
    const db = readDB()
    if (!q) return res.json({ type, query: '', matches: [], related: [] })

    const medMap = new Map(db.medicines.map(m => [m.id, m]))
    const illMap = new Map(db.illnesses.map(i => [i.id, i]))

    if (type === 'medicine') {
        const matches = db.medicines.filter(m => m.name.toLowerCase().includes(q))
        const matchIds = new Set(matches.map(m => m.id))
        const relatedMap = new Map<string, Illness>()
        for (const l of db.links) {
            if (matchIds.has(l.medicineId)) {
                const ill = illMap.get(l.diseaseId)
                if (ill) relatedMap.set(ill.id, ill)
            }
        }
        return res.json({ type, query: q, matches, related: Array.from(relatedMap.values()) })
    } else {
        const matches = db.illnesses.filter(i => i.name.toLowerCase().includes(q))
        const matchIds = new Set(matches.map(i => i.id))
        const relatedMap = new Map<string, Medicine>()
        for (const l of db.links) {
            if (matchIds.has(l.diseaseId)) {
                const med = medMap.get(l.medicineId)
                if (med) relatedMap.set(med.id, med)
            }
        }
        return res.json({ type, query: q, matches, related: Array.from(relatedMap.values()) })
    }
})

// Update medicine
router.put('/medicines/:id', (req, res) => {
    const { id } = req.params
    const { name, kingdom } = req.body as { name?: string; kingdom?: string }
    const db = readDB()
    const med = db.medicines.find((m) => m.id === id)
    if (!med) return res.status(404).json({ error: 'Medicine not found' })
    if (name !== undefined) {
        if (typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'Medicine name cannot be empty' })
        }
        const trimmed = name.trim()
        const duplicate = db.medicines.find(
            (m) => m.id !== id && m.name.trim().toLowerCase() === trimmed.toLowerCase()
        )
        if (duplicate) {
            return res.status(409).json({ error: `Medicine "${duplicate.name}" already exists` })
        }
        med.name = trimmed
    }
    if (kingdom !== undefined) {
        if (typeof kingdom !== 'string') {
            return res.status(400).json({ error: 'Invalid kingdom' })
        }
        med.kingdom = kingdom.trim()
    }
    writeDB(db)
    res.json(med)
})

// Delete medicine + its links
router.delete('/medicines/:id', (req, res) => {
    const { id } = req.params
    const db = readDB()
    db.links = db.links.filter((l) => l.medicineId !== id)
    db.medicines = db.medicines.filter((m) => m.id !== id)
    writeDB(db)
    res.status(204).send()
})

// Update illness
router.put('/illnesses/:id', (req, res) => {
    const { id } = req.params
    const { name } = req.body as { name?: string }
    const db = readDB()
    const ill = db.illnesses.find((i) => i.id === id)
    if (!ill) return res.status(404).json({ error: 'Illness not found' })
    if (name !== undefined) {
        if (typeof name !== 'string' || !name.trim()) {
            return res.status(400).json({ error: 'Illness name cannot be empty' })
        }
        const trimmed = name.trim()
        const duplicate = db.illnesses.find(
            (i) => i.id !== id && i.name.trim().toLowerCase() === trimmed.toLowerCase()
        )
        if (duplicate) {
            return res.status(409).json({ error: `Illness "${duplicate.name}" already exists` })
        }
        ill.name = trimmed
    }
    writeDB(db)
    res.json(ill)
})

// Delete illness + its links
router.delete('/illnesses/:id', (req, res) => {
    const { id } = req.params
    const db = readDB()
    db.links = db.links.filter((l) => l.diseaseId !== id)
    db.illnesses = db.illnesses.filter((i) => i.id !== id)
    writeDB(db)
    res.status(204).send()
})

router.get('/links', (req, res) => {
    const db = readDB();
    res.json(db.links);
});

// Delete a specific link
router.delete('/links', (req, res) => {
    const { medicineId, diseaseId } = req.query as { medicineId?: string; diseaseId?: string };
    if (!medicineId || !diseaseId) {
        return res.status(400).json({ error: 'medicineId & diseaseId required' });
    }

    const db = readDB();
    const before = db.links.length;
    db.links = db.links.filter(l => !(l.medicineId === medicineId && l.diseaseId === diseaseId));
    if (db.links.length === before) {
        return res.status(404).json({ error: 'Link not found' });
    }

    writeDB(db);
    res.json({ ok: true });
});

// Merge multiple entities into one survivor
router.post('/merge', (req, res) => {
    const { type, survivorId, victimIds, finalName } = req.body as {
        type?: 'medicine' | 'illness';
        survivorId?: string;
        victimIds?: string[];
        finalName?: string;
    };

    if ((type !== 'medicine' && type !== 'illness') || !survivorId || !victimIds || !Array.isArray(victimIds) || victimIds.length === 0) {
        return res.status(400).json({ error: 'Valid type (medicine|illness), survivorId and non-empty victimIds are required' });
    }

    const victimSet = new Set(victimIds);
    if (victimSet.has(survivorId)) {
        return res.status(400).json({ error: 'survivorId cannot be in victimIds' });
    }

    const db = readDB();
    const isMed = type === 'medicine';

    const survivor = isMed
        ? db.medicines.find((m) => m.id === survivorId)
        : db.illnesses.find((i) => i.id === survivorId);

    if (!survivor) {
        return res.status(404).json({ error: `${type} survivor not found` });
    }

    if (finalName !== undefined) {
        if (typeof finalName !== 'string' || !finalName.trim()) {
            return res.status(400).json({ error: 'finalName cannot be empty' });
        }
        const trimmedFinal = finalName.trim();
        const collision = isMed
            ? db.medicines.find((m) => m.id !== survivorId && !victimSet.has(m.id) && m.name.trim().toLowerCase() === trimmedFinal.toLowerCase())
            : db.illnesses.find((i) => i.id !== survivorId && !victimSet.has(i.id) && i.name.trim().toLowerCase() === trimmedFinal.toLowerCase());
        if (collision) {
            return res.status(409).json({ error: `${type} "${collision.name}" already exists` });
        }
        survivor.name = trimmedFinal;
    }

    if (isMed) {
        const medSurvivor = survivor as Medicine;
        if (!medSurvivor.kingdom) {
            const victimWithKingdom = db.medicines.find((m) => victimSet.has(m.id) && m.kingdom);
            if (victimWithKingdom?.kingdom) {
                medSurvivor.kingdom = victimWithKingdom.kingdom;
            }
        }
    }

    // Existing opposite IDs already linked to survivor
    const existingOpposites = new Set<string>();
    for (const l of db.links) {
        if (isMed && l.medicineId === survivorId) {
            existingOpposites.add(l.diseaseId);
        } else if (!isMed && l.diseaseId === survivorId) {
            existingOpposites.add(l.medicineId);
        }
    }

    let transferredCount = 0;
    const updatedLinks: Link[] = [];

    for (const l of db.links) {
        if (isMed) {
            if (victimSet.has(l.medicineId)) {
                if (!existingOpposites.has(l.diseaseId)) {
                    existingOpposites.add(l.diseaseId);
                    updatedLinks.push({ medicineId: survivorId, diseaseId: l.diseaseId });
                    transferredCount++;
                }
            } else {
                updatedLinks.push(l);
            }
        } else {
            if (victimSet.has(l.diseaseId)) {
                if (!existingOpposites.has(l.medicineId)) {
                    existingOpposites.add(l.medicineId);
                    updatedLinks.push({ medicineId: l.medicineId, diseaseId: survivorId });
                    transferredCount++;
                }
            } else {
                updatedLinks.push(l);
            }
        }
    }

    db.links = updatedLinks;

    if (isMed) {
        db.medicines = db.medicines.filter((m) => !victimSet.has(m.id));
    } else {
        db.illnesses = db.illnesses.filter((i) => !victimSet.has(i.id));
    }

    writeDB(db);

    res.json({
        ok: true,
        survivor,
        finalLinkCount: existingOpposites.size,
        transferredCount,
        mergedCount: victimIds.length,
    });
});

export default router;
