const fs = require('fs');
const path = require('path');

const TEST_DATA_DIR = path.join(__dirname, 'test-data');

function ensureTestDataDir() {
  if (!fs.existsSync(TEST_DATA_DIR)) {
    fs.mkdirSync(TEST_DATA_DIR, { recursive: true });
  }
}

function getTestDataPath(fileName) {
  ensureTestDataDir();
  return path.join(TEST_DATA_DIR, fileName);
}

function resetTestDataFiles() {
  ensureTestDataDir();
  
  const defaultData = {
    'members.json': [],
    'tasks.json': [
      { id: 1, name: '扫地拖地', description: '清洁地板', weight: 1 },
      { id: 2, name: '厨房清洁', description: '清洁厨房', weight: 2 },
      { id: 3, name: '倒垃圾', description: '倾倒垃圾', weight: 1 }
    ],
    'schedule.json': [],
    'points.json': [],
    'records.json': [],
    'reminders.json': []
  };
  
  for (const [fileName, data] of Object.entries(defaultData)) {
    fs.writeFileSync(getTestDataPath(fileName), JSON.stringify(data, null, 2));
  }
}

function cleanTestDataFiles() {
  if (fs.existsSync(TEST_DATA_DIR)) {
    const files = fs.readdirSync(TEST_DATA_DIR);
    files.forEach(file => {
      fs.unlinkSync(path.join(TEST_DATA_DIR, file));
    });
    fs.rmdirSync(TEST_DATA_DIR);
  }
}

function createMockFileStorage(testDataDir) {
  return {
    readData: function(fileName) {
      try {
        const filePath = path.join(testDataDir, fileName);
        if (!fs.existsSync(filePath)) return [];
        const content = fs.readFileSync(filePath, 'utf-8');
        return JSON.parse(content || '[]');
      } catch (error) {
        console.error('readData error:', error.message);
        return [];
      }
    },
    
    writeData: function(fileName, data) {
      ensureTestDataDir();
      const filePath = path.join(testDataDir, fileName);
      fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
    }
  };
}

function createTestMembers(count = 3) {
  const members = [];
  const names = ['张三', '李四', '王五', '赵六', '钱七', '孙八'];
  for (let i = 0; i < count; i++) {
    members.push({
      id: Date.now() + i,
      name: names[i] || `成员${i + 1}`,
      email: `${names[i] || `user${i + 1}`}@test.com`,
      joinDate: new Date().toISOString()
    });
  }
  return members;
}

function createTestSchedule(startDate, members, tasks) {
  const schedule = {
    id: Date.now(),
    weekStartDate: startDate.toISOString(),
    weekEndDate: new Date(startDate.getTime() + 6 * 24 * 60 * 60 * 1000).toISOString(),
    assignments: []
  };
  
  const days = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  
  for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
    const currentDate = new Date(startDate);
    currentDate.setDate(startDate.getDate() + dayIndex);
    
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
  
  return schedule;
}

function runTest(name, testFn) {
  try {
    testFn();
    console.log(`  ✅ ${name}`);
    return { success: true, name };
  } catch (error) {
    console.log(`  ❌ ${name}`);
    console.log(`     错误: ${error.message}`);
    if (error.expected !== undefined) {
      console.log(`     期望: ${error.expected}`);
      console.log(`     实际: ${error.actual}`);
    }
    return { success: false, name, error };
  }
}

function assertEqual(actual, expected, message) {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    const err = new Error(message || `Assertion failed`);
    err.expected = JSON.stringify(expected);
    err.actual = JSON.stringify(actual);
    throw err;
  }
}

function assertTrue(condition, message) {
  if (!condition) {
    throw new Error(message || 'Assertion failed: expected true');
  }
}

function assertFalse(condition, message) {
  if (condition) {
    throw new Error(message || 'Assertion failed: expected false');
  }
}

function assertThrows(fn, message) {
  let threw = false;
  try {
    fn();
  } catch (e) {
    threw = true;
  }
  if (!threw) {
    throw new Error(message || 'Assertion failed: expected function to throw');
  }
}

function assertDoesNotThrow(fn, message) {
  try {
    fn();
  } catch (e) {
    throw new Error(message || `Assertion failed: expected function not to throw, but got: ${e.message}`);
  }
}

module.exports = {
  TEST_DATA_DIR,
  getTestDataPath,
  resetTestDataFiles,
  cleanTestDataFiles,
  createMockFileStorage,
  createTestMembers,
  createTestSchedule,
  runTest,
  assertEqual,
  assertTrue,
  assertFalse,
  assertThrows,
  assertDoesNotThrow
};
