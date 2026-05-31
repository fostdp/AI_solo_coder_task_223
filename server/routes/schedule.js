const express = require('express');
const router = express.Router();
const { readData, writeData } = require('../utils/fileStorage');
const { generateWeekSchedule, getCurrentWeekSchedule, getNextWeekSchedule } = require('../utils/scheduleAlgorithm');

router.get('/current', (req, res) => {
  try {
    const schedule = getCurrentWeekSchedule();
    res.json(schedule);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/next', (req, res) => {
  try {
    const schedule = getNextWeekSchedule();
    res.json(schedule);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.post('/generate', (req, res) => {
  const { weekStartDate } = req.body;
  
  try {
    const schedule = generateWeekSchedule(weekStartDate);
    res.json(schedule);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

router.get('/all', (req, res) => {
  const schedule = readData('schedule.json');
  res.json(schedule);
});

router.get('/:scheduleId', (req, res) => {
  const { scheduleId } = req.params;
  const schedule = readData('schedule.json');
  
  const weekSchedule = schedule.find(s => s.id === parseInt(scheduleId));
  
  if (!weekSchedule) {
    return res.status(404).json({ error: '排班表不存在' });
  }
  
  res.json(weekSchedule);
});

router.get('/member/:memberId', (req, res) => {
  const { memberId } = req.params;
  const schedule = readData('schedule.json');
  
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  
  const assignments = [];
  schedule.forEach(week => {
    week.assignments.forEach(assignment => {
      if (assignment.memberId === parseInt(memberId)) {
        const taskDate = new Date(assignment.date);
        taskDate.setHours(0, 0, 0, 0);
        if (taskDate.getTime() >= today.getTime()) {
          assignments.push(assignment);
        }
      }
    });
  });
  
  res.json(assignments.sort((a, b) => new Date(a.date) - new Date(b.date)));
});

module.exports = router;