const express = require('express');
const router = express.Router();
const { readData, writeData } = require('../utils/fileStorage');

router.get('/', (req, res) => {
  const tasks = readData('tasks.json');
  res.json(tasks);
});

router.post('/', (req, res) => {
  const tasks = readData('tasks.json');
  const { name, description, weight } = req.body;
  
  if (!name) {
    return res.status(400).json({ error: '任务名称不能为空' });
  }
  
  const newTask = {
    id: Date.now(),
    name,
    description: description || '',
    weight: weight || 1
  };
  
  tasks.push(newTask);
  writeData('tasks.json', tasks);
  res.json(newTask);
});

router.put('/:id', (req, res) => {
  const tasks = readData('tasks.json');
  const { id } = req.params;
  const { name, description, weight } = req.body;
  
  const taskIndex = tasks.findIndex(t => t.id === parseInt(id));
  
  if (taskIndex === -1) {
    return res.status(404).json({ error: '任务不存在' });
  }
  
  tasks[taskIndex] = {
    ...tasks[taskIndex],
    name: name || tasks[taskIndex].name,
    description: description !== undefined ? description : tasks[taskIndex].description,
    weight: weight !== undefined ? weight : tasks[taskIndex].weight
  };
  
  writeData('tasks.json', tasks);
  res.json(tasks[taskIndex]);
});

router.delete('/:id', (req, res) => {
  let tasks = readData('tasks.json');
  const { id } = req.params;
  
  const taskIndex = tasks.findIndex(t => t.id === parseInt(id));
  
  if (taskIndex === -1) {
    return res.status(404).json({ error: '任务不存在' });
  }
  
  tasks = tasks.filter(t => t.id !== parseInt(id));
  writeData('tasks.json', tasks);
  res.json({ success: true });
});

module.exports = router;