
import express from 'express'
import { readJSON, writeJSON } from './utils';


interface StockItem {
  count: number,
  price: number,
  remarks: string,
  updatedAt: string,
  name: string,
  id: string,
  limit: number
}


const router = express.Router();
const filePath = "./databases/stock.json";

// GET all items
router.get("/", (req, res) => {
  readJSON(filePath, (items) => {
    res.json(Object.values(items));
  });
});

// POST new item
router.post("/", (req, res) => {
  const rawName = req.body?.name;
  if (typeof rawName !== "string" || !rawName.trim()) {
    return res.status(400).json({ error: "Item name is required" });
  }
  const normalizedName = rawName.trim().toUpperCase();

  readJSON(filePath, (items) => {
    for (let item of items) {
      if (item.name == normalizedName) {
        res.status(409).json({ error: "Item with name already exists!" });
        return;
      }
    }

    let newItem = {} as StockItem;
    let id = Date.now().toString(); // Generate unique ID as string

    newItem.count = 0;
    newItem.price = 0;
    newItem.remarks = "0";
    newItem.updatedAt = Date.now().toString(); // Set current time as updated time!
    newItem.name = normalizedName;
    newItem.id = id;
    newItem.limit = 0;

    items.push(newItem);
    writeJSON(filePath, items, () => {
      res.status(201).json(newItem);
    });
  });
});



// PUT update item by ID
router.put("/", (req, res) => {
  let newItem = req.body;
  if (!newItem || !newItem.id || typeof newItem.name !== "string" || !newItem.name.trim()) {
    return res.status(400).json({ error: "Valid item id and name are required" });
  }
  newItem.name = newItem.name.trim();

  readJSON(filePath, (items) => {
    let itemIndex = items.findIndex((item) => item.id === newItem.id);

    // Make sure the item does not already exist
    if (itemIndex === -1) {
      res.status(404).json({ error: "Item not found" });
      return;
    }

    // Make sure the item name is not updated to a name that already exists!
    let oldName = items[itemIndex].name;
    if (oldName.toLowerCase() !== newItem.name.toLowerCase()) {
      for (let item of items) {
        if (item.id !== newItem.id && item.name.toLowerCase() === newItem.name.toLowerCase()) {
          res.status(409).json({ error: "Item with name already exists!" });
          return;
        }
      }
    }
    newItem.updatedAt = Date.now().toString();
    items[itemIndex] = newItem;
    writeJSON(filePath, items, () => {
      res.status(200).json(newItem);
    });
  });
});

// Update count of many
router.put("/count/many/:type", (req, res) => {
  let newItems = req.body;
  const type = req.params.type;
  if (type !== "UNDO" && type !== "REMOVE") {
    return res.status(400).json({ error: "Param type must be 'UNDO' or 'REMOVE'!" });
  }
  if (!Array.isArray(newItems)) {
    return res.status(400).json({ error: "Request body must be an array of items" });
  }
  readJSON(filePath, (items) => {
    for (let newItem of newItems) {
      if (!newItem || !newItem.id || typeof newItem.multiplier !== "number" || !Number.isFinite(newItem.multiplier)) {
        continue;
      }
      let itemIndex = items.findIndex((item) => item.id === newItem.id);
      if (itemIndex === -1) continue;
      items[itemIndex].count += newItem.multiplier * (type == 'UNDO' ? 1 : -1);
    }
    writeJSON(filePath, items, () => {
      res.status(200).json(items);
    });
  });
});

// DELETE item by ID
router.delete("/:id", (req, res) => {
  const itemId = req.params.id;
  readJSON(filePath, (items) => {
    items = items.filter((item) => item.id !== itemId);
    writeJSON(filePath, items, () => {
      res.status(200).json({ id: itemId });
    });
  });
});

export default router;