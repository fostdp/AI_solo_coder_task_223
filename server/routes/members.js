const express = require('express');
const router = express.Router();
const { readData, writeData } = require('../utils/fileStorage');
const { redistributeTasksForRemovedMember } = require('../utils/scheduleAlgorithm');

router.get('/', (req, res) => {
  const members = readData('members.json');
  res.json(members);
});

router.post('/', (req, res) => {
  const members = readData('members.json');
  const { name, email } = req.body;
  
  if (!name) {
    return res.status(400).json({ error: '成员名称不能为空' });
  }
  
  const newMember = {
    id: Date.now(),
    name,
    email: email || '',
    joinDate: new Date().toISOString()
  };
  
  members.push(newMember);
  writeData('members.json', members);
  
  const points = readData('points.json');
  points.push({
    memberId: newMember.id,
    memberName: newMember.name,
    totalTasks: 0,
    totalPoints: 0
  });
  writeData('points.json', points);
  
  res.json(newMember);
});

router.put('/:id', (req, res) => {
  const members = readData('members.json');
  const { id } = req.params;
  const { name, email } = req.body;
  
  const memberIndex = members.findIndex(m => m.id === parseInt(id));
  
  if (memberIndex === -1) {
    return res.status(404).json({ error: '成员不存在' });
  }
  
  members[memberIndex] = {
    ...members[memberIndex],
    name: name || members[memberIndex].name,
    email: email !== undefined ? email : members[memberIndex].email
  };
  
  writeData('members.json', members);
  res.json(members[memberIndex]);
});

router.delete('/:id', (req, res) => {
  let members = readData('members.json');
  const { id } = req.params;
  const memberId = parseInt(id);
  
  const memberIndex = members.findIndex(m => m.id === memberId);
  
  if (memberIndex === -1) {
    return res.status(404).json({ error: '成员不存在' });
  }
  
  members = members.filter(m => m.id !== memberId);
  writeData('members.json', members);
  
  let points = readData('points.json');
  points = points.filter(p => p.memberId !== memberId);
  writeData('points.json', points);
  
  const redistributed = redistributeTasksForRemovedMember(memberId);
  
  res.json({ 
    success: true,
    tasksRedistributed: redistributed
  });
});

module.exports = router;