const express = require('express');
const router = express.Router();
const { readData } = require('../utils/fileStorage');

router.get('/', (req, res) => {
  const points = readData('points.json');
  const sorted = [...points].sort((a, b) => b.totalPoints - a.totalPoints);
  res.json(sorted);
});

router.get('/member/:memberId', (req, res) => {
  const { memberId } = req.params;
  const points = readData('points.json');
  
  const memberPoints = points.find(p => p.memberId === parseInt(memberId));
  
  if (!memberPoints) {
    return res.status(404).json({ error: '成员积分不存在' });
  }
  
  res.json(memberPoints);
});

router.get('/ranking', (req, res) => {
  const points = readData('points.json');
  const members = readData('members.json');
  
  const ranking = members.map(member => {
    const point = points.find(p => p.memberId === member.id);
    return {
      memberId: member.id,
      memberName: member.name,
      totalTasks: point ? point.totalTasks : 0,
      totalPoints: point ? point.totalPoints : 0
    };
  });
  
  ranking.sort((a, b) => b.totalPoints - a.totalPoints);
  
  ranking.forEach((item, index) => {
    item.rank = index + 1;
  });
  
  res.json(ranking);
});

module.exports = router;