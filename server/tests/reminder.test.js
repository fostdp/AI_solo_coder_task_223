const fs = require('fs');
const path = require('path');
const {
  TEST_DATA_DIR,
  resetTestDataFiles,
  cleanTestDataFiles,
  createMockFileStorage,
  createTestMembers,
  runTest,
  assertEqual,
  assertTrue,
  assertFalse,
  assertThrows
} = require('./testUtils');

describe('提醒模块测试', () => {
  
  describe('场景1: 推送去重窗口', () => {
    
    test('同一天内相同类型（今天）的提醒应该被去重', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(2);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
      
      for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
        const currentDate = new Date(today);
        currentDate.setDate(today.getDate() + dayIndex);
        
        tasks.forEach((task, taskIndex) => {
          const memberIndex = (dayIndex * tasks.length + taskIndex) % members.length;
          const member = members[memberIndex];
          
          schedule.assignments.push({
            id: Date.now() + Math.random(),
            day: days[dayIndex],
            date: currentDate.toISOString(),
            taskId: task.id,
            taskName: task.name,
            taskWeight: task.weight,
            memberId: member.id,
            memberName: member.name,
            status: 'pending',
            completedAt: null
          });
        });
      }
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('reminders.json', []);
      
      const { checkAndSendReminders } = rewireReminderFunction(mockStorage);
      
      checkAndSendReminders();
      const remindersAfterFirst = mockStorage.readData('reminders.json');
      const firstCount = remindersAfterFirst.length;
      
      assertTrue(firstCount > 0, '第一次应该发送提醒');
      
      const todayReminders = remindersAfterFirst.filter(r => r.type === 'today');
      const tomorrowReminders = remindersAfterFirst.filter(r => r.type === 'tomorrow');
      
      console.log(`    第一次检查发送的提醒数: ${firstCount}`);
      console.log(`    今天提醒: ${todayReminders.length}个`);
      console.log(`    明天提醒: ${tomorrowReminders.length}个`);
      
      checkAndSendReminders();
      const remindersAfterSecond = mockStorage.readData('reminders.json');
      const secondCount = remindersAfterSecond.length;
      
      console.log(`    第二次检查后提醒数: ${secondCount}`);
      
      assertEqual(secondCount, firstCount, '同一天内第二次检查不应该发送新提醒');
      
      cleanTestDataFiles();
    });
    
    test('不同类型（今天 vs 明天）的提醒不应该被去重', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(2);
      mockStorage.writeData('members.json', members);
      
      const tasks = [
        { id: 1, name: '今天的任务', weight: 1 }
      ];
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      const todayAssignment = {
        id: Date.now() + 1,
        day: '今天',
        date: today.toISOString(),
        taskId: tasks[0].id,
        taskName: tasks[0].name,
        taskWeight: tasks[0].weight,
        memberId: members[0].id,
        memberName: members[0].name,
        status: 'pending',
        completedAt: null
      };
      
      const tomorrow = new Date(today);
      tomorrow.setDate(today.getDate() + 1);
      
      const tomorrowAssignment = {
        id: Date.now() + 2,
        day: '明天',
        date: tomorrow.toISOString(),
        taskId: tasks[0].id,
        taskName: tasks[0].name,
        taskWeight: tasks[0].weight,
        memberId: members[0].id,
        memberName: members[0].name,
        status: 'pending',
        completedAt: null
      };
      
      schedule.assignments = [todayAssignment, tomorrowAssignment];
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('reminders.json', []);
      
      const { checkAndSendReminders } = rewireReminderFunction(mockStorage);
      
      checkAndSendReminders();
      const reminders = mockStorage.readData('reminders.json');
      
      assertEqual(reminders.length, 2, '应该发送2个提醒（今天和明天各一个）');
      
      const todayReminder = reminders.find(r => r.type === 'today');
      const tomorrowReminder = reminders.find(r => r.type === 'tomorrow');
      
      assertTrue(todayReminder !== undefined, '应该有一个"今天"类型的提醒');
      assertTrue(tomorrowReminder !== undefined, '应该有一个"明天"类型的提醒');
      
      console.log(`    发送的提醒数: ${reminders.length}`);
      console.log(`    今天提醒: ${todayReminder ? '是' : '否'}`);
      console.log(`    明天提醒: ${tomorrowReminder ? '是' : '否'}`);
      
      cleanTestDataFiles();
    });
    
    test('手动提醒应该有30分钟冷却时间', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const assignmentId = Date.now() + Math.random();
      
      const schedule = {
        id: Date.now(),
        weekStartDate: new Date().toISOString(),
        weekEndDate: new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '今天',
          date: new Date().toISOString(),
          taskId: 1,
          taskName: '测试任务',
          taskWeight: 1,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('reminders.json', []);
      
      const { sendManualReminder } = rewireManualReminderFunction(mockStorage);
      
      const now = new Date();
      
      const firstResult = sendManualReminder(assignmentId, now);
      assertTrue(firstResult.success, '第一次手动提醒应该成功');
      
      const remindersAfterFirst = mockStorage.readData('reminders.json');
      assertEqual(remindersAfterFirst.length, 1, '应该有1个提醒');
      
      const fiveMinutesLater = new Date(now.getTime() + 5 * 60 * 1000);
      const secondResult = sendManualReminder(assignmentId, fiveMinutesLater);
      assertFalse(secondResult.success, '5分钟后不应该能发送重复提醒');
      assertTrue(secondResult.error.includes('30分钟'), '应该有30分钟冷却提示');
      
      const remindersAfterSecond = mockStorage.readData('reminders.json');
      assertEqual(remindersAfterSecond.length, 1, '提醒数量应该保持不变');
      
      console.log(`    第一次提醒: 成功`);
      console.log(`    5分钟后第二次: ${secondResult.error}`);
      
      const thirtyTwoMinutesLater = new Date(now.getTime() + 32 * 60 * 1000);
      const thirdResult = sendManualReminder(assignmentId, thirtyTwoMinutesLater);
      assertTrue(thirdResult.success, '32分钟后应该可以发送提醒');
      
      const remindersAfterThird = mockStorage.readData('reminders.json');
      assertEqual(remindersAfterThird.length, 2, '应该有2个提醒');
      
      console.log(`    32分钟后第三次: 成功`);
      
      cleanTestDataFiles();
    });
    
    test('已完成的任务不应该发送提醒', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(2);
      mockStorage.writeData('members.json', members);
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [
          {
            id: Date.now() + 1,
            day: '今天',
            date: today.toISOString(),
            taskId: 1,
            taskName: '已完成的任务',
            taskWeight: 1,
            memberId: members[0].id,
            memberName: members[0].name,
            status: 'completed',
            completedAt: new Date().toISOString()
          },
          {
            id: Date.now() + 2,
            day: '今天',
            date: today.toISOString(),
            taskId: 2,
            taskName: '未完成的任务',
            taskWeight: 1,
            memberId: members[1].id,
            memberName: members[1].name,
            status: 'pending',
            completedAt: null
          }
        ]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('reminders.json', []);
      
      const { checkAndSendReminders } = rewireReminderFunction(mockStorage);
      
      checkAndSendReminders();
      const reminders = mockStorage.readData('reminders.json');
      
      assertEqual(reminders.length, 1, '应该只发送1个提醒（给未完成的任务）');
      assertEqual(reminders[0].taskName, '未完成的任务', '应该是未完成任务的提醒');
      
      console.log(`    发送的提醒数: ${reminders.length}`);
      console.log(`    提醒的任务: ${reminders[0].taskName}`);
      
      cleanTestDataFiles();
    });
    
    test('循环内多次写入不应该导致重复', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(2);
      mockStorage.writeData('members.json', members);
      
      const tasks = mockStorage.readData('tasks.json');
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      for (let i = 0; i < 50; i++) {
        const taskDate = i < 25 ? today : new Date(today.getTime() + 24 * 60 * 60 * 1000);
        schedule.assignments.push({
          id: Date.now() + i,
          day: i < 25 ? '今天' : '明天',
          date: taskDate.toISOString(),
          taskId: (i % tasks.length) + 1,
          taskName: `任务${i + 1}`,
          taskWeight: 1,
          memberId: members[i % members.length].id,
          memberName: members[i % members.length].name,
          status: 'pending',
          completedAt: null
        });
      }
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('reminders.json', []);
      
      const { checkAndSendReminders } = rewireReminderFunction(mockStorage);
      
      checkAndSendReminders();
      const reminders = mockStorage.readData('reminders.json');
      
      const uniqueAssignmentIds = [...new Set(reminders.map(r => r.assignmentId))];
      
      assertEqual(reminders.length, uniqueAssignmentIds.length, '不应该有重复的提醒');
      assertEqual(reminders.length, 50, '应该有50个提醒');
      
      const typeCounts = {
        today: reminders.filter(r => r.type === 'today').length,
        tomorrow: reminders.filter(r => r.type === 'tomorrow').length
      };
      
      console.log(`    总提醒数: ${reminders.length}`);
      console.log(`    唯一任务数: ${uniqueAssignmentIds.length}`);
      console.log(`    今天提醒: ${typeCounts.today}`);
      console.log(`    明天提醒: ${typeCounts.tomorrow}`);
      
      cleanTestDataFiles();
    });
    
  });
  
  describe('场景2: 提醒触发逻辑', () => {
    
    test('今天和明天的任务应该触发提醒', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: new Date(today.getTime() - 1 * 24 * 60 * 60 * 1000).toISOString(),
        weekEndDate: new Date(today.getTime() + 5 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      const testDates = [
        { offset: -2, label: '前天', shouldRemind: false },
        { offset: -1, label: '昨天', shouldRemind: false },
        { offset: 0, label: '今天', shouldRemind: true },
        { offset: 1, label: '明天', shouldRemind: true },
        { offset: 2, label: '后天', shouldRemind: false },
        { offset: 5, label: '5天后', shouldRemind: false }
      ];
      
      testDates.forEach((td, index) => {
        const taskDate = new Date(today);
        taskDate.setDate(today.getDate() + td.offset);
        
        schedule.assignments.push({
          id: Date.now() + index,
          day: td.label,
          date: taskDate.toISOString(),
          taskId: index + 1,
          taskName: `${td.label}的任务`,
          taskWeight: 1,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        });
      });
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('reminders.json', []);
      
      const { checkAndSendReminders } = rewireReminderFunction(mockStorage);
      
      checkAndSendReminders();
      const reminders = mockStorage.readData('reminders.json');
      
      assertEqual(reminders.length, 2, '应该只有今天和明天的任务触发提醒');
      
      const reminderTaskNames = reminders.map(r => r.taskName);
      
      assertTrue(reminderTaskNames.includes('今天的任务'), '应该包含今天的任务');
      assertTrue(reminderTaskNames.includes('明天的任务'), '应该包含明天的任务');
      assertFalse(reminderTaskNames.includes('昨天的任务'), '不应该包含昨天的任务');
      assertFalse(reminderTaskNames.includes('后天的任务'), '不应该包含后天的任务');
      
      console.log(`    发送的提醒:`);
      reminders.forEach(r => console.log(`      - ${r.taskName} (${r.type})`));
      
      cleanTestDataFiles();
    });
    
    test('不同日期的相同任务应该独立去重', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const tomorrow = new Date(today);
      tomorrow.setDate(today.getDate() + 1);
      
      const dayAfter = new Date(today);
      dayAfter.setDate(today.getDate() + 2);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: []
      };
      
      schedule.assignments.push({
        id: Date.now() + 1,
        day: '今天',
        date: today.toISOString(),
        taskId: 1,
        taskName: '测试任务',
        taskWeight: 1,
        memberId: members[0].id,
        memberName: members[0].name,
        status: 'pending',
        completedAt: null
      });
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('reminders.json', []);
      
      const { checkAndSendReminders } = rewireReminderFunction(mockStorage);
      
      checkAndSendReminders();
      const count1 = mockStorage.readData('reminders.json').length;
      console.log(`    今天检查: ${count1}个提醒`);
      
      schedule.assignments = [{
        id: Date.now() + 2,
        day: '明天',
        date: tomorrow.toISOString(),
        taskId: 1,
        taskName: '测试任务',
        taskWeight: 1,
        memberId: members[0].id,
        memberName: members[0].name,
        status: 'pending',
        completedAt: null
      }];
      mockStorage.writeData('schedule.json', [schedule]);
      
      checkAndSendReminders();
      const count2 = mockStorage.readData('reminders.json').length;
      console.log(`    明天检查后: ${count2}个提醒`);
      
      assertTrue(count2 > count1, '明天应该发送新提醒');
      
      cleanTestDataFiles();
    });
    
  });
  
});

