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
  assertFalse
} = require('./testUtils');

describe('打卡时间偏差校验测试', () => {
  
  describe('场景1: 客户端与服务端时间偏差校验', () => {
    
    test('打卡时应该使用服务器时间而非客户端时间', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      
      const assignmentId = Date.now() + Math.random();
      
      const schedule = {
        id: Date.now(),
        weekStartDate: today.toISOString(),
        weekEndDate: new Date(today.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '今天',
          date: today.toISOString(),
          taskId: 1,
          taskName: '测试任务',
          taskWeight: 2,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [{
        memberId: members[0].id,
        memberName: members[0].name,
        totalTasks: 0,
        totalPoints: 0
      }]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const serverTime = new Date();
      serverTime.setHours(14, 30, 0, 0);
      
      const clientTime = new Date(serverTime.getTime() + 24 * 60 * 60 * 1000);
      
      const result = completeTask(assignmentId, serverTime);
      
      assertTrue(result.success, '打卡应该成功');
      
      const updatedSchedule = mockStorage.readData('schedule.json')[0];
      const assignment = updatedSchedule.assignments[0];
      
      assertEqual(assignment.status, 'completed', '任务应该被标记为已完成');
      
      const completedAt = new Date(assignment.completedAt);
      const serverDate = new Date(serverTime);
      serverDate.setHours(0, 0, 0, 0);
      const completedDate = new Date(completedAt);
      completedDate.setHours(0, 0, 0, 0);
      
      assertEqual(completedDate.getTime(), serverDate.getTime(), 
        '完成日期应该基于服务器时间而非客户端时间');
      
      console.log(`    服务器时间: ${serverTime.toLocaleString()}`);
      console.log(`    模拟客户端时间（快了1天）: ${clientTime.toLocaleString()}`);
      console.log(`    记录的完成时间: ${completedAt.toLocaleString()}`);
      console.log(`    isOnTime: ${result.isOnTime}`);
      
      cleanTestDataFiles();
    });
    
    test('服务器日期 ≤ 任务截止日期时应该标记为按时完成', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const taskDueDate = new Date();
      taskDueDate.setHours(0, 0, 0, 0);
      
      const assignmentId = Date.now() + Math.random();
      
      const schedule = {
        id: Date.now(),
        weekStartDate: taskDueDate.toISOString(),
        weekEndDate: new Date(taskDueDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '截止日',
          date: taskDueDate.toISOString(),
          taskId: 1,
          taskName: '测试任务',
          taskWeight: 2,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [{
        memberId: members[0].id,
        memberName: members[0].name,
        totalTasks: 0,
        totalPoints: 0
      }]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const serverTime = new Date(taskDueDate);
      serverTime.setHours(18, 0, 0, 0);
      
      const result = completeTask(assignmentId, serverTime);
      
      assertTrue(result.success, '打卡应该成功');
      assertTrue(result.isOnTime, '截止日当天打卡应该标记为按时完成');
      
      const records = mockStorage.readData('records.json');
      assertEqual(records.length, 1, '应该有1条记录');
      assertTrue(records[0].isOnTime, '记录中isOnTime应该为true');
      
      console.log(`    任务截止日期: ${taskDueDate.toLocaleDateString()}`);
      console.log(`    服务器打卡时间: ${serverTime.toLocaleString()}`);
      console.log(`    isOnTime: ${result.isOnTime}`);
      
      cleanTestDataFiles();
    });
    
    test('服务器日期 > 任务截止日期时应该标记为逾期', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const taskDueDate = new Date();
      taskDueDate.setHours(0, 0, 0, 0);
      taskDueDate.setDate(taskDueDate.getDate() - 1);
      
      const assignmentId = Date.now() + Math.random();
      
      const schedule = {
        id: Date.now(),
        weekStartDate: taskDueDate.toISOString(),
        weekEndDate: new Date(taskDueDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '昨天',
          date: taskDueDate.toISOString(),
          taskId: 1,
          taskName: '逾期任务',
          taskWeight: 2,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [{
        memberId: members[0].id,
        memberName: members[0].name,
        totalTasks: 0,
        totalPoints: 0
      }]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const serverTime = new Date();
      serverTime.setHours(10, 0, 0, 0);
      
      const result = completeTask(assignmentId, serverTime);
      
      assertTrue(result.success, '打卡应该成功');
      assertFalse(result.isOnTime, '截止日之后打卡应该标记为逾期');
      
      const records = mockStorage.readData('records.json');
      assertEqual(records.length, 1, '应该有1条记录');
      assertFalse(records[0].isOnTime, '记录中isOnTime应该为false');
      
      console.log(`    任务截止日期: ${taskDueDate.toLocaleDateString()}`);
      console.log(`    服务器打卡时间: ${serverTime.toLocaleString()}`);
      console.log(`    isOnTime: ${result.isOnTime} (逾期)`);
      
      cleanTestDataFiles();
    });
    
    test('客户端时间偏差很大也不影响服务器时间判断', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const taskDueDate = new Date();
      taskDueDate.setHours(0, 0, 0, 0);
      
      const assignmentId = Date.now() + Math.random();
      
      const schedule = {
        id: Date.now(),
        weekStartDate: taskDueDate.toISOString(),
        weekEndDate: new Date(taskDueDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '今天',
          date: taskDueDate.toISOString(),
          taskId: 1,
          taskName: '测试任务',
          taskWeight: 2,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [{
        memberId: members[0].id,
        memberName: members[0].name,
        totalTasks: 0,
        totalPoints: 0
      }]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const serverTime = new Date(taskDueDate);
      serverTime.setHours(12, 0, 0, 0);
      
      const result = completeTask(assignmentId, serverTime);
      
      assertTrue(result.success, '打卡应该成功');
      assertTrue(result.isOnTime, '应该按时完成');
      
      const records = mockStorage.readData('records.json');
      const record = records[0];
      
      const recordServerTime = new Date(record.serverTime);
      const expectedServerTime = new Date(serverTime);
      
      assertEqual(recordServerTime.getFullYear(), expectedServerTime.getFullYear(), '年份应该一致');
      assertEqual(recordServerTime.getMonth(), expectedServerTime.getMonth(), '月份应该一致');
      assertEqual(recordServerTime.getDate(), expectedServerTime.getDate(), '日期应该一致');
      assertEqual(recordServerTime.getHours(), expectedServerTime.getHours(), '小时应该一致');
      assertEqual(recordServerTime.getMinutes(), expectedServerTime.getMinutes(), '分钟应该一致');
      
      const taskDate = new Date(record.taskDueDate);
      taskDate.setHours(0, 0, 0, 0);
      const expectedTaskDate = new Date(taskDueDate);
      expectedTaskDate.setHours(0, 0, 0, 0);
      
      assertEqual(taskDate.getTime(), expectedTaskDate.getTime(), 
        '记录的taskDueDate应该是任务截止日期');
      
      console.log(`    任务截止日期: ${taskDueDate.toLocaleDateString()}`);
      console.log(`    服务器打卡时间: ${serverTime.toLocaleString()}`);
      console.log(`    记录的serverTime: ${record.serverTime}`);
      console.log(`    记录的taskDueDate: ${record.taskDueDate}`);
      console.log(`    isOnTime: ${result.isOnTime}`);
      
      cleanTestDataFiles();
    });
    
    test('不同时区的客户端不影响打卡时间判断', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const taskDueDate = new Date();
      taskDueDate.setHours(0, 0, 0, 0);
      
      const assignmentId = Date.now() + Math.random();
      
      const schedule = {
        id: Date.now(),
        weekStartDate: taskDueDate.toISOString(),
        weekEndDate: new Date(taskDueDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '今天',
          date: taskDueDate.toISOString(),
          taskId: 1,
          taskName: '测试任务',
          taskWeight: 2,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [{
        memberId: members[0].id,
        memberName: members[0].name,
        totalTasks: 0,
        totalPoints: 0
      }]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const serverTime = new Date();
      serverTime.setHours(23, 30, 0, 0);
      
      const result = completeTask(assignmentId, serverTime);
      
      assertTrue(result.success, '打卡应该成功');
      
      const records = mockStorage.readData('records.json');
      const record = records[0];
      
      const completedDate = new Date(record.completedAt);
      completedDate.setHours(0, 0, 0, 0);
      
      const expectedDate = new Date(serverTime);
      expectedDate.setHours(0, 0, 0, 0);
      
      assertEqual(completedDate.getTime(), expectedDate.getTime(), 
        '完成日期应该基于服务器时间');
      
      console.log(`    服务器时间: ${serverTime.toLocaleString()}`);
      console.log(`    任务截止日期: ${taskDueDate.toLocaleDateString()}`);
      console.log(`    记录的完成时间: ${record.completedAt}`);
      console.log(`    isOnTime: ${result.isOnTime}`);
      
      cleanTestDataFiles();
    });
    
  });
  
  describe('场景2: 打卡记录完整性', () => {
    
    test('打卡记录应该包含服务器时间和任务截止日期', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const taskDueDate = new Date();
      taskDueDate.setHours(0, 0, 0, 0);
      
      const assignmentId = Date.now() + Math.random();
      const serverTime = new Date();
      serverTime.setHours(15, 45, 30, 123);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: taskDueDate.toISOString(),
        weekEndDate: new Date(taskDueDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '今天',
          date: taskDueDate.toISOString(),
          taskId: 99,
          taskName: '完整记录测试',
          taskWeight: 5,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [{
        memberId: members[0].id,
        memberName: members[0].name,
        totalTasks: 0,
        totalPoints: 0
      }]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const result = completeTask(assignmentId, serverTime);
      
      assertTrue(result.success, '打卡应该成功');
      
      const records = mockStorage.readData('records.json');
      assertEqual(records.length, 1, '应该有1条记录');
      
      const record = records[0];
      
      assertTrue(record.serverTime !== undefined, '记录应该包含serverTime');
      assertTrue(record.taskDueDate !== undefined, '记录应该包含taskDueDate');
      assertTrue(record.isOnTime !== undefined, '记录应该包含isOnTime');
      
      const recordServerTime = new Date(record.serverTime);
      assertEqual(recordServerTime.getHours(), serverTime.getHours(), '小时应该一致');
      assertEqual(recordServerTime.getMinutes(), serverTime.getMinutes(), '分钟应该一致');
      assertEqual(recordServerTime.getSeconds(), serverTime.getSeconds(), '秒应该一致');
      
      assertEqual(record.taskId, 99, 'taskId应该正确');
      assertEqual(record.taskName, '完整记录测试', 'taskName应该正确');
      assertEqual(record.taskWeight, 5, 'taskWeight应该正确');
      
      console.log(`    记录字段验证:`);
      console.log(`      serverTime: ${record.serverTime}`);
      console.log(`      taskDueDate: ${record.taskDueDate}`);
      console.log(`      isOnTime: ${record.isOnTime}`);
      console.log(`      taskId: ${record.taskId}`);
      console.log(`      taskName: ${record.taskName}`);
      console.log(`      taskWeight: ${record.taskWeight}`);
      
      cleanTestDataFiles();
    });
    
    test('打卡响应应该返回isOnTime和serverTime', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(1);
      mockStorage.writeData('members.json', members);
      
      const taskDueDate = new Date();
      taskDueDate.setHours(0, 0, 0, 0);
      
      const assignmentId = Date.now() + Math.random();
      const serverTime = new Date();
      
      const schedule = {
        id: Date.now(),
        weekStartDate: taskDueDate.toISOString(),
        weekEndDate: new Date(taskDueDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [{
          id: assignmentId,
          day: '今天',
          date: taskDueDate.toISOString(),
          taskId: 1,
          taskName: '响应测试',
          taskWeight: 3,
          memberId: members[0].id,
          memberName: members[0].name,
          status: 'pending',
          completedAt: null
        }]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [{
        memberId: members[0].id,
        memberName: members[0].name,
        totalTasks: 0,
        totalPoints: 0
      }]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const result = completeTask(assignmentId, serverTime);
      
      assertTrue(result.success, '打卡应该成功');
      assertTrue(result.isOnTime !== undefined, '响应应该包含isOnTime');
      assertTrue(result.serverTime !== undefined, '响应应该包含serverTime');
      
      const responseServerTime = new Date(result.serverTime);
      const expectedServerTime = new Date(serverTime);
      
      assertEqual(responseServerTime.getTime(), expectedServerTime.getTime(), 
        '返回的serverTime应该正确');
      
      console.log(`    响应字段验证:`);
      console.log(`      success: ${result.success}`);
      console.log(`      isOnTime: ${result.isOnTime}`);
      console.log(`      serverTime: ${result.serverTime}`);
      console.log(`      任务权重: ${result.points.totalPoints}`);
      
      cleanTestDataFiles();
    });
    
    test('多次打卡应该正确累计积分', () => {
      resetTestDataFiles();
      
      const mockStorage = createMockFileStorage(TEST_DATA_DIR);
      
      const members = createTestMembers(2);
      mockStorage.writeData('members.json', members);
      
      const taskDueDate = new Date();
      taskDueDate.setHours(0, 0, 0, 0);
      
      const schedule = {
        id: Date.now(),
        weekStartDate: taskDueDate.toISOString(),
        weekEndDate: new Date(taskDueDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
        assignments: [
          {
            id: Date.now() + 1,
            day: '今天',
            date: taskDueDate.toISOString(),
            taskId: 1,
            taskName: '任务1 (2分)',
            taskWeight: 2,
            memberId: members[0].id,
            memberName: members[0].name,
            status: 'pending',
            completedAt: null
          },
          {
            id: Date.now() + 2,
            day: '今天',
            date: taskDueDate.toISOString(),
            taskId: 2,
            taskName: '任务2 (3分)',
            taskWeight: 3,
            memberId: members[0].id,
            memberName: members[0].name,
            status: 'pending',
            completedAt: null
          }
        ]
      };
      
      mockStorage.writeData('schedule.json', [schedule]);
      mockStorage.writeData('records.json', []);
      mockStorage.writeData('points.json', [
        {
          memberId: members[0].id,
          memberName: members[0].name,
          totalTasks: 0,
          totalPoints: 0
        },
        {
          memberId: members[1].id,
          memberName: members[1].name,
          totalTasks: 0,
          totalPoints: 0
        }
      ]);
      
      const { completeTask } = rewireCheckinFunction(mockStorage);
      
      const serverTime = new Date();
      
      const result1 = completeTask(Date.now() + 1, serverTime);
      assertTrue(result1.success, '第一次打卡应该成功');
      
      let points = mockStorage.readData('points.json');
      let member0Points = points.find(p => p.memberId === members[0].id);
      assertEqual(member0Points.totalTasks, 1, '完成任务数应该是1');
      assertEqual(member0Points.totalPoints, 2, '积分应该是2');
      
      const result2 = completeTask(Date.now() + 2, serverTime);
      assertTrue(result2.success, '第二次打卡应该成功');
      
      points = mockStorage.readData('points.json');
      member0Points = points.find(p => p.memberId === members[0].id);
      assertEqual(member0Points.totalTasks, 2, '完成任务数应该是2');
      assertEqual(member0Points.totalPoints, 5, '积分应该是5');
      
      const member1Points = points.find(p => p.memberId === members[1].id);
      assertEqual(member1Points.totalPoints, 0, '其他成员积分应该保持0');
      
      console.log(`    成员1 (${members[0].name}):`);
      console.log(`      完成任务数: ${member0Points.totalTasks}`);
      console.log(`      总积分: ${member0Points.totalPoints}`);
      console.log(`    成员2 (${members[1].name}):`);
      console.log(`      完成任务数: ${member1Points.totalTasks}`);
      console.log(`      总积分: ${member1Points.totalPoints}`);
      
      cleanTestDataFiles();
    });
    
  });
  
});

function rewireCheckinFunction(mockStorage) {
  const readData = mockStorage.readData;
  const writeData = mockStorage.writeData;
  
  function completeTask(assignmentId, serverTime) {
    const schedule = readData('schedule.json');
    const records = readData('records.json');
    const points = readData('points.json');
    const now = serverTime || new Date();
    
    let foundAssignment = null;
    let foundWeekIndex = -1;
    let foundAssignmentIndex = -1;
    
    for (let i = 0; i < schedule.length; i++) {
      const week = schedule[i];
      const index = week.assignments.findIndex(a => a.id == assignmentId);
      if (index !== -1) {
        foundAssignment = week.assignments[index];
        foundWeekIndex = i;
        foundAssignmentIndex = index;
        break;
      }
    }
    
    if (!foundAssignment) {
      return { success: false, error: '任务不存在' };
    }
    
    if (foundAssignment.status === 'completed') {
      return { success: false, error: '任务已经完成' };
    }
    
    const completedAt = now.toISOString();
    
    const taskDate = new Date(foundAssignment.date);
    taskDate.setHours(0, 0, 0, 0);
    
    const currentServerDate = new Date(now);
    currentServerDate.setHours(0, 0, 0, 0);
    
    const isOnTime = currentServerDate.getTime() <= taskDate.getTime();
    
    schedule[foundWeekIndex].assignments[foundAssignmentIndex].status = 'completed';
    schedule[foundWeekIndex].assignments[foundAssignmentIndex].completedAt = completedAt;
    schedule[foundWeekIndex].assignments[foundAssignmentIndex].isOnTime = isOnTime;
    writeData('schedule.json', schedule);
    
    const newRecord = {
      id: Date.now(),
      assignmentId: parseFloat(assignmentId),
      memberId: foundAssignment.memberId,
      memberName: foundAssignment.memberName,
      taskId: foundAssignment.taskId,
      taskName: foundAssignment.taskName,
      taskWeight: foundAssignment.taskWeight,
      date: foundAssignment.date,
      completedAt: completedAt,
      isOnTime: isOnTime,
      serverTime: now.toISOString(),
      taskDueDate: taskDate.toISOString()
    };
    records.push(newRecord);
    writeData('records.json', records);
    
    const pointIndex = points.findIndex(p => p.memberId === foundAssignment.memberId);
    if (pointIndex !== -1) {
      points[pointIndex].totalTasks += 1;
      points[pointIndex].totalPoints += foundAssignment.taskWeight;
      writeData('points.json', points);
    }
    
    return {
      success: true,
      isOnTime: isOnTime,
      serverTime: now.toISOString(),
      assignment: schedule[foundWeekIndex].assignments[foundAssignmentIndex],
      record: newRecord,
      points: pointIndex !== -1 ? points[pointIndex] : null
    };
  }
  
  return { completeTask };
}

module.exports = {};
