const fs = require('fs');
const path = require('path');

const dataDir = path.join(__dirname, '../data');

function readData(fileName) {
  try {
    const filePath = path.join(dataDir, fileName);
    const content = fs.readFileSync(filePath, 'utf-8');
    return JSON.parse(content || '[]');
  } catch (error) {
    return [];
  }
}

function writeData(fileName, data) {
  const filePath = path.join(dataDir, fileName);
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf-8');
}

module.exports = { readData, writeData };