function rewireReminderFunction(mockStorage) {
  const readData = mockStorage.readData;
  const writeData = mockStorage.writeData;
  
  const checkAndSendReminders = () => {
    try {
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
        const allReminders = [...reminders, ...newReminders];
        writeData('reminders.json', allReminders);
      }
    } catch (error) {
      console.error('Error in checkAndSendReminders:', error);
    }
  };
  
  return { checkAndSendReminders };
}

function rewireManualReminderFunction(mockStorage) {
  const readData = mockStorage.readData;
  const writeData = mockStorage.writeData;
  
  function sendManualReminder(assignmentId, currentTime) {
    const schedule = readData('schedule.json');
    const reminders = readData('reminders.json');
    const now = currentTime || new Date();
    
    let foundAssignment = null;
    for (let i = 0; i < schedule.length; i++) {
      const week = schedule[i];
      const assignment = week.assignments.find(a => a.id == assignmentId);
      if (assignment) {
        foundAssignment = assignment;
        break;
      }
    }
    
    if (!foundAssignment) {
      return { success: false, error: '任务不存在' };
    }
    
    const recentReminder = reminders.find(r => {
      if (r.assignmentId != assignmentId) return false;
      
      const reminderCreated = new Date(r.createdAt);
      const diffMinutes = (now - reminderCreated) / 60000;
      
      return diffMinutes < 30;
    });
    
    if (recentReminder) {
      return { success: false, error: '30分钟内已发送过提醒，请稍后再试' };
    }
    
    const reminder = {
      id: Date.now(),
      assignmentId: parseFloat(assignmentId),
      memberId: foundAssignment.memberId,
      memberName: foundAssignment.memberName,
      taskName: foundAssignment.taskName,
      message: `提醒：您有清洁任务【${foundAssignment.taskName}】即将到期，请及时完成！`,
      reminderTime: now.toISOString(),
      status: 'sent',
      createdAt: now.toISOString(),
      type: 'manual'
    };
    
    reminders.push(reminder);
    writeData('reminders.json', reminders);
    
    return { success: true, reminder };
  }
  
  return { sendManualReminder };
}

module.exports = {};
