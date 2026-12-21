'use strict';
const fs = require('node:fs');
const path = require('node:path');

// Procura o primeiro arquivo com um dos nomes, sem seguir links simbólicos.
function findFile(dir, names, depth = 0) {
  if (depth > 8 || !fs.existsSync(dir)) return null;
  let entries;
  try { entries = fs.readdirSync(dir, {withFileTypes: true}); } catch { return null; }
  for (const name of names) {
    const entry = entries.find(e => e.isFile() && e.name.toLowerCase() === name.toLowerCase());
    if (entry) return path.join(dir, entry.name);
  }
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
    const found = findFile(path.join(dir, entry.name), names, depth + 1);
    if (found) return found;
  }
  return null;
}

module.exports = {findFile};
