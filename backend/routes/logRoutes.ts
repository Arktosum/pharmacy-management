
import express from 'express'
import moment from 'moment';
import { readJSON, writeJSON } from './utils';

const router = express.Router();
const filePath = "./databases/logs.json";


interface LogItem {
  id: string,
  type: string,
  data: {
    medicines: { multiplier: number }[]
  }
}


// GET all items
router.get("/", (req, res) => {
  readJSON(filePath, (items) => {
    res.json(Object.values(items));
  });
});

function isBetween(from, to, current) {
  const fromDateMoment = moment(from).startOf("day");
  const toDateMoment = moment(to).endOf("day");
  const timestampMoment = moment(parseInt(current));
  return timestampMoment.isBetween(fromDateMoment, toDateMoment, null, "[]");
}

router.get("/dailyCount", (req, res) => {
  readJSON(filePath, (items) => {
    let LogData = Object.values(items) as LogItem[];
    let dailyCount = 0;
    const currentDate = moment().format("YYYY-MM-DD");
    for (const logItem of LogData) {
      if (isBetween(currentDate, currentDate, logItem.id) && Array.isArray(logItem.data?.medicines)) {
        for (const item of logItem.data.medicines) {
          dailyCount += Number(item.multiplier) || 0;
        }
      }
    }
    res.json(dailyCount);
  });
});

// POST new item
router.post("/", (req, res) => {
  let item = req.body;
  if (!item || typeof item.type !== "string" || !item.type.trim() || !item.data || typeof item.data !== "object") {
    return res.status(400).json({ error: "Valid log type and data are required" });
  }
  readJSON(filePath, (items) => {
    let newItem = {} as LogItem;
    let id = Date.now().toString(); // Generate unique ID as string
    newItem.id = id;
    newItem.type = item.type.trim();
    newItem.data = item.data;
    items.push(newItem);
    writeJSON(filePath, items, () => {
      res.status(201).json(newItem);
    });
  });
});

// PUT update item by ID
router.put("/", (req, res) => {
  let newItem = req.body;
  if (!newItem || !newItem.id) {
    return res.status(400).json({ error: "Log item id is required" });
  }
  readJSON(filePath, (items) => {
    let itemIndex = items.findIndex((item) => item.id === newItem.id);
    if (itemIndex === -1) {
      res.status(404).json({ error: "Item not found" });
      return;
    }
    items[itemIndex] = newItem;
    writeJSON(filePath, items, () => {
      res.status(200).json(newItem);
    });
  });
});

// DELETE item by ID
router.delete("/:id", (req, res) => {
  const itemId = req.params.id;
  readJSON(filePath, (items) => {
    items = items.filter(item => item.id !== itemId);
    writeJSON(filePath, items, () => {
      res.status(200).json({ id: itemId });
    });
  });
});


export default router;