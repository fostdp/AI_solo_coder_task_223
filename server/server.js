const express = require('express');
const cors = require('cors');
const path = require('path');
const cron = require('node-cron');

console.log('Starting server...');

const membersRouter = require('./routes/members');
console.log('membersRouter loaded');
const tasksRouter = require('./routes/tasks');
console.log('tasksRouter loaded');
const scheduleRouter = require('./routes/schedule');
console.log('scheduleRouter loaded');
const checkinRouter = require('./routes/checkin');
console.log('checkinRouter loaded');
const pointsRouter = require('./routes/points');
console.log('pointsRouter loaded');
const remindersRouter = require('./routes/reminders');
console.log('remindersRouter loaded');
const couponsRouter = require('./routes/coupons');
console.log('couponsRouter loaded');
const statisticsRouter = require('./routes/statistics');
console.log('statisticsRouter loaded');
const landlordRouter = require('./routes/landlord');
console.log('landlordRouter loaded');

const { readData, writeData } = require('./utils/fileStorage');

const app = express();
const PORT = 3002;

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../client')));

app.use('/api/members', membersRouter);
app.use('/api/tasks', tasksRouter);
app.use('/api/schedule', scheduleRouter);
app.use('/api/checkin', checkinRouter);
app.use('/api/points', pointsRouter);
app.use('/api/reminders', remindersRouter);
app.use('/api/coupons', couponsRouter);
app.use('/api/statistics', statisticsRouter);
app.use('/api/landlord', landlordRouter);

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../client/index.html'));
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/server-time', (req, res) => {
  const now = new Date();
  res.json({ 
    serverTime: now.toISOString(),
    timestamp: now.getTime(),
    date: now.toLocaleDateString('zh-CN'),
    time: now.toLocaleTimeString('zh-CN')
  });
});

const checkAndSendReminders = () => {
  try {
    console.log('Checking reminders...');
    const schedule = readData('schedule.json') || [];
    const reminders = readData('reminders.json') || [];
    const now = new Date();
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    
    const newReminders = [];
    
    schedule.forEach(week => {
      if (week && week.assignments) {
        week.assignments.forEach(assignment => {
          if (assignment.status !== 'completed') {
            const taskDate = new Date(assignment.date);
            taskDate.setHours(0, 0, 0, 0);
            
            const isToday = taskDate.getTime() === today.getTime();
            const isTomorrow = taskDate.getTime() === tomorrow.getTime();
            
            if (isToday || isTomorrow) {
              const reminderType = isToday ? 'today' : 'tomorrow';
              
              const existingReminder = reminders.find(r => {
                if (r.assignmentId !== assignment.id) return false;
                
                if (r.status === 'sent' || r.status === 'read') {
                  const reminderCreated = new Date(r.createdAt);
                  reminderCreated.setHours(0, 0, 0, 0);
                  
                  if (r.type === reminderType && reminderCreated.getTime() === today.getTime()) {
                    return true;
                  }
                }
                return false;
              });
              
              if (!existingReminder) {
                const reminder = {
                  id: Date.now() + Math.random(),
                  assignmentId: assignment.id,
                  memberId: assignment.memberId,
                  memberName: assignment.memberName,
                  taskName: assignment.taskName,
                  message: `提醒：您有清洁任务【${assignment.taskName}】${isToday ? '今天' : '明天'}需要完成！`,
                  reminderTime: now.toISOString(),
                  status: 'sent',
                  createdAt: now.toISOString(),
                  type: reminderType
                };
                
                newReminders.push(reminder);
              }
            }
          }
        });
      }
    });
    
    if (newReminders.length > 0) {
      newReminders.forEach(reminder => {
        console.log(`\n========== 自动提醒 ==========`);
        console.log(`收件人: ${reminder.memberName}`);
        console.log(`任务: ${reminder.taskName}`);
        console.log(`消息: ${reminder.message}`);
        console.log(`时间: ${reminder.reminderTime}`);
        console.log(`==============================\n`);
      });
      
      const allReminders = [...reminders, ...newReminders];
      writeData('reminders.json', allReminders);
    }
    console.log('Reminder check completed.');
  } catch (error) {
    console.error('Error in checkAndSendReminders:', error);
  }
};

console.log('Setting up cron jobs...');

try {
  cron.schedule('0 */2 * * *', () => {
    console.log('运行定时提醒检查...');
    checkAndSendReminders();
  });
  console.log('Cron 1 scheduled');
  
  cron.schedule('0 8 * * *', () => {
    console.log('发送每日早间提醒...');
    checkAndSendReminders();
  });
  console.log('Cron 2 scheduled');
  
  cron.schedule('0 18 * * *', () => {
    console.log('发送每日晚间提醒...');
    checkAndSendReminders();
  });
  console.log('Cron 3 scheduled');
} catch (error) {
  console.error('Error setting up cron:', error);
}

console.log('Starting HTTP server...');

app.listen(PORT, () => {
  console.log(`
╔═══════════════════════════════════════════════╗
║    合租屋清洁排班系统                          ║
║    服务已启动                                  ║
║    访问地址: http://localhost:${PORT}           ║
╚═══════════════════════════════════════════════╝
  `);
  
  console.log('初始化提醒检查...');
  checkAndSendReminders();
  console.log('Server fully initialized!');
});
